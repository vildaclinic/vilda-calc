(function(a){"use strict";var l=a.document;if(!l)return;function u(t){return l.getElementById(t)}function E(){try{return a.sessionStorage&&a.sessionStorage.getItem("vildaCurrentPatientId")||null}catch{return null}}function S(){try{var t=a.VildaSession;return t&&typeof t.getPatient=="function"?t.getPatient():null}catch{return null}}function R(){var t=S();if(!t)return null;var e=0;return t.age!=null&&isFinite(t.age)&&(e+=parseInt(t.age,10)*12),t.ageMonths!=null&&isFinite(t.ageMonths)&&(e+=parseInt(t.ageMonths,10)),e>0?e:null}function z(t){if(!t)return null;var e=Math.floor(t/12),n=t%12;return e+" l"+(n?" "+n+" m":"")}function j(){function t(n){try{var i=n.document.getElementById("mobileBottomDock");if(!i)return 0;var r=i.getBoundingClientRect(),o=n.visualViewport&&n.visualViewport.height||n.innerHeight||0;if(!o||!r||!r.height)return 0;var d=Math.max(0,Math.round(o-r.top));return d>0&&d<o?d:0}catch{return 0}}var e=t(a);if(e)return e;try{if(a.parent&&a.parent!==a)return t(a.parent)}catch{}return 0}function L(){if(a.VildaLabConverterRuntime&&!a.VildaLabConverterRuntime.captureMeasurement?.(E()))return null;var t=u("labSubstance"),e=u("labValue"),n=u("labUnit"),i=u("labResultBig"),r=u("labResultSection");if(!t||!e||!n||!i)return null;var o=String(t.value||"").trim(),d=String(e.value||"").trim(),y=n.options&&n.selectedIndex>=0?String(n.options[n.selectedIndex].textContent||n.value).trim():String(n.value||"").trim(),w=Lh3ConvertedText(i),P=r&&r.classList.contains("is-empty");if(!o||!d||!w||P)return null;var C=String(n.value||"").trim()||y,p=parseFloat(d.replace(",","."));return(!isFinite(p)||p<0)&&(p=null),{test:o,raw:d,unitFrom:y,converted:w,unitSym:C,valueNum:p,testKey:F(o)}}function F(t){try{var e=a.LabUnitConverter;if(!e||typeof e.list!="function")return null;var n=String(t||"").trim();if(!n)return null;for(var i=e.list()||[],r=0;r<i.length;r++)if(i[r]&&i[r].label===n)return i[r].id||null}catch{}return null}function D(){var t=new Date;return t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0")}var f=null,v=null,x=null;function M(){if(!u("labPinStyle")){var t=l.createElement("style");t.id="labPinStyle",t.textContent="#labPinRow{display:none;background:#EEEDFE;border-left:3px solid #5856D6;border-radius:0 10px 10px 0;padding:10px 12px;margin-top:12px;align-items:center;gap:10px;flex-wrap:wrap;}#labPinRow.is-on{display:flex;}#labPinInfo{flex:1 1 170px;min-width:0;}#labPinCtx{display:block;font-size:0.84rem;font-weight:600;color:#26215C;}#labPinSub{display:block;font-size:0.72rem;color:#534AB7;margin-top:2px;}button#labPinResultBtn,.liquid-ios26 button#labPinResultBtn{background:#5856D6 !important;color:#fff !important;border:0 !important;border-radius:10px !important;padding:10px 14px !important;font-size:0.86rem !important;font-weight:600 !important;cursor:pointer !important;font-family:inherit !important;white-space:nowrap !important;line-height:1.2 !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;box-shadow:none !important;}button#labPinResultBtn:hover,.liquid-ios26 button#labPinResultBtn:hover{background:#4a48c9 !important;color:#fff !important;}@media (max-width:560px){#labPinRow.is-on{display:block;}#labPinRow button#labPinResultBtn{display:block !important;width:100% !important;margin-top:8px !important;white-space:normal !important;}}",l.head.appendChild(t)}}function N(){if(f)return f;var t=u("labResultSection");if(!t||!t.parentNode)return null;M(),f=l.createElement("div"),f.id="labPinRow";var e=l.createElement("div");e.id="labPinInfo",x=l.createElement("span"),x.id="labPinCtx";var n=l.createElement("span");return n.id="labPinSub",n.textContent="Jeszcze nie w karcie",e.appendChild(x),e.appendChild(n),v=l.createElement("button"),v.type="button",v.id="labPinResultBtn",v.textContent="\u{1F4CC} Przypnij do wizyty",f.appendChild(e),f.appendChild(v),t.parentNode.insertBefore(f,t.nextSibling),v.addEventListener("click",V),f}var B=null;function c(){clearTimeout(B),B=setTimeout(function(){var t=N();if(t){var e=L(),n=E(),i=S(),r=!!(e&&n&&i&&i.name);if(t.classList.toggle("is-on",r),r){var o=z(R());x.textContent=i.name+(o?" \xB7 wizyta: "+o:"")}}},150)}/* LH/FSH: dostawca przekazuje ocenę aktualnie widoczną w przeliczniku.
Ocena jest kopiowana przy otwarciu przypięcia, przed dalszymi zmianami formularza. */
var Lh2AssessmentProvider=null;a.VildaLabPinResult={setAssessmentProvider:function(t){if(t!=null&&typeof t!=="function")throw new TypeError("Assessment provider must be a function or null");Lh2AssessmentProvider=t||null}};
function Lh2CaptureAssessment(result) {
  if (!Lh2AssessmentProvider) return;
  try {
    var captured = Lh2AssessmentProvider({ test: result.test, testKey: result.testKey,
      raw: result.raw, unit: result.unitSym, valueNum: result.valueNum });
    if (captured === undefined) return;
    result.assessment = a.VildaLabSnapshot && typeof a.VildaLabSnapshot.normalize === 'function'
      ? a.VildaLabSnapshot.normalize(captured) : JSON.parse(JSON.stringify(captured));
    if (result.testKey === 'testosterone_total') {
      // The existing pin parser uses parseFloat, which splits grouped numbers.
      // A detached TT assessment owns the original number and unit; its SI
      // value is not the number to store beside the source unit in this note.
      var evaluation = result.assessment && result.assessment.status === 'recorded' && result.assessment.evaluation;
      var measurement = evaluation && evaluation.analyte === result.testKey && evaluation.measurement;
      result.valueNum = measurement && measurement.status === 'valid' && measurement.isExact === true &&
        measurement.sourceUnit === result.unitSym && measurement.raw === result.raw &&
        typeof measurement.sourceValue === 'number' && Number.isFinite(measurement.sourceValue)
        ? measurement.sourceValue : null;
    }
  } catch (_) {
    result.assessment = { schemaVersion: 1, status: 'unavailable', reasonCodes: ['snapshot_provider_failed'], evaluation: null };
    if (result.testKey === 'testosterone_total') result.valueNum = null;
  }
}
/* AMH educational reference is separate from the clinical assessment. */
var HrReferenceProvider = null;
a.VildaLabPinResult.setHormoneReferenceProvider = function (provider) {
  if (provider != null && typeof provider !== 'function') throw new TypeError('Reference provider must be a function or null');
  HrReferenceProvider = provider || null;
};
function HrCaptureReference(result, patientId) {
  if (!HrReferenceProvider) return;
  var core = a.VildaHormoneReferenceSnapshot;
  try {
    var captured = HrReferenceProvider({ test: result.test, testKey: result.testKey,
      raw: result.raw, unit: result.unitSym, valueNum: result.valueNum, patientId: patientId });
    if (captured === undefined) return;
    // AMH uses the converter's accepted number syntax, including grouped
    // whitespace. parseFloat would save a different value for e.g. "1 000".
    if (result.testKey === 'amh' && a.LabUnitConverter) {
      var parsed = a.LabUnitConverter.parseNumber(result.raw);
      result.valueNum = Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
    }
    if (!core) throw new Error('Reference serializer unavailable');
    result.hormoneReference = core.normalize(captured);
  } catch (_) {
    result.hormoneReference = core ? core.unavailable('reference_provider_failed') : {
      schemaVersion: 1, kind: 'educational-hormone-reference', scope: 'ordinary-patient-reference',
      analyte: 'amh', status: 'unavailable', reasonCodes: ['reference_helper_unavailable'],
      capturedAtISO: null, context: null, measurement: null, reference: null, display: null, versions: null
    };
  }
}
function HrReferenceLab(result, dateISO) {
  var core = a.VildaHormoneReferenceSnapshot;
  if (!core) throw new Error('Moduł odniesienia jest niedostępny — odśwież stronę.');
  var dated = RdLab(result, dateISO, 'hormoneReference');
  if (dated) {
    var own = { test: result.test, testKey: result.testKey, value: result.raw,
      valueNum: result.valueNum, unit: result.unitSym, hormoneReference: core.normalize(dated) };
    return core.reconcile(own, own, dateISO, dateISO);
  }
  var lab = { test: result.test, testKey: result.testKey, value: result.raw,
    valueNum: result.valueNum, unit: result.unitSym, hormoneReference: core.normalize(result.hormoneReference) };
  return core.reconcile(lab, lab, result.sampleDateISO, dateISO);
}
function HrPinReference(result, host) {
  if (!Object.prototype.hasOwnProperty.call(result, 'hormoneReference')) return;
  var preview = l.createElement('div'), date = u('labPinDate');
  preview.id = 'labPinHormoneReference';
  host.insertBefore(preview, date && date.parentNode || host.firstChild);
  function refresh() {
    if (a.VildaHormoneReferenceUI && a.VildaHormoneReferenceSnapshot) {
      a.VildaHormoneReferenceUI.render(preview, HrReferenceLab(result, date ? date.value : result.sampleDateISO).hormoneReference, { compact: true });
    } else preview.textContent = 'Podgląd odniesienia jest niedostępny.';
  }
  if (date) { date.addEventListener('input', refresh); date.addEventListener('change', refresh); }
  refresh();
}
/* LAB-DATA-BADANIA (decyzja właściciela z 2026-12-28): po wybraniu wcześniejszej daty badania okno pokazuje
 * i zapisuje ocenę dla wieku z tego dnia. Liczy ją przelicznik (setDatedProvider) tymi samymi zasadami co pakiet
 * badań; okno trzyma jeden wynik na datę, więc podgląd i zapis są identyczne. Gdy przeliczyć się nie da
 * (brak daty urodzenia, ręczna korekta wieku), obowiązuje dotychczasowa reguła: ocena traci ważność. */
var RdProvider = null;
a.VildaLabPinResult.setDatedProvider = function (provider) {
  if (provider != null && typeof provider !== 'function') throw new TypeError('Dated provider must be a function or null');
  RdProvider = provider || null;
};
var RdReason = {
  'no-birth-date': 'Brak daty urodzenia w danych pacjenta. Uzupełnij ją, aby ocenić wynik dla wieku w dniu badania.',
  'before-birth': 'Data badania jest wcześniejsza niż data urodzenia pacjenta. Sprawdź datę.',
  'future': 'Data badania jest późniejsza niż dzisiejsza. Sprawdź datę.',
  'local-correction': 'Dane pacjenta poprawiono ręcznie w przeliczniku, więc nie da się wyliczyć wieku w dniu badania. Cofnij poprawkę i przypnij wynik ponownie.'
};
function RdFor(result, dateISO, patientId) {
  if (!RdProvider || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO || '') || dateISO === result.sampleDateISO || result.sampleDateISO !== D()) return null;
  var confirmed = result.stageConfirmedISO === dateISO, key = dateISO + '|' + confirmed;
  if (result.dated && result.dated.key === key) return result.dated.value;
  var value;
  try {
    value = RdProvider({ test: result.test, testKey: result.testKey, raw: result.raw, unit: result.unitSym, valueNum: result.valueNum,
      patientId: patientId || result.patientId, assessment: result.assessment, dateISO: dateISO, todayISO: D(), stageConfirmed: confirmed }) || null;
  } catch (_) { value = null; }
  result.dated = { key: key, value: value };
  return value;
}
function RdLab(result, dateISO, field) {
  var dated = RdFor(result, dateISO);
  return dated && dated.status === 'dated' && dated[field] ? dated[field] : null;
}
function RdAge(age) {
  if (!age.years) return age.months ? age.months + ' mies.' : 'poniżej miesiąca';
  var tens = age.years % 100, ones = age.years % 10;
  var word = age.years === 1 ? 'rok' : ones >= 2 && ones <= 4 && !(tens >= 12 && tens <= 14) ? 'lata' : 'lat';
  return age.years + ' ' + word + (age.months ? ' i ' + age.months + ' mies.' : '');
}
function RdPin(result, host) {
  var date = u('labPinDate');
  if (!RdProvider || !date) return;
  // Zapis (A) bierze ocenę dla wybranej daty z tego samego miejsca co podgląd.
  result.datedField = function (dateISO, field) { return RdLab(result, dateISO, field); };
  var box = l.createElement('div'), line = l.createElement('p'), ask = l.createElement('div');
  var question = l.createElement('p'), yes = l.createElement('button');
  box.id = 'labPinDated';
  box.className = 'vilda-lab-pin-dated';
  box.setAttribute('role', 'status');
  ask.id = 'labPinDatedStage';
  question.className = 'vilda-lab-pin-range-note';
  yes.type = 'button';
  yes.id = 'labPinDatedStageYes';
  yes.className = 'vilda-lab-pin-dated-yes';
  ask.appendChild(question);
  ask.appendChild(yes);
  box.appendChild(line);
  box.appendChild(ask);
  host.insertBefore(box, date.parentNode);
  function refresh() {
    var dated = RdFor(result, date.value), stage = dated && dated.stage;
    // Zakres katalogu przy braku przeliczenia zapisuje się jak dotąd, z własną uwagą (RrPinRange).
    var reason = dated && dated.status === 'unavailable' ? RdReason[dated.reason] || '' : '';
    line.textContent = !date.value ? 'Podaj datę badania.' : dated && dated.status === 'dated' ? 'Oceniono dla wieku w dniu badania: ' + RdAge(dated.age).replace(/\.$/, '') + '.'
      + (dated.cycle ? ' Faza cyklu, ciąża lub menopauza pochodzi z dzisiejszych danych w przeliczniku — sprawdź, czy pasuje do dnia badania.' : '') : reason;
    line.hidden = !line.textContent;
    ask.hidden = !stage;
    yes.hidden = !stage || stage.confirmed;
    if (stage) {
      question.textContent = stage.confirmed ? 'Potwierdzono dla dnia badania: ' + stage.label + '.'
        : 'Czy w dniu badania, ' + PpShort(date.value) + ', stadium też było ' + stage.label + '? Bez potwierdzenia wynik oceniamy bez stadium.';
      yes.textContent = 'Tak, ' + stage.label;
    }
    box.hidden = line.hidden && ask.hidden;
  }
  yes.addEventListener('click', function () {
    result.stageConfirmedISO = date.value;
    date.dispatchEvent(new a.Event('change', { bubbles: true }));
    date.focus();
  });
  date.addEventListener('input', refresh);
  date.addEventListener('change', refresh);
  refresh();
}
/* Decyzja 6.3 (LAB-HISTORIA): zakres referencyjny, którego przelicznik użył dla bieżącego wyniku, kopiowany
 * przy otwarciu okna (jak ocena) i zapisywany z wynikiem. Dostawcę ustawia przelicznik; LH, FSH, inhibina B,
 * testosteron i AMH mają własny zapis, więc dla nich dostawca nic nie zwraca. Bez zakresu pole nie powstaje
 * i wpis zostaje bez oceny, jak dotąd. Wiązanie z polami wyniku nadaje sejf przy zapisie (po sanityzacji). */
var RrRangeProvider = null;
a.VildaLabPinResult.setRangeProvider = function (provider) {
  if (provider != null && typeof provider !== 'function') throw new TypeError('Range provider must be a function or null');
  RrRangeProvider = provider || null;
};
function RrCaptureRange(result) {
  delete result.range;
  var core = a.VildaLabRangeSnapshot;
  if (!RrRangeProvider || !core) return;
  try {
    var captured = RrRangeProvider({ test: result.test, testKey: result.testKey,
      raw: result.raw, unit: result.unitSym, valueNum: result.valueNum });
    if (captured === undefined) return;
    var range = core.normalize(captured);
    if (!range.measurement) return;
    result.range = range;
    // Liczba jak w przeliczniku („1 000” = 1000); parseFloat zapisałby 1 (tak samo jak przy AMH).
    result.valueNum = range.measurement.sourceValue;
  } catch (_) { delete result.range; }
}
var RrPinText = { within: 'w zakresie', below: 'poniżej zakresu', above: 'powyżej zakresu',
  far_below: 'znacznie poniżej zakresu', far_above: 'znacznie powyżej zakresu' };
function RrFormat(testKey) {
  var conv = a.LabUnitConverter, sub = conv && typeof conv.find === 'function' ? conv.find(testKey) : null;
  var precision = sub && sub.precision || 3;
  return conv && typeof conv.formatNumber === 'function' ? function (n) { return conv.formatNumber(n, precision); } : null;
}
function RrPinRange(result, host) {
  if (!Object.prototype.hasOwnProperty.call(result, 'range')) return;
  var core = a.VildaLabRangeSnapshot;
  if (!core || typeof core.describe !== 'function') return;
  var date = u('labPinDate'), before = date && date.parentNode || host.firstChild;
  var box = l.createElement('div'), note = l.createElement('p');
  box.id = 'labPinRange';
  box.className = 'vilda-lab-pin-range';
  note.id = 'labPinRangeDateNote';
  note.setAttribute('role', 'status');
  note.className = 'vilda-lab-pin-range-note';
  host.insertBefore(box, before);
  host.insertBefore(note, before);
  function draw(range) {
    var info = core.describe(range, { formatNumber: RrFormat(result.testKey) });
    box.replaceChildren();
    box.hidden = !info;
    if (!info) return false;
    var line = l.createElement('div');
    line.textContent = 'Zapisze się z wynikiem: ';
    var strong = l.createElement('strong');
    // Decyzja 6.30: zakres ogólny (wiersz domyślny przelicznika) u dziecka — okno mówi to samo co historia: bez kategorii.
    var general = info.status === 'general';
    strong.textContent = general ? 'zakres ogólny ' + info.bounds + ' — bez oceny dla dziecka'
      : info.classification ? RrPinText[info.classification] + ' ' + info.bounds
      : result.testKey === 'estradiol' ? 'bez jednej oceny względem zakresu'
      : 'bez oceny względem zakresu (pomiar nieinterpretowalny w tych warunkach)';
    line.appendChild(strong);
    box.appendChild(line);
    var who = info.subject ? (general ? 'bez zakresu dla: ' : 'dobrano dla: ') + info.subject : '';
    var context = [info.population, who, info.sources.join(', ')].filter(Boolean);
    if (context.length) {
      var small = l.createElement('div');
      small.className = 'vilda-lab-pin-range-context';
      small.textContent = context.join(' \u00b7 ');
      box.appendChild(small);
    }
    return true;
  }
  function refresh() {
    var dated = date ? RdLab(result, date.value, 'range') : null, shown = draw(dated || result.range);
    // Bez przeliczenia na dzień badania zakres dotyczy danych pacjenta widocznych teraz: lekarz sprawdza, czy pasuje.
    var other = shown && !dated && !!date && /^\d{4}-\d{2}-\d{2}$/.test(date.value) && date.value !== D();
    note.hidden = !other;
    note.textContent = other ? 'Zakres dobrano do danych pacjenta widocznych teraz w przeliczniku. Badanie było w innym dniu \u2014 sprawdź, czy ten przedział pasuje do wieku w dniu badania.' : '';
  }
  if (date) { date.addEventListener('input', refresh); date.addEventListener('change', refresh); }
  refresh();
}
/* P-OCZEKUJACE-WYNIKI (decyzje właściciela 2026-11-15): Jednostki lab. otwarte z oczekującego wyniku w zakładce
 * „Badania”. Okno przypięcia dostaje znacznik „Zamknij oczekujący wynik” (nad datą badania), a po zapisaniu
 * wyniku zaznaczony znacznik oznacza wpis jako wykonany (wywołanie commit w funkcji zapisu A, zaraz po
 * savePatientNote; błąd zamknięcia nie cofa zapisanego wyniku). Wpis, znacznik i zamknięcie należą do
 * VildaLabPendingResult (drugi moduł tego pliku). Etap 2: bez podpiętego wpisu ten sam moduł pokazuje w tym miejscu
 * oczekujące wyniki pacjenta (znacznik przy jednym, lista przy kilku; domyślnie nic się nie zamyka), a pacjent
 * bez oczekujących wyników widzi okno jak dotąd. Zapis samego wyniku się nie zmienia. */
function OwPinChoice(result, host) {
  var pending = a.VildaLabPendingResult;
  if (!pending || typeof pending.choice !== 'function') return null;
  try {
    var date = u('labPinDate');
    return pending.choice(host, date && date.parentNode || null, { id: 'labPinPendingClose', testKeys: [result.testKey],
      names: [String(result.test || '').split('(')[0].trim()] });
  } catch (_) { return null; }
}
/* PR3: modal shows the same detached assessment that will be persisted.
 * Another date gets its own assessment for the age on that day (RdFor); the captured
 * one is never relabelled and loses validity when no dated assessment is available. */
function Lh3DatedLab(result, dateISO) {
  var dated = RdLab(result, dateISO, 'assessment');
  if (!dated || !a.VildaLabSnapshot) return null;
  var lab = { test: result.test, testKey: result.testKey, value: result.raw, unit: result.unitSym, assessment: dated };
  var bound = a.VildaLabSnapshot.reconcile(lab, lab, dateISO, dateISO);
  return bound.assessment && bound.assessment.status === 'recorded' ? bound : null;
}
function Lh3ConvertedText(host) {
  var value = host.querySelector && host.querySelector('.lab-result-big-value');
  var unit = host.querySelector && host.querySelector('.lab-result-big-unit');
  if (value && unit) return String(value.textContent || '').trim() + ' ' + String(unit.textContent || '').trim();
  return String(host.textContent || '').trim().replace(/([0-9])(?=[A-Za-zµ%])/g, '$1 ');
}
function Lh3PinAssessment(result, host) {
  if (!Object.prototype.hasOwnProperty.call(result, 'assessment')) return;
  var preview = l.createElement('div');
  preview.id = 'labPinAssessment';
  var date = u('labPinDate');
  var dateNote = l.createElement('p');
  dateNote.id = 'labPinAssessmentDateNote';
  dateNote.setAttribute('role', 'status');
  dateNote.className = 'vilda-lab-pin-date-note';
  var before = date && date.parentNode;
  host.insertBefore(preview, before || host.firstChild);
  host.insertBefore(dateNote, before || host.firstChild);
  function refresh() {
    var assessment = result.assessment;
    var changed = !!date && date.value !== result.sampleDateISO;
    var dated = changed && Lh3DatedLab(result, date.value);
    if (dated) assessment = dated.assessment;
    else if (changed && a.VildaLabSnapshot) {
      var lab = { test: result.test, testKey: result.testKey, value: result.raw,
        unit: result.unitSym, assessment: assessment };
      assessment = a.VildaLabSnapshot.reconcile(lab, lab, result.sampleDateISO, date.value).assessment;
    }
    if (a.VildaLabAssessmentUI) a.VildaLabAssessmentUI.renderAssessment(preview, assessment, { compact: true });
    else preview.textContent = 'Podgląd zapisanej oceny jest niedostępny.';
    var input = result.assessment && result.assessment.evaluation && result.assessment.evaluation.input;
    dateNote.hidden = !!dated;
    dateNote.textContent = dated ? '' : changed
      ? 'Zmiana daty unieważnia tę ocenę. Wynik zapisze się bez aktualnej oceny.'
      : input && input.sampleDateISO
        ? 'Przypinasz wynik z kontekstem widocznym w chwili otwarcia okna.'
        : 'Ocena nie zawiera daty pobrania. Sprawdź proponowaną datę badania przed zapisaniem; nie uzupełnia ona kontekstu utrwalonej oceny.';
  }
  if (date) { date.addEventListener('input', refresh); date.addEventListener('change', refresh); }
  refresh();
}
var s=null;function g(){s&&(s.remove(),s=null)}function Lh2SampleDate(t){var e=t.assessment&&t.assessment.evaluation&&t.assessment.evaluation.input,n=e&&e.sampleDateISO;return typeof n==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(n)?n:D()}// A laboratory result retains its sample date. Only the verified open encounter
// supplies the separate visit identity, including when the shell keeps Start in another pane.
var homeVisitByPin = a.__VILDA_HOME_GABINET_PREVIEW__ === true ? new WeakMap() : null;
function captureLabVisit(patientId, formCurrent) {
  if (a.__VILDA_HOME_GABINET_PREVIEW__ !== true || !patientId || a.parent === a || !a.frameElement) return null;
  var shell, binding, pane, vault = a.VildaVault, token, canReturn;
  var pendingNotes = new Map();
  try {
    if (!a.frameElement.classList.contains('app-pane')) return null;
    shell = a.parent.VildaShell;
    pane = shell.captureSessionWriter(a);
    binding = shell.captureDocumentationBinding(a, patientId);
    token = vault.captureSyncOperationSession();
    canReturn = shell.captureLabReturn?.(a, patientId);
  } catch (_) { binding = {blocked: true}; }
  function inPane() {
    if (shell.isSessionWriterCurrent(pane, a)) return true;
    if (!canReturn?.() || binding && !binding.visitContext?.visitId) return false;
    var active = shell.captureSessionWriter(a), fresh = shell.captureDocumentationBinding(a, patientId);
    if (!active || fresh?.blocked || !!binding !== !!fresh) return false;
    if (fresh && (fresh.visitContext?.visitId !== binding.visitContext.visitId ||
        fresh.visitContext.clinicalDateISO !== binding.visitContext.clinicalDateISO || !fresh.isCurrent())) return false;
    var next = shell.captureLabReturn(a, patientId);
    if (!next || !shell.isSessionWriterCurrent(active, a) || !canReturn()) return false;
    canReturn = next;
    pane = active;
    binding = fresh;
    return true;
  }
  function isCurrent() {
    if (binding?.blocked) return false;
    try {
      vault.assertSyncOperationSession(token);
      return vault === a.VildaVault && vault.isUnlocked() && a.parent.VildaShell === shell &&
        a.sessionStorage.getItem('vildaCurrentPatientId') === patientId && (!formCurrent || formCurrent()) && inPane() &&
        (binding ? binding.isCurrent() : shell.captureDocumentationBinding(a, patientId) === null);
    } catch (_) { return false; }
  }
  // Po F5 powłoka pilnuje jeszcze odtwarzanej wizyty. Jej identyfikator
  // otrzymamy, gdy Start potwierdzi szkic. Odczyt gotowości go nie zapisuje.
  function isReady() {
    return isCurrent() && (!binding || !!binding.visitContext?.visitId);
  }
  return Object.freeze({isCurrent: isCurrent, isReady: isReady, save: async function (writer, note, submissionCurrent) {
    var ready = isCurrent(), submittedPane = pane;
    function current() {
      return writer === vault && note.patientId === patientId && isCurrent() && pane === submittedPane &&
        (!submissionCurrent || submissionCurrent());
    }
    if (!ready || !current() || binding && (!await binding.ensureRecorded() || !current()))
      throw new Error('Kontekst wizyty się zmienił. Otwórz formularz ponownie dla wybranego pacjenta.');
    // Pierwszy wynik może właśnie utrwalić szkic wizyty. Po częściowym
    // zapisie pakietu wracamy już do potwierdzonej wersji tej samej wizyty.
    if (binding) canReturn = shell.captureLabReturn?.(a, patientId);
    // Ocena pakietu przy ponowieniu wyznacza nową chwilę odczytu normy.
    // Dla identycznej treści powtarzamy pierwszy zapis wraz z jego chwilą i ID.
    var key = note.id ? null : JSON.stringify(note, function (field, value) {
      return field === 'capturedAtISO' && this === note.labResult?.range ? undefined : value;
    });
    if (key && !pendingNotes.has(key)) pendingNotes.set(key, Object.assign({}, note, {id:a.crypto.randomUUID()}));
    var entry = Object.assign({}, key ? pendingNotes.get(key) : note);
    // Sejf przy zapisie wiąże zakres z wynikiem po normalizacji tekstu.
    // Ponowienie porównuje już zapisaną postać, łącznie z datą pobrania.
    if (entry.labResult?.range && a.VildaLabRangeSnapshot?.reconcile && writer.sanitizeLabResult) {
      var lab = writer.sanitizeLabResult(entry.labResult);
      entry.labResult = a.VildaLabRangeSnapshot.reconcile(null, lab, null, entry.clinicalDateISO);
    }
    if (binding) entry.visitContext = binding.visitContext;
    var options = {isCurrent: current};
    if (binding) options.requireActiveVisit = true;
    var result = await writer.savePatientNoteOnce(entry, options);
    if (!result?.saved) throw new Error('Nie udało się zapisać wyniku. Sprawdź wizytę i ponów zapis.');
    if (key) pendingNotes.delete(key);
    return result;
  }});
}
if (a.__VILDA_HOME_GABINET_PREVIEW__ === true) a.VildaLabVisitBinding = Object.freeze({capture: captureLabVisit});
var SINGLE_VISIT_CHANGED = 'Kontekst wizyty się zmienił. Sprawdź pacjenta i wizytę, a następnie wyczyść wartość i wpisz wynik ponownie.';
function visitChanged(measurement) {
  return !!measurement && !!homeVisitByPin && a.frameElement?.classList.contains('app-pane') &&
    !a.frameElement.hidden && !measurement.visit?.isCurrent();
}
function V(){g();var t=L(),e=E(),n=S();
  // Wynik musi pochodzić z tej osoby już w chwili wpisywania. Sama zgodność
  // z kartą otwartą w chwili kliknięcia „Przypnij” nie wystarcza.
  var measurement = a.VildaLabConverterRuntime?.captureMeasurement?.(e);
  if (!measurement || a.frameElement?.hidden || visitChanged(measurement)) { PpRefresh(); return; }
  if(!(!t||!e||!n)){t.patientId=e,Lh2CaptureAssessment(t),HrCaptureReference(t,e),RrCaptureRange(t),t.sampleDateISO=Lh2SampleDate(t);try{a.VildaSession&&typeof a.VildaSession.ensureAuthLoaded=="function"&&a.VildaSession.ensureAuthLoaded()}catch{}var i=R(),r=j();s=l.createElement("div"),s.id="labPinOverlay",s.style.cssText="position:fixed;left:0;right:0;top:0;bottom:"+r+"px;background:rgba(8,30,35,0.42);z-index:2000020;display:flex;align-items:center;justify-content:center;padding:16px;";var o=l.createElement("div");o.style.cssText="background:#fff;border-radius:14px;max-width:420px;width:100%;max-height:100%;overflow-y:auto;padding:16px;box-sizing:border-box;font-family:inherit;",o.innerHTML='<div style="font-size:1rem;font-weight:600;color:#0f2b33;margin:0 0 12px;">Przypnij wynik \xB7 '+m(n.name)+'</div><div style="background:#EEEDFE;border-left:3px solid #5856D6;border-radius:0 9px 9px 0;padding:9px 12px;margin:0 0 12px;"><div style="font-size:0.92rem;font-weight:600;color:#26215C;">'+m(t.test)+": "+m(t.raw)+" "+m(t.unitFrom)+" = "+m(t.converted)+'</div><div style="font-size:0.74rem;color:#534AB7;margin-top:2px;">kategoria: Badanie'+(i?" \xB7 kotwica: wizyta "+m(z(i)):" \xB7 bez kotwicy wieku (uzupe\u0142nij wiek w danych pacjenta)")+'</div></div><div style="margin:0 0 10px;"><label style="display:block;font-size:0.76rem;color:#5b6672;margin-bottom:4px;" for="labPinDate">Data badania</label><input type="date" id="labPinDate" value="'+t.sampleDateISO+'" style="width:100%;box-sizing:border-box;border:1px solid #cfe3e6;border-radius:9px;padding:8px 10px;font-size:16px;font-family:inherit;color:#0f2b33;background:#fff;" /></div><div style="margin:0 0 14px;"><label style="display:block;font-size:0.76rem;color:#5b6672;margin-bottom:4px;" for="labPinComment">Komentarz (opcjonalnie)</label><input type="text" id="labPinComment" maxlength="300" placeholder="np. kontrola po zmianie dawki" style="width:100%;box-sizing:border-box;border:1px solid #cfe3e6;border-radius:9px;padding:8px 10px;font-size:16px;font-family:inherit;color:#0f2b33;background:#fff;" /></div><p id="labPinErr" style="display:none;color:#C2271D;font-size:0.78rem;margin:0 0 10px;"></p><div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" id="labPinCancel" style="background:#fff;border:1px solid #d7e9ec;color:#5b6672;border-radius:9px;padding:8px 14px;font-size:0.85rem;cursor:pointer;font-family:inherit;">Anuluj</button><button type="button" id="labPinSave" style="background:#00838d;border:0;color:#fff;border-radius:9px;padding:8px 16px;font-size:0.85rem;font-weight:600;cursor:pointer;font-family:inherit;">Zapisz do karty</button></div>',s.appendChild(o),l.body.appendChild(s),Lh3PinAssessment(t,o),HrPinReference(t,o),RdPin(t,o),RrPinRange(t,o);var OwChoice=OwPinChoice(t,o);PpDialog(t,e,o);
  const opened = s;
  t.isMeasurementCurrent = measurement;
  t.isCurrent = () => s === opened && opened.isConnected && measurement();
  if (homeVisitByPin) homeVisitByPin.set(t, measurement.visit);
  s.addEventListener("click",function(d){d.target===s&&g()}),u("labPinCancel").addEventListener("click",g),u("labPinSave").addEventListener("click",function(){A(t,e,i,OwChoice)})}}function m(t){return String(t??"").replace(/[&<>"']/g,function(e){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[e]})}function h(t){var e=u("labPinErr");e&&(e.textContent=t,e.style.display="block")}function T(t){return new Promise(function(e){var n=Date.now();(function i(){var r=a.VildaVault;if(r&&typeof r.savePatientNote=="function"){e(r);return}if(Date.now()-n>t){e(null);return}setTimeout(i,120)})()})}async function A(t,e,n,OwChoice){
  function stale() { return t.isCurrent && !t.isCurrent(); }
  if (stale()) return;
  if (OwChoice) OwChoice = a.VildaLabPendingResult?.captureChoice?.(OwChoice);
  var visitBinding=a.__VILDA_HOME_GABINET_PREVIEW__===true&&homeVisitByPin.get(t);var i=u("labPinSave");i&&(i.disabled=!0,i.textContent="Zapisuj\u0119\u2026");
  // Okno można zamknąć przed zakończeniem zapisu lub obsługi oczekującego badania.
  A.inFlight = (A.inFlight || 0) + 1;
  try{try{a.VildaSession&&typeof a.VildaSession.ensureAuthLoaded=="function"&&a.VildaSession.ensureAuthLoaded()}catch{}var r=await T(5e3);if(stale())return;if(!r){h("Modu\u0142 danych nie za\u0142adowa\u0142 si\u0119 \u2014 od\u015Bwie\u017C stron\u0119.");return}if(typeof r.isUnlocked!="function"||!r.isUnlocked()){h("Zaloguj si\u0119, aby przypi\u0105\u0107 wynik do karty pacjenta.");return}var o=null;try{o=await r.getPatient(e)}catch{o=null}if(stale())return;if(!o){h('Nie znalaz\u0142em pacjenta w bazie \u2014 wczytaj go ponownie z listy \u201EPacjenci".');return}var RdOwn=null,d=u("labPinDate");if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d.value)){h(PP_DATE_TEXT);if(d)d.focus();return}var y=u("labPinComment"),w=d?d.value:"",P=y?String(y.value||"").trim():"",C=t.raw+" "+t.unitFrom+" = "+t.converted,p={patientId:e,title:t.test+": "+t.raw+" "+t.unitFrom,body:"= "+t.converted+(P?`
`+P:""),category:"wynik-badania",clinicalDateISO:w,labResult:{test:t.test,value:Object.prototype.hasOwnProperty.call(t,"assessment")||Object.prototype.hasOwnProperty.call(t,"hormoneReference")?t.raw:C}};Object.prototype.hasOwnProperty.call(t,"assessment")&&(p.labResult.assessment=a.VildaLabSnapshot&&typeof a.VildaLabSnapshot.normalize==="function"?a.VildaLabSnapshot.normalize(t.assessment):{schemaVersion:1,status:"unavailable",reasonCodes:["snapshot_helper_unavailable"],evaluation:null}),t.testKey&&(p.labResult.testKey=t.testKey),t.valueNum!=null&&(p.labResult.valueNum=t.valueNum),t.unitSym&&(p.labResult.unit=t.unitSym),Object.prototype.hasOwnProperty.call(t,"assessment")&&a.VildaLabSnapshot&&typeof a.VildaLabSnapshot.reconcile==="function"&&(RdOwn=t.datedField&&t.datedField(w,"assessment"),RdOwn&&(p.labResult.assessment=RdOwn),p.labResult=a.VildaLabSnapshot.reconcile(p.labResult,p.labResult,RdOwn?w:t.sampleDateISO,w)),Object.prototype.hasOwnProperty.call(t,"hormoneReference")&&(p.labResult.hormoneReference=HrReferenceLab(t,w).hormoneReference),Object.prototype.hasOwnProperty.call(t,"range")&&a.VildaLabRangeSnapshot&&(p.labResult.range=a.VildaLabRangeSnapshot.normalize(t.datedField&&t.datedField(w,"range")||t.range)),n&&(p.linkedAgeMonths=n);var Pb=typeof PpBlocked=="function"?await PpBlocked(r,p):null;if(stale())return;if(Pb){h(Pb);return}
  if (visitBinding) await visitBinding.save(r,p,t.isCurrent);
  else await r.savePatientNote(p);
  // Zapis, który już się zakończył u A, nie może zamknąć okna B.
  if (stale()) return;
  g();
  if(OwChoice&&a.VildaLabPendingResult&&typeof a.VildaLabPendingResult.commit=="function")try{await a.VildaLabPendingResult.commit(OwChoice,r)}catch{}
  if (t.isMeasurementCurrent && !t.isMeasurementCurrent()) return;
  try{var k=u("labToast");k&&(k.textContent="\u2713 Przypi\u0119to do karty: "+t.test+(n?" (wizyta "+z(n)+")":""),k.classList.add("is-visible"),setTimeout(function(){k.classList.remove("is-visible")},2400))}catch{}}catch(b){if(stale())return;h(b&&b.forUser?b.message:"Nie uda\u0142o si\u0119 zapisa\u0107: "+(b&&b.message?b.message:b))}finally{
    A.inFlight--;
    i&&(i.disabled=!1,i.textContent="Zapisz do karty")}}function I(){["labSubstance","labValue","labUnit","labUnitTarget"].forEach(function(e){var n=u(e);n&&(n.addEventListener("input",c),n.addEventListener("change",c))});var t=u("labResultBig");t&&typeof a.MutationObserver=="function"&&new a.MutationObserver(c).observe(t,{childList:!0,characterData:!0,subtree:!0}),l.addEventListener("vilda:session-changed",c),l.addEventListener("vilda:auth-loaded",c),l.addEventListener("vilda:patient-loaded",c),c(),setTimeout(c,1200)}
/* Przypięty wynik (P-PRZYPIETY-WYNIK, LAB-HISTORIA 6.38; decyzje właściciela 2026-11-17, makieta
 * https://claude.ai/artifact/2kAR79mQMnTuxbQ24u8x2e). Podpis wiersza od LAB-HISTORIA 6.39 (makieta właściciela
 * „wariant A”): „Już w karcie · data badania DD.MM.RR” albo „Jeszcze nie w karcie”.
 *
 * Jedna reguła „ten wynik jest już w karcie” dla przycisku „Przypnij do wizyty”, okna przypięcia i paska
 * „Poprzednie wyniki pacjenta” (lab_history_strip.js czyta ją przez VildaLabPinResult.pinned() i zdarzenie
 * vilda:lab-pin-state-changed). Wynik formularza jest przypięty, gdy karta tego pacjenta ma notatkę z tym
 * samym badaniem (testKey), jednostką i liczbą oraz:
 *   (a) to jest notatka zapisana z tej strony ostatnim przypięciem (dowolna data badania; wynik z operatorem,
 *       np. „<0,1”, porównany tekstem), albo
 *   (b) jej data badania to data, którą zaproponuje okno przypięcia — w pojedynczym formularzu zawsze
 *       dzisiejsza (ocena pokwitania ma tu contextBasis „current-patient”, więc bez sampleDateISO);
 *       tak stan wraca po odświeżeniu strony i w drugiej karcie przeglądarki.
 * Sama zmiana kontekstu (faza cyklu, stadium, wiek) nie zmienia stanu: to ten sam pomiar (decyzja 1).
 * Okno przypięcia nie zapisze drugi raz tego samego wyniku z tą samą datą badania (decyzja 2); z inną datą
 * zapisuje go jako osobne badanie. Wyniki bez liczby nie są blokowane.
 * Stan liczony jest z formularza i notatek karty, bez dostawców oceny, zakresu i odniesienia: one przerysowują
 * wynik (#labResultBig), więc nie wolno ich wołać przy odświeżaniu. Sejf czytany jest dopiero, gdy formularz
 * ma wynik do przypięcia. Pakiety badań zapisują wyniki własną drogą i nie są tu blokowane. */
var PP_PIN_TEXT = "\u{1F4CC} Przypnij do wizyty",
  PP_PIN_SUB = "Jeszcze nie w karcie",
  PP_SAVE_TEXT = "Zapisz do karty",
  PP_SAVING_TEXT = "Zapisuję…",
  PP_EVENT = "vilda:lab-pin-state-changed",
  PP_PING_KEY = "vilda-note-changed-ping-v1",
  PP_BLOCK_TEXT = "Ten sam wynik z tą datą badania jest już w karcie. Zmień datę badania albo anuluj.",
  PP_DATE_TEXT = "Podaj datę badania.";
var PpState = { timer: 0, gen: 0, readGen: 0, ownerGen: 0, pid: null, vault: null, notes: null, notesGen: -1, watched: [], last: null, expect: null, current: null, key: "", dialog: null };
function PpFinite(n) { return typeof n === "number" && isFinite(n); }
function PpNormUnit(unit) { return String(unit == null ? "" : unit).trim().replace(/\s+/g, " ").replace(/µ/g, "μ"); }
function PpDate(note) {
  var d = note && note.clinicalDateISO;
  return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
}
function PpShort(iso) { return iso ? iso.slice(8, 10) + "." + iso.slice(5, 7) + "." + iso.slice(2, 4) : ""; }
function PpLab(note) { return note && note.labResult && typeof note.labResult === "object" ? note.labResult : null; }
/* Liczby, które zapis może nadać temu tekstowi: LabUnitConverter.parseNumber (zakres, AMH, TT, pasek historii)
 * i parseFloat z L() (pozostałe badania). Różnią się tylko dla zapisu z odstępami, np. „1 000”. */
function PpParse(raw) {
  var out = [], text = String(raw == null ? "" : raw).trim(), conv = a.LabUnitConverter;
  try {
    if (conv && typeof conv.parseNumber === "function") {
      var n = conv.parseNumber(text);
      if (PpFinite(n) && n >= 0) out.push(n);
    }
  } catch (_) { /* tylko parseFloat */ }
  var f = parseFloat(text.replace(",", "."));
  if (PpFinite(f) && f >= 0 && out.indexOf(f) < 0) out.push(f);
  return out;
}
/* Liczby dla tekstu wyniku tego badania. Pierwsza to liczba, jaką widzi przelicznik (parseNumber: zakres, AMH,
 * pasek); dla testosteronu całkowitego liczba oceny (Lh2CaptureAssessment: sourceValue dokładnego pomiaru, także
 * z „=”, np. „=0,38”). Dalsze (parseFloat, np. 1 z „1 200”) liczą się tylko dla notatki zapisanej z tego tekstu. */
function PpNums(raw, testKey, unitSym) {
  var nums = PpParse(raw), tt = a.VildaLabTestosterone, text = String(raw == null ? "" : raw).trim();
  if (testKey === "testosterone_total" && tt && typeof tt.parseMeasurement === "function") {
    try {
      var m = tt.parseMeasurement(text, unitSym);
      if (m && m.status === "valid" && m.isExact === true && PpFinite(m.sourceValue) && m.sourceValue >= 0
        && (m.sourceUnit == null || m.sourceUnit === unitSym)) {
        var at = nums.indexOf(m.sourceValue);
        if (at !== 0) { if (at > 0) nums.splice(at, 1); nums.unshift(m.sourceValue); }
      }
    } catch (_) { /* tylko PpParse */ }
  }
  return nums;
}
function PpSame(note, key) {
  var lab = PpLab(note);
  if (!lab || String(lab.testKey || "") !== key.testKey || PpNormUnit(lab.unit) !== key.unit || !PpFinite(lab.valueNum)) return false;
  var at = key.nums.indexOf(lab.valueNum);
  return at === 0 || (at > 0 && PpRawIs(lab, key.raw));
}
/* Notatka niesie wynik formularza: ta sama liczba (PpSame) albo — dla wyniku bez liczby — ten sam tekst. */
function PpHolds(note, form) {
  var lab = PpLab(note);
  if (!lab || String(lab.testKey || "") !== form.testKey || PpNormUnit(lab.unit) !== form.unit) return false;
  return PpFinite(lab.valueNum) ? PpSame(note, form) : !form.nums.length && PpRawIs(lab, form.raw);
}
/* Wynik bez liczby (np. „<0,1”) zapisany przypięciem: labResult.value to tekst formularza, sam albo z jednostką i przeliczeniem. */
function PpRawIs(lab, raw) {
  var value = String(lab && lab.value != null ? lab.value : "").trim(), text = String(raw == null ? "" : raw).trim();
  return !!text && (value === text || value.indexOf(text + " ") === 0);
}
function PpOwner(note, pid) { return !!note && (note.patientId == null || String(note.patientId) === pid); }
function PpStamp(note) { return String(note && (note.updatedAtISO || note.createdAtISO) || ""); }
/**
 * Stan „przypięty” dla wyniku formularza (czysta funkcja; testy: VildaLabPinResult._internal.resolve).
 * @param {Array} notes notatki pacjenta (listPatientNotesForPatient)
 * @param {{pid, testKey, unit, raw, nums}} form wynik formularza (unit po PpNormUnit)
 * @param {{pid, noteId, testKey, unit, valueNum, raw}|null} last ostatnie przypięcie z tej strony
 * @param {string} proposedISO data, którą zaproponuje okno przypięcia
 * @returns {{noteId, dateISO, source: 'session'|'card'}|null}
 */
function PpResolve(notes, form, last, proposedISO) {
  if (!form || !form.testKey || !Array.isArray(notes)) return null;
  if (last && last.pid === form.pid && last.testKey === form.testKey && last.unit === form.unit
    && (PpFinite(last.valueNum) ? form.nums[0] === last.valueNum || last.raw === form.raw && form.nums.indexOf(last.valueNum) >= 0
      : last.raw === form.raw)) {
    for (var i = 0; i < notes.length; i++) {
      var own = notes[i], lab = PpLab(own);
      // Notatka nadal jest w karcie i nadal niesie ten wynik (edycja w karcie albo usunięcie zdejmuje stan).
      if (own && own.id === last.noteId && lab && PpOwner(own, form.pid) && String(lab.testKey || "") === last.testKey
        && PpNormUnit(lab.unit) === last.unit && (PpFinite(last.valueNum) ? lab.valueNum === last.valueNum : !PpFinite(lab.valueNum) && PpRawIs(lab, last.raw)))
        return { noteId: own.id, dateISO: PpDate(own), source: "session" };
    }
  }
  var best = null;
  for (var k = 0; k < notes.length; k++) {
    var note = notes[k];
    if (!note || !note.id || !PpOwner(note, form.pid) || PpDate(note) !== proposedISO || !PpSame(note, form)) continue;
    if (!best || PpStamp(note) > PpStamp(best)) best = note;
  }
  return best ? { noteId: best.id, dateISO: PpDate(best), source: "card" } : null;
}
/**
 * Notatki z tym samym wynikiem, jaki zapisze okno (liczba po przechwyceniu oceny i zakresu); z dateISO —
 * tylko z tą datą badania. Wynik bez liczby nie ma duplikatów (wyniki z operatorem zapisują się zawsze).
 */
function PpDuplicates(notes, key, dateISO) {
  var out = [];
  if (!Array.isArray(notes) || !key || !key.testKey || !PpFinite(key.valueNum)) return out;
  // Liczba zapisu inna niż liczba przelicznika (parseFloat z „1 200”) — duplikat tylko notatki z tego samego tekstu.
  var exact = key.raw == null || PpNums(key.raw, key.testKey, key.unitSym)[0] === key.valueNum;
  var match = { testKey: key.testKey, unit: key.unit, raw: key.raw, nums: exact ? [key.valueNum] : [NaN, key.valueNum] };
  for (var i = 0; i < notes.length; i++) {
    var note = notes[i];
    if (note && PpOwner(note, key.pid) && PpSame(note, match) && (dateISO == null || PpDate(note) === dateISO)) out.push(note);
  }
  return out;
}
function PpForm() {
  var t = L(), pid = E();
  if (!t || !pid || !t.testKey) return null;
  return { pid: String(pid), testKey: t.testKey, unit: PpNormUnit(t.unitSym), raw: t.raw, nums: PpNums(t.raw, t.testKey, t.unitSym), test: t.test, unitSym: t.unitSym };
}
function PpName(test) { var name = String(test || "").split("(")[0].trim(); return name || String(test || ""); }
function PpSchedule() { clearTimeout(PpState.timer); PpState.timer = setTimeout(PpRefresh, 150); }
function PpStale() { PpState.gen++; PpSchedule(); }
function PpForget() {
  g();
  if (f) f.classList.remove("is-on");
  if (x) x.textContent = "";
  PpState.dialog = null;
  PpState.ownerGen++;
  PpState.readGen++;
  PpState.pid = null; PpState.vault = null; PpState.notes = null; PpState.notesGen = -1;
  PpState.last = null; PpState.expect = null;
  PpApply(null, null);
}
function PpWatch(vault) {
  if (PpState.watched.indexOf(vault) >= 0) return;
  PpState.watched.push(vault);
  // Sejf nie ma wypisania z nasłuchu: jeden nasłuch na instancję sejfu, zdarzenia innych instancji pomijane.
  if (typeof vault.onPatientNoteChanged === "function") vault.onPatientNoteChanged(function (detail) {
    if (a.VildaVault !== vault) return;
    PpState.gen++;
    var ex = PpState.expect;
    // Pierwszy zapis po przypięciu z okna to ta notatka: sejf ogłasza go, zanim savePatientNote się rozstrzygnie.
    if (ex && detail && detail.action === "save" && detail.id && (detail.patientId == null || String(detail.patientId) === ex.pid)) {
      PpState.expect = null;
      PpClaim(vault, String(detail.id), ex);
    }
    PpSchedule();
  });
  if (typeof vault.onLock === "function") vault.onLock(function () { if (a.VildaVault === vault) PpForget(); });
}
function PpClaim(vault, id, ex) {
  var gen = PpState.ownerGen;
  Promise.resolve().then(function () {
    return typeof vault.getPatientNote === "function" ? vault.getPatientNote(id) : null;
  }).then(function (note) {
    if (gen !== PpState.ownerGen || vault !== a.VildaVault || E() !== ex.pid) return;
    var lab = PpLab(note);
    if (!lab || String(note.patientId) !== ex.pid || String(lab.testKey || "") !== ex.testKey || PpNormUnit(lab.unit) !== ex.unit) return;
    if (PpFinite(ex.valueNum) ? lab.valueNum !== ex.valueNum : PpFinite(lab.valueNum)) return;
    PpState.last = { pid: ex.pid, noteId: id, testKey: ex.testKey, unit: ex.unit, valueNum: ex.valueNum, raw: ex.raw };
    PpStale();
  }).catch(function () { /* bez oznaczenia */ });
}
function PpRefresh() {
  PpState.timer = 0;
  var form = PpForm(), vault = a.VildaVault;
  if (!form) { PpApply(null, null); return; }
  if (!vault || typeof vault.isUnlocked !== "function" || typeof vault.listPatientNotesForPatient !== "function" || !vault.isUnlocked()) {
    PpApply(null, form);
    return;
  }
  if (PpState.pid !== form.pid || PpState.vault !== vault) {
    PpState.readGen++;
    PpState.pid = form.pid; PpState.vault = vault; PpState.notes = null; PpState.notesGen = -1;
  }
  PpWatch(vault);
  // Do czasu świeżego odczytu stan z poprzedniego odczytu tego samego pacjenta (bez migotania przycisku).
  PpApply(PpState.notes ? PpResolve(PpState.notes, form, PpState.last, D()) : null, form);
  if (PpState.notes && PpState.notesGen === PpState.gen) return;
  var gen = ++PpState.readGen, noteGen = PpState.gen, pid = form.pid;
  Promise.resolve().then(function () { return vault.listPatientNotesForPatient(pid); }).then(function (notes) {
    if (gen !== PpState.readGen || PpState.pid !== pid || PpState.vault !== vault) return;
    PpState.notes = Array.isArray(notes) ? notes : [];
    PpState.notesGen = noteGen;
    var now = PpForm();
    PpApply(now && now.pid === pid ? PpResolve(PpState.notes, now, PpState.last, D()) : null, now);
  }).catch(function () { if (gen === PpState.readGen) PpApply(null, form); });
}
function PpApply(found, form) {
  var changed = visitChanged(a.VildaLabConverterRuntime?.captureMeasurement?.(E()));
  var notice = u("labVisitNotice");
  if (notice) {
    notice.hidden = !changed;
    if (changed && notice.textContent !== SINGLE_VISIT_CHANGED) notice.textContent = SINGLE_VISIT_CHANGED;
  }
  if (PpState.dialog) PpDialogSync();
  var current = found && form ? {
    patientId: form.pid, testKey: form.testKey, unit: form.unitSym, raw: form.raw,
    noteId: found.noteId, dateISO: found.dateISO || null, source: found.source
  } : null;
  PpState.current = current;
  if (current) N();
  var btn = u("labPinResultBtn"), sub = u("labPinSub");
  if (btn) {
    btn.disabled = changed;
    btn.classList.toggle("is-pinned", !!current);
    var label = current ? "✓ Przypięto" : PP_PIN_TEXT;
    if (btn.textContent !== label) btn.textContent = label;
    if (current) btn.setAttribute("title", "Ten wynik jest już w karcie. Kliknij, aby przypiąć go ponownie jako osobne badanie z inną datą.");
    else btn.removeAttribute("title");
  }
  if (sub) {
    // LAB-HISTORIA 6.39: krótko, bez nazwy badania i wartości (są w formularzu nad wierszem).
    var line = current ? "Już w karcie" + (current.dateISO ? " · data badania " + PpShort(current.dateISO) : "") : PP_PIN_SUB;
    if (changed) line = "Wstrzymano przypięcie. Sprawdź dane wizyty.";
    if (sub.textContent !== line) sub.textContent = line;
  }
  var key = current ? [current.patientId, current.testKey, current.unit, current.raw, current.noteId, current.dateISO].join("|") : "";
  if (key === PpState.key) return;
  PpState.key = key;
  try {
    if (typeof a.CustomEvent === "function") l.dispatchEvent(new a.CustomEvent(PP_EVENT, { detail: current ? Object.assign({}, current) : null }));
  } catch (_) { /* pasek odświeży się przy następnej zmianie */ }
}
function PpCreated(note) {
  var at = note && note.createdAtISO ? new Date(note.createdAtISO) : null;
  if (!at || isNaN(at.getTime())) return "";
  var two = function (n) { return String(n).padStart(2, "0"); };
  var day = at.getFullYear() + "-" + two(at.getMonth() + 1) + "-" + two(at.getDate());
  return day === D() ? " · przypięty dziś o " + two(at.getHours()) + ":" + two(at.getMinutes())
    : " · przypięty " + PpShort(day);
}
/* Okno przypięcia (wywołanie w V, po liście oczekujących): ostrzeżenie „Ten wynik jest już w karcie”, gdy
 * przycisk był w stanie przypiętym albo karta ma ten wynik z wybraną datą; zapis zablokowany przy tej samej
 * dacie badania, po zmianie daty „Zapisz jako osobne badanie”. Bez nowych pól (dwa pola okna zostają). */
function PpDialog(t, pid, box) {
  var date = u("labPinDate"), save = u("labPinSave");
  if (!t || !date || !save || !box || !date.parentNode) return;
  var key = { pid: String(pid), testKey: String(t.testKey || ""), unit: PpNormUnit(t.unitSym), valueNum: t.valueNum, raw: t.raw, unitSym: t.unitSym };
  // Stan przycisku liczony 150 ms po zmianie formularza: dotyczy tego okna tylko przy tej samej wartości i jednostce.
  var cur = PpState.current, pinned = cur && cur.patientId === key.pid && cur.testKey === key.testKey
    && String(cur.raw) === String(t.raw) && PpNormUnit(cur.unit) === key.unit ? cur : null;
  var warn = l.createElement("div"), title = l.createElement("strong"), text = l.createElement("span"), err = l.createElement("p");
  warn.id = "labPinDuplicate";
  warn.className = "lab-pin-duplicate";
  warn.setAttribute("role", "status");
  warn.hidden = true;
  title.className = "lab-pin-duplicate-title";
  title.textContent = "Ten wynik jest już w karcie";
  text.className = "lab-pin-duplicate-text";
  warn.appendChild(title);
  warn.appendChild(text);
  var summary = box.children && box.children[1];
  box.insertBefore(warn, summary && summary.nextSibling ? summary.nextSibling : date.parentNode);
  err.id = "labPinDuplicateDate";
  err.className = "lab-pin-duplicate-date";
  err.hidden = true;
  date.parentNode.appendChild(err);
  var st = { key: key, t: t, pinned: pinned, notes: null, warn: warn, text: text, err: err, date: date, save: save };
  PpState.dialog = st;
  PpState.expect = null;
  date.addEventListener("input", PpDialogSync);
  date.addEventListener("change", PpDialogSync);
  // Zapis (A) w finally przywraca przycisk; obserwator przywraca blokadę i podpis tego okna.
  if (typeof a.MutationObserver === "function") new a.MutationObserver(PpDialogSync).observe(save, { attributes: true, attributeFilter: ["disabled"], childList: true, characterData: true, subtree: true });
  var vault = a.VildaVault;
  if (key.testKey && vault && typeof vault.isUnlocked === "function" && typeof vault.listPatientNotesForPatient === "function" && vault.isUnlocked()) {
    Promise.resolve().then(function () { return vault.listPatientNotesForPatient(key.pid); }).then(function (notes) {
      if (PpState.dialog !== st) return;
      st.notes = Array.isArray(notes) ? notes : [];
      PpDialogSync();
    }).catch(function () { /* bez ostrzeżenia; zapis sprawdzi kartę ponownie */ });
  }
  PpDialogSync();
}
function PpDialogSync() {
  var st = PpState.dialog;
  if (!st) return;
  if (u("labPinSave") !== st.save) { PpState.dialog = null; return; }
  if (st.save.textContent === PP_SAVING_TEXT) return;
  // Pusta lub niepełna data: nie wiadomo, z którym dniem porównać; zapis poprosi o datę.
  var dateISO = /^\d{4}-\d{2}-\d{2}$/.test(st.date.value) ? st.date.value : null;
  var same = st.notes && dateISO ? PpDuplicates(st.notes, st.key, dateISO) : [], pinNote = null;
  if (st.pinned && st.notes) {
    var form = { testKey: st.key.testKey, unit: st.key.unit, raw: st.t.raw, nums: PpNums(st.t.raw, st.key.testKey, st.t.unitSym) };
    for (var i = 0; i < st.notes.length; i++) {
      var n = st.notes[i];
      if (n && n.id === st.pinned.noteId && PpOwner(n, st.key.pid) && PpHolds(n, form)) pinNote = n;
    }
    // Świeży odczyt karty: przypięta notatka zniknęła albo niesie inny wynik — ostrzeżenie już nie z przycisku.
    if (!pinNote) st.pinned = null;
  }
  // Przy blokadzie okno nazywa notatkę, która blokuje (tę z wybraną datą badania).
  var ref = same.length ? (pinNote && same.indexOf(pinNote) >= 0 ? pinNote : same[0]) : pinNote;
  var show = !!(st.pinned || same.length), blocked = same.length > 0;
  var refDate = ref ? PpDate(ref) : st.pinned ? st.pinned.dateISO : null;
  st.warn.hidden = !show;
  st.text.textContent = show ? PpName(st.t.test) + " " + st.t.raw + " " + st.t.unitSym
    + (refDate ? " · badanie " + PpShort(refDate) : "") + (ref ? PpCreated(ref) : "")
    + ". Zapisz drugi raz tylko wtedy, gdy to osobne badanie z inną datą." : "";
  st.err.hidden = !blocked;
  st.err.textContent = blocked ? PP_BLOCK_TEXT : "";
  st.date.classList.toggle("is-duplicate", blocked);
  if (blocked) { st.date.setAttribute("aria-invalid", "true"); st.date.setAttribute("aria-describedby", st.err.id); }
  else { st.date.removeAttribute("aria-invalid"); st.date.removeAttribute("aria-describedby"); }
  // Komunikat zapisu przy wyścigu z odczytem karty (PpBlocked) zastępuje komunikat pod datą badania.
  var msg = u("labPinErr");
  if (msg && (msg.textContent === PP_BLOCK_TEXT || dateISO && msg.textContent === PP_DATE_TEXT)) msg.textContent = "";
  var label = show ? "Zapisz jako osobne badanie" : PP_SAVE_TEXT;
  if (st.save.textContent !== label) st.save.textContent = label;
  if (visitChanged(st.t.isMeasurementCurrent)) {
    h(SINGLE_VISIT_CHANGED);
    blocked = true;
  } else if (msg?.textContent === SINGLE_VISIT_CHANGED) msg.textContent = "";
  if (st.save.disabled !== blocked) st.save.disabled = blocked;
}
/* Wywołanie w zapisie A, tuż przed savePatientNote: świeży odczyt karty. Ten sam wynik z tą samą datą
 * badania — bez zapisu (zwraca komunikat). Inaczej zapamiętuje oczekiwany zapis, żeby jego notatka stała się
 * „ostatnim przypięciem” tej strony. Błąd odczytu nie blokuje zapisu. */
async function PpBlocked(r, p) {
  var lab = p && p.labResult;
  PpState.expect = null;
  if (!lab || !p.patientId) return null;
  var dlg = PpState.dialog;
  var key = { pid: String(p.patientId), testKey: String(lab.testKey || ""), unit: PpNormUnit(lab.unit), valueNum: lab.valueNum,
    raw: dlg && dlg.t ? dlg.t.raw : null, unitSym: lab.unit };
  if (key.testKey && PpFinite(key.valueNum) && r && typeof r.listPatientNotesForPatient === "function") {
    var notes = await Promise.resolve().then(function () { return r.listPatientNotesForPatient(key.pid); }).catch(function () { return null; });
    if (dlg !== PpState.dialog) return null;
    if (PpDuplicates(notes, key, PpDate(p)).length) {
      if (PpState.dialog) {
        PpState.dialog.notes = notes;
        setTimeout(PpDialogSync, 0);
      }
      return PP_BLOCK_TEXT;
    }
  }
  PpState.expect = { pid: key.pid, testKey: key.testKey, unit: key.unit, valueNum: PpFinite(key.valueNum) ? key.valueNum : null, raw: key.raw };
  return null;
}
function PpStart() {
  l.addEventListener('vilda:lab-visit-changed', PpSchedule);
  // Powłoka pozostawia okno przypięcia w ramce także podczas korekty na Starcie.
  var pane = homeVisitByPin && a.frameElement;
  if (pane && typeof a.MutationObserver === 'function') {
    var visibility = new a.MutationObserver(function () { if (!pane.hidden) PpRefresh(); });
    visibility.observe(pane, {attributes:true, attributeFilter:['hidden']});
    a.addEventListener('pagehide', function (event) { if (!event.persisted) visibility.disconnect(); });
  }
  ["labSubstance", "labValue", "labUnit", "labUnitTarget"].forEach(function (id) {
    var field = u(id);
    if (field) { field.addEventListener("input", PpSchedule); field.addEventListener("change", PpSchedule); }
  });
  var big = u("labResultBig");
  if (big && typeof a.MutationObserver === "function") new a.MutationObserver(PpSchedule).observe(big, { childList: true, characterData: true, subtree: true });
  ["vilda:session-changed", "vilda:auth-loaded", "vilda:patient-loaded", "vilda:lab-substance-changed"].forEach(function (type) {
    l.addEventListener(type, PpSchedule);
  });
  // Zapis albo usunięcie w innej ramce lub karcie: sejf rozsyła sam sygnał (bez id), więc karta czytana od nowa.
  if (typeof a.addEventListener === "function") {
    a.addEventListener("vilda:user-state-cleared", PpForget);
    a.addEventListener("focus", PpStale);
    a.addEventListener("storage", function (event) { if (event && event.key === PP_PING_KEY) PpStale(); });
  }
  l.addEventListener("visibilitychange", function () { if (l.visibilityState === "visible") PpStale(); });
  try {
    if (typeof a.BroadcastChannel === "function") new a.BroadcastChannel("vilda-notes").addEventListener("message", PpStale);
  } catch (_) { /* bez kanału: zostaje focus i storage */ }
  PpSchedule();
  setTimeout(PpSchedule, 1200);
  PpState.clearReady = true;
}
// Stan przycisku „Przypięto” ma opóźnienie. Sprawdzamy bieżący wpis i ostatni
// potwierdzony odczyt karty tego pacjenta, bez wywoływania sejfu ani zmiany pól.
a.VildaLabPinResult.isSaving = function () { return !!A.inFlight; };
a.VildaLabPinResult.readClearState = function (signOut) {
  if (!PpState.clearReady || A.inFlight || signOut !== true && u("labPinOverlay")) return "busy";
  var field = u("labValue");
  if (!field || typeof a.VildaLabConverterRuntime?.captureMeasurement !== "function") return "busy";
  if (!field.value.trim()) return "ready";
  var form = PpForm(), vault = a.VildaVault;
  if (!form || !vault?.isUnlocked?.() || PpState.vault !== vault || PpState.pid !== form.pid ||
      PpState.notesGen !== PpState.gen || !Array.isArray(PpState.notes)) return "pending";
  return PpResolve(PpState.notes, form, PpState.last, D()) ? "ready" : "pending";
};
a.VildaLabPinResult.clearMeasurement = PpForget;
a.VildaLabPinResult.pinned = function () { return PpState.current ? Object.assign({}, PpState.current) : null; };
a.VildaLabPinResult._internal = Object.freeze({ resolve: PpResolve, duplicates: PpDuplicates, parse: PpParse, nums: PpNums, normalizeUnit: PpNormUnit });
if (l.readyState === "loading") l.addEventListener("DOMContentLoaded", PpStart);
else PpStart();
l.readyState==="loading"?l.addEventListener("DOMContentLoaded",I):I()})(window);

/* Oczekujący wynik w Jednostkach lab. (P-OCZEKUJACE-WYNIKI, decyzje właściciela 2026-11-15).
 *
 * Osobny moduł (własne IIFE) w pliku okna przypięcia: nowy plik oznaczałby dodatkowe żądanie przy instalacji
 * aplikacji (budżet żądań service workera), a moduł i tak służy przypięciu wyniku. Ten sam wzorzec co
 * VildaResultDetailsDialog w vilda_lab_result_chart.js.
 *
 * „Oczekujący wynik” to wpis kategorii „Badanie” założony w Terminarzu (termin albo „Czekam na wynik”),
 * bez wartości i niewykonany. Zakładka „Badania” otwiera Jednostki lab. z takim wpisem
 * (?oczekujacy=<id notatki>). Wynik liczbowy zapisuje się wtedy jak każdy przypięty wynik — z oceną —
 * a wpis zostaje oznaczony jako wykonany: vault.completePatientNote, ta sama funkcja, którą zakładka
 * „Badania” zamykała wpis po ręcznym „Wpisz wynik” (decyzja 6.11). „Cofnij zamknięcie” działa tylko,
 * dopóki wpis jest w stanie z tego zamknięcia.
 *
 * Moduł trzyma jeden podpięty wpis, rysuje pasek pod tytułem karty (#labPendingStrip) i daje oknu
 * przypięcia (pierwszy moduł tego pliku) oraz pakietowi badań (vilda_lab_packages.js) znacznik „Zamknij
 * oczekujący wynik”. Niczego nie ocenia i nie zmienia zapisywanego wyniku. Nazwy wpisanej odręcznie nie
 * dopasowuje do badania: o tym, czy wpis czeka i czy ma badanie z listy przelicznika, rozstrzyga
 * VildaLabHistory.pendingItem (te same warunki co zakładka „Badania”).
 *
 * window.VildaLabPendingResult:
 *   targetNoteId(location)            id wpisu z adresu (?oczekujacy= albo #oczekujacy=) albo null
 *   defaultChoice(pending, testKeys)  domyślny stan znacznika: { checked, mismatch }
 *   start()                           wiąże pasek i zdarzenia strony (samo, po załadowaniu skryptu)
 *   current()                         podpięty wpis albo null
 *   attach(noteId) → Promise          podpina wpis po sprawdzeniu w sejfie; detach() odpina
 *   choice(host, before, options)     rysuje znacznik podpiętego wpisu: { pending, element, checked(), update(keys) };
 *                                     bez podpiętego wpisu (etap 2) — wybór z listy oczekujących wyników pacjenta:
 *                                     { list: true, patientId, element, checked(), selected(), update(keys) }; albo null
 *   listDefault(items, testKeys)      wpis, który lista zaznacza sama (dokładnie jeden z badaniem z zapisywanych), albo null
 *   listVisible(items, selected)      wpisy widoczne od razu: trzy z najbliższym terminem, zaznaczony zawsze wśród nich
 *   commit(choice, vault) → Promise   po zapisie wyniku: zaznaczony znacznik albo wybrany wpis listy zamyka wpis; nigdy nie odrzuca
 * Zmianę stanu ogłasza zdarzenie dokumentu „vilda:lab-pending-result-changed”.
 *
 * Etap 2 (decyzja właściciela 2026-11-15, makieta https://claude.ai/artifact/DSmqMe6YuCyj2VuJoBHraQ): wynik wpisany
 * bez wejścia z „Badań” też może zamknąć oczekujący wynik. Okno przypięcia i pakiet pokazują wtedy oczekujące wyniki
 * pacjenta; domyślnie nic się nie zamyka. Jeden wpis to znacznik (odznaczony), kilka — lista z „Nie zamykaj żadnego”.
 * Aplikacja zaznacza wpis sama tylko wtedy, gdy dokładnie jeden ma badanie z listy przelicznika równe zapisywanemu.
 *
 * Opis: docs/clinical/ALGORITHMS.md, „P-OCZEKUJACE-WYNIKI”; docs/LAB_HISTORIA_WYNIKOW_PLAN.md, decyzja 6.35.
 */
(function (root) {
  'use strict';

  var PARAM = 'oczekujacy';
  var EVENT = 'vilda:lab-pending-result-changed';
  var LIST_VISIBLE = 3;
  var TEXT = {
    attached: 'Przed zapisem sprawdź, czy zaznaczyć zamknięcie tego wpisu. Bez zaznaczenia nadal będzie widoczny w Przypomnieniach.',
    detach: 'Odłącz',
    choice: 'Zamknij oczekujący wynik: ',
    choiceOn: 'Wynik zapisze się w Badaniach jak każdy przypięty wynik, a oczekujący wynik zostanie oznaczony jako wykonany: zniknie z oczekujących i przestanie wracać w Przypomnieniach. Odznacz, żeby dalej czekał.',
    choiceOff: 'Wpis pozostanie otwarty i dalej będzie widoczny w Przypomnieniach.',
    choiceUnconfirmed: 'Zaznacz tylko wtedy, gdy zapisujesz wynik tego badania. Inaczej wpis pozostanie w Przypomnieniach.',
    none: 'Nie zamykaj żadnego',
    listDefault: 'Domyślnie nic się nie zamyka: nazwy wpisów są wpisane odręcznie, więc aplikacja nie zgaduje, którego badania dotyczą.',
    more: 'Pokaż pozostałe',
    readFailed: 'Nie udało się odczytać oczekującego wyniku. Otwórz wpis ponownie w Badaniach.',
    unavailable: 'Ten oczekujący wynik jest już zamknięty albo nie należy do wczytanego pacjenta.',
    undo: 'Cofnij zamknięcie',
    open: 'Otwórz Badania →',
    dismiss: 'Ukryj komunikat'
  };

  function text(value) { return typeof value === 'string' ? value.trim() : ''; }

  // Id wpisu z adresu. Sam odczyt: czy wpis istnieje, czeka i należy do pacjenta, sprawdza attach() w sejfie.
  function targetNoteId(target) {
    try {
      var search = new URLSearchParams(target && target.search || '');
      var hash = new URLSearchParams(String(target && target.hash || '').replace(/^#/, ''));
      var id = text(search.get(PARAM) || hash.get(PARAM) || '');
      return id && id.length <= 200 && !/\s/.test(id) ? id : null;
    } catch (_) { return null; }
  }

  // Powiązanie ze zleceniem nie potwierdza rodzaju badania. Pusty pakiet i nazwa bez
  // rozpoznanego kodu nie dają podstaw do zaznaczenia zamknięcia ani do ostrzegania o niezgodności.
  function defaultChoice(pending, testKeys) {
    var expected = pending && pending.seriesKey;
    var keys = (Array.isArray(testKeys) ? testKeys : []).filter(Boolean);
    var matches = !!expected && keys.indexOf(expected) !== -1;
    return { checked: matches, mismatch: !!expected && keys.length > 0 && !matches };
  }

  // Przed zapisem pomiaru zapamiętaj decyzję. Odczyt listy albo kliknięcie podczas
  // zapisu nie mogą już wybrać nowego badania. Odznaczenie nadal anuluje zamknięcie.
  function captureChoice(chosen) {
    if (!chosen || !chosen.checked()) return null;
    if (!chosen.list) return chosen;
    var selected = chosen.selected();
    return { list: true, selected: function () {
      return chosen.selected() === selected ? selected : null;
    } };
  }

  // Etap 2: wpis, który lista zaznacza sama. Tylko wtedy, gdy dokładnie jeden oczekujący wynik ma badanie z listy
  // przelicznika (seriesKey) i jest ono wśród zapisywanych wyników. Nazwy wpisanej odręcznie aplikacja nie
  // dopasowuje, a przy dwóch pasujących wpisach nie rozstrzyga, który zamknąć.
  function listDefault(items, testKeys) {
    var keys = (Array.isArray(testKeys) ? testKeys : []).filter(Boolean);
    var matches = (Array.isArray(items) ? items : []).filter(function (item) {
      return !!item && !!item.seriesKey && keys.indexOf(item.seriesKey) !== -1;
    });
    return matches.length === 1 ? matches[0] : null;
  }
  // Etap 2: wpisy widoczne od razu. Lista przychodzi od najbliższego terminu; ponad trzy wpisy chowają się za
  // „Pokaż pozostałe”, ale wpis zaznaczony jest widoczny zawsze (zajmuje wtedy trzecie miejsce).
  function listVisible(items, selected) {
    var list = Array.isArray(items) ? items : [];
    if (list.length <= LIST_VISIBLE) return list.slice();
    var visible = list.slice(0, LIST_VISIBLE);
    if (selected && list.indexOf(selected) !== -1 && visible.indexOf(selected) === -1) visible[LIST_VISIBLE - 1] = selected;
    return list.filter(function (item) { return visible.indexOf(item) !== -1; });
  }

  function create(win) {
    var doc = win.document;
    var state = { pending: null, notice: null, request: 0, target: null };
    var observedVault = null;
    // Etap 2: numer stanu listy oczekujących wyników. Rośnie, gdy lista mogła się zmienić (zapis notatki w sejfie,
    // zmiana pacjenta, zamknięcie albo cofnięcie tutaj); wybór z listy czyta ją wtedy ponownie.
    var revision = 0, watched = [];
    var strip = null, started = false;

    function node(tag, className, content) {
      var element = doc.createElement(tag);
      if (className) element.className = className;
      if (content != null) element.textContent = content;
      return element;
    }
    function add(parent, tag, className, content) { return parent.appendChild(node(tag, className, content)); }
    function clear(element) { while (element.firstChild) element.removeChild(element.firstChild); }
    function button(parent, className, label, onClick) {
      var element = add(parent, 'button', className, label);
      element.type = 'button';
      element.addEventListener('click', onClick);
      return element;
    }

    function patientId() {
      try { return (win.sessionStorage && win.sessionStorage.getItem('vildaCurrentPatientId')) || null; }
      catch (_) { return null; }
    }
    function model() { return win.VildaLabHistory || null; }
    function converter() { return win.LabUnitConverter || null; }
    function formatDate(iso) {
      var m = model();
      return m && typeof m.formatDate === 'function' ? m.formatDate(iso) : String(iso || '');
    }
    function pendingOf(note) {
      var m = model();
      return note && m && typeof m.pendingItem === 'function' ? m.pendingItem(note, converter()) : null;
    }
    // Krótka nazwa badania z listy przelicznika (bez dopisku w nawiasie), np. „TSH”.
    function testName(key) {
      var conv = converter();
      if (!key || !conv || typeof conv.list !== 'function') return '';
      try {
        var list = conv.list() || [];
        for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === key) return String(list[i].label || '').split('(')[0].trim();
      } catch (_) { return ''; }
      return '';
    }
    function quoted(pending) { return pending && pending.title ? ' „' + pending.title + '”' : ''; }
    function toast(message) {
      try {
        var element = doc.getElementById('labToast');
        if (!element) return;
        element.textContent = message;
        element.classList.add('is-visible');
        win.setTimeout(function () { element.classList.remove('is-visible'); }, 3200);
      } catch (_) { /* komunikat pomocniczy */ }
    }
    function announce() {
      try { doc.dispatchEvent(new win.CustomEvent(EVENT, { detail: { attached: !!state.pending } })); } catch (_) { /* brak CustomEvent */ }
    }
    // „Pacjentka” tylko przy płci żeńskiej z formularza; bez płci zostaje forma ogólna, jak w reszcie aplikacji.
    function patientNoun() {
      try {
        var session = win.VildaSession, patient = session && typeof session.getPatient === 'function' ? session.getPatient() : null;
        return patient && String(patient.sex || '').toUpperCase() === 'F' ? 'Pacjentka' : 'Pacjent';
      } catch (_) { return 'Pacjent'; }
    }
    // Zapis notatki pacjenta (tu, w innej karcie, po synchronizacji) może zmienić listę oczekujących wyników.
    // Sejf nie ma wypisania z nasłuchu: jeden nasłuch na sejf.
    function watch(vault) {
      if (!vault || watched.indexOf(vault) !== -1 || typeof vault.onPatientNoteChanged !== 'function') return;
      watched.push(vault);
      try {
        vault.onPatientNoteChanged(function (event) {
          if (event && event.patientId && event.patientId !== patientId()) return;
          revision++;
          announce();
        });
      } catch (_) { /* bez nasłuchu lista odświeża się przy otwarciu okna i po zdarzeniach strony */ }
    }
    // Oczekujące wyniki pacjenta w kolejności „Badań” (od najbliższego terminu). Bez odblokowanego sejfu, bez
    // modelu albo przy błędzie odczytu lista jest pusta — okno i pakiet wyglądają wtedy jak bez oczekujących.
    function listPending(pid) {
      var vault = win.VildaVault, history = model(), ready;
      try {
        ready = !!vault && typeof vault.listPatientNotesForPatient === 'function' && typeof vault.isUnlocked === 'function' && vault.isUnlocked();
      } catch (_) { ready = false; }
      if (!ready || !history || typeof history.pendingItems !== 'function') return Promise.resolve([]);
      watch(vault);
      return Promise.resolve().then(function () { return vault.listPatientNotesForPatient(pid); }).then(function (notes) {
        return history.pendingItems(notes, converter(), { patientId: pid }).map(function (item) {
          return { noteId: item.noteId, title: item.title, dueDateISO: item.dueDateISO, seriesKey: item.seriesKey, patientId: pid };
        });
      }).catch(function () { return []; });
    }

    // Adres strony samodzielnej przestaje wskazywać wpis, który odpięto albo zamknięto — odświeżenie strony
    // nie podpina go ponownie. W ramce powłoki adres należy do powłoki (cel przychodzi zdarzeniem).
    function forgetTarget() {
      try {
        if (doc.documentElement.classList.contains('vilda-embedded') || !win.history || typeof win.history.replaceState !== 'function') return;
        var url = new URL(win.location.href);
        var hash = new URLSearchParams(url.hash.slice(1));
        if (!url.searchParams.has(PARAM) && !hash.has(PARAM)) return;
        url.searchParams.delete(PARAM);
        if (hash.has(PARAM)) { hash.delete(PARAM); url.hash = hash.toString(); }
        win.history.replaceState(win.history.state, '', url.pathname + url.search + url.hash);
      } catch (_) { /* adres zostaje */ }
    }

    function openCard() {
      var pid = patientId();
      if (!pid) return;
      var shell = null;
      try { if (win.VildaShell && typeof win.VildaShell.openPatientCardInStart === 'function') shell = win.VildaShell; } catch (_) { shell = null; }
      try {
        if (!shell && win.parent && win.parent !== win && win.parent.VildaShell && typeof win.parent.VildaShell.openPatientCardInStart === 'function') shell = win.parent.VildaShell;
      } catch (_) { shell = null; }
      if (shell) { shell.openPatientCardInStart(pid, { activeTab: 'lab' }); return; }
      var session = win.VildaSession;
      var ready = session && typeof session.ensureAuthLoaded === 'function' ? session.ensureAuthLoaded() : null;
      Promise.resolve(ready).then(function () {
        var ui = win.VildaAuthUI;
        if (ui && typeof ui.showPatientCard === 'function') ui.showPatientCard(pid, null, null, { activeTab: 'lab' });
      }).catch(function () { /* karta niedostępna */ });
    }

    function noticeText(notice) {
      var name = quoted(notice.pending);
      return {
        closed: 'Oczekujący wynik' + name + ' oznaczony jako wykonany.',
        'close-error': 'Wynik zapisany, ale nie udało się oznaczyć oczekującego wyniku' + name + ' jako wykonanego — zrób to w Przypomnieniach.',
        'close-stale': 'Wynik zapisany. Oczekujący wynik' + name + ' został już zamknięty albo zmieniony gdzie indziej — sprawdź go w Przypomnieniach.',
        'undo-error': 'Nie udało się cofnąć zamknięcia — zrób to w Przypomnieniach.',
        'undo-stale': 'Nie cofnięto: oczekujący wynik' + name + ' zmienił się w międzyczasie — sprawdź go w Przypomnieniach.'
      }[notice.kind] || '';
    }

    function draw() {
      if (!strip) return;
      clear(strip);
      var pending = state.pending, notice = state.notice;
      strip.hidden = !pending && !notice;
      strip.className = 'lab-pending-strip' + (notice ? ' is-notice is-' + notice.kind : '');
      if (notice) strip.setAttribute('role', 'status'); else strip.removeAttribute('role');
      strip.setAttribute('data-note-id', pending ? pending.noteId : notice && notice.pending ? notice.pending.noteId : '');
      if (notice) {
        add(strip, 'span', 'lab-pending-text', noticeText(notice));
        var actions = add(strip, 'span', 'lab-pending-actions');
        if (notice.kind === 'closed') button(actions, 'lab-pending-btn lab-pending-undo', TEXT.undo, function () { undo(notice); });
        button(actions, 'lab-pending-btn lab-pending-open', TEXT.open, openCard);
        var dismiss = button(actions, 'lab-pending-dismiss', '×', function () { state.notice = null; draw(); });
        dismiss.setAttribute('aria-label', TEXT.dismiss);
        return;
      }
      if (!pending) return;
      var info = add(strip, 'div', 'lab-pending-info');
      var line = add(info, 'span', 'lab-pending-title', 'Oczekujący wynik: ');
      add(line, 'strong', '', pending.title || 'Zlecone badanie');
      if (pending.dueDateISO) add(line, 'span', 'lab-pending-muted', ' · termin ' + formatDate(pending.dueDateISO));
      add(info, 'span', 'lab-pending-sub', TEXT.attached);
      button(strip, 'lab-pending-btn lab-pending-detach', TEXT.detach, function () { detach(); });
    }
    function changed() { draw(); announce(); }

    // isUnlocked() staje się prawdą w trakcie przywracania sesji. Dopiero
    // auth-boot-settled kończy ten etap. Kolejne sygnały dotyczą tego samego
    // celu i nie mogą przenieść go do innej karty ani rozpocząć drugiego odczytu.
    function targetStatus(target) {
      try {
        var vault = win.VildaVault;
        var pid = patientId(), user = vault?.getCurrentUser?.()?.userId;
        var scope = win.VildaLabConverterRuntime?.getPatientScope?.();
        if ((target.pid && target.pid !== pid) || (target.user && target.user !== user) ||
            (target.vault && target.vault !== vault) || scope === null || (target.scope && target.scope !== scope)) return 'expired';
        if (vault && observedVault !== vault && typeof vault.onLock === 'function') {
          vault.onLock(function () { if (win.VildaVault === vault) detach(); });
          observedVault = vault;
        }
        // Na początku dokumentu konto i kontekst powłoki mogą być jeszcze niedostępne.
        target.pid = pid;
        target.user = user;
        target.scope = scope;
        target.vault = vault;
        if (!win.VildaAuthUI?.isBootReady?.()) return target.started ? 'expired' : 'waiting';
        return pid && user && vault.isUnlocked() && typeof vault.getPatientNote === 'function' ? 'ready' : 'expired';
      } catch (_) { return 'expired'; }
    }
    function clearStrip() {
      if (!state.pending && !state.notice) return;
      state.pending = null;
      state.notice = null;
      changed();
    }
    function detach() {
      state.request++;
      if (state.target || state.pending || state.notice) forgetTarget();
      state.target = null;
      clearStrip();
    }
    async function retry() {
      var target = state.target;
      if (!target) return null;
      var status = targetStatus(target);
      if (status === 'expired') { detach(); return null; }
      if (status === 'waiting' || target.started) return state.pending;
      target.started = true;
      var note, failed = false;
      try { note = await target.vault.getPatientNote(target.noteId); }
      catch (_) { failed = true; }
      // „Odłącz”, nowszy cel i zmiany kontekstu unieważniają również spóźnioną odmowę.
      if (state.target !== target) return null;
      if (targetStatus(target) !== 'ready') { detach(); return null; }
      var item = pendingOf(note);
      if (!item || item.noteId !== target.noteId || note.patientId !== target.pid) {
        detach();
        toast(failed ? TEXT.readFailed : TEXT.unavailable);
        return null;
      }
      state.pending = { noteId: item.noteId, title: item.title, dueDateISO: item.dueDateISO, seriesKey: item.seriesKey, patientId: target.pid };
      changed();
      return state.pending;
    }
    function attach(noteId) {
      noteId = text(noteId);
      if (!noteId) return Promise.resolve(null);
      if (state.target?.noteId === noteId) return retry();
      state.request++;
      var target = { noteId: noteId };
      state.target = target;
      clearStrip();
      function cancelStart() { if (state.target === target && !target.started) detach(); }
      try { Promise.resolve(win.VildaSession?.ensureAuthLoaded?.()).catch(cancelStart); }
      catch (_) { cancelStart(); }
      return retry();
    }
    function patientChanged() {
      revision++;
      var pid = patientId();
      if ((state.pending && state.pending.patientId !== pid) ||
          (state.notice && state.notice.pending?.patientId !== pid)) { detach(); return; }
      retry();
    }

    function choice(host, before, options) {
      if (!host) return null;
      return state.pending ? attachedChoice(host, before, options || {}) : listChoice(host, before, options || {});
    }
    function attachedChoice(host, before, options) {
      var pending = state.pending;
      var box = node('div', 'lab-pending-choice');
      var label = add(box, 'label', 'lab-pending-choice-label');
      var input = add(label, 'input', 'lab-pending-choice-input');
      input.type = 'checkbox';
      input.id = options.id || 'labPendingClose';
      var caption = add(label, 'span', 'lab-pending-choice-text', TEXT.choice + (pending.title || 'Zlecone badanie'));
      if (pending.dueDateISO) add(caption, 'span', 'lab-pending-muted', ' · termin ' + formatDate(pending.dueDateISO));
      var help = add(box, 'span', 'lab-pending-choice-help');
      help.id = input.id + 'Help';
      input.setAttribute('aria-describedby', help.id);
      var touched = false, mismatch = false, names = [];
      function paint() {
        box.classList.toggle('is-mismatch', mismatch && !input.checked);
        if (mismatch && !input.checked) {
          var expected = testName(pending.seriesKey) || 'innego badania';
          help.textContent = 'Oczekujący wynik dotyczy ' + expected + ', a ' + (names.length === 1
            ? 'przypinany wynik to ' + names[0] : 'wśród zapisywanych wyników go nie ma') + '. Zaznacz, jeśli mimo to chcesz go zamknąć.';
        } else if (input.checked) help.textContent = TEXT.choiceOn;
        else help.textContent = pending.seriesKey ? TEXT.choiceOff : TEXT.choiceUnconfirmed;
      }
      // Domyślny stan liczy się z badań, które zostaną zapisane; własny wybór lekarza zostaje.
      function update(testKeys, testNames) {
        var decision = defaultChoice(pending, testKeys);
        mismatch = decision.mismatch;
        names = (Array.isArray(testNames) ? testNames : []).filter(Boolean);
        if (!touched) input.checked = decision.checked;
        paint();
      }
      input.addEventListener('change', function () { touched = true; paint(); });
      host.insertBefore(box, before || null);
      update(options.testKeys, options.names);
      return { pending: pending, element: box, checked: function () { return !!input.checked; }, update: update };
    }

    // Etap 2: wynik wpisany bez wejścia z „Badań”. Lista jest czytana z sejfu przy otwarciu (w pakiecie także po
    // zmianie notatek), więc wybór zwraca się od razu, a blok pojawia się, gdy pacjent ma oczekujące wyniki.
    // Własny wybór lekarza zostaje przy ponownym odczycie, dopóki wybrany wpis nadal czeka.
    function listChoice(host, before, options) {
      var pid = patientId();
      if (!pid) return null;
      var id = options.id || 'labPendingClose', inPackage = options.scope === 'package';
      var keys = options.testKeys, items = [], selected = null, auto = null, touched = false, expanded = false;
      var box = null, help = null, loaded = -1, ticket = 0;

      function name(item) { return item.title || 'Zlecone badanie'; }
      function caption(parent, lead, item) {
        var span = add(parent, 'span', 'lab-pending-choice-text', lead + name(item));
        if (item.dueDateISO) add(span, 'span', 'lab-pending-muted', ' · termin ' + formatDate(item.dueDateISO));
      }
      function helpText() {
        var single = items.length === 1;
        if (!selected) {
          return single ? patientNoun() + ' ma oczekujący wynik. Zaznacz, jeśli ' + (inPackage ? 'te wyniki go dotyczą.' : 'ten wynik go dotyczy.')
            : TEXT.listDefault;
        }
        if (selected === auto && !touched) {
          return 'Zaznaczono, bo ten wpis dotyczy ' + (testName(selected.seriesKey) || 'zapisywanego badania') + '. '
            + (single ? 'Odznacz' : 'Zmień') + ', jeśli to inny wynik.';
        }
        var quote = '„' + name(selected) + '”';
        if (inPackage) return 'Po zapisaniu wyników ' + quote + ' zostanie oznaczony jako wykonany. Zamyka się dopiero, gdy zapiszą się wszystkie wpisane wyniki.';
        return 'Po zapisie ' + quote + ' zostanie oznaczony jako wykonany: zniknie z oczekujących i przestanie wracać w Przypomnieniach.'
          + (single ? '' : ' Pozostałe wpisy dalej czekają.');
      }
      function paint() {
        if (!box) return;
        Array.prototype.forEach.call(box.querySelectorAll('.lab-pending-list-option'), function (label) {
          var input = label.querySelector('input');
          label.classList.toggle('is-selected', !!input && input.checked);
        });
        if (help) help.textContent = helpText();
      }
      function option(item) {
        var label = add(box, 'label', 'lab-pending-choice-label lab-pending-list-option');
        var input = add(label, 'input', 'lab-pending-choice-input');
        input.type = 'radio';
        input.name = id + 'Option';
        input.value = item ? item.noteId : '';
        input.checked = selected === item;
        if (item) caption(label, '', item); else add(label, 'span', 'lab-pending-choice-text', TEXT.none);
        input.addEventListener('change', function () {
          if (!input.checked) return;
          touched = true;
          selected = item;
          paint();
        });
      }
      function render(focusNoteId) {
        if (box && box.parentNode) box.parentNode.removeChild(box);
        box = help = controller.element = null;
        if (!items.length || host.isConnected === false) return;
        if (items.length === 1) {
          box = node('div', 'lab-pending-choice lab-pending-offer');
          var label = add(box, 'label', 'lab-pending-choice-label');
          var input = add(label, 'input', 'lab-pending-choice-input');
          input.type = 'checkbox';
          input.id = id;
          input.checked = !!selected;
          input.setAttribute('aria-describedby', id + 'Help');
          caption(label, TEXT.choice, items[0]);
          input.addEventListener('change', function () {
            touched = true;
            selected = input.checked ? items[0] : null;
            paint();
          });
        } else {
          // Grupa opcji bez <fieldset>: style strony nadają mu wygląd karty, a <legend> nachodzi na pierwszą opcję.
          box = node('div', 'lab-pending-choice lab-pending-list');
          box.id = id;
          box.setAttribute('role', 'radiogroup');
          box.setAttribute('aria-labelledby', id + 'Legend');
          box.setAttribute('aria-describedby', id + 'Help');
          add(box, 'span', 'lab-pending-list-legend', patientNoun() + ' ma oczekujące wyniki. Zamknąć któryś '
            + (inPackage ? 'tym pakietem?' : 'tym wynikiem?')).id = id + 'Legend';
          var shown = expanded ? items : listVisible(items, selected);
          option(null);
          shown.forEach(option);
          if (shown.length < items.length) {
            var hidden = items.filter(function (item) { return shown.indexOf(item) === -1; });
            button(box, 'lab-pending-list-more', TEXT.more + ' (' + hidden.length + ')', function () {
              expanded = true;
              render(hidden[0].noteId);
            });
          }
        }
        help = add(box, 'span', 'lab-pending-choice-help');
        help.id = id + 'Help';
        host.insertBefore(box, before && before.parentNode === host ? before : null);
        controller.element = box;
        paint();
        if (focusNoteId) {
          Array.prototype.forEach.call(box.querySelectorAll('.lab-pending-choice-input'), function (input) {
            if (input.value === focusNoteId) { try { input.focus(); } catch (_) { /* fokus pomocniczy */ } }
          });
        }
      }
      function load() {
        var request = ++ticket;
        loaded = revision;
        listPending(pid).then(function (list) {
          if (request !== ticket || patientId() !== pid) return;
          var kept = selected ? list.filter(function (item) { return item.noteId === selected.noteId; })[0] || null : null;
          items = list;
          if (touched && selected && !kept) touched = false;
          if (touched) selected = kept;
          else selected = auto = listDefault(items, keys);
          render();
        });
      }
      var controller = {
        list: true, pending: null, patientId: pid, element: null,
        checked: function () { return !!selected; },
        selected: function () { return selected; },
        // Zapisywane badania zmieniają tylko to, co lista zaznacza sama; po zmianie stanu listy czyta ją ponownie.
        update: function (testKeys) {
          keys = testKeys;
          if (loaded !== revision) { load(); return; }
          if (touched) return;
          var next = listDefault(items, keys);
          if (next === selected) return;
          selected = auto = next;
          render();
        }
      };
      load();
      return controller;
    }

    // Odczyt przed zamknięciem i samo zamknięcie mogą się skończyć już po zmianie karty.
    function pendingOperation(pending, vault) {
      var request = state.request, page = win.VildaLabConverterRuntime;
      var scope = page?.getPatientScope?.();
      return function current() {
        return request === state.request && patientId() === pending.patientId && vault === win.VildaVault
          && scope !== null && scope === page?.getPatientScope?.();
      };
    }

    // Po zapisie wyniku. Zaznaczony znacznik: wpis czytany świeżo z sejfu i — jeśli nadal czeka — oznaczany jako
    // wykonany. Błąd zamknięcia nie cofa zapisanego wyniku: komunikat odsyła do Przypomnień. Nigdy nie odrzuca.
    function commit(chosen, vault) {
      // Etap 2: wpis wybrany z listy nie jest podpięty do strony — po zamknięciu nie ma czego odpinać.
      var fromList = !!(chosen && chosen.list);
      var pending = fromList ? (typeof chosen.selected === 'function' ? chosen.selected() : null) : chosen && chosen.pending;
      if (!pending || patientId() !== pending.patientId) return Promise.resolve({ closed: false });
      if (fromList ? !!state.pending
        : state.pending !== pending || typeof chosen.checked !== 'function' || !chosen.checked()) return Promise.resolve({ closed: false });
      state.request++;
      state.target = null;
      var current = pendingOperation(pending, vault);
      return Promise.resolve().then(function () {
        if (!vault || typeof vault.completePatientNote !== 'function' || typeof vault.getPatientNote !== 'function') throw new Error('Sejf niedostępny');
        return vault.getPatientNote(pending.noteId);
      }).then(function (note) {
        if (!current()) return { closed: false };
        // W innej karcie można zmienić badanie lub termin, pozostawiając ten sam identyfikator.
        var item = pendingOf(note);
        if (!item || note.patientId !== pending.patientId || item.noteId !== pending.noteId ||
            item.title !== pending.title || item.dueDateISO !== pending.dueDateISO || item.seriesKey !== pending.seriesKey) {
          state.notice = { kind: 'close-stale', pending: pending, fromList: fromList };
          return { closed: false, stale: true };
        }
        return Promise.resolve(vault.completePatientNote(pending.noteId)).then(function () {
          return vault.getPatientNote(pending.noteId);
        }).then(function (saved) {
          if (!current()) return { closed: true };
          // Znacznik tego zamknięcia: „Cofnij” działa tylko, dopóki wpis jest w tym samym stanie.
          state.notice = { kind: 'closed', pending: pending, completedAtISO: saved && saved.completedAtISO || null, fromList: fromList };
          return { closed: true };
        });
      }).catch(function () {
        if (!current()) return { closed: false };
        state.notice = { kind: 'close-error', pending: pending, fromList: fromList };
        return { closed: false, error: true };
      }).then(function (result) {
        if (!current()) return result;
        if (!fromList) { state.pending = null; forgetTarget(); }
        revision++;
        changed();
        return result;
      });
    }
    // uncompletePatientNote czyści też niestawienie, więc cofamy tylko zamknięcie zrobione tutaj i tylko wtedy,
    // gdy nikt go potem nie zmienił (inna karta, synchronizacja). Po cofnięciu wpis jest znów podpięty;
    // wpis wybrany z listy (etap 2) nie był podpięty, więc po cofnięciu po prostu wraca na listę.
    function undo(notice) {
      var pending = notice.pending, vault = win.VildaVault;
      var current = pendingOperation(pending, vault);
      Promise.resolve().then(function () {
        if (!vault || typeof vault.uncompletePatientNote !== 'function') throw new Error('Sejf niedostępny');
        return vault.getPatientNote(pending.noteId);
      }).then(function (note) {
        if (!current() || state.notice !== notice) return;
        if (!note || note.patientId !== pending.patientId || !notice.completedAtISO || note.completedAtISO !== notice.completedAtISO || note.noShowAtISO) {
          state.notice = { kind: 'undo-stale', pending: pending, fromList: notice.fromList };
          return;
        }
        return Promise.resolve(vault.uncompletePatientNote(pending.noteId)).then(function () {
          if (!current()) return;
          state.notice = null;
          if (!notice.fromList && patientId() === pending.patientId) state.pending = pending;
          toast('Cofnięto — oczekujący wynik' + quoted(pending) + ' znów czeka.');
        });
      }).catch(function () {
        if (!current()) return;
        state.notice = { kind: 'undo-error', pending: pending, fromList: notice.fromList };
      }).then(function () { if (current()) { revision++; changed(); } });
    }

    function apply(target) {
      var id = targetNoteId(target);
      if (id) attach(id);
    }
    function start() {
      if (started) return;
      strip = doc.getElementById('labPendingStrip');
      if (!strip) return;
      started = true;
      win.addEventListener('vilda:shell-navigate-target', function (event) {
        var href = event && event.detail && event.detail.href;
        if (typeof href !== 'string') return;
        try {
          var target = new URL(href, win.location.href);
          if (target.origin === win.location.origin && target.pathname === win.location.pathname) apply(target);
        } catch (_) { /* adres spoza strony */ }
      });
      ['vilda:session-changed', 'vilda:patient-loaded', 'vilda:patient-context-changed'].forEach(function (type) { doc.addEventListener(type, patientChanged); });
      ['vilda:auth-loaded', 'vilda:auth-boot-settled'].forEach(function (type) { doc.addEventListener(type, retry); });
      doc.addEventListener('vilda:auth-state-settled', function (event) {
        if (event.detail?.loggedIn === false) detach();
      });
      doc.addEventListener('vilda:user-state-cleared', detach);
      win.addEventListener('vilda:user-state-cleared', detach);
      draw();
      apply(win.location);
    }

    return { start: start, current: function () { return state.pending; }, attach: attach, detach: detach, choice: choice, commit: commit };
  }

  var instance = null;
  function runtime() {
    if (!instance && root && root.document) instance = create(root);
    return instance;
  }
  var api = Object.freeze({
    version: '1.1.0',
    PARAM: PARAM,
    targetNoteId: targetNoteId,
    defaultChoice: defaultChoice,
    captureChoice: captureChoice,
    listDefault: listDefault,
    listVisible: listVisible,
    start: function () { var r = runtime(); if (r) r.start(); },
    current: function () { var r = runtime(); return r ? r.current() : null; },
    attach: function (noteId) { var r = runtime(); return r ? r.attach(noteId) : Promise.resolve(null); },
    detach: function () { var r = runtime(); if (r) r.detach(); },
    choice: function (host, before, options) { var r = runtime(); return r ? r.choice(host, before, options) : null; },
    commit: function (chosen, vault) { var r = runtime(); return r ? r.commit(chosen, vault) : Promise.resolve({ closed: false }); }
  });

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.VildaLabPendingResult = api;
    if (root.document) {
      if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', api.start);
      else api.start();
    }
  }
})(typeof window !== 'undefined' ? window : null);
