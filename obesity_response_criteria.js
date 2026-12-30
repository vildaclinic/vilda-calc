(function(){"use strict";var d=[{drugKey:"wegovy",substanceKey:"semaglutide",match:/wegovy|semaglutyd|semaglutide/i,groups:[{id:"wegovy-12-17",label:"Wegovy 12–17 l.",ageMin:12,ageMaxExcl:18,windowWeeks:12,windowAnchor:"dawka-podtrzymujaca",titrationWeeksNominal:16,dawkiPodtrzymujaceMg:[2.4,7.2],maksDawkaTolerowana:!0,zdanieBezDawki:"Jeśli niższa dawka jest maksymalną tolerowaną, ChPL każe ocenić leczenie po 12 tyg. jej stosowania — decyduje lekarz.",zdanieNizszaDawka:"Jeśli to maksymalna dawka tolerowana, ChPL każe przerwać leczenie i poddać je ocenie, gdy BMI nie spadło o co najmniej 5%.",zdanieWiekszaDawka:"ChPL nie zaleca u młodzieży dawek większych niż 2,4 mg na tydzień.",metric:"bmiPct",thresholdPct:5,hardStop:!0,rule:"redukcja BMI ≥5% po 12 tyg. dawki 2,4 mg/tydz. (lub maks. tolerowanej) — inaczej odstawić i ponownie ocenić",ponownaOcena:!0,zdanie:"Młodzież: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI o co najmniej 5% po 12 tyg. stosowania dawki 2,4 mg (lub maks. tolerowanej) — ChPL, pkt 4.1."},{id:"wegovy-adult",label:"Wegovy dorośli",ageMin:18,ageMaxExcl:null,windowWeeks:null,windowAnchor:null,metric:"clinical",thresholdPct:null,hardStop:!1,rule:"ChPL nie podaje dla dorosłych progu skuteczności ani terminu oceny — o kontynuacji decyduje ocena kliniczna",zdanie:"Dorośli: ChPL nie podaje progu skuteczności ani terminu oceny odpowiedzi — o kontynuacji decyduje ocena kliniczna."}]},{drugKey:"saxenda",substanceKey:"liraglutide",match:/saxenda|liraglutyd|liraglutide/i,groups:[{id:"saxenda-6-11",label:"Saxenda 6–11 l. (UE/EMA)",ageMin:6,ageMaxExcl:12,windowWeeks:12,windowAnchor:"dawka-podtrzymujaca",titrationWeeksNominal:4,dawkiPodtrzymujaceMg:[3],maksDawkaTolerowana:!0,zdanieBezDawki:"Jeśli niższa dawka jest maksymalną tolerowaną, ChPL każe ocenić leczenie po 12 tyg. jej stosowania — decyduje lekarz.",zdanieNizszaDawka:"Jeśli to maksymalna dawka tolerowana, ChPL każe przerwać leczenie i poddać je ocenie, gdy ani BMI, ani Z-score BMI nie spadły o co najmniej 4%.",metric:"bmiPctOrZscore",thresholdPct:4,hardStop:!0,rule:"redukcja BMI lub Z-score BMI o ≥4% po 12 tyg. dawki 3,0 mg/d (lub maks. tolerowanej) — inaczej odstawić i ponownie ocenić",ponownaOcena:!0,zdanie:"Dzieci 6–11 lat: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI lub Z-score BMI o co najmniej 4% po 12 tyg. stosowania dawki 3,0 mg/dobę (lub maks. tolerowanej) — ChPL, pkt 4.1."},{id:"saxenda-12-17",label:"Saxenda 12–17 l.",ageMin:12,ageMaxExcl:18,windowWeeks:12,windowAnchor:"dawka-podtrzymujaca",titrationWeeksNominal:4,dawkiPodtrzymujaceMg:[3],maksDawkaTolerowana:!0,zdanieBezDawki:"Jeśli niższa dawka jest maksymalną tolerowaną, ChPL każe ocenić leczenie po 12 tyg. jej stosowania — decyduje lekarz.",zdanieNizszaDawka:"Jeśli to maksymalna dawka tolerowana, ChPL każe przerwać leczenie i poddać je ocenie, gdy ani BMI, ani Z-score BMI nie spadły o co najmniej 4%.",metric:"bmiPctOrZscore",thresholdPct:4,hardStop:!0,rule:"redukcja BMI lub Z-score BMI o ≥4% po 12 tyg. dawki 3,0 mg/d (lub maks. tolerowanej) — inaczej odstawić i ponownie ocenić",ponownaOcena:!0,zdanie:"Młodzież 12–17 lat: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI lub Z-score BMI o co najmniej 4% po 12 tyg. stosowania dawki 3,0 mg/dobę (lub maks. tolerowanej) — ChPL, pkt 4.1."},{id:"saxenda-adult",label:"Saxenda dorośli",ageMin:18,ageMaxExcl:null,windowWeeks:12,windowAnchor:"dawka-podtrzymujaca",titrationWeeksNominal:4,dawkiPodtrzymujaceMg:[3],maksDawkaTolerowana:!1,zdanieBezDawki:"ChPL: jeśli po zwiększeniu dawki lek jest źle tolerowany przez kolejne 2 tygodnie, należy rozważyć zakończenie leczenia.",metric:"massPct",thresholdPct:5,hardStop:!0,rule:"redukcja początkowej masy ciała ≥5% po 12 tyg. stosowania dawki 3,0 mg/dobę — inaczej leczenie należy przerwać",zdanie:"Dorośli: leczenie należy przerwać, jeśli po 12 tyg. stosowania dawki 3,0 mg/dobę nie stwierdzono zmniejszenia początkowej masy ciała o co najmniej 5% — ChPL, pkt 4.1."}]},{drugKey:"mysimba",substanceKey:"naltrexone_bupropion",match:/mysimba|naltrekson|naltrexone|bupropion/i,zdaniePacjentaBezKryterium:"Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie.",groups:[{id:"mysimba-adult",label:"Mysimba dorośli",ageMin:18,ageMaxExcl:null,windowWeeks:16,windowAnchor:"start",metric:"massPct",thresholdPct:5,hardStop:!0,rule:"redukcja początkowej masy ciała ≥5% po 16 tyg. — inaczej lek należy odstawić; następnie konieczność dalszego stosowania weryfikuje się raz w roku, a po upływie roku leczenie należy przerwać, jeśli nie utrzymano utraty co najmniej 5% początkowej masy ciała",zdanie:"Lek należy odstawić po 16 tyg. stosowania, jeśli masa ciała nie zmniejszyła się o co najmniej 5% początkowej masy ciała; konieczność dalszego stosowania weryfikuje się następnie raz w roku, a po upływie roku leczenie należy przerwać, jeśli nie utrzymano utraty co najmniej 5% początkowej masy ciała — ChPL, pkt 4.1 i 4.2.",zdaniePacjenta:"Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie. Lek odstawia się, jeśli masa ciała nie zmniejszyła się o co najmniej 5% masy początkowej."}]},{drugKey:"mounjaro",substanceKey:"tirzepatide",match:/mounjaro|tirzepatyd|tirzepatide/i,groups:[{id:"mounjaro-adult",label:"Mounjaro dorośli",ageMin:18,ageMaxExcl:null,windowWeeks:null,windowAnchor:null,metric:"clinical",thresholdPct:null,hardStop:!1,rule:"ChPL nie podaje we wskazaniu kontroli masy ciała progu skuteczności ani terminu oceny — o kontynuacji decyduje ocena kliniczna",zdanie:"ChPL nie podaje we wskazaniu kontroli masy ciała progu skuteczności ani terminu oceny odpowiedzi — o kontynuacji decyduje ocena kliniczna."}]}];function w(r,n){for(var a=String(r??"")+" "+String(n??""),e=0;e<d.length;e++)if(d[e].match.test(a))return d[e];return null}function y(r,n){if(!r||!Array.isArray(r.groups))return null;var a=Number(n);if(!isFinite(a)||a<0)return null;for(var e=0;e<r.groups.length;e++){var t=r.groups[e],l=t.ageMin==null?-1/0:t.ageMin,i=t.ageMaxExcl==null?1/0:t.ageMaxExcl;if(a>=l&&a<i)return t}return null}function p(r,n,a){var e=w(r,n);if(!e)return null;var t=y(e,a);return t?{drugKey:e.drugKey,substanceKey:e.substanceKey,group:t}:null}/* P-KOTWICA (2026-09-20, akceptacja w\u0142a\u015Bciciela): okno oceny liczy si\u0119 OD KOTWICY GRUPY, a nie zawsze od w\u0142\u0105czenia leczenia. Do SW 1.1.10 evaluate() bra\u0142o `weeks` od wo\u0142aj\u0105cego i por\u00F3wnywa\u0142o je z windowWeeks NIE CZYTAJ\u0104C windowAnchor \u2014 a jedyny wo\u0142aj\u0105cy (Karta Pacjenta, vilda_auth_ui.js) liczy tygodnie OD W\u0141\u0104CZENIA. Dla liraglutydu, kt\u00F3rego ChPL kotwiczy ocen\u0119 w dawce podtrzymuj\u0105cej 3,0 mg/dob\u0119, twardy werdykt \u201Enale\u017Cy przerwa\u0107\u201D zapada\u0142 o ok. 4 tygodnie za wcze\u015Bnie; dla semaglutydu u m\u0142odzie\u017Cy \u2014 o 16 tygodni. Kotwica RZECZYWISTA (weeksFromAnchor, data osi\u0105gni\u0119cia dawki podtrzymuj\u0105cej) wygrywa zawsze. Bez niej u\u017Cywamy NOMINALNEGO czasu zwi\u0119kszania dawki z danych grupy \u2014 i znaczymy to w wyniku (anchorMode:"nominalna"), \u017Ceby warstwa UI mog\u0142a nazwa\u0107 za\u0142o\u017Cenie. ChPL dopuszcza \u201Emaks. tolerowan\u0105\u201D dawk\u0119, wi\u0119c u pacjenta, kt\u00F3ry przesta\u0142 zwi\u0119ksza\u0107 wcze\u015Bniej, kotwica nominalna jest P\u00D3\u0179NIEJSZA ni\u017C rzeczywista \u2014 czyli myli si\u0119 w stron\u0119 ostro\u017Cniejsz\u0105. Z32 (2026-12-23): u pacjenta, który zwi\u0119ksza dawk\u0119 WOLNIEJ, jest odwrotnie \u2014 kotwica nominalna jest za wczesna. Dlatego bez dawki z wpis\u00F3w (okno z oknoOceny albo weeksFromAnchor) nie daje ju\u017C \u201Eodstawi\u0107\u201D ani oceny z bmiSDS, najwy\u017Cej \u201Epr\u00F3g osi\u0105gni\u0119ty\u201D. */function ka(a,e){var w=typeof e.weeks=="number"&&isFinite(e.weeks)&&e.weeks>=0?e.weeks:null;if((a.windowAnchor||null)!=="dawka-podtrzymujaca")return{tygodnie:w,tryb:"start",odWlaczenia:w};var x=typeof e.weeksFromAnchor=="number"&&isFinite(e.weeksFromAnchor)&&e.weeksFromAnchor>=0?e.weeksFromAnchor:null;if(x!=null)return{tygodnie:x,tryb:"rzeczywista",odWlaczenia:w};var q=a.titrationWeeksNominal;if(w!=null&&typeof q=="number"&&isFinite(q))return{tygodnie:w-q,tryb:"nominalna",odWlaczenia:w,titracjaNominalna:q};return{tygodnie:null,tryb:"brak-kotwicy",odWlaczenia:w};}function f(r,n){if(!r||!r.group)return null;var a=r.group,e=n||{},t={group:a,drugKey:r.drugKey,thresholdPct:a.thresholdPct,windowWeeks:a.windowWeeks};if(a.metric==="clinical")return u(t,{status:"clinical"});var O=e.okno&&a.windowAnchor==="dawka-podtrzymujaca"?e.okno:null,K=O?{tygodnie:O.tygodnieNaDawce,tryb:"rzeczywista",odWlaczenia:O.tygodnieLeczenia}:ka(a,e),l=K.tygodnie;t.windowAnchor=a.windowAnchor||null;t.anchorMode=K.tryb;t.weeksFromStart=K.odWlaczenia;K.titracjaNominalna!=null&&(t.titrationWeeksNominal=K.titracjaNominalna);if(O){t.okno=O;t.powod=O.powod;if(!O.otwarte)return ocenaPrzedOknem(t,a,e,O)}if(l==null)return u(t,{status:"insufficient-data",reason:K.tryb==="brak-kotwicy"?"okno oceny liczy si\u0119 od dawki podtrzymuj\u0105cej \u2014 brak daty jej osi\u0105gni\u0119cia i nieznany nominalny czas zwi\u0119kszania dawki":"brak dat wizyt (tygodnie od w\u0142\u0105czenia nieznane)"});if(a.windowWeeks!=null&&l<a.windowWeeks)return u(t,{status:"before-window",weeks:l,weeksLeft:a.windowWeeks-l});var bezDawki=K.tryb==="nominalna"?u(t,{status:"insufficient-data",powod:"brak-okna",reason:"nie wiadomo, od kiedy pacjent stosuje dawk\u0119 podtrzymuj\u0105c\u0105"}):null,i=null,s=null;if(a.metric==="massPct")i=m(e.massPct),s="massPct";else if(a.metric==="bmiPct")i=m(e.bmiPct),s="bmiPct";else if(a.metric==="bmiPctOrZscore"){/* P-BMI-3 (decyzja 9): ramie z-score przyjmuje BEZWZGLEDNA zmiane bmiSDS (bmiSdsDelta), nie wzgledna w % \u2014 przy SDS bliskim 0 lub ujemnym procent byl nieinterpretowalny (spadek z +0,2 do +0,1 = -50 %). ChPL nie podaje progu bezwzglednego dla z-score, wiec to ramie nigdy nie daje automatycznego \u201Epass"/\u201Efail": gdy BMI w % nie osiaga progu, a bmiSDS spada (albo znany jest tylko bmiSDS), wynik to \u201Eclinical-zscore" \u2014 decyzja lekarza. Stare pole bmiZscorePct nie jest czytane. */var o=m(e.bmiPct),c=m(e.bmiSdsDelta);if(o==null&&c==null)i=null;else if(o!=null&&o<=-a.thresholdPct+1e-9)i=o,s="bmiPct";else if(c!=null&&(o==null||c<0))return bezDawki||u(t,{status:"clinical-zscore",weeks:l,achievedPct:o,achievedSdsDelta:c,metVia:"bmiSdsDelta"});else i=o,s="bmiPct";i!=null&&(t.achievedSdsDelta=c)}if(i==null)return u(t,{status:"insufficient-data",weeks:l,reason:a.metric==="massPct"?"Brakuje masy cia\u0142a przy W\u0142\u0105czeniu albo na wizycie":"Brakuje masy cia\u0142a lub wzrostu przy W\u0142\u0105czeniu albo na wizycie"});/* 1e-9: dokładne 5% (112 → 106,4 kg) wychodzi z dzielenia jako 4,999999999999995 (P-OTYLOSC-PROG-DOKLADNY). */var k=i<=-a.thresholdPct+1e-9;return k?u(t,{status:"pass",weeks:l,achievedPct:i,metVia:s}):bezDawki||(/* Mysimba: „odstawić” dopiero po pełnych 112 dniach od Włączenia (decyzja właściciela 2026-12-24) */a.windowAnchor==="start"&&m(e.pelneTygodnie)!=null&&e.pelneTygodnie<a.windowWeeks?u(t,{status:"before-window",weeks:e.pelneTygodnie,weeksLeft:a.windowWeeks-e.pelneTygodnie}):null)||u(t,{status:a.hardStop?"fail-stop":"fail-benefit-risk",weeks:l,achievedPct:i,metVia:s})}function m(r){return typeof r=="number"&&isFinite(r)?r:null}function u(r,n){var a={},e;for(e in r)a[e]=r[e];for(e in n)a[e]=n[e];return a}/* P-CHPL: ten modul jest JEDYNYM zrodlem zdan o ocenie odpowiedzi. Warstwa UI (obesity_therapy.js) nie trzyma wlasnych kopii tych tekstow — czyta je stad, zeby dwie warstwy nie mogly powiedziec lekarzowi dwoch roznych rzeczy o odstawieniu leku. */function zdaniaLeku(nazwa){var L=w(nazwa,"");if(!L||!Array.isArray(L.groups))return[];var out=[];return L.groups.forEach(function(G){G&&G.zdanie&&out.push(G.zdanie)}),out}/* Z10 (2026-12-16): zdania dla pacjenta o ocenie odpowiedzi („Zalecenia dla pacjenta” w DocPro) też stoją tylko tutaj — pole zdaniePacjenta grupy. Wiek (decyzja właściciela 2026-12-16, PR #1321): przy znanym wieku zdanie grupy tego wieku; wiek poza grupami leku (Mysimba poniżej 18 lat — ChPL nie podaje tam kryterium) — zdaniePacjentaBezKryterium leku, bez progu; wiek nieznany (nie liczba) — zdania wszystkich grup, jak u dorosłego. */function zdaniaPacjentaLeku(nazwa,wiek){var L=w(nazwa,"");if(!L||!Array.isArray(L.groups))return[];if(typeof wiek=="number"&&isFinite(wiek)){var G=y(L,wiek);if(G)return G.zdaniePacjenta?[G.zdaniePacjenta]:[];return L.zdaniePacjentaBezKryterium?[L.zdaniePacjentaBezKryterium]:[]}var out=[];return L.groups.forEach(function(G){G&&G.zdaniePacjenta&&out.push(G.zdaniePacjenta)}),out}function zdanieGrupy(nazwa,wiek){var k=p(nazwa,"",wiek);return k&&k.group&&k.group.zdanie?k.group.zdanie:null}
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
   jak w Karcie pacjenta: z dat obu punktów, a bez nich z różnicy wieku (miesiące × 4,345). Okno ocenia
   oknoOceny() (niżej), od Z32 z dawki we wpisach: gdy jest zamknięte, liczy się ostatni punkt („za wcześnie”),
   a o wzrost nie prosimy. Wynik niesie to okno (`okno`), jego datę (oknoOdISO), datę wg schematu (schematOdISO, do
   konfliktu wersji wpisu) i prosOWzrost. Moduł niczego nie zapisuje i nie zmienia progów ani okien ChPL. */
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
/* P-OCENA-OD-DAWKI (Z32, przyjęte przez właściciela 2026-12-23): ChPL liczy 12 tygodni od dawki podtrzymującej, a do Z32
   aplikacja zakładała, że pacjent doszedł do niej wg schematu (Saxenda 4 tyg., Wegovy 12–17 l. 16 tyg.). U pacjenta, który
   zwiększał dawkę wolniej, „odstawić” padało za wcześnie. Teraz datę bierze się z pola „Dawka” wpisów. Dotyczy czterech grup
   z windowAnchor "dawka-podtrzymujaca"; Mysimba liczy okno od Włączenia (oknoOdWlaczenia), a oceny kliniczne jak dotąd.

   Jedno źródło: oknoOceny() zwraca gotowy stan, powód, dawkę, tygodnie i daty. Karta, „+ Kontynuacja” i „Postępy”
   tylko je pokazują. Reguły:
     - okres na dawce liczy się od pierwszego wpisu z nią w ostatnim nieprzerwanym okresie; pusta dawka nie przerywa;
     - niższa dawka przerywa okres we wpisach PRZED ocenianym. Dawka ocenianego wpisu obowiązuje dopiero od jego dnia, a pomiar
       z tego dnia pokazuje skutek poprzedniej, więc pełnych 12 tygodni nie unieważnia (także „0 mg” przy Zakończeniu);
     - 12 tygodni to pełne 84 dni, a okno nie otwiera się przed schematem ChPL (16. tydz. Saxenda, 28. tydz. Wegovy
       12–17 l.) — więc „odstawić” nigdy nie pada wcześniej niż przed Z32;
     - gdy z wpisów nie wiadomo, od kiedy trwa ta dawka (pola puste albo nieczytelne; wpis bez daty, a z wieku pacjenta też nie
       wynika pełne 12 tygodni): „za mało danych”, nigdy „odstawić”;
     - dzieci i młodzież na tej samej niższej dawce co najmniej 84 dni: osobny stan. ChPL dopuszcza „maksymalną dawkę
       tolerowaną”, a z wpisów nie wiadomo, czy to ona — decyduje lekarz. Niższą dawkę musi potwierdzić późniejszy wpis
       z jakąkolwiek dawką: w czasie zwiększania puste pole nie znaczy „bez zmian”;
     - pełny okres, po którym dawkę zmniejszono, nie ginie (pelnyOkres): 12 tygodni minęło, więc „za wcześnie” byłoby
       nieprawdą, a o dalszym leczeniu decyduje lekarz. Po powrocie do pełnej dawki 12 tygodni liczy się od nowa. */

/* Dawka z pola tekstowego wpisu. Czytelna tylko wtedy, gdy cały tekst to jedna liczba z opcjonalnym „1 x”, „mg”, „s.c.”
   i częstością: „1,8 → 3,0 mg” albo „3,0 mg nietolerowane, 2,4” nie mówią, co pacjent bierze. Sam skrót „tydz.”, „tyg.”
   albo „dz.” jest częstością tylko zaraz po „mg”: „3 tyg.” to czas, a nie dawka. */
var Od_WZOR = /^(?:1\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(?:mg(?:\s*(?:tydz|tyg|dz)\.?$|\.?(?:\s*s\.?c\.?)?))?(?:\s*(?:\/|na|co|(?:1\s*)?raz(?:\s+(?:na|w))?|1\s*[x×]\s*(?:\/|na|w)?)\s*(?:1\s*)?(?:tydzie[nń]|tygodniowo\.?|tygodniu|tydz\.?|tyg\.?|7\s*dni|dob[eę]|dzie[nń]|dziennie\.?|24\s*h|dz?\.?)|\s*(?:tygodniowo|dziennie)\.?)?$/i;
/* Zero zapisane słowem albo w tabletkach (P-OTYLOSC-PRZERWA, decyzja właściciela 2026-12-28): „odstawiono” (-y, -a, -e) i „0 tabl.”
   z częstością jak przy mg czyta się jak „0 mg”. Tylko gdy to cały tekst pola: „nie odstawiono”, „odstawiono 4 tabl., teraz 2”
   i „0 mg (przerwa)” zostają nieczytelne. */
var Od_ODSTAWIONO = /^odstawion[oyae]\.?$/i, Od_ZERO_TABL = /^(0(?:[.,]0+)?)\s*(?:tabl?|tabletek|tabletk[aię])(?![a-ząćęłńóśźż])\.?/i;
/** Jak poprawić nieczytelną dawkę. Bez liczby w przykładzie: czytałaby się jak podpowiedź dawki, której pacjent nie bierze. */
var jakWpisacDawke = "Wpisz samą dawkę z „mg”, bez dopisków; przerwę w leczeniu jako „0 mg”.";
/** → { rodzaj: "podtrzymujaca" | "inna" | "nieczytelna" | "pusta", mg, tekst }. Liczba większa niż dawka podtrzymująca i spoza
    listy („30 mg” zamiast „3,0 mg”) to pomyłka w zapisie, więc też „nieczytelna”, a nie dawka zmniejszona. */
function czytajDawke(grupa, tekst) {
  var t = String(tekst == null ? "" : tekst).trim(), lista = (grupa && grupa.dawkiPodtrzymujaceMg) || [];
  if (!t) return { rodzaj: "pusta", mg: null, tekst: "" };
  var m = Od_WZOR.exec(t.replace(Od_ZERO_TABL, "$1 mg")), mg = m ? parseFloat(m[1].replace(",", ".")) : Od_ODSTAWIONO.test(t) ? 0 : null;
  if (mg == null) return { rodzaj: "nieczytelna", mg: null, tekst: t };
  if (lista.length && mg > lista[0] && lista.indexOf(mg) < 0) return { rodzaj: "nieczytelna", mg: null, tekst: t, spozaChpl: true };
  return { rodzaj: lista.indexOf(mg) >= 0 ? "podtrzymujaca" : "inna", mg: mg, tekst: t };
}
function Od_mg(mg) {
  var t = String(mg);
  return (mg === 0 || t.indexOf(".") >= 0 ? t : t + ".0").replace(".", ",") + " mg";
}
function Od_opis(d, p) {
  return { rodzaj: d.rodzaj, mg: d.mg, mgTekst: d.mg == null ? "" : Od_mg(d.mg), tekst: d.tekst, dateISO: p.dateISO || null, punkt: p };
}
/** Opis dawki podtrzymującej z okresu od wpisu `od` do wpisu `doWpisu`; okresTekst obejmuje też zmianę 2,4 na 7,2 mg. */
function Od_okres(lista, dawki, od, doWpisu) {
  var mg = dawki.slice(od, doWpisu + 1).filter(function (d) { return d.rodzaj === "podtrzymujaca"; }).map(function (d) { return d.mg; });
  var min = Math.min.apply(null, mg), jedna = mg.every(function (x) { return x === min; });
  return u(Od_opis(dawki[od], lista[od]), { okresTekst: (jedna ? "" : "co najmniej ") + Od_mg(min) });
}
function Od_iso(ms, dni) {
  var d = new Date(ms);
  d.setDate(d.getDate() + dni);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
/* Dni, które na pewno minęły między wpisami. Bez dat — z wieku, o miesiąc mniej niż różnica pełnych miesięcy: „14 l. 2 mies.”
   i „14 l. 5 mies.” mogą dzielić niewiele ponad 2 miesiące. */
function Od_dni(a, b) {
  if (a === b) return 0;
  var x = Pw_ms(a.dateISO), y = Pw_ms(b.dateISO);
  if (x != null && y != null && y >= x) return Math.round((y - x) / 864e5);
  var m = Pw_mies(b) - Pw_mies(a);
  return m > 0 ? Math.floor((m - 1) * 30.4375) : null;
}
/** Czy z wpisu da się policzyć wynik wg kryterium grupy: masa u dorosłego, BMI u dziecka. */
function Od_pomiar(grupa, p) {
  return grupa.metric === "massPct" ? Number(p.weight) > 0 : Pw_bmi(p) != null;
}
/** Okno liczone od Włączenia (Mysimba, 16 tyg. = 112 dni): pełne tygodnie, które na pewno minęły do wpisu, i dzień, w którym
    okno się otwiera (null bez daty Włączenia). `tygodnieOceny` zaokrągla, więc 109. dzień był już „16. tygodniem” i „odstawić”
    padało trzy dni za wcześnie. Null dla pozostałych grup. */
function oknoOdWlaczenia(kryterium, start, p) {
  var g = kryterium && kryterium.group;
  if (!g || g.windowAnchor !== "start" || g.windowWeeks == null || !start || !p || p === start) return null;
  var dni = Od_dni(start, p), s0 = Pw_ms(start.dateISO);
  return { pelneTygodnie: dni == null ? null : Math.floor(dni / 7), oknoOdISO: s0 == null ? null : Od_iso(s0, 7 * g.windowWeeks) };
}
/** Pełne tygodnie między wpisami do zdań Karty; bez dat z różnicy wieku, tak jak tygodnie leczenia. */
function Od_tyg(a, b) {
  var t = tygodnieOceny(a, b);
  return a === b ? 0 : t.zWieku || t.tygodnie == null ? t.tygodnie : Math.floor(Od_dni(a, b) / 7);
}
/** Indeks wpisu, od którego nieprzerwanie trwają dawki spełniające `pasuje` (−1: żaden). Wpisy od indeksu `dzienOceny`
    (oceniany i inne z tego samego dnia) okresu nie przerywają: ich dawka obowiązuje dopiero od tego dnia. */
function Od_poczatek(dawki, pasuje, dzienOceny) {
  var od = -1;
  dawki.forEach(function (d, j) {
    if (d.rodzaj === "pusta") return;
    if (pasuje(d)) od = od < 0 ? j : od;
    else if (j < dzienOceny) od = -1;
  });
  return od;
}
/** Ta sama niższa dawka przez pełne 12 tygodni do ostatniego wpisu z jakąkolwiek dawką: ostatnia wpisana, a gdy zmniejszono ją
    dopiero w dniu oceny — poprzednia (zwiększona tego dnia nie była maksymalną tolerowaną). „0 mg” to przerwa w leczeniu, a nie
    dawka. Inaczej null. */
function Od_nizsza(lista, dawki, P, dzienOceny, okno) {
  var znana = function (przed) {
    for (var j = przed - 1; j >= 0; j--) if (dawki[j].rodzaj !== "pusta") return j;
    return -1;
  };
  var a = znana(dawki.length), b = znana(dzienOceny), wynik = null;
  [a, b >= 0 && dawki[b].mg > dawki[a].mg ? b : -1].forEach(function (j) {
    if (wynik || j < 0 || dawki[j].rodzaj !== "inna" || !(dawki[j].mg > 0)) return;
    var od = Od_poczatek(dawki, function (d) { return d.mg === dawki[j].mg; }, dzienOceny);
    if (Od_dni(lista[od], lista[a]) >= okno) wynik = u(Od_opis(dawki[od], lista[od]), { tygodnie: Od_tyg(lista[od], P) });
  });
  return wynik;
}
/** Okno oceny wg ChPL dla wpisu `oceniany` (domyślnie ostatniego). `punkty` — punkty cyklu w kolejności, od Włączenia.
    Null: grupa bez okna od dawki podtrzymującej albo pusta lista — ocena jak dotąd. Stany i powody (do evaluate: `okno`):
      "otwarte" (powod null) — można orzekać;
      "za-wczesnie": "niepelne-tygodnie" (oknoOdISO zawsze znane), "dawka-nieosiagnieta", "dawka-zmniejszona";
      "za-malo-danych": "samo-wlaczenie", "bez-dawek", "dawka-nieaktualna" (niższa dawka sprzed co najmniej 12 tyg., potem same
        puste pola), "dawka-nieczytelna", "bez-daty" (dwa ostatnie: wpisDoPoprawy);
      "nizsza-dawka" (ocenia lekarz): "dawka-nieosiagnieta" albo "dawka-zmniejszona". Niesie nizszaDawka (dzieci i młodzież od
        12 tyg. na niższej dawce), pelnyOkres (każda grupa: pełne 12 tyg. minęło przed zmniejszeniem dawki) albo oba.
    pelnyOkres: `dawka` — wpis początkowy, `zmiana` — wpis ze zmianą dawki, `pomiar` — wpis, z którego bierze się wynik tego okresu
    (null: brak pomiaru); dzień, w którym minęło 12 tygodni, stoi w oknoOd…, jak przy oknie otwartym. */
function oknoOceny(kryterium, punkty, oceniany) {
  var g = kryterium && kryterium.group;
  var lista = Array.isArray(punkty) ? punkty.filter(function (p) { return p && typeof p === "object"; }) : [];
  if (!g || g.windowAnchor !== "dawka-podtrzymujaca" || !Array.isArray(g.dawkiPodtrzymujaceMg) || !lista.length) return null;
  var ip = lista.indexOf(oceniany);
  if (ip < 0) ip = lista.length - 1;
  var start = lista[0], P = lista[ip], koniec = P.type === "end";
  var oknoDni = 7 * g.windowWeeks, schematDni = 7 * g.titrationWeeksNominal;
  var dawki = lista.slice(0, ip + 1).map(function (p) { return czytajDawke(g, p.dose); });
  // „Odstawiono” albo „0 mg” przy Zakończeniu to koniec leczenia, a nie dawka.
  if (koniec && (dawki[ip].rodzaj === "nieczytelna" || dawki[ip].mg === 0)) dawki[ip] = czytajDawke(g, "");
  var pusta = function (d) { return d.rodzaj === "pusta"; };
  var pelna = function (d) { return d.rodzaj === "podtrzymujaca"; };
  var pelnaMoze = function (d) { return pelna(d) || d.rodzaj === "nieczytelna"; };
  var datowany = function (p) { return Pw_ms(p.dateISO) != null; };
  var tenSamDzien = function (p, q) { return datowany(p) && Pw_ms(p.dateISO) === Pw_ms(q.dateISO); };
  // Z dawek wpisanych jednego dnia liczy się ostatnia: poprzedniej pacjent nie stosował ani dnia.
  dawki = dawki.map(function (d, j) {
    return dawki.some(function (x, n) { return n > j && !pusta(x) && tenSamDzien(lista[n], lista[j]); }) ? czytajDawke(g, "") : d;
  });
  var dzienOceny = ip; // pierwszy wpis z dnia oceny
  while (dzienOceny > 1 && tenSamDzien(lista[dzienOceny - 1], P)) dzienOceny--;
  var k = ip; // ostatni wpis z dawką
  while (k >= 0 && pusta(dawki[k])) k--;
  var ost = k < 0 ? null : dawki[k];

  // Termin wg schematu minął najpóźniej we wpisie q; pełny okres: także 12 tygodni pełnej dawki od wpisu j. Bez dat i bez pewnego
  // czasu z wieku Od_dni daje null, czyli „nie minęło”.
  var poTerminie = function (q) { return Od_dni(start, lista[q]) - schematDni >= oknoDni; };
  var pelnyOd = function (j, q) { return Od_dni(lista[j], lista[q]) >= oknoDni && poTerminie(q); };
  var dniLeczenia = Od_dni(start, P), poSchemacie = poTerminie(ip);
  var od = Od_poczatek(dawki, pelna, dzienOceny), dniNaDawce = od < 0 ? null : Od_dni(lista[od], P);
  var otwarte = od >= 0 && pelnyOd(od, ip);
  // Dawka zmniejszona przed upływem 12 tygodni kończy okres od razu: data „oceń od” byłaby nieprawdą. Zakończenie nie
  // ustala dawki na przyszłość, więc liczy się to, ile pacjent brał poprzednią.
  var zmniejszona = !otwarte && !koniec && !!ost && ost.rodzaj === "inna";
  if (zmniejszona) od = -1;
  var w = od < 0 ? null : lista[od];
  // Dzień leczenia, od którego liczy się 12 tygodni, gdyby okres zaczął się we wpisie j; null — bez dat nie wiadomo.
  var kotwica = function (j) {
    if (j === 0) return schematDni;
    return j > 0 && datowany(start) && datowany(lista[j]) ? Math.max(schematDni, Od_dni(start, lista[j])) : null;
  };
  // Nieczytelna dawka wstrzymuje ocenę, gdy jest ostatnia albo gdy po poprawieniu zmieniłaby datę okna.
  var odMoze = otwarte || zmniejszona ? -1 : Od_poczatek(dawki, pelnaMoze, dzienOceny), kOd = kotwica(od), kMoze = kotwica(odMoze);
  var nieczytelna = odMoze >= 0 && (od < 0 || ost.rodzaj === "nieczytelna" || (odMoze < od && (kOd == null || kMoze == null || kMoze < kOd)));

  // Pierwszy wpis z ostatnią dawką bez przerwy na inną.
  var odOst = ost && ost.mg != null ? Od_poczatek(dawki.slice(0, k + 1), function (d) { return d.mg === ost.mg; }, ip + 1) : -1;

  var stan, powod = null, wpis = null, nizsza = null, pelny = null;
  if (ip === 0) {
    stan = "za-malo-danych";
    powod = "samo-wlaczenie";
  } else if (otwarte) {
    stan = "otwarte";
  } else if (dawki.slice(1).every(pusta) && (pusta(dawki[0]) || (dawki[0].rodzaj === "inna" && poSchemacie))) {
    // Sama dawka początkowa z Włączenia po czasie na jej zwiększenie nie mówi, co pacjent bierze.
    stan = "za-malo-danych";
    powod = "bez-dawek";
  } else if (nieczytelna) {
    stan = "za-malo-danych";
    powod = "dawka-nieczytelna";
    for (var j = od < 0 || ost.rodzaj === "nieczytelna" ? ip : od; !wpis; j--) if (dawki[j].rodzaj === "nieczytelna") wpis = lista[j];
  } else if (w) {
    wpis = [w, start, P].filter(function (p) { return !datowany(p); })[0] || (dniNaDawce == null ? w : null);
    stan = wpis ? "za-malo-danych" : "za-wczesnie";
    powod = wpis ? "bez-daty" : "niepelne-tygodnie";
  } else {
    // Ostatni pełny okres sprzed zmniejszenia dawki. Wynik z wpisu, na którym ją zmieniono, a gdy nie ma na nim pomiaru
    // (dziecko bez wzrostu) — z wcześniejszego, ale po upływie 12 tygodni.
    // Termin wg schematu sprawdza się na dzień oceny, a nie zmniejszenia: pełne 12 tygodni liczy się także u pacjenta, który
    // doszedł do pełnej dawki szybciej i zmniejszył ją przed tym terminem.
    var pelne12 = function (j, x) { return Od_dni(lista[j], lista[x]) >= oknoDni; };
    for (var q = 0, p0 = -1, zm = -1, doDnia = poSchemacie ? dzienOceny : 0; q < doDnia; q++) {
      if (pusta(dawki[q])) continue;
      if (pelna(dawki[q])) { p0 = p0 < 0 ? q : p0; continue; }
      if (p0 >= 0 && pelne12(p0, q)) {
        od = p0;
        zm = q;
        pelny = { dawka: Od_okres(lista, dawki, p0, q), zmiana: lista[q], pomiar: null };
        for (var n = q; !pelny.pomiar && n > p0 && pelne12(p0, n); n--) if (Od_pomiar(g, lista[n])) pelny.pomiar = lista[n];
      }
      p0 = -1;
    }
    kOd = kotwica(od);
    // Zmniejszona przed terminem wg schematu: „minęło” mówi o 12 tygodniach od wpisu z dawką.
    if (pelny && !poTerminie(zm) && kOd != null) kOd = Od_dni(start, lista[od]);
    nizsza = g.maksDawkaTolerowana && poSchemacie ? Od_nizsza(lista, dawki, P, dzienOceny, oknoDni) : null;
    stan = nizsza || pelny ? "nizsza-dawka" : "za-wczesnie";
    powod = dawki.some(pelna) ? "dawka-zmniejszona" : "dawka-nieosiagnieta";
    // Dawkę zmniejszono (wcześniej albo w dniu oceny) albo dziecko stale bierze tę samą niższą, a jeden zapis (dawka nieczytelna albo
    // wpis bez daty, także Włączenie) nie pozwala wykluczyć, że pełne 12 tygodni minęło: „za wcześnie” mogłoby być nieprawdą, więc
    // prośba o poprawienie tego wpisu.
    var moze = function (j, x, dni) {
      return datowany(lista[j]) && datowany(lista[x]) ? Od_dni(lista[j], lista[x]) >= dni : (Pw_mies(lista[x]) - Pw_mies(lista[j]) + 1) * 30.4375 >= dni;
    };
    var doPoprawy = function (j, x) {
      if (stan !== "za-wczesnie" || j < 0 || !moze(j, x, oknoDni)) return;
      var niecz = lista.slice(j, x).filter(function (_p, n) { return dawki[j + n].rodzaj === "nieczytelna"; })[0];
      wpis = niecz || [lista[j], lista[x]].concat(poSchemacie ? [] : [start, P]).filter(function (p) { return !datowany(p); })[0] || null;
      if (wpis) { stan = "za-malo-danych"; powod = niecz ? "dawka-nieczytelna" : "bez-daty"; }
    };
    if (moze(0, ip, schematDni + oknoDni)) {
      for (var r = 0, m0 = -1; r <= ip; r++) {
        if (pusta(dawki[r])) continue;
        if (pelnaMoze(dawki[r])) { m0 = m0 < 0 ? r : m0; continue; }
        doPoprawy(m0, r);
        m0 = -1;
      }
      if (g.maksDawkaTolerowana && ost.rodzaj === "inna" && ost.mg > 0)
        doPoprawy(Od_poczatek(dawki.slice(0, k + 1), function (d) { return d.mg === ost.mg || d.rodzaj === "nieczytelna"; }, k + 1), k);
    }
    // Same puste pola po ostatniej dawce: dorosły mógł od niej dojść do 12 tygodni pełnej dawki, a dziecko — do 12 tygodni tej samej.
    if (stan === "za-wczesnie" && !koniec && k < ip && poSchemacie && Od_dni(lista[g.maksDawkaTolerowana ? odOst : k], P) >= oknoDni) {
      stan = "za-malo-danych";
      powod = "dawka-nieaktualna";
    }
  }

  var t = tygodnieOceny(start, P), s0 = Pw_ms(start.dateISO), dzien = kOd == null ? null : kOd + oknoDni;
  // Dziecko na niższej dawce: dzień, od którego ocenia lekarz, jeżeli dawka się nie zmieni (czasNaOcene).
  var kNizsza = g.maksDawkaTolerowana && ost && ost.rodzaj === "inna" && ost.mg > 0 && datowany(P) ? kotwica(odOst) : null;
  return {
    stan: stan,
    powod: powod,
    otwarte: otwarte,
    schematOtwarty: Pw_okno(g, t.tygodnie), // liczone jak przed Z32: od niego zależy „kontynuować leczenie”
    dawka: w ? Od_okres(lista, dawki, od, ip) : null,
    wymaganaDawka: { mg: g.dawkiPodtrzymujaceMg[0], mgTekst: Od_mg(g.dawkiPodtrzymujaceMg[0]) },
    ostatniaDawka: ost ? u(Od_opis(ost, lista[k]), { odISO: (odOst >= 0 && lista[odOst].dateISO) || null }) : null,
    nizszaDawka: nizsza,
    pelnyOkres: pelny,
    wpisDoPoprawy: wpis,
    // Pierwszy wpis z nieczytelną dawką, gdy pełnej nie odczytano w żadnym: „nie ma” i „nie osiągnięto” mogłyby być nieprawdą.
    nieodczytana: powod === "dawka-nieosiagnieta" ? lista.filter(function (_p, n) { return dawki[n] && dawki[n].rodzaj === "nieczytelna"; })[0] || null : null,
    tygodnieNaDawce: w ? Od_tyg(w, P) : null,
    naDawceZWieku: !!w && w !== P && !(datowany(w) && datowany(P)),
    tygodnieLeczenia: t.tygodnie,
    zWieku: t.zWieku,
    oknoOdISO: dzien != null && s0 != null ? Od_iso(s0, dzien) : null,
    oknoOdDnia: dzien,
    oknoOdTygodnia: dzien == null ? null : Math.ceil(dzien / 7),
    czekaNaSchemat: kOd != null && kOd === schematDni && (od === 0 || Od_dni(start, lista[od]) < schematDni),
    nizszaOdISO: kNizsza != null && s0 != null ? Od_iso(s0, kNizsza + oknoDni) : null,
    schematOdISO: s0 != null ? Od_iso(s0, schematDni + oknoDni) : null,
    schematOdTygodnia: g.titrationWeeksNominal + g.windowWeeks,
    zwiekszanieWgSchematu: dniLeczenia != null && dniLeczenia <= schematDni
  };
}
/** Termin oceny już minął, a wpisu z tego czasu nie ma: ocena liczy się na dzień ostatniego wpisu, więc „oceń od 14.09.2026”
    po 14.09 byłoby nieprawdą. U dziecka na niższej dawce tak samo mija 12 tygodni tej dawki (nizszaOdISO) — także wtedy, gdy
    trzeba poprawić wpis sprzed jej zmniejszenia (wpisDoPoprawy), bo na nowym wpisie i tak oceni lekarz. Tylko dla trwającego
    cyklu. `dzis` — data (Date albo RRRR-MM-DD), domyślnie bieżąca. */
function czasNaOcene(okno, dzis) {
  var od = !okno ? null : okno.stan === "za-wczesnie" ? okno.oknoOdISO || okno.nizszaOdISO : okno.wpisDoPoprawy ? okno.nizszaOdISO : null;
  if (!od) return false;
  var t = dzis == null ? Date.now() : typeof dzis === "string" ? Pw_ms(dzis.slice(0, 10)) : Number(dzis);
  return t != null && isFinite(t) && t >= Pw_ms(od);
}
var Od_STATUS = { "za-wczesnie": "before-window", "za-malo-danych": "insufficient-data", "nizsza-dawka": "lower-dose" };
var Od_BRAK = {
  "samo-wlaczenie": "brak wpisu kontrolnego po Włączeniu",
  "bez-dawek": "we wpisach nie ma dawki",
  "dawka-nieaktualna": "ostatnia dawka we wpisach jest sprzed co najmniej 12 tygodni",
  "dawka-nieczytelna": "nie odczytano dawki z wpisu",
  "bez-daty": "wpis nie ma daty, więc nie wiadomo, od kiedy liczyć ocenę"
};
/** evaluate(), gdy okno z wpisów jest zamknięte. Próg osiągnięty to „kontynuować leczenie” w tych samych przypadkach co przed
    Z32: ChPL każe przerwać leczenie przy braku efektu, a tu efekt jest. */
function ocenaPrzedOknem(t, a, e, O) {
  var z = m(a.metric === "massPct" ? e.massPct : e.bmiPct), via = a.metric === "massPct" ? "massPct" : "bmiPct";
  var w = { weeks: O.tygodnieNaDawce, achievedPct: z, metVia: z != null ? via : null };
  if (a.metric === "bmiPctOrZscore") w.achievedSdsDelta = m(e.bmiSdsDelta);
  w.status = O.schematOtwarty && z != null && z <= -a.thresholdPct + 1e-9 ? "pass" : Od_STATUS[O.stan];
  if (w.status === "insufficient-data") w.reason = Od_BRAK[O.powod];
  return u(t, w);
}
function punktOceny(kryterium, punkty) {
  var lista = Array.isArray(punkty) ? punkty.filter(function (p) { return p && typeof p === "object"; }) : [];
  var start = lista.length ? lista[0] : null;
  var ostatni = lista.length ? lista[lista.length - 1] : null;
  var t = tygodnieOceny(start, ostatni);
  var w = {
    punkt: ostatni, tryb: "ostatni", metrykaBmi: false, ostatniZeWzrostem: null, tygodnie: t.tygodnie, zWieku: t.zWieku,
    oknoOdTygodnia: null, oknoOdISO: null, schematOdISO: null, okno: oknoOceny(kryterium, lista, ostatni), prosOWzrost: false
  };
  var g = kryterium && kryterium.group, O = w.okno;
  if (!ostatni || !O || (g.metric !== "bmiPct" && g.metric !== "bmiPctOrZscore")) return w;
  w.metrykaBmi = true;
  w.oknoOdTygodnia = O.oknoOdTygodnia;
  w.oknoOdISO = O.oknoOdISO;
  w.schematOdISO = O.schematOdISO;
  for (var i = lista.length - 1; i >= 1; i--) if (Pw_bmi(lista[i]) != null) { w.ostatniZeWzrostem = lista[i]; break; }
  if (lista.length < 2 || (Pw_bmi(ostatni) != null && Pw_bmi(start) != null)) return w;
  if (!O.schematOtwarty) return w;
  var z = w.ostatniZeWzrostem, b0 = Pw_bmi(start);
  if (b0 != null && z) {
    var Z = oknoOceny(kryterium, lista, z), prog = (Pw_bmi(z) / b0 - 1) * 100 <= -g.thresholdPct + 1e-9;
    // Starszy pomiar nie może dać oceny, której nie dałby ostatni wpis ze wzrostem: ten sam stan i ten sam okres na dawce.
    // Próg osiągnięty w oknie wg schematu liczy się jak przed Z32.
    var dO = O.otwarte ? O.dawka : O.nizszaDawka, dZ = Z.otwarte ? Z.dawka : Z.nizszaDawka;
    var tenSamOkres = O.stan === Z.stan && !!dO && !!dZ && dO.punkt === dZ.punkt;
    if (Z.schematOtwarty && (prog || tenSamOkres)) {
      w.punkt = z;
      w.tryb = "ostatni-ze-wzrostem";
      w.tygodnie = Z.tygodnieLeczenia;
      w.zWieku = Z.zWieku;
      w.okno = Z;
      return w;
    }
  }
  if (O.otwarte) {
    w.punkt = null;
    w.tryb = b0 == null ? "brak-wzrostu-wlaczenia" : "potrzebny-wzrost";
  }
  // Przy niższej dawce ocenia lekarz, ale i on potrzebuje BMI. Przed oknem o wzrost nie prosimy; wynik pełnego okresu sprzed
  // zmniejszenia dawki ma już swój pomiar.
  w.prosOWzrost = b0 != null && Pw_bmi(ostatni) == null && (O.otwarte || !!O.nizszaDawka);
  return w;
}
var g={CRITERIA:d,resolveDrug:w,pickGroup:y,getCriterion:p,evaluate:f,zdaniaLeku:zdaniaLeku,zdanieGrupy:zdanieGrupy,zdaniaPacjentaLeku:zdaniaPacjentaLeku,punktOceny:punktOceny,tygodnieOceny:tygodnieOceny,czytajDawke:czytajDawke,jakWpisacDawke:jakWpisacDawke,oknoOceny:oknoOceny,oknoOdWlaczenia:oknoOdWlaczenia,czasNaOcene:czasNaOcene};try{Object.freeze(g)}catch{}typeof window<"u"?window.ObesityResponseCriteria=g:typeof globalThis<"u"&&(globalThis.ObesityResponseCriteria=g)})();
