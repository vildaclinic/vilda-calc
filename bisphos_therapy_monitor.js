(function(){"use strict";var E="BISPHOS_THERAPY_POINTS",Z={oi:"OI",osteoporoza:"Osteoporoza",crmo:"CRMO"},k={pamifos:"Pamifos",zomikos:"Zomikos"};
// P-BISFO-DAWKA-ROCZNA (2026-12-30), docs/clinical/ALGORITHMS.md. Ten plik jest źródłem tej funkcji.
// Roczna dawka [zwykła pełna, maksymalna] w mg/kg, osobno dla leku i wskazania.
function rocznaDawka(wskazanie, lek) {
  if (lek === "zomikos") return [0.1, 0.125];
  if (lek !== "pamifos") return null;
  if (wskazanie === "osteoporoza") return [9, 9];
  if (wskazanie === "crmo") return [11.5, 12];
  return [9, 12];
}
function y(i){try{window.console&&console.debug&&console.debug("[bisphos-monitor]",i&&i.message?i.message:i)}catch{}}function N(){try{return typeof window<"u"&&window.VildaPersistence||null}catch{return null}}function R(){try{var i=N();if(i&&typeof i.readModuleJSON=="function"){var t=i.readModuleJSON(E,[]);return Array.isArray(t)?t:[]}}catch(n){y(n)}return[]}function W(i){try{var t=N();t&&typeof t.writeModuleJSON=="function"&&t.writeModuleJSON(E,Array.isArray(i)?i:[],{force:!0})}catch(n){y(n)}}function f(i){return typeof document<"u"?document.getElementById(i):null}/* P-BISFO-PUSTE-POLA (2026-12-30): puste pole punktu (null) to brak danych, nie zero: isFinite(null) jest prawda. */function Lb(i){return i!=null&&i!==""&&isFinite(i)}/* Minus typograficzny (U+2212) i polpauza przed liczba to minus; podpowiedzi pol same go pokazuja. Pole ma zawierac dokladnie jedna liczbe: parseFloat czytal "-2, 4" jako -2, a "3 h" jako 3. Ujemne moga byc tylko Z-score i SDS. */function p(i){var t=f(i);if(!t)return NaN;var n=String(t.value==null?"":t.value).trim().replace(",",".").replace(/^[\u2212\u2013-]\s*/,"-");return/^[+-]?(\d+\.?\d*|\.\d+)$/.test(n)&&(n.charAt(0)!=="-"||/(LsZ|TblhZ|HeightSds)$/.test(i))?parseFloat(n):NaN}/* Pola z wpisem, ktorego nie da sie odczytac: punkt nie jest dodawany, wpis zostaje w polu. */function Nb(){return[["bisphosMonAge","Wiek (lata)"],["bisphosMonAgeMonths","Wiek \u2014 mies."],["bisphosMonWeight","Masa"],["bisphosMonDose","Dawka"],["bisphosMonCycleDays","Dni w cyklu"],["bisphosMonInfusion","Wlew"],["bisphosMonLsZ","LS aBMD Z-score"],["bisphosMonTblhZ","TBLH Z-score"],["bisphosMonFractures","Z\u0142amania"],["bisphosMonHeightSds","Wzrost-SDS"],["bisphosMonVas","B\xF3l VAS"]].filter(function(i){return _(i[0])!==""&&!isFinite(p(i[0]))}).map(function(i){return i[1]+": \u201E"+_(i[0])+"\u201D"})}function _(i){var t=f(i);return t?String(t.value==null?"":t.value).trim():""}function w(i,t){return i==null||!isFinite(i)?"\u2014":(+Number(i).toFixed(t??2)).toString().replace(".",",")}function C(i,t){if(i==null||!isFinite(i))return"\u2014";var n=t??2,t9c=Math.abs(i).toFixed(n);return(parseFloat(t9c)===0?"":i>0?"+":"\u2212")+t9c.replace(".",",")}function U(i){if(i=String(i??"").trim(),!i)return"";var t=i.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(t)return i;if(t=i.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/),t){var n=("0"+t[1]).slice(-2),o=("0"+t[2]).slice(-2);return t[3]+"-"+o+"-"+n}return""}function b(i){var t=String(i||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!t)return null;var n=new Date(+t[1],+t[2]-1,+t[3]).getTime();return isFinite(n)?n:null}function A(i){var t=String(i||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);return t?t[3]+"."+t[2]+"."+t[1]:""}function x(i){var t=isFinite(i.ageYears)?Math.floor(i.ageYears):0,n=isFinite(i.ageMonths)?Math.round(i.ageMonths):0;return!t&&!n?"\u2014":t+" l"+(n?" "+n+" mc":"")}function z(){return Array.isArray(window.bisphosTherapyPoints)||(window.bisphosTherapyPoints=[]),window.bisphosTherapyPoints}function P(){try{W(window.bisphosTherapyPoints||[])}catch(i){y(i)}/* P-WIEK-PO-ZMIANIE-DATY: prosba o sprawdzenie wieku punktow znika po ich zmianie albo usunieciu. */try{document.dispatchEvent(new CustomEvent("vilda:therapy-points-changed",{detail:{source:"bisphos"}}))}catch{}}function B(i){try{window.VildaSaveStatusIndicator&&typeof window.VildaSaveStatusIndicator.notifyExternalChange=="function"&&window.VildaSaveStatusIndicator.notifyExternalChange(i)}catch{}}function H(){var i=z().slice(),t=i.length>0&&i.every(function(n){return b(n.dateISO)!=null});return i.sort(function(n,o){if(t)return b(n.dateISO)-b(o.dateISO);var e=(isFinite(n.ageYears)?n.ageYears:0)*12+(isFinite(n.ageMonths)?n.ageMonths:0),a=(isFinite(o.ageYears)?o.ageYears:0)*12+(isFinite(o.ageMonths)?o.ageMonths:0);return e-a}),i}
// ---- P-BISFO-DAWKA-ROCZNA: suma z 365 dni i jej ocena. Czytelne źródło; opis w docs/clinical/ALGORITHMS.md. ----

// Numer dnia z daty RRRR-MM-DD (UTC, więc zmiana czasu nie przesuwa okna) albo null.
function numerDnia(dataISO) {
  var czesci = String(dataISO || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return czesci && b(dataISO) != null ? Date.UTC(+czesci[1], +czesci[2] - 1, +czesci[3]) / 864e5 : null;
}

// Suma mg/kg z 365 dni do daty punktu, tylko ten sam lek.
//   suma       – wszystkie podania z okna,
//   bezNajst   – suma bez podań sprzed 351–364 dni (najst: ich daty),
//   niepelna   – jest podanie bez daty, dawki albo leku,
//   inny       – znana suma drugiego leku; innyBrak: jego podanie bez daty lub dawki.
// Nieznany klucz leku to brak leku. Podaniem nie jest punkt z dawką 0, punkt bez leku i bez dawki
// ani „Zakończenie” bez dawki.
function sumaRoczna(punkty, punkt) {
  var dzien = numerDnia(punkt.dateISO);
  if (dzien == null || !punkt.drug) return null;
  var wynik = { suma: 0, bezNajst: 0, najst: [], niepelna: false, inny: 0, innyBrak: false };
  punkty.forEach(function (podanie) {
    var dzienPodania = numerDnia(podanie.dateISO);
    var dawka = Lb(podanie.dosePerKg) ? +podanie.dosePerKg : null;
    var dniCyklu = +podanie.cycleDays > 0 ? +podanie.cycleDays : 1;
    var dniTemu = dzienPodania == null ? 0 : dzien - dzienPodania;
    var lek = k[podanie.drug] ? podanie.drug : "";

    if (dawka !== null && !(dawka > 0)) return;
    if (dawka === null && (!lek || podanie.type === "end")) return;
    if (dniTemu < 0 || dniTemu >= 365) return;

    if (lek && lek !== punkt.drug) {
      if (dzienPodania != null && dawka !== null) wynik.inny += dawka * dniCyklu;
      else wynik.innyBrak = true;
      return;
    }
    if (dzienPodania == null || dawka === null || !lek) {
      wynik.niepelna = true;
      return;
    }
    wynik.suma += dawka * dniCyklu;
    if (dniTemu >= 351) wynik.najst.push(A(podanie.dateISO) + " (sprzed " + dniTemu + " dni)");
    else wynik.bezNajst += dawka * dniCyklu;
  });
  return wynik;
}

// Tekst, klasa i uwagi do komórki „Skumulowana roczna”.
function ocenaRoczna(punkty, punkt) {
  var limity = rocznaDawka(punkt.indication, punkt.drug);
  var okno = sumaRoczna(punkty, punkt);
  if (!okno || !limity) {
    var maDawke = Lb(punkt.dosePerKg) && punkt.dosePerKg > 0;
    return { tekst: "—", klasa: "",
      uwagi: maDawke ? [numerDnia(punkt.dateISO) == null ? "brak daty" : "brak preparatu"] : [] };
  }
  var TOLERANCJA = 1e-9; // błąd dodawania ułamków
  var zwykla = limity[0], maksymalna = limity[1];
  var miejsca = zwykla < 1 ? 3 : 1;
  var ponadMaks = okno.suma > maksymalna + TOLERANCJA;
  var uwagi = [], znak = "", klasa = "";

  if (ponadMaks && !okno.niepelna && okno.bezNajst <= maksymalna + TOLERANCJA) {
    // Przekroczenie tylko dlatego, że podanie sprzed niemal roku wciąż mieści się w oknie.
    var kilka = okno.najst.length > 1;
    znak = " ⚠ >" + w(maksymalna, miejsca);
    klasa = "bpm-warn";
    uwagi.push((kilka ? "tylko z podaniami z " : "tylko z podaniem z ")
      + okno.najst.join(", ").replace(/, ([^,]*)$/, " i $1")
      + (kilka ? "; bez nich " : "; bez niego ")
      + w(okno.bezNajst, okno.bezNajst < 1 ? 4 : 2) + " mg/kg");
  } else if (ponadMaks) {
    znak = " ⚠ >" + w(maksymalna, miejsca);
    klasa = "bpm-bad";
  } else if (okno.suma > zwykla + TOLERANCJA) {
    znak = " ⚠ >" + w(zwykla, miejsca);
    klasa = "bpm-warn";
    if (punkt.drug === "zomikos") {
      uwagi.push("powyżej zwykłej pełnej dawki rocznej"
        + (punkt.indication === "crmo" ? "; w schemacie CRMO do 0,125 w pierwszym roku" : ""));
    } else if (punkt.indication === "crmo") {
      uwagi.push("zwykle do 11,5; część protokołów dopuszcza 12");
    } else {
      uwagi.push("powyżej zwykłej pełnej dawki rocznej; maks. " + w(maksymalna, miejsca));
    }
  } else if (!okno.niepelna) {
    znak = " ✓ ≤" + w(zwykla, miejsca);
    klasa = "bpm-good";
  }

  if (okno.niepelna) uwagi.push("suma niepełna: podanie bez daty, dawki lub preparatu");
  var drugiLek = punkt.drug === "pamifos" ? "zoledronian" : "pamidronian";
  if (okno.inny > 0) {
    uwagi.push("w ciągu 365 dni także " + drugiLek + " " + w(okno.inny, okno.inny < 1 ? 4 : 2) + " mg/kg"
      + (okno.innyBrak ? " (suma niepełna)" : ""));
  } else if (okno.innyBrak) {
    uwagi.push(drugiLek + ": podanie bez daty lub dawki");
  }

  // Suma tuż ponad limitem nie może po zaokrągleniu wyglądać jak sam limit.
  var cyfry = okno.suma < 1 ? 4 : 2;
  while (cyfry < 9 && limity.some(function (limit) {
    return okno.suma > limit + TOLERANCJA && w(okno.suma, cyfry) === w(limit, cyfry);
  })) cyfry++;
  return { tekst: w(okno.suma, cyfry) + " mg/kg" + znak, klasa: klasa, uwagi: uwagi };
}
// ---- koniec P-BISFO-DAWKA-ROCZNA ----
function V(i){if(!(i!=="start"&&i!=="continue"&&i!=="end")){var Bl=Nb();if(Bl.length){try{window.alert("Nie rozpoznaj\u0119 liczby w polu "+Bl.join(", ")+". Popraw wpis albo wyczy\u015B\u0107 pole, aby doda\u0107 punkt.")}catch{}return}var t=p("bisphosMonAge"),n=p("bisphosMonAgeMonths"),o=p("bisphosMonWeight"),e=_("bisphosMonIndication")||"oi",a=_("bisphosMonDrug")||"",d=p("bisphosMonDose"),r=p("bisphosMonCycleDays"),s=p("bisphosMonInfusion"),l=U(_("bisphosMonDate"));isFinite(n)||(n=0);var u=Math.round((isFinite(t)?t:0)*12+n);if(!(u>0)||!isFinite(o)||!(o>0)){try{window.alert("Uzupe\u0142nij co najmniej wiek i mas\u0119, aby doda\u0107 punkt terapii.")}catch{}return}if((!isFinite(r)||!(r>0))&&(r=a==="pamifos"?3:1),i==="start"&&!l){var h=!0;try{h=window.confirm('Punkt \u201EW\u0142\u0105czenie" bez daty wizyty \u2014 skumulowan\u0105 dawk\u0119 roczn\u0105 liczymy z dat, wi\u0119c bez daty ten punkt do niej nie wejdzie. Doda\u0107 mimo to?')}catch{}if(!h)return}if(l){var M=b(l);if(M!=null&&M>Date.now()){var S=!0;try{S=window.confirm("Data wizyty ("+A(l)+") jest z przysz\u0142o\u015Bci. Doda\u0107 mimo to?")}catch{}if(!S)return}}var g=p("bisphosMonLsZ"),F=p("bisphosMonTblhZ"),v=p("bisphosMonFractures"),K=p("bisphosMonHeightSds"),Y=p("bisphosMonVas");z().push({id:String(Date.now())+"-"+Math.random().toString(36).slice(2,7),type:i,dateISO:l,ageYears:isFinite(t)?t:0,ageMonths:isFinite(n)?n:0,weight:o,indication:e in Z?e:"oi",drug:a in k?a:"",dosePerKg:isFinite(d)?d:null,cycleDays:r,infusionMin:isFinite(s)?s:null,lsZ:isFinite(g)?g:null,tblhZ:isFinite(F)?F:null,fractures:isFinite(v)?v:null,heightSds:isFinite(K)?K:null,vas:isFinite(Y)?Y:null}),P(),m(),B("bisphos-point-added"),Wpola.forEach(function(D){var L=f(D);L&&(L.value="")})}}function $(i){window.bisphosTherapyPoints=z().filter(function(t){return String(t.id)!==String(i)}),P(),m(),B("bisphos-point-deleted")}function G(i){var t=document.createElement("span");return t.className="bpm-badge "+(i==="start"?"s":i==="end"?"e":"c"),t.textContent=i==="start"?"W\u0142\u0105czenie":i==="end"?"Zako\u0144czenie":"Kontynuacja",t}function c(i,t){var n=document.createElement("td");return t&&(n.className=t),n.textContent=i==null||i===""?"\u2014":String(i),n}function q(i){var t=f("bisphosTherapyCount");t&&(t.textContent=String(i));var n=f("bisphosTabMonCount");n&&(n.textContent=String(i));try{typeof window.setModuleMonitorBadge=="function"&&window.setModuleMonitorBadge("toggleBisphos",i)}catch{}}function m(){var i=H();q(i.length),Q(i),X(i)}function Q(i){var t=f("bisphosTherapyTbody"),n=f("bisphosTherapyTableWrap"),o=f("bisphosTherapyEmpty");if(t){for(;t.firstChild;)t.removeChild(t.firstChild);if(!i.length){n&&(n.style.display="none"),o&&(o.style.display="");return}o&&(o.style.display="none"),n&&(n.style.display=""),i.forEach(function(e){var a=document.createElement("tr"),d=document.createElement("td");d.className="bpm-l",d.appendChild(G(e.type)),a.appendChild(d),a.appendChild(c(A(e.dateISO)||"\u2014")),a.appendChild(c(x(e))),a.appendChild(c(Z[e.indication]||"\u2014")),a.appendChild(c(k[e.drug]||"\u2014"));var r="\u2014";Lb(e.dosePerKg)&&e.dosePerKg>0&&(r=w(e.dosePerKg,4)+" mg/kg",Lb(e.weight)&&e.weight>0&&(r+=" \u2192 "+w(e.dosePerKg*e.weight,2)+" mg"),+e.cycleDays>1&&(r+=" ("+e.cycleDays+" dni)")),a.appendChild(c(r)),a.appendChild(c(Lb(e.infusionMin)?e.infusionMin+" min":"\u2014"));var s=document.createElement("td"),l=ocenaRoczna(i,e),u=document.createElement("span");u.className=l.klasa;u.textContent=l.tekst;s.appendChild(u);l.uwagi.forEach(function(h){var M=document.createElement("div");M.className="bpm-uwaga";M.textContent=h;s.appendChild(M)});a.appendChild(s);var F=document.createElement("td"),v=document.createElement("button");v.type="button",v.className="bpm-del",v.textContent="\u2715",v.setAttribute("title","Usu\u0144 punkt"),v.addEventListener("click",function(){$(e.id)}),F.appendChild(v),a.appendChild(F),t.appendChild(a)})}}function X(i){var t=f("bisphosBoneTbody"),n=f("bisphosBoneTableWrap"),o=f("bisphosBoneEmpty");if(t){for(;t.firstChild;)t.removeChild(t.firstChild);var e=i.filter(function(r){return Lb(r.lsZ)||Lb(r.tblhZ)||Lb(r.fractures)||Lb(r.heightSds)||Lb(r.vas)});if(!e.length){n&&(n.style.display="none"),o&&(o.style.display="");return}o&&(o.style.display="none"),n&&(n.style.display="");for(var a=null,d=0;d<e.length;d++)if(Lb(e[d].lsZ)){a=e[d].lsZ;break}e.forEach(function(r){var s=document.createElement("tr"),l=(A(r.dateISO)||"\u2014")+" \xB7 "+x(r);s.appendChild(c(l,"bpm-l")),s.appendChild(c(Lb(r.lsZ)?C(r.lsZ,1):"\u2014")),s.appendChild(c(Lb(r.tblhZ)?C(r.tblhZ,1):"\u2014"));var u=document.createElement("td");if(Lb(r.lsZ)&&a!=null){var h=r.lsZ-a;u.textContent=h===0?"0":C(h,1),u.className=Math.abs(h).toFixed(1)==="0.0"?"":h>0?"bpm-good":"bpm-bad"}else u.textContent="\u2014";s.appendChild(u),s.appendChild(c(Lb(r.fractures)?String(r.fractures):"\u2014")),s.appendChild(c(Lb(r.heightSds)?C(r.heightSds,1):"\u2014")),s.appendChild(c(Lb(r.vas)?r.vas+"/10":"\u2014")),t.appendChild(s)})}}function T(){try{window.bisphosTherapyPoints=R(),Array.isArray(window.bisphosTherapyPoints)||(window.bisphosTherapyPoints=[])}catch(i){y(i),window.bisphosTherapyPoints=[]}}window.bisphosAddTherapyPoint=V,window.refreshBisphosMonitor=function(){try{m()}catch(i){y(i)}},window.bisphosTherapyMonitorReloadFromStorage=function(){T(),m()},window.bisphosTherapyMonitorSetPoints=function(i){window.bisphosTherapyPoints=Array.isArray(i)?i.slice():[],P();try{m()}catch(t){y(t)}};/* P-PRZEJECIE-MODULY (2026-10-06): zapasowy odczyt punktow z sejfu bierze pacjenta sesji karty (zmienna okna panelu powloki moze jeszcze wskazywac poprzedniego - P-POWLOKA-ID) i odrzuca wynik, gdy pacjent zmienil sie w trakcie odczytu. Po zmianie punktow w innej ramce rusza z opoznieniem, jak po wczytaniu pacjenta. Wczesniej wczytanie C na Start (punkty C = []) uruchamialo tu odczyt pacjenta A i zapis jego punktow do wspolnego stanu C. */function Bpm_pacjent_bisphosTherapyPoints(){try{return window.sessionStorage&&window.sessionStorage.getItem("vildaCurrentPatientId")||window._vildaCurrentPatientId||null}catch{return window._vildaCurrentPatientId||null}}function I(){try{if((window.bisphosTherapyPoints||[]).length)return;var i=null;try{i=Bpm_pacjent_bisphosTherapyPoints()}catch{i=null}if(!i||i==="__vilda_activity__"||i==="__vilda_external__")return;var t=window.VildaVault;if(!t||typeof t.isUnlocked!="function"||!t.isUnlocked()||typeof t.getPatient!="function")return;Promise.resolve(t.getPatient(i)).then(function(n){if(Bpm_pacjent_bisphosTherapyPoints()!==i)return;if(!(window.bisphosTherapyPoints||[]).length){var o=n&&n.snapshots&&n.snapshots[0],e=o&&o.payload&&o.payload.bisphosTherapyPoints;if(Array.isArray(e)&&e.length){window.bisphosTherapyPoints=e.slice(),P();try{m()}catch(a){y(a)}}}}).catch(function(n){y(n)})}catch(n){y(n)}}/* P-WYLOGUJ-PYTANIE: pola niedodanej wizyty; po dodaniu punktu sa puste. */var Wpola=["bisphosMonWeight","bisphosMonDate","bisphosMonInfusion","bisphosMonLsZ","bisphosMonTblhZ","bisphosMonFractures","bisphosMonHeightSds","bisphosMonVas"];function O(){T(),m(),I();var W=f("bisphosMonitorSection");W&&(W.vildaUnsaved=function(){return Wpola.some(function(D){var L=f(D);return!!L&&L.value.trim()!==""})});try{document.addEventListener("vilda:patient-loaded",function(){setTimeout(I,350)})}catch{}try{window.addEventListener("storage",function(i){if(!(i&&i.key&&i.key!==E)){T();try{m()}catch(t){y(t)}(window.bisphosTherapyPoints||[]).length||setTimeout(I,350)}})}catch{}try{(window.bisphosTherapyPoints||[]).length||setTimeout(function(){if(!(window.bisphosTherapyPoints||[]).length){T();try{m()}catch{}(window.bisphosTherapyPoints||[]).length||I()}},600)}catch{}}typeof window<"u"&&typeof window.vildaOnReady=="function"?window.vildaOnReady("bisphos-therapy-monitor:init",O):typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",O):O())})();
