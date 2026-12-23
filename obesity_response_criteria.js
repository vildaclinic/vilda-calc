(function(){"use strict";var d=[{drugKey:"wegovy",substanceKey:"semaglutide",match:/wegovy|semaglutyd|semaglutide/i,groups:[{id:"wegovy-12-17",label:"Wegovy 12–17 l.",ageMin:12,ageMaxExcl:18,windowWeeks:12,windowAnchor:"dawka-podtrzymujaca",titrationWeeksNominal:16,metric:"bmiPct",thresholdPct:5,hardStop:!0,rule:"redukcja BMI ≥5% po 12 tyg. dawki 2,4 mg/tydz. (lub maks. tolerowanej) — inaczej odstawić i ponownie ocenić",zdanie:"Młodzież: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI o co najmniej 5% po 12 tyg. stosowania dawki 2,4 mg (lub maks. tolerowanej) — ChPL, pkt 4.1."},{id:"wegovy-adult",label:"Wegovy dorośli",ageMin:18,ageMaxExcl:null,windowWeeks:null,windowAnchor:null,metric:"clinical",thresholdPct:null,hardStop:!1,rule:"ChPL nie podaje dla dorosłych progu skuteczności ani terminu oceny — o kontynuacji decyduje ocena kliniczna",zdanie:"Dorośli: ChPL nie podaje progu skuteczności ani terminu oceny odpowiedzi — o kontynuacji decyduje ocena kliniczna."}]},{drugKey:"saxenda",substanceKey:"liraglutide",match:/saxenda|liraglutyd|liraglutide/i,groups:[{id:"saxenda-6-11",label:"Saxenda 6–11 l. (UE/EMA)",ageMin:6,ageMaxExcl:12,windowWeeks:12,windowAnchor:"dawka-podtrzymujaca",titrationWeeksNominal:4,metric:"bmiPctOrZscore",thresholdPct:4,hardStop:!0,rule:"redukcja BMI ≥4% po 12 tyg. dawki 3,0 mg/d (lub maks. tolerowanej); ChPL dopuszcza też kryterium BMI z-score — bez progu bezwzględnego, ΔbmiSDS do oceny klinicznej",zdanie:"Dzieci 6–11 lat: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI lub Z-score BMI o co najmniej 4% po 12 tyg. stosowania dawki 3,0 mg/dobę (lub maks. tolerowanej) — ChPL, pkt 4.1."},{id:"saxenda-12-17",label:"Saxenda 12–17 l.",ageMin:12,ageMaxExcl:18,windowWeeks:12,windowAnchor:"dawka-podtrzymujaca",titrationWeeksNominal:4,metric:"bmiPctOrZscore",thresholdPct:4,hardStop:!0,rule:"redukcja BMI ≥4% po 12 tyg. dawki 3,0 mg/d (lub maks. tolerowanej); ChPL dopuszcza też kryterium BMI z-score — bez progu bezwzględnego, ΔbmiSDS do oceny klinicznej",zdanie:"Młodzież 12–17 lat: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI lub Z-score BMI o co najmniej 4% po 12 tyg. stosowania dawki 3,0 mg/dobę (lub maks. tolerowanej) — ChPL, pkt 4.1."},{id:"saxenda-adult",label:"Saxenda dorośli",ageMin:18,ageMaxExcl:null,windowWeeks:12,windowAnchor:"dawka-podtrzymujaca",titrationWeeksNominal:4,metric:"massPct",thresholdPct:5,hardStop:!0,rule:"redukcja początkowej masy ciała ≥5% po 12 tyg. stosowania dawki 3,0 mg/dobę — inaczej leczenie należy przerwać",zdanie:"Dorośli: leczenie należy przerwać, jeśli po 12 tyg. stosowania dawki 3,0 mg/dobę nie stwierdzono zmniejszenia początkowej masy ciała o co najmniej 5% — ChPL, pkt 4.1."}]},{drugKey:"mysimba",substanceKey:"naltrexone_bupropion",match:/mysimba|naltrekson|naltrexone|bupropion/i,zdaniePacjentaBezKryterium:"Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie.",groups:[{id:"mysimba-adult",label:"Mysimba dorośli",ageMin:18,ageMaxExcl:null,windowWeeks:16,windowAnchor:"start",metric:"massPct",thresholdPct:5,hardStop:!0,rule:"redukcja początkowej masy ciała ≥5% po 16 tyg. — inaczej lek należy odstawić; następnie konieczność dalszego stosowania weryfikuje się raz w roku, a po upływie roku leczenie należy przerwać, jeśli nie utrzymano utraty co najmniej 5% początkowej masy ciała",zdanie:"Lek należy odstawić po 16 tyg. stosowania, jeśli masa ciała nie zmniejszyła się o co najmniej 5% początkowej masy ciała; konieczność dalszego stosowania weryfikuje się następnie raz w roku, a po upływie roku leczenie należy przerwać, jeśli nie utrzymano utraty co najmniej 5% początkowej masy ciała — ChPL, pkt 4.1 i 4.2.",zdaniePacjenta:"Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie. Lek odstawia się, jeśli masa ciała nie zmniejszyła się o co najmniej 5% masy początkowej."}]},{drugKey:"mounjaro",substanceKey:"tirzepatide",match:/mounjaro|tirzepatyd|tirzepatide/i,groups:[{id:"mounjaro-adult",label:"Mounjaro dorośli",ageMin:18,ageMaxExcl:null,windowWeeks:null,windowAnchor:null,metric:"clinical",thresholdPct:null,hardStop:!1,rule:"ChPL nie podaje we wskazaniu kontroli masy ciała progu skuteczności ani terminu oceny — o kontynuacji decyduje ocena kliniczna",zdanie:"ChPL nie podaje we wskazaniu kontroli masy ciała progu skuteczności ani terminu oceny odpowiedzi — o kontynuacji decyduje ocena kliniczna."}]}];function w(r,n){for(var a=String(r??"")+" "+String(n??""),e=0;e<d.length;e++)if(d[e].match.test(a))return d[e];return null}function y(r,n){if(!r||!Array.isArray(r.groups))return null;var a=Number(n);if(!isFinite(a)||a<0)return null;for(var e=0;e<r.groups.length;e++){var t=r.groups[e],l=t.ageMin==null?-1/0:t.ageMin,i=t.ageMaxExcl==null?1/0:t.ageMaxExcl;if(a>=l&&a<i)return t}return null}function p(r,n,a){var e=w(r,n);if(!e)return null;var t=y(e,a);return t?{drugKey:e.drugKey,substanceKey:e.substanceKey,group:t}:null}/* P-KOTWICA (2026-09-20, akceptacja w\u0142a\u015Bciciela): okno oceny liczy si\u0119 OD KOTWICY GRUPY, a nie zawsze od w\u0142\u0105czenia leczenia. Do SW 1.1.10 evaluate() bra\u0142o `weeks` od wo\u0142aj\u0105cego i por\u00F3wnywa\u0142o je z windowWeeks NIE CZYTAJ\u0104C windowAnchor \u2014 a jedyny wo\u0142aj\u0105cy (Karta Pacjenta, vilda_auth_ui.js) liczy tygodnie OD W\u0141\u0104CZENIA. Dla liraglutydu, kt\u00F3rego ChPL kotwiczy ocen\u0119 w dawce podtrzymuj\u0105cej 3,0 mg/dob\u0119, twardy werdykt \u201Enale\u017Cy przerwa\u0107\u201D zapada\u0142 o ok. 4 tygodnie za wcze\u015Bnie; dla semaglutydu u m\u0142odzie\u017Cy \u2014 o 16 tygodni. Kotwica RZECZYWISTA (weeksFromAnchor, data osi\u0105gni\u0119cia dawki podtrzymuj\u0105cej) wygrywa zawsze. Bez niej u\u017Cywamy NOMINALNEGO czasu zwi\u0119kszania dawki z danych grupy \u2014 i znaczymy to w wyniku (anchorMode:"nominalna"), \u017Ceby warstwa UI mog\u0142a nazwa\u0107 za\u0142o\u017Cenie. ChPL dopuszcza \u201Emaks. tolerowan\u0105\u201D dawk\u0119, wi\u0119c u pacjenta, kt\u00F3ry przesta\u0142 zwi\u0119ksza\u0107 wcze\u015Bniej, kotwica nominalna jest P\u00D3\u0179NIEJSZA ni\u017C rzeczywista \u2014 czyli myli si\u0119 w stron\u0119 ostro\u017Cniejsz\u0105. */function ka(a,e){var w=typeof e.weeks=="number"&&isFinite(e.weeks)&&e.weeks>=0?e.weeks:null;if((a.windowAnchor||null)!=="dawka-podtrzymujaca")return{tygodnie:w,tryb:"start",odWlaczenia:w};var x=typeof e.weeksFromAnchor=="number"&&isFinite(e.weeksFromAnchor)&&e.weeksFromAnchor>=0?e.weeksFromAnchor:null;if(x!=null)return{tygodnie:x,tryb:"rzeczywista",odWlaczenia:w};var q=a.titrationWeeksNominal;if(w!=null&&typeof q=="number"&&isFinite(q))return{tygodnie:w-q,tryb:"nominalna",odWlaczenia:w,titracjaNominalna:q};return{tygodnie:null,tryb:"brak-kotwicy",odWlaczenia:w};}function f(r,n){if(!r||!r.group)return null;var a=r.group,e=n||{},t={group:a,drugKey:r.drugKey,thresholdPct:a.thresholdPct,windowWeeks:a.windowWeeks};if(a.metric==="clinical")return u(t,{status:"clinical"});var K=ka(a,e),l=K.tygodnie;t.windowAnchor=a.windowAnchor||null;t.anchorMode=K.tryb;t.weeksFromStart=K.odWlaczenia;K.titracjaNominalna!=null&&(t.titrationWeeksNominal=K.titracjaNominalna);if(l==null)return u(t,{status:"insufficient-data",reason:K.tryb==="brak-kotwicy"?"okno oceny liczy si\u0119 od dawki podtrzymuj\u0105cej \u2014 brak daty jej osi\u0105gni\u0119cia i nieznany nominalny czas zwi\u0119kszania dawki":"brak dat wizyt (tygodnie od w\u0142\u0105czenia nieznane)"});if(a.windowWeeks!=null&&l<a.windowWeeks)return u(t,{status:"before-window",weeks:l,weeksLeft:a.windowWeeks-l});var i=null,s=null;if(a.metric==="massPct")i=m(e.massPct),s="massPct";else if(a.metric==="bmiPct")i=m(e.bmiPct),s="bmiPct";else if(a.metric==="bmiPctOrZscore"){/* P-BMI-3 (decyzja 9): ramie z-score przyjmuje BEZWZGLEDNA zmiane bmiSDS (bmiSdsDelta), nie wzgledna w % \u2014 przy SDS bliskim 0 lub ujemnym procent byl nieinterpretowalny (spadek z +0,2 do +0,1 = -50 %). ChPL nie podaje progu bezwzglednego dla z-score, wiec to ramie nigdy nie daje automatycznego \u201Epass"/\u201Efail": gdy BMI w % nie osiaga progu, a bmiSDS spada (albo znany jest tylko bmiSDS), wynik to \u201Eclinical-zscore" \u2014 decyzja lekarza. Stare pole bmiZscorePct nie jest czytane. */var o=m(e.bmiPct),c=m(e.bmiSdsDelta);if(o==null&&c==null)i=null;else if(o!=null&&o<=-a.thresholdPct+1e-9)i=o,s="bmiPct";else if(c!=null&&(o==null||c<0))return u(t,{status:"clinical-zscore",weeks:l,achievedPct:o,achievedSdsDelta:c,metVia:"bmiSdsDelta"});else i=o,s="bmiPct";i!=null&&(t.achievedSdsDelta=c)}if(i==null)return u(t,{status:"insufficient-data",weeks:l,reason:"brak metryki wiod\u0105cej ("+a.metric+")"});/* 1e-9: dokładne 5% (112 → 106,4 kg) wychodzi z dzielenia jako 4,999999999999995 (P-OTYLOSC-PROG-DOKLADNY). */var k=i<=-a.thresholdPct+1e-9;return k?u(t,{status:"pass",weeks:l,achievedPct:i,metVia:s}):u(t,{status:a.hardStop?"fail-stop":"fail-benefit-risk",weeks:l,achievedPct:i,metVia:s})}function m(r){return typeof r=="number"&&isFinite(r)?r:null}function u(r,n){var a={},e;for(e in r)a[e]=r[e];for(e in n)a[e]=n[e];return a}/* P-CHPL: ten modul jest JEDYNYM zrodlem zdan o ocenie odpowiedzi. Warstwa UI (obesity_therapy.js) nie trzyma wlasnych kopii tych tekstow — czyta je stad, zeby dwie warstwy nie mogly powiedziec lekarzowi dwoch roznych rzeczy o odstawieniu leku. */function zdaniaLeku(nazwa){var L=w(nazwa,"");if(!L||!Array.isArray(L.groups))return[];var out=[];return L.groups.forEach(function(G){G&&G.zdanie&&out.push(G.zdanie)}),out}/* Z10 (2026-12-16): zdania dla pacjenta o ocenie odpowiedzi („Zalecenia dla pacjenta” w DocPro) też stoją tylko tutaj — pole zdaniePacjenta grupy. Wiek (decyzja właściciela 2026-12-16, PR #1321): przy znanym wieku zdanie grupy tego wieku; wiek poza grupami leku (Mysimba poniżej 18 lat — ChPL nie podaje tam kryterium) — zdaniePacjentaBezKryterium leku, bez progu; wiek nieznany (nie liczba) — zdania wszystkich grup, jak u dorosłego. */function zdaniaPacjentaLeku(nazwa,wiek){var L=w(nazwa,"");if(!L||!Array.isArray(L.groups))return[];if(typeof wiek=="number"&&isFinite(wiek)){var G=y(L,wiek);if(G)return G.zdaniePacjenta?[G.zdaniePacjenta]:[];return L.zdaniePacjentaBezKryterium?[L.zdaniePacjentaBezKryterium]:[]}var out=[];return L.groups.forEach(function(G){G&&G.zdaniePacjenta&&out.push(G.zdaniePacjenta)}),out}function zdanieGrupy(nazwa,wiek){var k=p(nazwa,"",wiek);return k&&k.group&&k.group.zdanie?k.group.zdanie:null}
/* P-OTYLOSC-WZROST (etap 1 projektu „Leczenie otyłości — wpisy poza wizytą”, decyzje właściciela
   2026-11-17/18). Rodzic co miesiąc przysyła masę dziecka, a wzrostu nie mierzy się co miesiąc, więc
   punkt „Kontynuacja” może nie mieć wzrostu. Grupy ChPL dzieci oceniają odpowiedź z BMI (Wegovy 12–17 l.:
   redukcja BMI; Saxenda 6–17 l.: BMI lub BMI z-score), a bez wzrostu BMI punktu nie istnieje.
   punktOceny(kryterium, punkty) mówi, z którego punktu cyklu liczyć ocenę wg ChPL:
     - „ostatni” — jak dotąd: ostatni punkt (grupy z oceną z masy albo kliniczną, ostatni punkt ze wzrostem,
       okno oceny jeszcze zamknięte w ostatnim punkcie albo za mało danych o czasie leczenia);
     - „ostatni-ze-wzrostem” — ostatni punkt nie ma wzrostu, a okno trwa: ocena z ostatniego punktu ze
       wzrostem (BMI), jeśli i on leży w oknie oceny;
     - „potrzebny-wzrost” — okno trwa, a żaden punkt w oknie nie ma wzrostu: ocena wstrzymana (punkt: null);
     - „brak-wzrostu-wlaczenia” — okno trwa, a Włączenie nie ma wzrostu (BMI odniesienia): ocena wstrzymana.
   Wzrost zmierzony przez rodzica albo pacjenta wolno użyć do oceny (decyzja właściciela 2026-11-17).
   `punkty` to punkty cyklu w kolejności, od Włączenia (punkty[0] = punkt odniesienia). Tygodnie liczą się
   jak w Karcie pacjenta: z dat obu punktów, a bez nich z różnicy wieku (miesiące × 4,345). Okno ocenia ta
   sama funkcja kotwicy co evaluate() (ka) — także nominalny czas zwiększania dawki. Moduł niczego nie
   zapisuje i nie zmienia progów ani okien ChPL. */
function Pw_ms(t) {
  try {
    var a = String(t == null ? "" : t).trim();
    if (!a) return null;
    var n, r, o, l = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a);
    if (l) { n = +l[1]; r = +l[2]; o = +l[3]; }
    else {
      l = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(a);
      if (!l) return null;
      n = +l[3]; r = +l[2]; o = +l[1];
    }
    if (!(n >= 1900 && n <= 2200 && r >= 1 && r <= 12 && o >= 1 && o <= 31)) return null;
    var d = new Date(n, r - 1, o);
    return d.getFullYear() === n && d.getMonth() === r - 1 && d.getDate() === o ? d.getTime() : null;
  } catch (_e) {
    return null;
  }
}
function Pw_mies(p) {
  return Math.round(((p && p.ageYears) || 0) * 12 + ((p && p.ageMonths) || 0));
}
/* BMI punktu tak jak w Karcie (An): z masy i wzrostu, a bez nich z zapisanego BMI. */
function Pw_bmi(p) {
  var a = p && Number(p.weight), h = p && Number(p.height);
  if (a > 0 && h > 0) return a / Math.pow(h / 100, 2);
  return p && typeof p.bmi === "number" && isFinite(p.bmi) && p.bmi > 0 ? p.bmi : null;
}
function tygodnieOceny(start, p) {
  if (!start || !p || p === start) return { tygodnie: null, zWieku: false };
  var a = Pw_ms(start.dateISO), b = Pw_ms(p.dateISO);
  if (a != null && b != null && b >= a) return { tygodnie: Math.round((b - a) / (7 * 24 * 3600 * 1e3)), zWieku: false };
  var F = Pw_mies(p) - Pw_mies(start);
  return F > 0 ? { tygodnie: Math.round(F * 4.345), zWieku: true } : { tygodnie: null, zWieku: false };
}
function Pw_okno(grupa, tygodnie) {
  var K = ka(grupa, { weeks: tygodnie });
  return K.tygodnie != null && (grupa.windowWeeks == null || K.tygodnie >= grupa.windowWeeks);
}
function punktOceny(kryterium, punkty) {
  var lista = Array.isArray(punkty) ? punkty.filter(function (p) { return p && typeof p === "object"; }) : [];
  var start = lista.length ? lista[0] : null;
  var ostatni = lista.length ? lista[lista.length - 1] : null;
  var t = tygodnieOceny(start, ostatni);
  var w = { punkt: ostatni, tryb: "ostatni", metrykaBmi: false, ostatniZeWzrostem: null, tygodnie: t.tygodnie, zWieku: t.zWieku, oknoOdTygodnia: null, oknoOdISO: null };
  var g = kryterium && kryterium.group;
  if (!ostatni || !g || (g.metric !== "bmiPct" && g.metric !== "bmiPctOrZscore")) return w;
  w.metrykaBmi = true;
  if (g.windowWeeks != null) {
    var nom = g.windowAnchor === "dawka-podtrzymujaca" ? g.titrationWeeksNominal : 0;
    if (typeof nom === "number" && isFinite(nom)) {
      w.oknoOdTygodnia = g.windowWeeks + nom;
      var s0 = Pw_ms(start.dateISO);
      if (s0 != null) {
        var d0 = new Date(s0);
        d0.setDate(d0.getDate() + 7 * w.oknoOdTygodnia);
        w.oknoOdISO = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0");
      }
    }
  }
  for (var i = lista.length - 1; i >= 1; i--) if (Pw_bmi(lista[i]) != null) { w.ostatniZeWzrostem = lista[i]; break; }
  if (lista.length < 2 || (Pw_bmi(ostatni) != null && Pw_bmi(start) != null)) return w;
  if (!Pw_okno(g, t.tygodnie)) return w;
  if (Pw_bmi(start) == null) {
    w.punkt = null;
    w.tryb = "brak-wzrostu-wlaczenia";
    return w;
  }
  var z = w.ostatniZeWzrostem;
  if (z) {
    var tz = tygodnieOceny(start, z);
    if (Pw_okno(g, tz.tygodnie)) {
      w.punkt = z;
      w.tryb = "ostatni-ze-wzrostem";
      w.tygodnie = tz.tygodnie;
      w.zWieku = tz.zWieku;
      return w;
    }
  }
  w.punkt = null;
  w.tryb = "potrzebny-wzrost";
  return w;
}
var g={CRITERIA:d,resolveDrug:w,pickGroup:y,getCriterion:p,evaluate:f,zdaniaLeku:zdaniaLeku,zdanieGrupy:zdanieGrupy,zdaniaPacjentaLeku:zdaniaPacjentaLeku,punktOceny:punktOceny,tygodnieOceny:tygodnieOceny};try{Object.freeze(g)}catch{}typeof window<"u"?window.ObesityResponseCriteria=g:typeof globalThis<"u"&&(globalThis.ObesityResponseCriteria=g)})();
