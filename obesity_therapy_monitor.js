(function(){"use strict";var B="OBESITY_THERAPY_POINTS";function d(t){try{window.console&&console.debug&&console.debug("[obesity-monitor]",t&&t.message?t.message:t)}catch{}}function G(){try{return typeof window<"u"&&window.VildaPersistence||null}catch{return null}}function nt(){try{var t=G();if(t&&typeof t.readModuleJSON=="function"){var e=t.readModuleJSON(B,[]);return Array.isArray(e)?e:[]}}catch(n){d(n)}return[]}function rt(t){try{var e=G();e&&typeof e.writeModuleJSON=="function"&&e.writeModuleJSON(B,Array.isArray(t)?t:[],{force:!0})}catch(n){d(n)}}function c(t){return typeof document<"u"?document.getElementById(t):null}function x(t){var e=c(t);if(!e)return NaN;var n=String(e.value==null?"":e.value).trim().replace(",",".");return n===""?NaN:parseFloat(n)}function J(t){var e=c(t);return e?String(e.value==null?"":e.value).trim():""}function F(t,e){return t==null||!isFinite(t)?"\u2014":(+Number(t).toFixed(e)).toString().replace(".",",")}function it(t){if(t==null||!isFinite(t))return"\u2014";var t9i=Math.abs(t).toFixed(1);return(parseFloat(t9i)===0?"":t>0?"+":"\u2212")+t9i.replace(".",",")+"%"}function at(t){if(t==null||!isFinite(t))return"\u2014";var t9a=Math.abs(t).toFixed(2);return(parseFloat(t9a)===0?"":t>0?"+":"\u2212")+t9a.replace(".",",")}function L(t,e){return!(t>0)||!(e>0)?null:t/Math.pow(e/100,2)}var g="";function ot(){var t=c("sex"),e=t?String(t.value||"").toUpperCase():"";return e==="M"||e==="F"?e:g==="M"||g==="F"?g:""}function U(){try{var t=c("sex"),e=t?String(t.value||"").toUpperCase():"";if(e==="M"||e==="F"){g=e;return}var n=null;try{n=window._vildaCurrentPatientId||window.sessionStorage&&window.sessionStorage.getItem("vildaCurrentPatientId")||null}catch{n=null}if(!n||n==="__vilda_activity__"||n==="__vilda_external__")return;var o=window.VildaVault;if(!o||typeof o.isUnlocked!="function"||!o.isUnlocked()||typeof o.getPatient!="function")return;Promise.resolve(o.getPatient(n)).then(function(r){var u=r&&r.snapshots&&r.snapshots[0],a=u&&u.payload&&u.payload.user?String(u.payload.user.sex||"").trim():"",s=a?/^(f|k)/i.test(a)||/female|kobiet|dziewcz/i.test(a)?"F":"M":"";if((s==="M"||s==="F")&&s!==g){g=s;try{l()}catch{}}}).catch(function(r){d(r)})}catch(r){d(r)}}function ut(t,e){try{if(t==null||!(t>0)||!(e>0)||e>=18)return null;var n=ot();if(n!=="M"&&n!=="F")return null;var o=typeof advHistoryGetPreferredSource=="function"?advHistoryGetPreferredSource():typeof window<"u"&&window.bmiSource?String(window.bmiSource).toUpperCase():"OLAF",Tb=typeof window<"u"&&window.VildaBmi;if(Tb&&typeof Tb.policz=="function"){/* P-BMI-3: BMI-SDS punktu z silnika \u2014 ta sama droga, co panel otylosci Karty (Mn). */var b=Tb.policz({bmi:t,plec:n,wiekMies:e*12,zrodlo:o});return typeof b.sds=="number"&&isFinite(b.sds)?b.sds:null}return null}catch(a){return d(a),null}}function H(t){var e=String(t??"").trim();if(!e)return null;var n=/^(\d{4})-(\d{2})-(\d{2})$/.exec(e);return n?K({y:+n[1],mo:+n[2],d:+n[3]}):(n=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(e),n?K({y:+n[3],mo:+n[2],d:+n[1]}):null)}function K(t){if(!t||!(t.y>=1900&&t.y<=2200)||!(t.mo>=1&&t.mo<=12)||!(t.d>=1&&t.d<=31))return null;var e=new Date(t.y,t.mo-1,t.d);return e.getFullYear()===t.y&&e.getMonth()===t.mo-1&&e.getDate()===t.d?t:null}function A(t){var e=H(t);return e?new Date(e.y,e.mo-1,e.d).getTime():null}function E(t){return(t<10?"0":"")+t}function st(t){var e=H(t);return e?e.y+"-"+E(e.mo)+"-"+E(e.d):""}function $(t){var e=H(t);return e?E(e.d)+"."+E(e.mo)+"."+e.y:""}function D(t){return Math.round((t&&t.ageYears||0)*12+(t&&t.ageMonths||0))}function dt(t){return D(t)/12}function ct(t){var e=D(t);if(!(e>0))return"\u2014";var n=Math.floor(e/12),o=(e%12+12)%12;return n+" l. "+o+" mies."}function lt(t){return t==="start"?"W\u0142\u0105czenie":t==="end"?"Zako\u0144czenie":"Kontynuacja"}function yt(t){return t==="start"?"s":t==="end"?"e":"c"}var ft="\u2013 wybierz \u2013";function f(t){var e=String(t??"").trim();return e===ft?"":e}function R(t){return(Array.isArray(t)?t:[]).map(function(e){if(!e||typeof e!="object")return e;var n=f(e.drug),o=f(e.substance);if(n===e.drug&&o===e.substance)return e;var r={};for(var u in e)r[u]=e[u];return r.drug=n,r.substance=o,r})}function Z(t){if(!t)return"";var e=String(t.value==null?"":t.value);if(!e)return"";var n=t.options&&t.selectedIndex>=0?t.options[t.selectedIndex]:null;return f(n&&n.text||e)}function ht(){var t=c("obesityMonDrug");if(t){var e=String(t.value==null?"":t.value);if(!e)return{substance:"",drug:""};var n=t.options&&t.selectedIndex>=0?t.options[t.selectedIndex]:null;return{substance:f(n&&n.getAttribute&&n.getAttribute("data-substance")||""),drug:f(n&&n.text||e)}}return{substance:Z(c("obesitySubstance")),drug:Z(c("obesityBrand"))}}function I(){return Array.isArray(window.obesityTherapyPoints)||(window.obesityTherapyPoints=[]),window.obesityTherapyPoints}function T(){try{rt(window.obesityTherapyPoints||[])}catch(t){d(t)}/* P-WERDYKT rata 7: karta porownania i inne konsumenty kontekstu odswiezaja sie po zmianie punktow */try{document.dispatchEvent(new CustomEvent("vilda:therapy-points-changed",{detail:{source:"obesity"}}))}catch{}}function q(t){try{window.VildaSaveStatusIndicator&&typeof window.VildaSaveStatusIndicator.notifyExternalChange=="function"&&window.VildaSaveStatusIndicator.notifyExternalChange(t)}catch{}}/* P-OTYLOSC-CYKLE rata 1 (decyzja wlasciciela 2026-09-30, rekomendacje D1–D8 projektu „Cykle leczenia otyłości”): reguly cykli leczenia (jedno Wlaczenie jako pierwszy punkt cyklu, jedno Zakonczenie jako ostatni, nowy cykl dopiero po Zakonczeniu, cykl bez Wlaczenia tylko swiadomie, Wlaczenie i Zakonczenie z data) pilnuje wspolny modul vilda_cykle_leczenia.js (window.VildaCykleLeczenia). Tu tylko wywolanie i komunikat W MIEJSCU PRZYCISKOW zamiast okienka alert. Bez modulu (np. nie wczytal sie) monitor dziala jak przed rata 1. */function Ck(t,e){try{var n=window.VildaCykleLeczenia;return n&&typeof n.sprawdz=="function"?n.sprawdz(I(),t,e||{}):null}catch(o){return d(o),null}}function Cm(t,e,n){var o=c("obesityTherapyActionMsg");if(!o){try{window.alert(e)}catch{}return}o.textContent="";o.className="obm-msg"+(t?" "+t:"");var r=document.createElement("span");r.className="obm-msg-t";r.textContent=e;o.appendChild(r);if(n&&n.length){var u=document.createElement("div");u.className="obm-msg-actions";n.forEach(function(a){var s=document.createElement("button");s.type="button";s.className="obm-msg-btn";s.textContent=a.label;s.addEventListener("click",a.run);u.appendChild(s)});o.appendChild(u)}o.hidden=!1}function Cc(){var t=c("obesityTherapyActionMsg");t&&(t.hidden=!0,t.textContent="",t.className="obm-msg")}/* D2: wizyta, ktora otwieralaby cykl bez Wlaczenia, nie zapisuje sie sama — lekarz wybiera: Wlaczenie albo swiadomie cykl bez Wlaczenia (leczenie rozpoczete poza monitorowaniem). */function Cw(t){Cm("warn",t.komunikat,[{label:t.cyklPoprzedni?"Zapisz jako Włączenie nowego cyklu":"Zapisz jako Włączenie",run:function(){vt("start")}},{label:"Cykl bez Włączenia — leczenie rozpoczęte poza monitorowaniem",run:function(){vt("continue",{bezWlaczenia:!0})}},{label:"Anuluj",run:Cc}])}/* Usuwanie: Zakonczenie miedzy cyklami nie znika po cichu (polaczyloby cykle), a usuniecie Wlaczenia mowi, co traci Karta pacjenta. */function Cd(t){Cc();if(Dzdwie(t))return;var e=Ck({rodzaj:"usun",id:t});if(e&&!e.ok){Cm("err",e.komunikat);return}var n=e&&e.potwierdz?e.potwierdz:"Usunąć ten punkt leczenia?";try{window.confirm(n)&&Q(t)}catch{Q(t)}}function vt(t,Co){if(!(t!=="start"&&t!=="continue"&&t!=="end")){/* OBESITY-EDIT-1: w trybie edycji te same trzy przyciski zapisuja zmiany — dzieki temu rodzaj wizyty da sie poprawic tym samym gestem, ktorym sie go nadaje, i nie da sie przez pomylke dodac duplikatu zamiast poprawic istniejacy punkt. */if(Es){Eb(t);return}Cc();var e=x("obesityAge"),n=x("obesityAgeMonths"),o=x("obesityWeight"),r=x("obesityHeight"),u=J("obesityDose"),a=st(J("obesityDate"));isFinite(n)||(n=0);var s=Math.round((isFinite(e)?e:0)*12+n);if(!isFinite(o)||!(o>0)||!(s>0)||!Hc()&&!(isFinite(r)&&r>0)){Cm("err",Hm("doda\u0107 punkt leczenia"));return}var Hz=Hw(J("obesityHeight"));if(Hz.blad){Cm("err",Hz.blad),Hf("obesityHeight");return}r=Hz.wzrost;var M=Eh();if(Lkbrak(u,M)){Lkodmowa(t);return}var i=L(o,r),Cp={id:"",type:t,ageYears:isFinite(e)?e:0,ageMonths:isFinite(n)?n:0,weight:o,height:r,bmi:i!=null?+i.toFixed(1):null,substance:M.substance,drug:M.drug,dose:u,dateISO:a},Cr=(Cp.id=Dznumer(Cp),Ck({rodzaj:"dodaj",punkt:Cp},{bezWlaczenia:!!(Co&&Co.bezWlaczenia)}));if(Cr&&!Cr.ok){Cr.wybor?Cw(Cr):(Cm("err",Cr.komunikat),Hk(Cr.kod));return}if(!Cr&&t==="start"&&!a){var h=!0;try{h=window.confirm('Punkt \u201EW\u0142\u0105czenie" bez daty wizyty \u2014 ocena odpowiedzi na leczenie (okna 12/16 tyg.) b\u0119dzie przybli\u017Cana z wieku (dok\u0142adno\u015B\u0107 ~miesi\u0105c). Doda\u0107 mimo to?')}catch{}if(!h)return}if(a){var b=A(a);if(b!=null&&b>Date.now()){var p=!0;try{p=window.confirm("Data wizyty ("+$(a)+") jest z przysz\u0142o\u015Bci. Doda\u0107 mimo to?")}catch{}if(!p)return}}Cr?window.obesityTherapyPoints=Cr.punkty:I().push(Cp),Lkzapas=null,T(),l(),q("obesity-point-added"),typeof Dzz=="function"&&Dzz({rodzaj:"dodaj",dane:Cp}),["obesityWeight","obesityHeight","obesityDate"].forEach(function(S){var k=c(S);k&&(k.value="")}),Fkopia(),CyS(),CsK()}}/* OBESITY-EDIT-1 (zgloszenie wlasciciela 2026-09-13): monitor pozwalal punkt tylko DODAC albo USUNAC. Poprawka literowki w masie oznaczala skasowanie wizyty i wpisanie jej od nowa — a to zrywa powiazania, bo skarbiec buduje z kazdego punktu wpis na osi czasu Karty Pacjenta podpiety przez obesityPointId. Dlatego edycja zachowuje ID. 
 * Ed() jest CZYSTA: dostaje liste, id i late, oddaje nowa liste albo powod odmowy. Dzieki temu reguly da sie zmierzyc bez przegladarki, a UI tylko ja wola. 
 * Co pilnuje: komplet wiek/masa/wzrost (jak przy dodawaniu), poprawny rodzaj wizyty, brak DRUGIEGO punktu "Wlaczenie" w tym samym cyklu leczenia (od P-OTYLOSC-CYKLE rata 1; kod bierze pierwszy start cyklu jako baseline — dwa starty po cichu przestawialyby punkt odniesienia calej oceny odpowiedzi na leczenie) oraz przeliczenie zapisanego bmi, ktore inaczej zostaloby stare i pojechalo takie w eksporcie. */function Ed(t,e,n){var o=Array.isArray(t)?t:[],r=String(e==null?"":e),u=n||{},a=-1,s;for(s=0;s<o.length;s++)if(o[s]&&String(o[s].id)===r){a=s;break}if(a<0)return{ok:!1,reason:"brak-punktu"};var h=u.type;if(h!=="start"&&h!=="continue"&&h!=="end")return{ok:!1,reason:"zly-rodzaj"};var b=Number(u.weight),p=u.height==null?NaN:Number(u.height),M=Math.round(Number(u.ageMonthsTotal)),Hv=arguments.length>3?arguments[3]:typeof window<"u"?window.VildaCykleLeczenia:null;/* P-OTYLOSC-WZROST: wzrost opcjonalny, gdy regu\u0142y zna modu\u0142 cykli (R9: W\u0142\u0105czenie i Zako\u0144czenie cyklu dziecka ze wzrostem); bez modu\u0142u \u2014 jak dot\u0105d. */isFinite(p)&&p>0||(p=null);if(!isFinite(b)||!(b>0)||!isFinite(M)||!(M>0)||p==null&&!(Hv&&typeof Hv.sprawdz=="function"))return{ok:!1,reason:"braki"};var i=L(b,p),y={},S;for(S in o[a])y[S]=o[a][S];y.id=o[a].id;y.type=h;y.ageYears=Math.floor(M/12);y.ageMonths=M%12;y.weight=b;y.height=p;y.bmi=i!=null?+i.toFixed(1):null;y.dose=String(u.dose==null?"":u.dose).trim();y.dateISO=String(u.dateISO==null?"":u.dateISO).trim();if(u.drug!==void 0)y.drug=f(u.drug);if(u.substance!==void 0)y.substance=f(u.substance);/* P-OTYLOSC-CYKLE rata 1: drugie Wlaczenie jest bledem tylko W TYM SAMYM cyklu. Dotad zakaz obejmowal cala liste, wiec Wlaczenia nowego cyklu (po Zakonczeniu) nie dalo sie poprawic bez zmiany go w Kontynuacje. Regule zna modul cykli (4. argument albo window.VildaCykleLeczenia); bez niego zostaje stara regula. */var Cv=arguments.length>3?arguments[3]:typeof window<"u"?window.VildaCykleLeczenia:null;if(Cv&&typeof Cv.sprawdz=="function"){var Cr=Cv.sprawdz(o,{rodzaj:"edytuj",id:o[a].id,punkt:y});if(!Cr.ok)return{ok:!1,reason:Cr.kod==="dwa-wlaczenia"?"drugi-start":Cr.kod,message:Cr.komunikat};return{ok:!0,points:Cr.punkty,point:y,wasBaseline:o[a].type==="start",confirm:Cr.potwierdz||""}}if(h==="start")for(s=0;s<o.length;s++)if(s!==a&&o[s]&&o[s].type==="start")return{ok:!1,reason:"drugi-start"};var k=o.slice();k[a]=y;return{ok:!0,points:k,point:y,wasBaseline:o[a].type==="start"}}function Q(t){var e=I();window.obesityTherapyPoints=e.filter(function(n){return String(n.id)!==String(t)}),String(t)===Es&&Ec(),T(),l(),q("obesity-point-deleted"),typeof Dzz=="function"&&Dzz({rodzaj:"usun",id:t,widziane:e})}/* P-OTYLOSC-CYKLE rata 2 (decyzja wlasciciela 2026-09-30, D7): tabela w blokach CYKLI z modulu vilda_cykle_leczenia.js — najnowszy cykl na gorze, punkty w cyklu od najstarszego. Redukcja masy i BMI liczy sie od Wlaczenia TEGO cyklu; cykl bez Wlaczenia — od jego 1. punktu, z podpisem w naglowku kolumn. Dotad punktem odniesienia bylo pierwsze Wlaczenie w calej liscie, wiec wznowione leczenie liczylo sie od startu poprzedniego. Zakonczone cykle sa zwiniete do podsumowania; zwiniecie to stan widoku (CyO), nie dane pacjenta. Bez modulu — jedna tabela jak dotad. */var CyO={};function CyN(t){var e=t%10,n=t%100;return t+" "+(t===1?"punkt":e>=2&&e<=4&&(n<10||n>=20)?"punkty":"punktów")}function CyL(t){var e=f(t&&t.drug),n=f(t&&t.substance);return e?e.split(" –")[0].split(" - ")[0].trim():n}function CyM(t){return $(t&&t.dateISO)||"w wieku "+ct(t)}function CyG(t,e){var n=t.punkty[t.punkty.length-1],o=e.punkty[0],r=A(n.dateISO),u=A(o.dateISO);if(r!=null&&u!=null){var a=Math.round((u-r)/864e5);return a<=0?"bez przerwy · nowy cykl tego samego dnia ("+$(o.dateISO)+")":"przerwa "+a+" "+(a===1?"dzień":"dni")+" · "+$(n.dateISO)+" → "+$(o.dateISO)}var s=D(o)-D(n);return s>0?"przerwa ok. "+s+" mies.":"bez przerwy"}/* P-OTYLOSC-JEDEN-DZIEN (M11): redukcja od Wlaczenia tylko dla wizyt PO nim. Wizyta z dnia Wlaczenia albo wczesniejsza dostaje „—”: dotad −0,9% z jednego dnia i +1,0% na czerwono. */function CyP(i,s){if(!i||!s||i===s)return!1;var a=A(i.dateISO),b=A(s.dateISO);return a!=null&&b!=null?a>b:D(i)>=D(s)}function CyW(i,s){var b=s&&s.weight>0?s.weight:null,p=s?L(s.weight,s.height):null,y=L(i.weight,i.height),S=ut(y,dt(i)),k=b!=null&&i.weight>0&&CyP(i,s)?(i.weight-b)/b*100:null,wt=p!=null&&y!=null&&CyP(i,s)?(y-p)/p*100:null,_=document.createElement("tr"),N=document.createElement("td");N.className="obm-l";var W=document.createElement("span");W.className="obm-badge "+yt(i.type),W.textContent=lt(i.type),N.appendChild(W);var V=$(i.dateISO);if(V){var Y=document.createElement("div");Y.className="obm-date",Y.textContent=V,N.appendChild(Y)}if(i.dziennik&&i.dziennik.konflikt){var Dw=document.createElement("div");Dw.className="obm-date",Dw.textContent="dwie wersje wpisu",N.appendChild(Dw)}_.appendChild(N);function P(w){var m=document.createElement("td");m.textContent=w,_.appendChild(m)}P(ct(i)),P(F(i.weight,1)+(i.weightSource==="pacjent"?" (pacjent)":"")),P(F(i.height,0)),P(y!=null?F(y,1):i.bmi!=null?F(i.bmi,1):"—"),P(at(S)),P(i.dose?Dwpl(i.dose):"—");function X(w){var m=document.createElement("td");if(w==null)m.textContent="—";else{var et=Math.round(w*10)/10,C=document.createElement("span");et===0?(C.className="obm-red",C.textContent="0,0%"):(C.className="obm-red "+(et<0?"good":"bad"),C.textContent=it(w)),m.appendChild(C)}_.appendChild(m)}X(k),X(wt);var tt=document.createElement("td");/* OBESITY-EDIT-1: olowek wczytuje punkt do formularza nad tabela. */var ed=document.createElement("button");ed.type="button",ed.className="obm-edit",ed.setAttribute("data-id",String(i.id)),ed.setAttribute("aria-label","Edytuj punkt"),ed.setAttribute("title","Edytuj punkt"),ed.textContent="✎",ed.addEventListener("click",function(){Ee(ed.getAttribute("data-id"))}),tt.appendChild(ed);var v=document.createElement("button");v.type="button",v.className="obm-del",v.setAttribute("data-id",String(i.id)),v.setAttribute("aria-label","Usuń punkt"),v.textContent="✕",v.addEventListener("click",function(){Cd(v.getAttribute("data-id"))}),tt.appendChild(v),_.appendChild(tt);return _}function CyT(t,e,n){var o=document.createElement("table"),r=document.createElement("thead"),u=document.createElement("tr");["Rodzaj wizyty","Wiek","Masa (kg)","Wzrost (cm)","BMI","BMI-SDS","Dawka","Redukcja masy"+(n?" (od 1. punktu)":""),"Redukcja BMI"+(n?" (od 1. punktu)":""),"Akcje"].forEach(function(a,h){var b=document.createElement("th");b.textContent=a,h===7&&(b.className="obm-th-red"),h===8&&(b.className="obm-th-red"),u.appendChild(b)}),r.appendChild(u),o.appendChild(r);var a=document.createElement("tbody");t.forEach(function(h){a.appendChild(CyW(h,e))}),o.appendChild(a);var s=document.createElement("div");s.className="obm-ctable",s.appendChild(o);return s}function CyC(t,e){var n=t.punkty,o=t.wlaczenie||n[0],r=!t.wlaczenie,u=t.stan==="zakonczony",a=t.niezgodnosci&&t.niezgodnosci.length>0,h=String(n[0].id),b=n.some(function(i){return Es&&String(i.id)===Es}),p=u&&e>1&&!a,M=b?!1:Object.prototype.hasOwnProperty.call(CyO,h)?!CyO[h]:p,y=document.createElement("div");y.className="obm-cycle"+(u?" closed":"")+(a?" warn":""),y.setAttribute("data-cykl",String(t.numer));var S=document.createElement("div");S.className="obm-chead";var k=document.createElement("span");k.className="obm-cnum",k.textContent="Cykl "+t.numer,S.appendChild(k);function w(i,C){var m=document.createElement("span");m.className="obm-chip "+i,m.textContent=C,S.appendChild(m)}w(u?"end":"act",u?"zakończony":"aktywny"),r&&w("nos","bez Włączenia"),a&&w("warn","do uporządkowania");var _=n[n.length-1],N=CyL(o);if(!N)for(var W=n.length-1;W>=0&&!N;W--)N=CyL(n[W]);var V=[N||"lek nie podany",u?CyM(n[0])+" – "+CyM(_):"od "+CyM(n[0])];if(n.length>1){var Y=n.every(function(i){return A(i.dateISO)!=null});V.push(Y?F((A(_.dateISO)-A(n[0].dateISO))/6048e5,1)+" tyg.":D(_)-D(n[0])+" mies.")}V.push(CyN(n.length));var P=document.createElement("span");P.className="obm-cmeta",P.textContent=V.join(" · "),S.appendChild(P);if(n.length>1&&CyP(_,o)&&o.weight>0&&_.weight>0){var X=(_.weight-o.weight)/o.weight*100,tt=Math.round(X*10)/10,et=document.createElement("span");et.className="obm-cres",et.textContent=(u?r?"wynik od 1. punktu ":"wynik ":r?"od 1. punktu ":"od Włączenia ");var C=document.createElement("span");C.className="obm-red"+(tt===0?"":tt<0?" good":" bad"),C.textContent=tt===0?"0,0%":it(X),et.appendChild(C),S.appendChild(et)}var v=CyT(n,o,r);v.id="obesityCycleTable-"+t.numer,v.hidden=M;if(u&&e>1){var m=document.createElement("button");m.type="button",m.className="obm-ctoggle",m.setAttribute("aria-controls",v.id),m.setAttribute("aria-expanded",M?"false":"true"),m.textContent=M?"Pokaż punkty ("+n.length+") ▾":"Ukryj punkty ▴",m.addEventListener("click",function(){CyO[h]=M,l()}),S.appendChild(m)}y.appendChild(S),y.appendChild(v);return y}function l(){var e=c("obesityTherapyTableWrap"),n=c("obesityTherapyEmpty"),o=c("obesityTherapyCount"),r=I(),u=r.length>0&&r.every(function(i){return A(i&&i.dateISO)!=null}),a=r.slice().sort(u?function(i,y){return A(i.dateISO)-A(y.dateISO)}:function(i,y){return D(i)-D(y)});/* P-OTYLOSC-BEZ-STARTU (decyzja wlasciciela 2026-09-30): miekka podpowiedz jak w monitorze GH, gdy biezacy kurs (po ostatnim \u201EZakonczeniu", po ktorym sa jeszcze punkty) nie ma punktu \u201EWlaczenie"; bez startu w calej liscie naglowki redukcji mowia \u201Eod 1. punktu". Liczby w tabeli bez zmian. */try{var Ob_h=c("obesityTherapyStartHint"),Ob_i0=0,Ob_st=!1,Ob_any=!1,Ob_q;for(Ob_q=0;Ob_q<a.length-1;Ob_q++)a[Ob_q].type==="end"&&(Ob_i0=Ob_q+1);for(Ob_q=0;Ob_q<a.length;Ob_q++)a[Ob_q].type==="start"&&(Ob_any=!0,Ob_q>=Ob_i0&&(Ob_st=!0));Ob_h&&(a.length&&!Ob_st?(Ob_h.textContent=Ob_any?"Bie\u017C\u0105cy cykl leczenia (po punkcie \u201EZako\u0144czenie\u201D) nie ma punktu \u201EW\u0142\u0105czenie\u201D \u2014 do tego czasu ocena odpowiedzi wg ChPL w Karcie pacjenta jest niedost\u0119pna. Dodaj go (tak\u017Ce wstecznie) \u2014 tylko z udokumentowan\u0105 mas\u0105 i dat\u0105.":"Brak punktu \u201EW\u0142\u0105czenie\u201D. Redukcja w tabeli liczy si\u0119 od pierwszego zapisanego punktu, a ocena odpowiedzi wg ChPL w Karcie pacjenta jest niedost\u0119pna. Dodaj punkt \u201EW\u0142\u0105czenie\u201D (tak\u017Ce wstecznie) \u2014 tylko z udokumentowan\u0105 mas\u0105 i dat\u0105. Punkty mo\u017Cna dodawa\u0107 w dowolnej kolejno\u015Bci.",Ob_h.hidden=!1):(Ob_h.textContent="",Ob_h.hidden=!0));}catch(Ob_e){}o&&(o.textContent=String(r.length));var M=c("obesityTabMonCount");M&&(M.textContent=String(r.length));try{typeof window.setModuleMonitorBadge=="function"&&window.setModuleMonitorBadge("toggleObesityTherapy",r.length)}catch{}var Cy=window.VildaCykleLeczenia,P0=null;try{P0=a.length&&Cy&&typeof Cy.podziel=="function"?Cy.podziel(r):null}catch(Ce){d(Ce)}CyB(P0);if(!a.length){e&&(e.textContent=""),e&&(e.style.display="none"),n&&(n.style.display=""),CyS();return}Eu(),e&&(e.style.display=""),n&&(n.style.display="none");if(e){e.textContent="";if(P0){for(var s=P0.cykle,h=s.length-1;h>=0;h--){e.appendChild(CyC(s[h],s.length));if(h>0){var b=document.createElement("div");b.className="obm-gap",b.textContent=CyG(s[h-1],s[h]),e.appendChild(b)}}}else{for(var p=null,k=0;k<a.length;k++)if(a[k].type==="start"){p=a[k];break}e.appendChild(CyT(a,p||a[0],!p))}}CyS()}/* P-OTYLOSC-CYKLE rata 2 (D5): zapis lamiacy reguly cykli (np. po imporcie z notatek albo sprzed raty 1) — baner nad lista mowi, co i gdzie, i daje poprawke jednym kliknieciem. Nic nie zmienia sie samo. */function CyB(t){var e=c("obesityTherapyFixBanner");if(!e)return;e.textContent="";var n=[];if(t){t.niezgodnosci.forEach(function(o){if(o.kod==="dwa-wlaczenia")o.punkty.slice(1).forEach(function(r){n.push({txt:"W cyklu "+o.cykl+" są dwa punkty „Włączenie” ("+CyM(o.punkty[0])+" i "+CyM(r)+") bez Zakończenia między nimi.",akcje:CsP(r,t.niezgodnosci)?[]:[{label:"Zmień "+CyM(r)+" na Kontynuację",run:function(){CyX(String(r.id),"continue")}},{label:"Dopisz Zakończenie przed "+CyM(r),run:function(){CyZ(r)}}]})});else if(o.kod==="wlaczenie-nie-pierwsze")n.push({txt:"W cyklu "+o.cykl+" przed Włączeniem ("+CyM(o.punkty[0])+") jest wcześniejsza wizyta ("+CyM(o.punkty[1])+"). Popraw jej datę albo rodzaj.",akcje:[{label:"Edytuj wizytę "+CyM(o.punkty[1]),run:function(){Ee(String(o.punkty[1].id))}}]});else if(o.kod==="zakonczenie-bez-wizyt")n.push({txt:"Zakończenie ("+CyM(o.punkty[0])+") nie zamyka żadnej wizyty cyklu.",akcje:[{label:"Usuń to Zakończenie",run:function(){Cd(String(o.punkty[0].id))}}]});else if(o.kod==="zmiana-substancji"&&o.punkty&&o.punkty[0]&&o.punkty[1])n.push(CsB(o,t.niezgodnosci));else n.push(CsU(o))});t.punkty.forEach(function(o){(o.type==="start"||o.type==="end")&&A(o.dateISO)==null&&n.push({txt:"„"+lt(o.type)+"” bez daty wizyty (w wieku "+ct(o)+") — uzupełnij datę; od niej liczą się okna oceny wg ChPL i granice cykli.",akcje:[{label:"Uzupełnij datę",run:function(){Ee(String(o.id))}}]})})}if(!n.length){e.hidden=!0;return}var r=document.createElement("b");r.textContent="Zapis wymaga uporządkowania.",e.appendChild(r);var u=document.createElement("span");u.textContent=" Nie spełnia reguł cykli leczenia. Nic nie zmienia się samo — popraw go:",e.appendChild(u);var a=document.createElement("ul");a.className="obm-fix-list",n.forEach(function(s){var h=document.createElement("li"),b=document.createElement("span");b.textContent=s.txt,h.appendChild(b);var p=document.createElement("div");p.className="obm-msg-actions",s.akcje.forEach(function(M){var i=document.createElement("button");i.type="button",i.className="obm-msg-btn",i.textContent=M.label,i.addEventListener("click",M.run),p.appendChild(i)}),s.akcje.length&&h.appendChild(p),a.appendChild(h)}),e.appendChild(a),e.hidden=!1}function CyX(t,e){Cc();if(Dzdwie(t))return;var n=I().filter(function(p){return String(p.id)===String(t)})[0];if(!n)return;var o={},r;for(r in n)o[r]=n[r];o.type=e;var u=Ck({rodzaj:"edytuj",id:n.id,punkt:o});if(u&&!u.ok){Cm("err",u.komunikat);return}var a="Zmienić punkt "+CyM(n)+" z „"+lt(n.type)+"” na „"+lt(e)+"”?"+(u&&u.potwierdz?" "+u.potwierdz:""),s=!0;try{s=window.confirm(a)}catch{}if(!s)return;var Dzwb=Dzkop();if(u)window.obesityTherapyPoints=u.punkty;else{var h=I();h[h.indexOf(n)]=o}T(),l(),q("obesity-point-edited"),typeof Dzz=="function"&&Dzz({rodzaj:"popraw",id:o.id,dane:o,widziane:Dzwb})}function CyZ(t){Ec(),Cm("warn","Wpisz dane wizyty, która zakończyła wcześniejszy cykl — datę (przed "+CyM(t)+"), masę (u dziecka także wzrost) — i wybierz „Zakończenie leczenia”.");try{var e=c("obesityDate");e&&typeof e.focus=="function"&&e.focus()}catch{}}/* P-OTYLOSC-CYKLE rata 4 (R6; decyzja wlasciciela D3: zmiana substancji czynnej zaczyna nowy cykl). Modul cykli zglasza przejscie substancji w obrebie cyklu jako niezgodnosc „zmiana-substancji” {punkty:[ostatni punkt starej substancji, pierwszy punkt nowej], z, na, cykl}. Baner mowi, co i gdzie, i daje dwie drogi: dopisac Zakonczenie starego leku (podpowiedz CsZ — nic nie zapisuje) albo poprawic lek wizyty (pomylka w liscie). Gdy pierwszym punktem nowej substancji jest samo Zakonczenie, poprawia sie je tylko edycja: drugiego Zakonczenia cykl nie przyjmie. Nieznany kod niezgodnosci tez dostaje pozycje — chip cyklu mowi wtedy „do uporzadkowania”, wiec baner nie moze milczec. Nazwa leku do tekstow: VildaCykleLeczenia.nazwaLeku (czytany w chwili wywolania), zapas — nazwa z tabeli (CyL). */function CsN(t,e){try{var n=window.VildaCykleLeczenia,o=n&&typeof n.nazwaLeku=="function"?n.nazwaLeku(t):"";if(o)return o}catch(r){d(r)}return CyL(t)||e||"inny lek"}function CsB(t,Cv){var e=t.punkty[0],n=t.punkty[1],o=CsN(e,t.z),r=CsN(n,t.na),u=[{label:"Edytuj wizytę "+CyM(n),run:function(){Ee(String(n.id))}}];if(n.type==="end"&&CsW(t,Cv))return{txt:"Zakończenie cyklu "+t.cykl+" ("+CyM(n)+") ma inny lek ("+r+") niż wcześniejsza wizyta tego cyklu ("+o+", "+CyM(e)+"). Lek zmienia się w tym cyklu więcej niż raz — sprawdź leki tych wizyt.",akcje:[{label:"Edytuj wizytę "+CyM(e),run:function(){Ee(String(e.id))}}].concat(u)};if(n.type==="end")return{txt:"Zakończenie cyklu "+t.cykl+" ("+CyM(n)+") ma inny lek ("+r+") niż wcześniejsze wizyty tego cyklu ("+o+", do "+CyM(e)+"). Zakończenie zapisuje się z lekiem swojego cyklu.",akcje:u};u.unshift({label:"Dopisz Zakończenie przed "+CyM(n),run:function(){CsZ(t)}});return{txt:"W cyklu "+t.cykl+" zmienia się substancja czynna: "+o+" (do "+CyM(e)+") → "+r+" (od "+CyM(n)+") bez Zakończenia między nimi.",akcje:u}}/* Recenzja raty 4 (obszar B): zdanie „inny lek niz wczesniejsze wizyty tego cyklu… Zakonczenie zapisuje sie z lekiem swojego cyklu” jest prawdziwe tylko, gdy przed Zakonczeniem cykl mial jedna substancje. Przy wczesniejszej zmianie w tym samym cyklu (np. Saxenda → Wegovy → Zakonczenie z Saxenda) pozycja mowi tylko o sasiedniej wizycie i daje edycje obu, bez wskazywania, ktora jest bledna. */function CsW(t,e){return(e||[]).some(function(n){return n!==t&&n&&n.kod==="zmiana-substancji"&&n.cykl===t.cykl})}/* Drugie Wlaczenie, od ktorego zaczyna sie nowa substancja: akcje daje pozycja R6. „Zmien na Kontynuacje” zostawiloby zmiane substancji w cyklu (pozycja R6 i jej podpowiedz wracaja do Wlaczenia), a drugi przycisk „Dopisz Zakonczenie” mialby inna podpowiedz niz ten w pozycji R6. */function CsP(t,e){return(e||[]).some(function(n){return n&&n.kod==="zmiana-substancji"&&n.punkty&&n.punkty[1]===t})}/* Poprawka R6 ma dwa kroki. Zapis Zakonczenia (krok 1) czysci podpowiedz, a cykl bez Wlaczenia nie jest niezgodnoscia, wiec baner znika — zostaje tylko ogolna rada „Dodaj go (takze wstecznie)”, ktora prowadzi do NOWEGO Wlaczenia (duplikat wizyty) zamiast zmiany istniejacej. CsZ zapamietuje wizyte z kroku 2; po udanym dodaniu punktu (vt) CsK przypomina krok 2, jesli ta wizyta zaczyna teraz cykl bez Wlaczenia. Jednorazowe; nic nie zapisuje. */var CsR=null;function CsK(){var t=CsR;CsR=null;if(!t)return;try{var e=window.VildaCykleLeczenia;if(!e||typeof e.podziel!="function")return;var n=null;e.podziel(I()).cykle.forEach(function(o){var r=o.punkty[0];r&&r.type!=="start"&&String(r.id)===t&&(n=r)});if(!n)return;Cm("warn","Zakończenie zapisane. Teraz zmień wizytę "+CyM(n)+" na Włączenie (ołówek przy wizycie) — nie dopisuj nowego Włączenia.",[{label:"Edytuj wizytę "+CyM(n),run:function(){Ee(String(n.id))}}])}catch(o){d(o)}}function CsU(t){var e=t.punkty&&t.punkty[0],n=[];e&&n.push({label:"Edytuj wizytę "+CyM(e),run:function(){Ee(String(e.id))}});return{txt:"W cyklu "+t.cykl+" zapis nie spełnia reguł cykli leczenia.",akcje:n}}function CsZ(t){var e=t.punkty[1],n=CsN(t.punkty[0],t.z),o=CyM(e);Ec(),CsR=e.type==="start"||e.id==null?null:String(e.id),Cm("warn","Wpisz wizytę kończącą leczenie "+n+" — datę (najpóźniej "+o+"; może być ten sam dzień), masę (u dziecka także wzrost) — wybierz w liście lek "+n+" i „Zakończenie leczenia”."+(e.type==="start"?"":" Potem zmień wizytę "+o+" na Włączenie (ołówek przy wizycie)."));try{var r=c("obesityDate");r&&typeof r.focus=="function"&&r.focus()}catch{}}/* P-OTYLOSC-CYKLE rata 2: przydzial do cyklu na zywo i przyciski rodzaju wizyty wylaczone (aria-disabled) z krotkim powodem pod spodem. Klikniecie nadal dziala i pokazuje pelny komunikat — nie blokujemy klawiatury ani czytnika ekranu. */function CyE(t){var e=I().filter(function(r){return String(r.id)===Es})[0]||{},n={},o;for(o in e)n[o]=e[o];n.type=t.type,n.ageYears=t.ageYears,n.ageMonths=t.ageMonths,n.height=t.height,n.dateISO=t.dateISO,n.drug=t.drug,n.substance=t.substance;return n}/* P-OTYLOSC-CYKLE rata 4 (R6): kandydat podgladu niesie lek z formularza tak samo jak zapis — przy dodawaniu z listy (Eh bez edycji oddaje ht(), jak vt), przy edycji z Eh (lista, a gdy nic nie pokazuje — lek edytowanego punktu, jak Eb). Bez tego przycisk Kontynuacji albo Zakonczenia z innym lekiem wygladal na aktywny, a odmowa przychodzila dopiero po kliknieciu. */function CyS(){Edzapamietaj();Lkpokaz();typeof Hl=="function"&&Hl();typeof Dwpodp=="function"&&Dwpodp();var t=window.VildaCykleLeczenia,e=c("obesityTherapyAssign"),n=x("obesityAge"),o=x("obesityAgeMonths"),r=st(J("obesityDate"));isFinite(o)||(o=0);var u=Math.round((isFinite(n)?n:0)*12+o),a=!r&&!(u>0),s={},Cl={drug:"",substance:""};try{Cl=Eh()}catch(Cx){d(Cx)}["start","continue","end"].forEach(function(h){var b=null,p=c("obesityWhy-"+h),M=null;try{b=document.querySelector('#obesityMonitorSection .obm-visit button[data-typ="'+h+'"]')}catch{}if(t&&typeof t.sprawdz=="function"&&!a)try{var i={id:Es||"obm-podglad",type:h,ageYears:Math.floor(u/12),ageMonths:u%12,weight:1,height:x("obesityHeight"),dateISO:r,drug:f(Cl.drug),substance:f(Cl.substance)};M=Es?t.sprawdz(I(),{rodzaj:"edytuj",id:Es,punkt:CyE(i)}):t.sprawdz(I(),{rodzaj:"dodaj",punkt:i})}catch(y){d(y)}s[h]=M;var y=!!(M&&!M.ok&&!M.wybor);b&&(y?(b.setAttribute("aria-disabled","true"),b.setAttribute("aria-describedby","obesityWhy-"+h)):(b.removeAttribute("aria-disabled"),b.removeAttribute("aria-describedby")));p&&(p.textContent=y?M.krotko||M.komunikat:"",p.hidden=!y)});if(!e)return;var h=s["continue"]&&s["continue"].ok?s["continue"]:s.start&&s.start.ok?s.start:s.end&&s.end.ok?s.end:null,b="";if(h&&h.cykl&&t){var p=null,M=0;try{p=t.podziel(h.punkty).cykle[h.cykl.numer-1],M=t.podziel(I()).cykle.length}catch(i){d(i)}b=h.cykl.numer>M?"Ta wizyta rozpocznie cykl "+h.cykl.numer+".":"Ta wizyta trafi do cyklu "+h.cykl.numer+(p?p.stan==="zakonczony"?" (zakończony "+CyM(p.zakonczenie)+")":" (aktywny, od "+CyM(p.punkty[0])+")":"")+"."}else s["continue"]&&s["continue"].wybor&&(b="Ta wizyta rozpocznie nowy cykl — przy zapisie wybierzesz, czy to Włączenie.");e.textContent=b,e.hidden=!b}function z(){Cc();Dzs=null;try{window.obesityTherapyPoints=R(nt()),Array.isArray(window.obesityTherapyPoints)||(window.obesityTherapyPoints=[])}catch(t){d(t),window.obesityTherapyPoints=[]}}/* OBESITY-EDIT-1: edycja idzie przez TEN SAM formularz, co dodawanie — te same pola i ta sama walidacja, wiec lekarz nie uczy sie drugiego ekranu. Es trzyma id edytowanego punktu. *//* OBESITY-PREFILL-1 (zgloszenie wlasciciela 2026-09-13): wiek, masa i wzrost sa juz wpisane w formularzu glownym aplikacji, a monitor kazal je wklepywac drugi raz. Przycisk przepisuje je jednym klikiem wraz z dzisiejsza data.
 * Eo() jest CZYSTA: z listy punktow wybiera preparat do przeniesienia. Regula wlasciciela — przy KONTYNUACJI bierzemy lek z poprzedniego punktu kontrolnego, przy WLACZENIU zostawiamy wybor lekarzowi, bo to on decyduje, czym zaczyna. Pusta lista znaczy wlasnie wlaczenie, wiec oddajemy null i select zostaje nietkniety. 
 * Kolejnosc „poprzedni" jest ta sama, co w tabeli: po datach, gdy maja je wszystkie punkty, a w przeciwnym razie po wieku — inaczej przy niekompletnych datach przepisywalibysmy lek z innego punktu, niz ten, ktory lekarz widzi na dole tabeli. */function Eo(t){var e=Array.isArray(t)?t.filter(function(r){return r&&typeof r=="object"}):[];if(!e.length)return null;var n=e.every(function(r){return A(r.dateISO)!=null}),o=e.slice().sort(n?function(r,u){return A(r.dateISO)-A(u.dateISO)}:function(r,u){return D(r)-D(u)});for(var a=o.length-1;a>=0;a--){var s=f(o[a].drug),h=f(o[a].substance);if(s||h)return{drug:s,substance:h}}return null}/* OBESITY-PREFILL-1: dzisiejsza data w czasie LOKALNYM. toISOString() dalby UTC, a to o wieczornej porze potrafi wskazac jutro albo wczoraj — przy oknach oceny 12/16 tygodni taki blad jest realny. */function Et(t){var e=t instanceof Date?t:new Date();return e.getFullYear()+"-"+E(e.getMonth()+1)+"-"+E(e.getDate())}function Ek(t,e){var n=c(t);n&&(n.value=e==null?"":String(e))}
/* P-OTYLOSC-DZIENNIK (etap 3 projektu „Leczenie otyłości — wpisy poza wizytą”, decyzje właściciela 2026-11-17/18):
   monitor wczytanego pacjenta pracuje na DZIENNIKU leczenia (VildaDziennikOtylosci w vilda_cykle_leczenia.js) — każde dodanie, poprawka
   i usunięcie punktu zapisuje od razu wersję wpisu w dzienniku (źródło „gabinet”), a lista monitora to projekcja dziennika
   (z dawnymi punktami migawki, jeszcze nieprzeniesionymi). Wpis z masą od pacjenta dopisany w Karcie pacjenta pojawia się tu
   po wczytaniu pacjenta. Formularz wizyty zapisuje w migawce lustro tej listy („Zapisz dane”), jak dotąd.
   Bez modułu dziennika, bez odblokowanego sejfu albo bez zapisanego pacjenta (nowy pacjent) — monitor działa jak dotąd.
   Pacjent ramki to wyłącznie window._vildaCurrentPatientId, zgodny z identyfikatorem karty w sessionStorage: nieaktualna
   ramka DocPro w tle (inny pacjent na Start) nie czyta ani nie zapisuje dziennika (P-POWLOKA). */
var Dzs = null, Dzpid = null, Dzmig = [], Dzmp = null;
/* P-OTYLOSC-PORZADEK (2026-12-22): zmiana lekarza nie znika bez słowa. Dotąd ginęła przy następnym odczycie dziennika, gdy
   powstała przed pierwszym odczytem albo gdy jej zapis się nie udał, choć komunikat mówił, że zostaje w formularzu.
   Dzcz — działania lekarza, które czekają na dziennik. Lista na ekranie bywa od niego starsza (przy wczytaniu pacjenta stoi na
   niej najpierw lista z zapisu wizyty), więc każde działanie planujemy po kolei, na świeżo złożonym dzienniku.
   Dznie — zaplanowane wersje pacjenta Dzniep, których zapis trwa (Dzpisze) albo się nie udał. Do udanego zapisu zostają na
   liście punktów i idą z nią do zapisu wizyty.
   Dztrwa — zapisywanie trwa; zawsze najwyżej jedno (Dzkolej). Dzczeka — następna próba jest już umówiona (Dzpozniej).
   Dzodc — ostatnio zaczęty odczyt; starszy, który skończy się po nim, nie zastępuje nowszej listy. Dzwroc — po odmowie lista
   ma wrócić do dziennika, także gdy pacjent nie ma jeszcze żadnego wpisu. Dzwid — lista, na której zaczęto edycję punktu. */
var Dzcz = [], Dznie = [], Dzniep = null, Dzpisze = false, Dztrwa = false, Dzczeka = false, Dzodc = null, Dzwroc = false, Dzwid = null;
var DZOK = "Zapisano w dzienniku leczenia — wpis widać w Karcie pacjenta i na innych urządzeniach.";
var DZPOZNIEJ = "Wcześniejsza zmiana jest już zapisana w dzienniku leczenia — widać ją w Karcie pacjenta i na innych urządzeniach.";
var DZNIE = "Nie zapisano w dzienniku leczenia: ";
var DZZOSTAJE = " Zmiana jest na razie tylko na tej liście — nie wpisuj jej drugi raz. Aplikacja ponawia zapis sama. Nie zamykaj strony i nie otwieraj innego pacjenta ani innej wizyty, dopóki nie zobaczysz tu, że zmiana jest zapisana.";
var DZPOPRZEDNI = "Zmiana w leczeniu otyłości u poprzedniego pacjenta nie zapisała się w dzienniku leczenia. Otwórz tego pacjenta i sprawdź jego „Wpisy leczenia”.";
function Dzp() {
  try {
    var D = window.VildaDziennikOtylosci, v = window.VildaVault;
    if (!D || !v || typeof v.listPatientNotesForPatient != "function" || (typeof v.isUnlocked == "function" && !v.isUnlocked())) return null;
    var pid = window._vildaCurrentPatientId;
    if (typeof pid != "string" || !pid || pid.indexOf("__vilda") === 0) return null;
    var karta = null;
    try { karta = window.sessionStorage && window.sessionStorage.getItem("vildaCurrentPatientId"); } catch (e) { karta = null; }
    return karta && karta !== pid ? null : pid;
  } catch (e) {
    return null;
  }
}
function Dzw() {
  var pid = Dzp(), lista = Dzmig;
  if (!pid) { Dzs = null; Dzpid = null; return Promise.resolve(null); }
  var odczyt = Dzodc = window.VildaDziennikOtylosci.wczytaj(pid, lista, { najnowszaWizyta: true, niezapisane: Dzniep === pid ? Dznie : [] }).then(function (stan) {
    if (Dzp() !== pid) return null;
    if (odczyt !== Dzodc) return Dzodc;
    if (lista !== Dzmig) return Dzw(); // w czasie odczytu lista się zmieniła (nowy punkt, inny zapis wizyty)
    Dzs = stan;
    Dzpid = pid;
    Dzrysuj();
    return stan;
  }).catch(function (e) {
    d(e);
    if (odczyt === Dzodc) Dzs = null; // następne działanie zacznie od odczytu
    return null;
  });
  return Dzczas(odczyt);
}
/** Odczyt, który się nie kończy, nie może bez słowa zatrzymać zapisywania: po 10 s liczy się jak nieudany. Gdy skończy
    się później, nadal odświeży listę. */
function Dzczas(odczyt) {
  return new Promise(function (ok) {
    var skonczony = false;
    odczyt.then(function (stan) { skonczony = true; ok(stan); });
    setTimeout(function () {
      if (skonczony) return;
      if (odczyt === Dzodc) Dzs = null;
      ok(null);
    }, 10000);
  });
}
/** Lista na ekranie = dziennik. Nie w trakcie edycji (wtedy po „Anuluj edycję”) i nie wtedy, gdy na zapis czeka jeszcze
    zmiana lekarza — zniknęłaby z ekranu. Pacjent bez wpisów w dzienniku ma swoją listę bez zmian, chyba że ten sam dawny
    punkt stoi na niej dwa razy. */
function Dzrysuj() {
  if (!Dzs || Es || Dzcz.length) return;
  var numery = I().map(function (p) { return p && p.id != null ? String(p.id) : ""; });
  var dwaRazy = numery.some(function (n, i) { return n && numery.indexOf(n) !== i; });
  if (!Dzs.maDziennik && !Dzwroc && !dwaRazy) return;
  Dzwroc = false;
  window.obesityTherapyPoints = Dzlek(Dzs.punkty);
  T();
  l();
}
/** Lek z przycisku „Ustaw” jest tylko na liście (do etapu 8a planu). Zostaje przy wpisie, który ma tę samą wersję i nie ma
    w niej leku — inaczej znikałby przy odczycie dziennika, zanim lekarz zapisze wizytę, np. po powrocie do DocPro. */
function Dzlek(punkty) {
  var wersja = function (p) { return p.id + " " + (p.dziennik && p.dziennik.versionId || ""); };
  var leki = {};
  I().forEach(function (p) { if (p && (p.drug || p.substance)) leki[wersja(p)] = p; });
  return punkty.map(function (p) {
    var z = !p.drug && !p.substance && leki[wersja(p)];
    return z ? Object.assign({}, p, { drug: z.drug || "", substance: z.substance || "" }) : p;
  });
}
function Dzstart() {
  var pid = Dzp();
  if (!pid) {
    Dzs = null; Dzpid = null; Dzlista();
    if (Dzcz.length || (Dznie.length && !Dzpisze)) Cm("err", DZPOPRZEDNI); // np. „Wyczyść”
    return;
  }
  Dzinny(pid);
  if (pid !== Dzpid && !Dzcz.length) Dzlista();
  if (Dzcz.length || Dznie.length) Dzkolej(); else Dzw();
}
/** Powłoka odtwarza pacjenta w DocPro także bez „vilda:patient-loaded” (DocPro wczytany w tle przed wyborem pacjenta, ta
    sama pacjentka otwarta drugi raz), a listę potrafi podmienić inna jej ramka (zdarzenie „storage”). Na liście jest wtedy
    lista z zapisu wizyty, więc dziennik trzeba przeczytać. */
function Dzplan(ms) {
  setTimeout(function () { if (!Dzs) Dzstart(); }, ms);
}
/** Niezapisane zmiany należą do jednego pacjenta: u innego nie wolno ich ani zapisać, ani pokazać. O zapisie, który
    jeszcze trwa, powie Dzponow. */
function Dzinny(pid) {
  var moje = Dzcz.filter(function (x) { return x.pid === pid; });
  var przepada = moje.length < Dzcz.length || (Dzniep !== pid && Dznie.length && !Dzpisze);
  Dzcz = moje;
  if (Dzniep !== pid) { Dznie = []; Dzniep = pid; }
  if (przepada) Cm("err", DZPOPRZEDNI);
}
/** Komunikat, który stoi teraz nad listą punktów. */
function Dznapis() {
  var o = c("obesityTherapyActionMsg");
  return o && !o.hidden ? o.textContent : "";
}
/** Wynik zapisu nie zasłania tego, co monitor powiedział lekarzowi później: odmowy, pytania, błędu w polu. Zastępuje puste
    miejsce, poprzedni wynik zapisu i to, co stało przy samym działaniu (`napis`). */
function Dzkom(t, e, napis) {
  var jest = Dznapis();
  var wynik = [DZOK, DZPOZNIEJ, DZZOSTAJE].some(function (w) { return jest.indexOf(w) >= 0; });
  if (!jest || wynik || (jest === napis && jest !== DZPOPRZEDNI)) Cm(t, e);
}
/** Zmiana została na liście i będzie ponawiana. O pierwszej nieudanej próbie lekarz dowiaduje się zawsze. */
function Dzblad(powod, ponowienie) {
  (ponowienie ? Dzkom : Cm)("err", DZNIE + powod + DZZOSTAJE);
}
/** Zapisuje w dzienniku to, co jeszcze nie jest zapisane, czyta dziennik od nowa i mówi, jak poszło. Zapis jest jednorazowy,
    więc ponowienie niczego nie dubluje. `napis` — komunikat z chwili działania lekarza; null, gdy to kolejna próba.
    Zapis, który się nie kończy, po 20 s liczy się jak nieudany; gdy skończy się później, lista się odświeży. */
function Dzponow(pid, napis, przebieg) {
  var te = Dznie;
  Dzpisze = true;
  return new Promise(function (ok, nie) {
    var pozno = false;
    window.VildaDziennikOtylosci.zapisz(pid, te).then(function () {
      if (pozno && Dzp() === pid) Dzw(); // lekarz mógł w tym czasie wyjść do innego pacjenta i wrócić
      ok();
    }, nie);
    setTimeout(function () { pozno = true; nie(new Error("Zapis trwa zbyt długo.")); }, 20000);
  }).then(function () { return null; }, function (e) { d(e); return e || {}; }).then(function (e) {
    var jest = Dzp() === pid;
    Dzpisze = false;
    if (jest || Dzniep === pid) {
      Dzniep = pid;
      Dznie = te.filter(function (v) { return e && v.id !== e.wersja && (e.zapisane || []).indexOf(v.id) < 0; });
    }
    if (!jest) { if (e) Cm("err", DZPOPRZEDNI); return null; }
    if (e && e.wersja) Cm("err", DZNIE + e.message + " Sprawdź listę i w razie potrzeby wprowadź zmianę jeszcze raz."); // ostateczna odmowa: notatkę usunięto z sejfu
    else if (e) Dzblad(e.message || "Błąd zapisu.", napis === null);
    return Dzw().then(function (stan) {
      if (!e && Dzp() === pid) Dzkom("", napis === null ? DZPOZNIEJ : DZOK + (przebieg() ? " Listy pacjentów zobaczą zmianę po „Zapisz dane”." : ""), napis);
      return stan;
    });
  });
}
/** Wpis z dwiema różnymi wersjami (M13, etap 6c): prawidłową wybiera się w Karcie, więc ✎, ✕ i zmiana rodzaju mówią to od razu,
    zanim o cokolwiek zapytają i zanim oznaczą wizytę jako zmienioną. W trakcie edycji lista czeka, więc pierwszy jest ostatni
    odczyt dziennika (Dzs), a oznaczenie punktu tylko bez niego. Ostatnią zaporą zostaje odmowa w Dzjedno. */
var DZDWIE = "Ten wpis ma dwie wersje (poprawiony na dwóch urządzeniach albo w dwóch kartach) — wybierz prawidłową w Karcie pacjenta, „Wpisy leczenia”. W dzienniku nic nie zapisano.";
function Dzdwie(id) {
  var D = window.VildaDziennikOtylosci, w = Dzs && Dzpid === Dzp() && D && typeof D.wpisPoId == "function" ? D.wpisPoId(Dzs, String(id)) : null;
  var p = I().filter(function (x) { return x && String(x.id) === String(id); })[0];
  if (w ? w.stan !== "konflikt" : !p || !p.dziennik || !p.dziennik.konflikt) return false;
  Cm("err", DZDWIE);
  return true;
}
function Dzkop() {
  try { return JSON.parse(JSON.stringify(I())); } catch (e) { return []; }
}
/** Lista z zapisu wizyty, do której dziennik dokłada swoje wpisy. Bierze ją też każde ustawienie listy z zewnątrz
    (wczytanie zapisu albo pliku tego samego pacjenta, także w innej ramce powłoki — zdarzenie „storage”) — inaczej
    następny odczyt dziennika zastąpiłby nową listę wpisami z poprzedniego wczytania (P-OTYLOSC-PORZADEK, 2026-12-22). */
function Dzlista() {
  Dzmig = Dzkop();
  Dzmp = Bpm_pacjent_obesityTherapyPoints(); // czyja to lista
}
/** Listę ustawiono z zewnątrz: do następnego odczytu dziennika nie jest jego odbiciem. Edycja punktu, którego na niej nie
    ma (wczytano innego pacjenta), kończy się razem ze swoimi polami — inaczej zasłaniałaby dziennik, zatrzymała zapis
    następnej wizyty albo zostawiła w formularzu wiek, masę, datę i lek poprzedniego pacjenta. */
function Dzzew() {
  Dzs = null;
  Dzlista();
  if (Es && !I().some(function (p) { return p && String(p.id) === Es; })) {
    ["obesityAge", "obesityAgeMonths", "obesityMonDrug"].forEach(function (id) { var e = c(id); if (e) e.value = ""; });
    Lkprzed = null; // lek wybrany u poprzedniego pacjenta nie wraca na listę
    Ec(); // resztę pól czyści tak jak „Anuluj edycję”
  }
  Dzcz.forEach(function (x) { x.innaLista = true; });
}
/** „Ustaw” dopisało lek punktom bez leku. Dawne punkty wizyty dostają go też na liście, do której dziennik dokłada wpisy —
    inaczej następny odczyt oddałby je bez leku i tak przeniósł do dziennika (P-OTYLOSC-USTAW-LEK, 2026-12-22). */
function Dzustaw(lek, substancja) {
  Dzmig = Dzmig.map(function (p) {
    return !p || typeof p != "object" || (p.dziennik && p.dziennik.entryId) || f(p.drug) || f(p.substance) ? p
      : Object.assign({}, p, { drug: lek, substance: substancja });
  });
}
/** Listę podmieniła inna ramka powłoki (zdarzenie „storage”). U tego samego pacjenta dawnych punktów nie zastępuje lista
    pusta (O() bierze je potem z ostatniej wizyty, a trwający odczyt dziennika zdążyłby zapisać listę bez nich) ani lista
    wczytana, gdy karta nie wskazuje pacjenta — nie wiadomo wtedy, czyja jest. */
function Dzramka() {
  var karta;
  try { karta = window.sessionStorage && window.sessionStorage.getItem("vildaCurrentPatientId"); } catch (e) { karta = null; }
  if (!Dzmp || Dzmp !== Bpm_pacjent_obesityTherapyPoints() || (karta && I().length)) Dzzew();
}
function Dzdane(p, poprzedni) {
  var h = Number(p && p.height);
  var pw = poprzedni && poprzedni.weightSource;
  return {
    type: p.type, dateISO: p.dateISO, ageYears: p.ageYears, ageMonths: p.ageMonths,
    weight: p.weight, weightSource: pw || "gabinet",
    height: h > 0 ? h : null, heightSource: h > 0 ? (poprzedni && Number(poprzedni.height) > 0 && poprzedni.heightSource) || "gabinet" : null,
    drug: p.drug || "", substance: p.substance || "", dose: p.dose || "", comment: (poprzedni && poprzedni.comment) || ""
  };
}
/** Numer nowego punktu — od razu ten, pod którym zapisze go dziennik. Zapis wizyty może wziąć listę wcześniej, a na inne
    urządzenie dotrzeć sam: z innym numerem ten sam pomiar zapisałby się w dzienniku dwa razy. Punkt nowego pacjenta, który
    nie ma jeszcze karty, ma numer jak dotąd i jest dawnym punktem wizyty (P-OTYLOSC-PORZADEK, 2026-12-22). */
function Dznumer(p) {
  try {
    var D = window.VildaDziennikOtylosci;
    if (Dzp() && D.normalizuj(Dzdane(p)).ok) return D.nowyId();
  } catch (e) { d(e); }
  return String(Date.now()) + "-" + Math.random().toString(36).slice(2, 7);
}
/** Czy wpis (po id) zmienia przebieg leczenia (Włączenie, Zakończenie, zmiana leku, pierwszy wpis cyklu). */
function Dzprzebieg(id) {
  try {
    var D = window.VildaDziennikOtylosci;
    if (!Dzs || id == null || !D || typeof D.wpisPoId != "function" || typeof D.zmianaPrzebiegu != "function") return null;
    var w = D.wpisPoId(Dzs, String(id));
    // Ta sama reguła co w Karcie: lek rozpoznany jak listy pacjentów i ocena wg ChPL (P-OTYLOSC-LEK).
    return w ? D.zmianaPrzebiegu(Dzs, w) : null;
  } catch (e) {
    return null;
  }
}
/** Działanie lekarza na liście: { rodzaj: "dodaj"|"popraw"|"usun", id, dane, widziane }. `widziane` — lista sprzed zmiany. */
function Dzz(akcja) {
  try {
    var pid = Dzp(), x = { pid: pid, akcja: akcja };
    if (!pid) { Dzlista(); return; } // bez dziennika (np. nowy pacjent) — sama lista
    Promise.resolve().then(function () { x.napis = Dznapis(); }); // razem ze wskazówką, którą to samo działanie jeszcze pokaże
    Dzcz.push(x);
    Dzkolej();
  } catch (e) {
    d(e);
  }
}
/** Zapisuje to, co czeka: po kolei działania lekarza, a gdy ich nie ma — wersje, które się wcześniej nie zapisały. */
function Dzkolej() {
  var pid = Dzp();
  if (Dztrwa || !pid) return;
  Dzinny(pid);
  if (!Dzcz.length && !Dznie.length) return;
  Dztrwa = true;
  var koniec = function () {
    Dztrwa = false;
    if (Dzp() !== pid || Dzcz.some(function (x) { return x.napis !== null; })) Dzkolej();
    if (Dzcz.length || Dznie.length) Dzpozniej();
  };
  if (!Dzcz.length) { Dzponow(pid, null).then(koniec); return; }
  (function krok(swiezy) { // swiezy — dziennik przeczytany przed chwilą; wpis mógł się zmienić w Karcie albo na innym urządzeniu
    if (Dzp() === pid && Dzcz.some(function (x) { return x.pid !== pid; })) { // lekarz był w tym czasie u innego pacjenta i wrócił
      Dzinny(pid);
      Dzrysuj();
    }
    if (Dzp() !== pid || !Dzcz.length) { koniec(); return; }
    if (!swiezy) { Dzw().then(function (stan) { if (!stan) Dzs = null; krok(true); }); return; }
    if (!Dzs || Dzpid !== pid) {
      Dzblad("nie udało się go wczytać.", Dzcz.every(function (x) { return x.napis === null; }));
      Dzcz.forEach(function (x) { x.napis = null; });
      koniec();
      return;
    }
    Dzjedno(pid, Dzcz.shift()).then(function (stan) { krok(!!stan); }, function (e) { d(e); krok(); });
  })();
}
/** Następna próba po 20 s: „Zapisz dane” bez zmian w wizycie niczego nie zapisuje, więc nie wznawia zapisu, a następnej
    zmiany lekarz może już nie robić. Zablokowany sejf i innego pacjenta przeczekuje. */
function Dzpozniej() {
  if (Dzczeka) return;
  Dzczeka = true;
  setTimeout(function () {
    Dzczeka = false;
    if (Dztrwa || (!Dzcz.length && !Dznie.length)) return;
    if (Dzp() === (Dzcz.length ? Dzcz[0].pid : Dzniep)) Dzkolej(); else Dzpozniej();
  }, 20000);
}
/** Zapisuje jedno działanie (`x` z kolejki Dzcz) i mówi, jak poszło. Obietnica: dziennik przeczytany po nim albo null. */
function Dzjedno(pid, x) {
  var D = window.VildaDziennikOtylosci, akcja = x.akcja, id = akcja.id, poprzedni = null, opcje = null;
  var odmowa = function (tekst) { Cm("err", tekst); return Dzw(); };
  if (akcja.rodzaj === "dodaj") {
    opcje = { id: akcja.dane.id }; // wpis ma ten sam numer co punkt na liście (Dznumer)
  } else {
    var w = D.wskazanyWpis(Dzs, akcja.widziane, id, akcja.dane);
    if (w && !w.zgodny) {
      Dzwroc = true;
      return odmowa("Nic nie zapisano: lista na ekranie była starsza niż dziennik leczenia (np. ten sam pomiar stał na niej dwa razy albo miał dawną treść). "
        + (Es ? "Aktualna lista pokaże się po zapisaniu albo anulowaniu edycji punktu." : "Lista jest już aktualna — sprawdź ją i w razie potrzeby powtórz zmianę."));
    }
    // Punktu nie ma w dzienniku ani na liście: lekarz właśnie go usuwa albo usunął po tej poprawce.
    if (!w && (akcja.rodzaj === "usun" || !I().some(function (p) { return p && String(p.id) === String(id); }))) {
      if (x.innaLista) return odmowa(DZNIE + (akcja.rodzaj === "usun"
        ? "lista punktów wczytała się od nowa, zanim zapisało się usunięcie punktu. Sprawdź w najnowszym zapisie wizyty, czy tego punktu już nie ma."
        : "wczytano zapis wizyty, w którym tego punktu nie ma. Otwórz najnowszy zapis wizyty i powtórz zmianę."));
      Dzlista();
      if (!Dznie.length && !Dzcz.length && Dznapis().indexOf(DZZOSTAJE) >= 0) Cc();
      return Dzw();
    }
    if (w) { poprzedni = w.wpis.punkt; id = poprzedni.id; }
  }
  var plan = D.planDzialania(Dzs, pid, {
    rodzaj: akcja.rodzaj, id: id, dane: akcja.dane ? Dzdane(akcja.dane, poprzedni) : null
  }, opcje);
  if (!plan.ok) {
    var powod = plan.bledy && plan.bledy[0], wpis = poprzedni && poprzedni.dziennik && poprzedni.dziennik.entryId;
    // Wpis dziennika wraca do swojej treści. Nowy punkt i dawny punkt wizyty zostają na liście, jak mówi komunikat.
    if (powod !== "konflikt" && !wpis) Dzlista();
    return odmowa(powod === "konflikt"
      ? DZDWIE
      : "Nie zapisano w dzienniku leczenia" + (powod === "data" ? " (wpis musi mieć datę wizyty)" : "") + " — "
        + (wpis ? "punkt zostaje bez zmian." : "zmiana zostaje tylko w formularzu tej wizyty."));
  }
  // P-OTYLOSC-SKOK: Włączenie, Zakończenie i zmiana leku zmieniają przebieg leczenia, a listy pacjentów liczą się
  // z zapisu wizyty — zobaczą zmianę dopiero po „Zapisz dane” (decyzja właściciela 2026-11-19: mówimy to wprost).
  var przebieg = Dzprzebieg(id);
  Dznie = Dznie.concat(plan.wersje);
  return Dzponow(pid, x.napis, function () { return przebieg || Dzprzebieg(plan.entryId); });
}
try {
  document.addEventListener("vilda:patient-loaded", function () { setTimeout(Dzstart, 450); });
  window.addEventListener("vilda:user-state-cleared", function () { setTimeout(Dzstart, 450); });
  document.addEventListener("vilda:main-session-restored", function () { Dzplan(50); });
  document.addEventListener("vilda:state-restored", function () { Dzplan(50); });
  document.addEventListener("vilda:persist-restored", function () { Edoddaj(); Dzplan(450); });
  setTimeout(Dzstart, 900);
} catch (e) { /* bez dokumentu (testy) */ }
/* P-OTYLOSC-FORMULARZ-PACJENT (2026-12-23): reset pól kart (docpro_state_persist.js: wczytanie pacjenta, „Wyczyść”, zmiana
   pacjenta w innej ramce) kończy też edycję punktu. Dzzew() kończy ją tylko wtedy, gdy punktu nie ma na nowej liście, więc
   po ponownym wczytaniu tego samego pacjenta albo po wczytaniu kopii jego karty nowa wizyta, wpisana w puste już pola,
   nadpisywała punkt edytowany wcześniej. Bez rysowania listy z dziennika i bez zapisu: lista może tu jeszcze należeć do
   poprzedniego pacjenta. Bez edycji nic się nie dzieje — komunikat o nieudanym zapisie ma zostać na ekranie.
   Zapamiętany lek (P-OTYLOSC-MONITOR-LEK) przepada zawsze: listę leków ten sam reset już wyczyścił. */
try {
  window.obesityTherapyMonitorZakonczEdycje = function () { Lkprzed = Lkzapas = null; if (Es) Ec(); else Lkpokaz(); };
} catch (e) { d(e); }
/* P-OTYLOSC-FORMULARZ-KOPIA (2026-12-23): po dodaniu punktu, po zapisie i po anulowaniu edycji monitor czyści pola z kodu, bez
   zdarzeń, więc kopia robocza karty przeglądarki (vilda_persist_runtime.js) dalej trzymała poprzednie wartości i F5 wpisywało
   właśnie dodaną wizytę z powrotem — można ją było dodać drugi raz. Fkopia() zgłasza kopii stan niedodanej wizyty zdarzeniem
   „input” (wskaźnik niezapisanych zmian zdarzenia z kodu pomija). Tuż po starcie strony i po wczytaniu pacjenta autozapis jest
   wstrzymany i takie zdarzenie przepada, dlatego Fksprawdz() co sekundę, najwyżej 8 razy, czeka na koniec przerwy i zgłasza
   go jeszcze raz.
   W trakcie edycji w tych samych polach stoi edytowany wpis (P-OTYLOSC-MONITOR-LEK, 2026-12-24), a kopia zapisuje każde
   zdarzenie pola, od razu i drugi raz chwilę później. Dlatego kopia dostaje nie pole z ekranu, tylko pole zastępcze o tym samym
   id z wartością niedodanej wizyty — po wejściu w edycję, bo ołówek bywa szybszy niż ten drugi odczyt, i po każdym zdarzeniu
   pola w trakcie edycji. Kopia czyta pola w kolejności zgłoszeń, więc zostaje w niej to ostatnie. */
var Fkzegar = null;
/** Wartość pola w niedodanej wizycie: w trakcie edycji ta sprzed niej, poza edycją to, co widać. */
function Fkwizyta(id) { return Es ? Lkprzed.pola[id] : c(id).value; }
function Fkzglos(ids) {
  if (Es && !Lkmoje(Lkprzed)) return;
  ids.forEach(function (id) {
    if (!c(id)) return;
    try {
      var zastepcze = document.createElement("input"), z = new Event("input");
      zastepcze.id = id;
      zastepcze.value = Fkwizyta(id);
      Object.defineProperty(z, "target", { value: zastepcze });
      document.dispatchEvent(z);
    } catch (x) { d(x); }
  });
}
function Fkprzerwa() {
  try {
    var P = window.VildaPersistence;
    return !!(P && typeof P.isAutosaveSuppressed == "function" && P.isAutosaveSuppressed());
  } catch (x) { d(x); return false; }
}
/** Zapisana kopia robocza: { id pola: wartość }; null, gdy jej nie ma. */
function Fkstan() {
  try {
    var P = window.VildaPersistence, stan = P && typeof P.readSharedPersist == "function" ? P.readSharedPersist({ ensurePersist: false }) : null;
    return stan && stan.byId || null;
  } catch (x) { d(x); return null; }
}
function Fksprawdz(ile, wPrzerwie) {
  clearTimeout(Fkzegar);
  if (!(ile > 0)) return;
  Fkzegar = setTimeout(function () {
    if (Fkprzerwa()) { Fksprawdz(ile - 1, true); return; }
    var kopia = wPrzerwie ? {} : Fkstan();
    var ids = kopia ? EDPOLA.filter(function (id) { return c(id) && (wPrzerwie || String(kopia[id] || "") !== Fkwizyta(id)); }) : [];
    if (!ids.length) return;
    Fkzglos(ids);
    Fksprawdz(ile - 1, false);
  }, 1000);
}
function Fkopia(ids) {
  Fkzglos(ids || EDPOLA);
  Fksprawdz(8, Fkprzerwa());
}
/* P-OTYLOSC-SKOK (etap 2 projektu „Leczenie otyłości — wpisy poza wizytą”, decyzje właściciela 2026-11-19):
   skok z Karty pacjenta — „Edytuj w DocPro →”, „Dodaj ponownie w DocPro →”, „Włączenie w DocPro →”. Pacjenta wczytuje
   vilda_skok_docpro.js (wpis vilda:gh-jump z polem obesity), potem woła tę funkcję. Tu: karta „Leczenie otyłości”
   na zakładce monitora i
   • edytuj — punkt w trybie edycji (jak ołówek ✎), gdy projekcja dziennika tej pacjentki już go ma;
   • ponownie — pola wypełnione z usuniętego wpisu; zapis przyciskiem rodzaju wizyty dodaje nowy wpis do dziennika;
   • wlaczenie — po oknie „Nowy pomiar / Odtwórz zapis” pola pomiaru puste i podpowiedź nowego cyklu.
   Nic nie zapisuje się samo. Inny pacjent ramki niż cel skoku — nic się nie dzieje. */
var Sk = 0;
var SkclearAction = null;
var SKTYP = { start: "Włączenie", "continue": "Kontynuacja", end: "Zakończenie" };
function SkrouteCurrent(isCurrent) {
  if (!isCurrent) return true;
  try { return isCurrent() === true; } catch (_e) { return false; }
}
function Skwidoczny(el) {
  try { return !!(el && el.offsetParent !== null && getComputedStyle(el).display !== "none"); } catch (e) { return false; }
}
function Skotworz(isCurrent) {
  if (!SkrouteCurrent(isCurrent)) return;
  var karta = c("obesityCard"), t = c("toggleObesityTherapy");
  if (!Skwidoczny(karta) && t) t.click();
  if (!SkrouteCurrent(isCurrent)) return;
  var sek = c("obesityMonitorSection"), tab = c("obesityTabMonBtn");
  if (!Skwidoczny(sek) && tab) tab.click();
}
function Skczekaj(warunek, ms, numer, isCurrent) {
  return new Promise(function (gotowe) {
    var koniec = Date.now() + ms;
    (function krok() {
      if (numer !== Sk || !SkrouteCurrent(isCurrent)) { gotowe(false); return; }
      var w;
      try { w = !!warunek(); } catch (e) { w = false; }
      if (w || Date.now() >= koniec) { gotowe(w); return; }
      setTimeout(krok, 150);
    })();
  });
}
function Skpodswietl(id) {
  try {
    var b = document.querySelector('#obesityTherapyTableWrap [data-id="' + String(id).replace(/["\\]/g, "") + '"]');
    var tr = b && b.closest ? b.closest("tr") : null;
    if (!tr) return;
    if (typeof tr.scrollIntoView == "function") tr.scrollIntoView({ block: "center" });
    // Klasa w arkuszu (inline_docpro_01.css), nie styl na elemencie (P-STYLE krok 5b).
    tr.classList.add("obm-row-skok");
    setTimeout(function () { try { tr.classList.remove("obm-row-skok"); } catch (e) { /* wiersz przerysowany */ } }, 2600);
  } catch (e) {
    d(e);
  }
}
function Skwypelnij(dane, isCurrent) {
  if (!SkrouteCurrent(isCurrent)) return;
  Ec();
  Ek("obesityAge", dane.ageYears == null ? "" : dane.ageYears);
  Ek("obesityAgeMonths", dane.ageMonths == null ? "" : dane.ageMonths);
  Ek("obesityWeight", dane.weight == null ? "" : dane.weight);
  Ek("obesityHeight", Number(dane.height) > 0 ? dane.height : "");
  Ek("obesityDose", dane.dose || "");
  Ek("obesityDate", dane.dateISO || "");
  if (!Eg(dane.drug, dane.substance)) {
    Lkustaw(""); // nie lek wybrany wcześniej do innej wizyty
    if (f(dane.drug) || f(dane.substance)) Lkzapas = { drug: f(dane.drug), substance: f(dane.substance), pid: Bpm_pacjent_obesityTherapyPoints() };
  }
  try { CyS(); } catch (e) { d(e); }
}
// A later, explicit Clear click owns its UI lifetime independently of the
// completed route. Capture it only while that original route is still valid.
function SkcaptureClearAction(cel, numer, routeCurrent) {
  if (!SkrouteCurrent(routeCurrent)) return null;
  var scope = null, observer = null, alive = true, used = false, bound = false, button = null, message = null, action, cleanup = [];
  try {
    var transport = window.VildaUiIntents, vault = window.VildaVault, monitor = window.obesityTherapyMonitorSkok;
    if (!transport || typeof transport.captureCallerScope !== 'function' || typeof monitor !== 'function' || monitor.uiIntentLandingVersion !== 1 || !vault || !vault.isUnlocked()
      || typeof vault.captureSyncOperationSession !== 'function' || typeof vault.assertSyncOperationSession !== 'function') return null;
    var account = vault.getCurrentUser();
    if (!account || !account.userId) return null;
    var accountId = account.userId, ticket = vault.captureSyncOperationSession();
    var storageMode = typeof vault.getCurrentStorageModeSync === 'function' ? vault.getCurrentStorageModeSync() : null;
    var ephemeral = typeof vault.isEphemeralMode === 'function' ? vault.isEphemeralMode() : null;
    if (typeof vault.getCurrentStorageModeSync === 'function' && typeof storageMode !== 'string'
      || typeof vault.isEphemeralMode === 'function' && typeof ephemeral !== 'boolean') return null;
    var visitContext = window.VildaVisitContext || null;
    function visitId() {
      if (!visitContext) return null;
      if (typeof visitContext.currentFor !== 'function') throw new Error('visit-context-unavailable');
      var visit = visitContext.currentFor(cel.patientId);
      return visit && visit.visitId || null;
    }
    var visit = visitId(), editing = Es;
    scope = transport.captureCallerScope();
    function ownerCurrent() {
      try {
        var user = vault.getCurrentUser(), auth = window.VildaAuthUI;
        if (!alive || numer !== Sk || window.obesityTherapyMonitorSkok !== monitor || monitor.uiIntentLandingVersion !== 1 || window.VildaUiIntents !== transport || window.VildaVault !== vault || !vault.isUnlocked()
          || !user || user.userId !== accountId || window.VildaGuestMode === true || auth && typeof auth.isGuestMode === 'function' && auth.isGuestMode()
          || !scope.isCurrent() || window._vildaCurrentPatientId !== cel.patientId || (window.VildaVisitContext || null) !== visitContext || visitId() !== visit
          || Es !== editing || (typeof vault.getCurrentStorageModeSync === 'function' ? vault.getCurrentStorageModeSync() : null) !== storageMode
          || (typeof vault.isEphemeralMode === 'function' ? vault.isEphemeralMode() : null) !== ephemeral) return false;
        vault.assertSyncOperationSession(ticket);
        return true;
      } catch (_e) { return false; }
    }
    function dispose() {
      if (!alive) return;
      alive = false;
      if (scope) scope.dispose();
      if (observer) observer.disconnect();
      cleanup.splice(0).forEach(function (remove) { try { remove(); } catch (_e) { /* retired action */ } });
      if (SkclearAction === action) SkclearAction = null;
    }
    function listen(target, type, callback) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, callback, true);
      cleanup.push(function () { target.removeEventListener(type, callback, true); });
    }
    function exactButton(target) {
      return !!(target && target === button && target.isConnected && message && message.isConnected
        && c('obesityTherapyActionMsg') === message && !message.hidden && message.contains(target));
    }
    action = {
      dispose: dispose,
      bind: function () {
        if (bound) return false;
        if (!SkrouteCurrent(routeCurrent) || !ownerCurrent() || typeof window.MutationObserver !== 'function') { dispose(); return false; }
        message = c('obesityTherapyActionMsg');
        var buttons = message && message.querySelectorAll('.obm-msg-actions > button');
        if (!buttons || buttons.length !== 1) { dispose(); return false; }
        button = buttons[0];
        if (!exactButton(button) || !SkrouteCurrent(routeCurrent) || !ownerCurrent()) { dispose(); return false; }
        if (!document.documentElement) { dispose(); return false; }
        observer = new window.MutationObserver(function () { if (!exactButton(button) || !ownerCurrent()) dispose(); });
        // Observe a persistent ancestor as well: removing the whole message or
        // its card does not mutate the detached message's own subtree.
        observer.observe(document.documentElement, { childList: true, subtree: true });
        observer.observe(message, { attributes: true, attributeFilter: ['hidden'] });
        listen(window, 'pagehide', dispose);
        listen(window, 'vilda:user-state-cleared', dispose);
        listen(document, 'visibilitychange', function () { if (!ownerCurrent()) dispose(); });
        ['vilda:patient-loaded', 'vilda:json-imported', 'vilda:load-choice-applied', 'vilda:state-restored', 'vilda:user-state-cleared'].forEach(function (type) { listen(document, type, dispose); });
        var host = window.frameElement ? window.parent : window;
        listen(window, 'hashchange', dispose); listen(window, 'popstate', dispose);
        if (host !== window) { listen(host, 'hashchange', dispose); listen(host, 'popstate', dispose); }
        bound = true;
        routeCurrent = null;
        return true;
      },
      run: function (event) {
        if (used || !event || !exactButton(event.currentTarget) || !ownerCurrent()) { dispose(); return; }
        used = true;
        try { Ec(); if (ownerCurrent()) Cc(); } finally { dispose(); }
      }
    };
    if (!SkrouteCurrent(routeCurrent) || !ownerCurrent()) { dispose(); return null; }
    if (SkclearAction) SkclearAction.dispose();
    SkclearAction = action;
    return action;
  } catch (_e) {
    if (scope) scope.dispose();
    return null;
  }
}
window.obesityTherapyMonitorSkok = function (cel, options) {
  if (!cel || typeof cel != "object" || typeof cel.patientId != "string" || !cel.patientId) return false;
  if (options != null && (typeof options.isCurrent !== 'function' || typeof options.onComplete !== 'function')) return false;
  var scoped = !!(options && typeof options.isCurrent === 'function');
  if (scoped && !SkrouteCurrent(options.isCurrent)) return false;
  var numer = ++Sk;
  if (SkclearAction) SkclearAction.dispose();
  var tenPacjent = function () { return window._vildaCurrentPatientId === cel.patientId; };
  var isCurrent = scoped ? function () { return numer === Sk && tenPacjent() && SkrouteCurrent(options.isCurrent); } : null;
  var completed = false;
  function complete() {
    if (completed) return;
    completed = true;
    if (scoped && typeof options.onComplete === 'function') options.onComplete();
  }
  var bezOkna = function () { return !document.getElementById("vildaLoadChoiceModal"); };
  var dziennik = function () { return tenPacjent() && Dzp() === cel.patientId && Dzpid === cel.patientId && !!Dzs; };
  var wczytany = dziennik();
  if (!wczytany && tenPacjent()) Dzplan(600); // lista tego pacjenta jest, a dziennik nieprzeczytany — nie czekamy na zdarzenie
  // Tylko „wlaczenie” po wczytaniu pokazuje okno wyboru wizyty — czekamy na decyzję lekarza (bez limitu praktycznego).
  var okno = cel.tryb === "wlaczenie" && cel.poWczytaniu ? Skczekaj(bezOkna, 6 * 60 * 60 * 1000, numer, isCurrent) : Promise.resolve(true);
  // Moduł otyłości w DocPro pokazuje się po potwierdzeniu dostępu PRO i trybu profesjonalnego — chwilę po starcie strony.
  var modul = function () { return Skwidoczny(c("obesityCard")) || Skwidoczny(c("toggleObesityTherapy")); };
  var work = okno.then(function () {
    if (!SkrouteCurrent(isCurrent)) return false;
    return Skczekaj(dziennik, 15000, numer, isCurrent);
  }).then(function (jest) {
    if (!jest || !wczytany || numer !== Sk || !tenPacjent() || !SkrouteCurrent(isCurrent)) return jest;
    // Pacjent był już wczytany. Zapis wizyty albo notatka z innego urządzenia mogły dojść później: Karta już je zna,
    // a monitor jeszcze nie — więc dziennik czytamy od nowa (P-OTYLOSC-PORZADEK).
    if (Es) Ec();
    return Dzw().then(function () { return jest; });
  }).then(function (jest) {
    if (!SkrouteCurrent(isCurrent)) return false;
    return Skczekaj(modul, 10000, numer, isCurrent).then(function () { return jest; });
  }).then(function (jest) {
    if (numer !== Sk || !tenPacjent() || !SkrouteCurrent(isCurrent)) return;
    Skotworz(isCurrent);
    if (!SkrouteCurrent(isCurrent)) return;
    if (cel.tryb === "edytuj") {
      return Skczekaj(function () { return I().some(function (p) { return p && String(p.id) === String(cel.entryId); }); }, jest ? 3000 : 0, numer, isCurrent).then(function (ma) {
        if (numer !== Sk || !SkrouteCurrent(isCurrent)) return;
        if (!ma) { Cm("warn", "Nie znaleziono tego wpisu w monitorze — sprawdź listę punktów albo odśwież Kartę pacjenta."); return; }
        if (!SkrouteCurrent(isCurrent)) return;
        Ee(String(cel.entryId));
        if (!SkrouteCurrent(isCurrent)) return;
        Skpodswietl(cel.entryId);
      });
    } else if (cel.tryb === "ponownie") {
      // Dane usuniętego wpisu — z dziennika tej pacjentki (sejf), nie z wpisu skoku w sessionStorage.
      var usuniety;
      try { usuniety = jest && cel.entryId ? window.VildaDziennikOtylosci.wpisPoId(Dzs, String(cel.entryId)) : null; } catch (e) { usuniety = null; }
      var dane = usuniety && usuniety.biezaca && usuniety.biezaca.dane;
      if (!dane || typeof dane != "object") { Cm("warn", "Nie znaleziono usuniętego wpisu w dzienniku leczenia — wpisz punkt w monitorze."); return; }
      if (!SkrouteCurrent(isCurrent)) return;
      Skwypelnij(dane, isCurrent);
      if (!SkrouteCurrent(isCurrent)) return;
      var typ = SKTYP[dane.type] || "Kontynuacja", data = dane.dateISO ? String(dane.dateISO).split("-").reverse().join(".") : "";
      var clearAction = scoped ? SkcaptureClearAction(cel, numer, isCurrent) : null;
      Cm("info", "Uzupełniono z usuniętego wpisu: " + typ + (data ? ", " + data : "") + ". Sprawdź pola i zapisz przyciskiem „" + typ + " leczenia”.", [{ label: "Wyczyść pola", run: scoped ? clearAction ? clearAction.run : function () {} : function () { Ec(); Cc(); } }]);
      if (clearAction) clearAction.bind();
    } else if (cel.tryb === "wlaczenie") {
      if (!SkrouteCurrent(isCurrent)) return;
      Ec();
      if (!SkrouteCurrent(isCurrent)) return;
      Cm("info", "Nowy cykl leczenia otyłości. Wpisz pomiary z tej wizyty, lek, dawkę i datę, potem wybierz „Włączenie leczenia”.");
    }
    if (!SkrouteCurrent(isCurrent)) return;
    try { var bar = c("obesityTherapyActionMsg"); bar && !bar.hidden && typeof bar.scrollIntoView == "function" && bar.scrollIntoView({ block: "nearest" }); } catch (e) { d(e); }
  });
  if (scoped) work.then(complete, function (error) { if (SkrouteCurrent(isCurrent)) d(error); complete(); });
  return true;
};
Object.defineProperty(window.obesityTherapyMonitorSkok, 'uiIntentLandingVersion', { value: 1 });
/* P-OTYLOSC-DAWKA (temat B projektu „Leczenie otyłości — wpisy poza wizytą”, decyzja właściciela 2026-11-19:
   „Przecinek + podpowiedzi”). Dawka zostaje wolnym tekstem i zapisuje się tak, jak ją wpisano. Zmienia się widok:
   • tabela punktów pokazuje dawkę z przecinkiem dziesiętnym („0.25” → „0,25”; VildaDziennikOtylosci.dawkaPL);
   • pod polami formularza — przyciski z dawkami z tabeli zwiększania dawki ChPL wybranego leku (atrybut data-dawki
     opcji listy leku ustawia obesity_therapy.js; reguły w VildaDziennikOtylosci.podpowiedziDawek). Kliknięcie wpisuje
     dawkę w pole „Dawka”; można też wpisać inną. Bez leku na liście albo bez modułu dziennika — nic się nie pokazuje. */
function Dwpl(t) {
  var D = window.VildaDziennikOtylosci;
  try {
    return D && typeof D.dawkaPL == "function" ? D.dawkaPL(t) : String(t == null ? "" : t);
  } catch (e) {
    return d(e), String(t == null ? "" : t);
  }
}
function Dwzaznacz() {
  var box = c("obesityDoseHints"), pole = c("obesityDose");
  if (!box) return;
  var biezaca = Dwpl(pole ? pole.value : "");
  Array.prototype.forEach.call(box.querySelectorAll("button[data-dawka]"), function (b) {
    b.setAttribute("aria-pressed", b.getAttribute("data-dawka") === biezaca ? "true" : "false");
  });
}
function Dwinit(box) {
  if (box.getAttribute("data-dw") === "1") return;
  box.setAttribute("data-dw", "1");
  box.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest("button[data-dawka]") : null, pole = c("obesityDose");
    if (!b || !pole) return;
    pole.value = b.getAttribute("data-dawka");
    try { pole.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) { d(e); }
    Dwzaznacz();
  });
  var pole = c("obesityDose");
  pole && pole.addEventListener("input", Dwzaznacz);
}
function Dwpodp() {
  var box = c("obesityDoseHints");
  if (!box) return;
  Dwinit(box);
  var lista = c("obesityMonDrug"), D = window.VildaDziennikOtylosci, dane, opcja = null;
  try {
    opcja = lista && lista.value && lista.selectedIndex >= 0 ? lista.options[lista.selectedIndex] : null;
    dane = opcja && D && typeof D.podpowiedziDawek == "function"
      ? D.podpowiedziDawek(JSON.parse(opcja.getAttribute("data-dawki") || "[]"), opcja.getAttribute("data-czestosc") || "")
      : null;
  } catch (e) {
    d(e);
    dane = null;
  }
  box.textContent = "";
  if (!dane || (!dane.dawki.length && !dane.uwagi.length)) {
    box.hidden = true;
    return;
  }
  var nazwa = String(opcja.text || "").split(" (")[0].split(" –")[0].trim();
  var tyt = document.createElement("span");
  tyt.className = "obm-dawki-tyt";
  tyt.textContent = "Dawki wg ChPL" + (nazwa ? " — " + nazwa : "") + ":";
  box.appendChild(tyt);
  var rzad = document.createElement("span");
  rzad.className = "obm-dawki-lista";
  dane.dawki.forEach(function (x) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "obm-dawka";
    b.textContent = x.wartosc;
    b.setAttribute("data-dawka", x.wartosc);
    var opis = [x.etykieta, x.uwaga].filter(Boolean).join(" · ");
    opis && b.setAttribute("title", opis);
    rzad.appendChild(b);
  });
  box.appendChild(rzad);
  dane.uwagi.forEach(function (u) {
    var m = document.createElement("small");
    m.className = "obm-dawki-uw";
    m.textContent = u;
    box.appendChild(m);
  });
  var kon = document.createElement("small");
  kon.className = "obm-dawki-uw";
  kon.textContent = "Kliknij, aby wpisać dawkę, albo wpisz inną w polu „Dawka”.";
  box.appendChild(kon);
  box.hidden = false;
  Dwzaznacz();
}
/* P-OTYLOSC-WZROST (etap 1 projektu „Leczenie otyłości — wpisy poza wizytą”, decyzje właściciela 2026-11-17/18).
   Rodzic co miesiąc przysyła masę dziecka, a wzrostu nie mierzy się co miesiąc (dorosły w ogóle nie rośnie), więc:
   • Kontynuacja zapisuje się bez wzrostu (BMI i BMI-SDS tego punktu zostają puste). Wzrost jest wymagany przy
     Włączeniu i przy Zakończeniu cyklu dziecka — tę regułę (R9) i datę wizyty każdego nowego punktu (R8) trzyma
     moduł cykli vilda_cykle_leczenia.js. Bez modułu (nie wczytał się) monitor wymaga wzrostu jak dotąd;
   • wzrost wpisany, ale nie liczba > 0, jest błędem — nie znika po cichu;
   • „Uzupełnij z formularza” wpisuje datę pomiaru tej wizyty (VildaDobAge.readMeasuredAtISO), a gdy nie jest
     pewna — dzisiejszą, jak dotąd. Odtworzona dawna wizyta nie dostaje już dzisiejszej daty;
   • pod polem wzrostu: ostatni zapisany wzrost i jego data. */
function Hc() {
  var t = window.VildaCykleLeczenia;
  return !!(t && typeof t.sprawdz == "function");
}
function Hm(t) {
  return (Hc() ? "Uzupełnij co najmniej wiek i masę, aby " : "Uzupełnij co najmniej wiek, masę i wzrost, aby ") + t + ".";
}
function Hw(t) {
  var e = String(t == null ? "" : t).trim().replace(",", ".");
  if (e === "") return { wzrost: null, blad: "" };
  var n = parseFloat(e);
  return isFinite(n) && n > 0
    ? { wzrost: n, blad: "" }
    : { wzrost: null, blad: "Wzrost: wpisz liczbę w cm (np. 163,5) albo zostaw pole puste, jeśli wzrostu nie mierzono." };
}
function Hf(t) {
  var e = c(t);
  if (!e) return;
  try {
    e.setAttribute("aria-invalid", "true");
    typeof e.focus == "function" && e.focus();
  } catch (n) {
    d(n);
  }
}
function Hk(t) {
  t === "brak-daty" ? Hf("obesityDate") : t === "brak-wzrostu" && Hf("obesityHeight");
}
function Hd() {
  try {
    var t = window.VildaDobAge,
      e = t && typeof t.readMeasuredAtISO == "function" ? t.readMeasuredAtISO() : null;
    return typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e) ? e : "";
  } catch (n) {
    return d(n), "";
  }
}
function Hl() {
  ["obesityDate", "obesityHeight"].forEach(function (t) {
    var e = c(t);
    e && e.removeAttribute("aria-invalid");
  });
  var n = c("obesityHeightLast");
  if (!n) return;
  var o = null;
  try {
    var r = I().filter(function (a) {
        return a && Number(a.height) > 0;
      }),
      u = window.VildaCykleLeczenia;
    r = u && typeof u.uporzadkuj == "function" ? u.uporzadkuj(r).punkty : r;
    o = r.length ? r[r.length - 1] : null;
  } catch (s) {
    d(s);
  }
  var h = o ? $(o.dateISO) : "";
  n.textContent = o ? "Ostatni wzrost: " + F(Number(o.height), 1) + " cm" + (h ? " · " + h : "") : "";
  n.hidden = !o;
}
function Ep(){var t=c("age"),e=c("ageMonths"),n=c("weight"),o=c("height"),r=t?String(t.value||"").trim():"",u=e?String(e.value||"").trim():"",a=n?String(n.value||"").trim():"",s=o?String(o.value||"").trim():"";if(!r&&!a&&!s){try{window.alert("Formularz g\u0142\xF3wny jest pusty \u2014 wpisz u g\xF3ry strony wiek, mas\u0119 i wzrost, a potem wr\xF3\u0107 tutaj.")}catch{}return!1}Ek("obesityAge",r),Ek("obesityAgeMonths",u===""?"0":u),Ek("obesityWeight",a),Ek("obesityHeight",s),Ek("obesityDate",Hd()||Et());Lkzapas=null;/* P-LEK: ten sam dopasowywacz, co przy edycji — jedna kopia reguly. W trakcie edycji lek wpisu zostaje (P-OTYLOSC-MONITOR-LEK): „lek z poprzedniego punktu” dotyczy nowej wizyty. */var h=Es?null:Eo(I());return h&&Eg(h.drug,h.substance),Fkopia(),CyS(),!0}var Es="";function Eu(){var t=c("obesityEditBar");if(!t)return;if(!Es){t.style.display="none";t.textContent="";return}var e=I().filter(function(n){return String(n.id)===Es})[0];if(!e){t.style.display="none";return}t.textContent="";var n=document.createElement("span");n.textContent="Edytujesz punkt: "+lt(e.type)+", "+ct(e)+($(e.dateISO)?", "+$(e.dateISO):"")+".";t.appendChild(n);var o=document.createElement("span");o.className="obm-edit-hint";o.textContent=" Zapisz przyciskiem rodzaju wizyty \u2014 mo\u017Cesz przy okazji poprawi\u0107 rodzaj.";t.appendChild(o);var r=document.createElement("button");r.type="button";r.className="igf-btn";r.style.marginLeft="8px";r.textContent="Anuluj edycj\u0119";r.addEventListener("click",function(){Ec();Dzrysuj()});t.appendChild(r);t.style.display=""}/* P-LEK (2026-09-18): edycja punktu leczenia nie przywracala wyboru leku, wiec zapis
   nadpisywal lek BIEZACYM stanem listy. Kryteria odpowiedzi wg ChPL roznia sie miedzy
   preparatami (liraglutyd 4 % po 12 tyg., semaglutyd 5 %, naltrekson+bupropion 5 % po
   16 tyg.), wiec podmieniony lek zmienia prog, wedlug ktorego oceniana jest terapia.
   Lkopcja() szuka opcji listy dla leku ZAPISANEGO W PUNKCIE (-1, gdy zadna nie pasuje), a Eg() ustawia na nia liste
   i oddaje false, gdy nie ma czego ustawic. */
function Lkopcja(t,e){var n=c("obesityMonDrug");if(!n||!n.options)return-1;var o=f(t||""),r=f(e||"");if(!o&&!r)return-1;for(var u=0;u<n.options.length;u++){var a=n.options[u],s=f(a.text||""),h=f(a.getAttribute&&a.getAttribute("data-substance")||"");if(o&&s===o||!o&&r&&h===r)return u}return-1}
function Eg(t,e){var n=c("obesityMonDrug"),u=Lkopcja(t,e);if(u<0)return!1;n.selectedIndex=u;try{n.dispatchEvent(new Event("change",{bubbles:!0}))}catch{}return!0}
/* P-LEK: lek do zapisu. Z listy, a gdy lista nic nie pokazuje (np. etykieta preparatu
   zmienila brzmienie i Eg() nie znalazlo dopasowania), z punktu, ktory wlasnie edytujemy —
   zeby poprawka masy nie kasowala zapisanego preparatu. Bez edycji tak samo wraca lek spoza listy
   z usunietego wpisu („Dodaj ponownie”, Lkzapas); edycja go kasuje. */
function Eh(){var t=ht();if(Lkmoje(Lkzapas)&&!f(t.drug)&&!f(t.substance))return{drug:Lkzapas.drug,substance:Lkzapas.substance};if(!Es||f(t.drug)||f(t.substance))return t;var e=I().filter(function(n){return String(n.id)===String(Es)})[0];return e&&(f(e.drug)||f(e.substance))?{drug:e.drug||"",substance:e.substance||""}:t}
/* P-OTYLOSC-MONITOR-LEK (2026-12-23, zgoda właściciela: „Popraw lek w monitorze”): lek zmienia się tylko wtedy, gdy wybierze go
   lekarz. Dotąd lista zostawała na leku z poprzedniej czynności, gdy wpis nie miał leku albo miał lek spoza listy (np.
   Orlistat): poprawka masy i „Dodaj ponownie w DocPro →” zapisywały go wtedy we wpisie, a od leku zależy ocena wg ChPL.
   Lkprzed — pola sprzed edycji { pola, pid, zmiana }, czyli niedodana wizyta (dla kopii roboczej, Fkwizyta). Na ekran wraca
   z nich tylko wybór z listy leków: po zapisie, po anulowaniu i po przerwaniu edycji; pusty
   nie wraca, wtedy na liście zostaje lek wpisu, jak dotąd. Gdy lekarz w trakcie edycji sam wybrał lek i zapisał wpis (zmiana),
   zostaje ten nowy wybór.
   Lkzapas — lek spoza listy z usuniętego wpisu { drug, substance, pid }. Trafia do nowego wpisu (Eh), dopóki lekarz nie
   wybierze innego z listy, nie wyczyści pól, nie zacznie edycji, nie uzupełni pól z formularza albo nie zapisze wizyty.
   Co się zapisze, gdy lista stoi na „– wybierz –”, mówi wiersz pod nią (Lkpokaz). */
var Lkprzed = null, Lkzapas = null;
/** Pamięć leku należy do pacjenta, przy którym powstała. Pusty pid to nowy pacjent, jeszcze bez numeru: pierwszy zapis nadaje
    numer, a nie zmienia pacjenta. */
function Lkmoje(x) {
  return !!x && (!x.pid || x.pid === Bpm_pacjent_obesityTherapyPoints());
}
function Lkpola() {
  var pola = {};
  EDPOLA.forEach(function (id) { var e = c(id); pola[id] = e ? e.value : ""; });
  return { pola: pola, pid: Bpm_pacjent_obesityTherapyPoints() };
}
/** Ustawia listę z kodu. Zdarzenie „change” idzie jak przy wyborze lekarza (podpowiedzi dawek, przydział do cyklu, przyciski). */
function Lkustaw(wybor) {
  var e = c("obesityMonDrug");
  if (!e || e.value === wybor) return;
  e.value = wybor;
  try { e.dispatchEvent(new Event("change", { bubbles: true })); } catch (x) { d(x); }
}
/** Zdanie pod listą leków, gdy stoi na „– wybierz –”, a do wpisu i tak trafi lek: ten, który ma edytowany wpis, albo lek spoza
    listy z usuniętego wpisu („Dodaj ponownie”). Lekarz ma widzieć, co się zapisze. */
function Lkzdanie() {
  var e = c("obesityMonDrug"), lek = e && !e.value ? Eh() : null, nazwa = lek ? f(lek.drug) || f(lek.substance) : "";
  if (!nazwa) return "";
  return "Lek z wpisu: " + nazwa + (Lkopcja(lek.drug, lek.substance) < 0 ? " (spoza listy)" : "") + " – zostanie, jeśli nie wybierzesz innego.";
}
function Lkpokaz() {
  var o = c("obesityMonDrugInfo"), t = o ? Lkzdanie() : "";
  if (!o || o.textContent === t) return;
  o.textContent = t;
  o.hidden = !t;
}
/** „change” z wybranym lekiem: lek usuniętego wpisu już nie obowiązuje, a w trakcie edycji to wybór lekarza. Zdarzenie przy
    „– wybierz –” wysyła też program (Lkustaw, odtworzenie pól karty) — to nie jest wybór lekarza i niczego nie kończy. */
function Lkzmiana() {
  var e = c("obesityMonDrug");
  if (!e || !e.value || window.__vildaPersistRestoring) return;
  Lkzapas = null;
  if (Lkprzed) Lkprzed.zmiana = true;
}
/** Lista na leku wpisu. Bez „change”, bo to nie wybór lekarza; własne zdarzenie chowa podpowiedź leku z notatek
    (obesity_therapy.js), jak przy wyborze z listy. */
function Lkwpisu(p) {
  var e = c("obesityMonDrug"), i = Lkopcja(p.drug, p.substance);
  if (!e) return;
  if (i < 0) { e.value = ""; return; }
  e.selectedIndex = i;
  try { e.dispatchEvent(new Event("obesity-drug-from-entry")); } catch (x) { d(x); }
}
/* Edytowany wpis nie należy do kopii roboczej: ona trzyma niedodaną wizytę. Powrót do karty DocPro w powłoce wpisuje kopię
   w pola (vilda:persist-restored), więc w trakcie edycji oddajemy to, co stało w nich przed odtworzeniem. */
var Edpola = null, EDPOLA = ["obesityAge", "obesityAgeMonths", "obesityWeight", "obesityHeight", "obesityDate", "obesityMonDrug", "obesityDose"];
function Edzapamietaj() {
  if (window.__vildaPersistRestoring) return;
  Edpola = Es ? { id: Es, pola: EDPOLA.map(function (id) { var e = c(id); return e ? e.value : ""; }) } : null;
}
function Edoddaj() {
  if (!Es || !Edpola || Edpola.id !== Es || !Lkmoje(Lkprzed)) return;
  // W polach stoi teraz niedodana wizyta z kopii. Edycja mogła zacząć się wcześniej, przy polach jeszcze pustych (skok z Karty).
  var kopia = Fkstan() || {};
  EDPOLA.forEach(function (id, i) { if (id in kopia && c(id)) Lkprzed.pola[id] = c(id).value; Ek(id, Edpola.pola[i]); });
  CyS();
}
/** P-WYLOGUJ-PYTANIE: wpisana, ale niedodana wizyta albo niezapisana poprawka punktu. Po dodaniu i po „Anuluj” Ec() czyści te cztery pola. */
function Niezapisane() {
  var pola = { obesityWeight: "weight", obesityHeight: "height", obesityDate: "dateISO", obesityDose: "dose" }, p = null;
  if (Es) {
    p = I().filter(function (x) { return String(x.id) === Es; })[0];
    if (!p) return false;
    if (Lkprzed && Lkprzed.zmiana) return true;
    pola.obesityAge = "ageYears"; pola.obesityAgeMonths = "ageMonths";
  }
  return Object.keys(pola).some(function (id) {
    var e = c(id), bylo = p && p[pola[id]];
    return !!e && e.value.trim() !== (bylo == null ? "" : String(bylo).trim());
  });
}
/** M12: dawka bez leku. Przy poprawce tylko nowa albo zmieniona — starych wpisów nie trzeba uzupełniać, żeby poprawić masę.
    Reguła dotyczy tego formularza, nie modułu cykli: „Przywróć” w Karcie i synchronizacja przyjmują stare wpisy jak dotąd. */
function Lkbrak(dawka, lek, edytowany) {
  if (!dawka || f(lek.drug) || f(lek.substance)) return false;
  var p = edytowany ? I().filter(function (x) { return String(x.id) === String(edytowany); })[0] : null;
  return !p || String(p.dose == null ? "" : p.dose).trim() !== dawka;
}
/** Wpis z samą nazwą preparatu („Wegovy”): jego opis nie zgadza się z opcją, ale lek jest na liście i można go wybrać. */
function Lknazwa(nazwa) {
  var e = c("obesityMonDrug"), n = f(nazwa).toLowerCase();
  return !!n && !!e && Array.prototype.some.call(e.options, function (o) { return !!o.value && f(o.text).toLowerCase().indexOf(n + " ") === 0; });
}
/** Karta przyjmie Kontynuację tylko u zapisanego pacjenta i w trwającym cyklu (aktywnyCykl w vilda_cykle_leczenia.js). */
function Lkkarta() {
  try {
    var pid = window._vildaCurrentPatientId, zapisany = typeof pid == "string" && pid && pid.indexOf("__vilda") !== 0;
    var k = zapisany ? window.VildaCykleLeczenia.podziel(I()).cykle : [];
    return k.length > 0 && k[k.length - 1].stan !== "zakonczony";
  } catch (x) { d(x); return false; }
}
/** Lek spoza listy (np. Orlistat) z poprzednich wpisów: Kontynuację z nim i z dawką przyjmie Karta pacjenta. */
function Lkodmowa(typ) {
  var p = typ === "continue" && !Es && Lkkarta() ? Eo(I()) : null, nazwa = p && Lkopcja(p.drug, p.substance) < 0 && !Lknazwa(p.drug) ? p.drug || p.substance : "";
  Cm("err", "Wpisano dawkę, ale nie wybrano leku. " + (nazwa
    ? "Leku " + nazwa + " nie ma na liście – Kontynuację z tym lekiem dodasz w Karcie pacjenta („+\u00a0Kontynuacja”). Możesz też wybrać lek z listy albo usunąć dawkę."
    : "Wybierz lek z listy albo usuń dawkę."));
  var e = c("obesityMonDrug"), o = c("obesityTherapyActionMsg");
  try {
    if (e && o && window.innerWidth < 700) {
      // Telefon: custom-fixes.js wyłącza tam scrollIntoView. Okno stawia listę leków u góry ekranu, a komunikat mieści się pod nią;
      // gdy w powłoce brakuje na to miejsca, pierwszeństwo ma cały komunikat nad dolnym paskiem.
      e.focus({ preventScroll: true });
      var pasek = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--vilda-shell-dock-h")) || 0;
      window.scrollBy({ top: Math.max(e.getBoundingClientRect().top - 8, o.getBoundingClientRect().bottom + 8 - window.innerHeight + pasek) });
    } else { if (e) e.focus(); if (o) o.scrollIntoView({ block: "nearest" }); }
  } catch (x) { d(x); }
}
function Ee(t){Cc();if(Dzdwie(t))return;var e=I().filter(function(o){return String(o.id)===String(t)})[0];if(!e)return;Es||(Lkprzed=Lkpola());Lkprzed&&(Lkprzed.zmiana=!1);Lkzapas=null;Es=String(e.id);Fkopia();Dzwid=Dzkop();var n=function(o,r){var u=c(o);u&&(u.value=r==null?"":String(r))};n("obesityAge",e.ageYears==null?"":e.ageYears);n("obesityAgeMonths",e.ageMonths==null?"":e.ageMonths);n("obesityWeight",e.weight==null?"":e.weight);n("obesityHeight",e.height==null?"":e.height);n("obesityDose",e.dose||"");n("obesityDate",e.dateISO||"");/* P-LEK: lista leku wraca do stanu z punktu, zanim Eu() cokolwiek przeliczy. Punkt bez leku albo z lekiem spoza listy — „– wybierz –”, nie lek z poprzedniej czynnosci. Bez zdarzenia „change”: kopia robocza trzyma dalej niedodana wizyte z lekiem, ktory wybral lekarz. Podpowiedzi dawek i przyciski liczy l(). */Lkwpisu(e);Eu();try{l()}catch(Cl2){d(Cl2)}try{var o=c("obesityEditBar");o&&typeof o.scrollIntoView=="function"&&o.scrollIntoView({block:"nearest"})}catch{}}function Ec(){var Lkw=Lkmoje(Lkprzed)?Lkprzed.pola.obesityMonDrug:"";Es="";Lkprzed=null;Lkzapas=null;Cc();["obesityWeight","obesityHeight","obesityDate","obesityDose"].forEach(function(t){var e=c(t);e&&(e.value="")});Lkw&&Lkustaw(Lkw);Fkopia();Eu();CyS()}/* OBESITY-EDIT-1: zapis edycji. Potwierdzenie pojawia sie, gdy ruszamy PUNKT ODNIESIENIA — od niego liczy sie redukcja masy, redukcja BMI i werdykt progow ChPL w Karcie Pacjenta, wiec zmiana tutaj przepisuje wniosek kliniczny, a nie tylko liczbe w tabeli. */function Eb(t){if(!Es)return!1;Cc();if(Dzdwie(Es))return!1;var Hz=Hw(J("obesityHeight"));if(Hz.blad){Cm("err",Hz.blad),Hf("obesityHeight");return!1}var e=x("obesityAge"),n=x("obesityAgeMonths"),o=x("obesityWeight"),r=x("obesityHeight"),u=J("obesityDose"),a=st(J("obesityDate"));isFinite(n)||(n=0);var s=Math.round((isFinite(e)?e:0)*12+n),h=Eh(),b=Ed(I(),Es,{type:t,ageMonthsTotal:s,weight:o,height:r,dose:u,dateISO:a,drug:h.drug,substance:h.substance});if(["brak-punktu","zly-rodzaj","braki"].indexOf(b.reason)<0&&Lkbrak(u,h,Es)){Lkodmowa();return!1}if(!b.ok){var p=b.message?b.message:b.reason==="drugi-start"?"Punkt \u201EW\u0142\u0105czenie\u201D ju\u017C istnieje \u2014 w jednym leczeniu mo\u017Ce by\u0107 tylko jeden punkt odniesienia. Zmie\u0144 tamten albo zapisz ten jako \u201EKontynuacja\u201D.":b.reason==="braki"?Hm("zapisa\u0107 zmiany"):"Nie uda\u0142o si\u0119 zapisa\u0107 zmian w tym punkcie.";Cm("err",p),Hk(b.reason);return!1}if(b.confirm){var Cq=!0;try{Cq=window.confirm(b.confirm)}catch{}if(!Cq)return!1}/* OBESITY-EDIT-2 (decyzja wlasciciela 2026-09-13): wyczyszczenie dawki albo daty ma ciche, ale realne skutki poza tabela — wpis o leku znika z osi czasu Karty Pacjenta (tamten kod pomija punkty bez czytelnej dawki), a brak daty przestawia sortowanie CALEJ tabeli z dat na wiek i degraduje okno oceny 12/16 tygodni do przyblizenia z wieku. Pytamy tylko o USUNIECIE wartosci, ktora byla — punkt dodany bez tych pol zachowuje sie jak dotad. P-OTYLOSC-PRZERWA (Z39): od dawki i daty zalezy termin oceny wg ChPL w Karcie, wiec oba zdania mowia, co sie z nim stanie. */var Em=I().filter(function(w){return String(w.id)===Es})[0]||{},En=[];f(Em.dose)&&!f(u)&&En.push("Usuni\u0119cie dawki sprawi, \u017Ce wpis o leku zniknie z osi czasu Karty Pacjenta \u2014 o\u015B czasu bierze tylko punkty z czyteln\u0105 dawk\u0105. Wegovy 12\u201317 l. i Saxenda: termin oceny wg ChPL mo\u017Ce si\u0119 przesun\u0105\u0107 albo ocena si\u0119 wstrzyma.");Number(Em.height)>0&&!(Hz.wzrost>0)&&En.push("Usuni\u0119cie wzrostu: punkt straci BMI i BMI-SDS, a u dziecka nie pos\u0142u\u017Cy do oceny odpowiedzi wg ChPL.");f(Em.dateISO)&&!f(a)&&En.push("Usuni\u0119cie daty przestawi sortowanie tabeli z dat na wiek. Czas do oceny wg ChPL policzy si\u0119 w przybli\u017Ceniu z wieku, a gdy to nie wystarczy, Karta wstrzyma ocen\u0119 i poprosi o dat\u0119.");if(En.length){var Ev=!0;try{Ev=window.confirm(En.join(`

`)+`

`+"Zapisa\u0107 mimo to?")}catch{}if(!Ev)return!1}if(b.wasBaseline||t==="start"){var M=!0;try{M=window.confirm("Ten punkt jest odniesieniem dla ca\u0142ej oceny leczenia \u2014 redukcja masy, redukcja BMI i wynik prog\xF3w ChPL w Karcie Pacjenta policz\u0105 si\u0119 od nowa. Zapisa\u0107 zmiany?")}catch{}if(!M)return!1}if(a){var i=A(a);if(i!=null&&i>Date.now()){var y=!0;try{y=window.confirm("Data wizyty ("+$(a)+") jest z przysz\u0142o\u015Bci. Zapisa\u0107 mimo to?")}catch{}if(!y)return!1}}window.obesityTherapyPoints=b.points;T();Lkprzed&&Lkprzed.zmiana&&(Lkprzed=null);Ec();l();q("obesity-point-edited");typeof Dzz=="function"&&Dzz({rodzaj:"popraw",id:b.point.id,dane:b.point,widziane:Dzwid});return!0}window.obesityTherapyMonitorApplyEdit=Ed,window.obesityEditTherapyPoint=Ee,window.obesityPrefillTherapyPoint=Ep,window.obesityTherapyMonitorCarryDrug=Eo,window.obesityTherapyMonitorTodayISO=Et,window.obesityCancelTherapyPointEdit=function(){Ec();Dzrysuj()},window.obesitySaveTherapyPointEdit=Eb,window.obesityTherapyPointEditingId=function(){return Es},window.obesityAddTherapyPoint=vt,window.refreshObesityMonitor=function(){try{l()}catch(t){d(t)}},window.obesityTherapyMonitorReloadFromStorage=function(){z(),Dzzew(),l()},window.obesityTherapyMonitorSetPoints=function(t){Cc();window.obesityTherapyPoints=R(Array.isArray(t)?t.slice():[]),Dzzew(),T();try{l()}catch(e){d(e)}},window.obesityTherapyMonitorAssignDrug=function(t,e){var n=f(t),o=f(e);if(!n&&!o)return 0;var r=I(),u=0;if(r.forEach(function(a){!a||typeof a!="object"||f(a.drug)||f(a.substance)||(a.drug=n,a.substance=o,u+=1)}),u){Dzustaw(n,o),T();try{l()}catch(a){d(a)}}return u};/* P-PRZEJECIE-MODULY (2026-10-06): zapasowy odczyt punktow z sejfu bierze pacjenta sesji karty (zmienna okna panelu powloki moze jeszcze wskazywac poprzedniego - P-POWLOKA-ID) i odrzuca wynik, gdy pacjent zmienil sie w trakcie odczytu. Po zmianie punktow w innej ramce rusza z opoznieniem, jak po wczytaniu pacjenta. Wczesniej wczytanie C na Start (punkty C = []) uruchamialo tu odczyt pacjenta A i zapis jego punktow do wspolnego stanu C. */function Bpm_pacjent_obesityTherapyPoints(){try{return window.sessionStorage&&window.sessionStorage.getItem("vildaCurrentPatientId")||window._vildaCurrentPatientId||null}catch{return window._vildaCurrentPatientId||null}}function O(){try{if((window.obesityTherapyPoints||[]).length)return;var t=null;try{t=Bpm_pacjent_obesityTherapyPoints()}catch{t=null}if(!t||t==="__vilda_activity__"||t==="__vilda_external__")return;var e=window.VildaVault;if(!e||typeof e.isUnlocked!="function"||!e.isUnlocked()||typeof e.getPatient!="function")return;Promise.resolve(e.getPatient(t)).then(function(n){if(Bpm_pacjent_obesityTherapyPoints()!==t)return;if(!(window.obesityTherapyPoints||[]).length){var o=n&&n.snapshots&&n.snapshots[0],r=o&&o.payload&&o.payload.obesityTherapyPoints;if(Array.isArray(r)&&r.length){window.obesityTherapyPoints=R(r.slice()),Dzzew(),T();try{l()}catch(u){d(u)}Dzplan(50)}}}).catch(function(n){d(n)})}catch(n){d(n)}}/* OBESITY-PREFILL-1: przycisk wpinamy raz, przy starcie modulu. */function Ew(){var t=c("obesityPrefillBtn");t&&!t.dataset.vildaObesityPrefillAttached&&(t.dataset.vildaObesityPrefillAttached="true",t.addEventListener("click",function(e){e&&typeof e.preventDefault=="function"&&e.preventDefault(),Ep()}))}function j(){z(),Dzlista(),l(),O(),U(),Ew();var Wn=c("obesityMonitorSection");Wn&&(Wn.vildaUnsaved=Niezapisane);try{["obesityDate","obesityAge","obesityAgeMonths","obesityHeight"].forEach(function(t){var e=c(t);e&&(e.addEventListener("input",CyS),e.addEventListener("change",CyS))})}catch(Ci){d(Ci)}/* P-OTYLOSC-CYKLE rata 4 (R6): lek jest czescia kandydata podgladu, wiec zmiana leku na liscie tez przelicza przyciski. */try{["obesityWeight","obesityDose"].forEach(function(Lkp){var Lke=c(Lkp);Lke&&Lke.addEventListener("input",Edzapamietaj)});EDPOLA.forEach(function(Fkp){var Fke=c(Fkp);Fke&&["input","change"].forEach(function(Fkt){Fke.addEventListener(Fkt,function(){Es&&Fkopia([Fkp])})})})}catch(Lkb){d(Lkb)}try{var Lkl=c("obesityMonDrug");Lkl&&Lkl.addEventListener("change",Lkzmiana)}catch(Lkb){d(Lkb)}try{var Cg=c("obesityMonDrug");Cg&&Cg.addEventListener("change",CyS)}catch(Cj){d(Cj)}/* M6 (BMI-SDS dziewczynki): BMI-SDS w tabeli liczy sie przy rysowaniu z biezacej plci #sex (ot), a applyLoadedData rysuje liste przed ustawieniem plci pacjenta, wiec po zmianie plci (wczytanie, odtworzenie, lekarz, plec z imienia) tabela rysuje sie od nowa. Przed rysowaniem zapamietana plec (g) = plec z #sex (pusta -> bez plci), bo change przychodzi przed vilda:patient-loaded, a ot() przy pustym #sex bierze g - inaczej liczylby z plcia poprzedniego pacjenta karty. Czerwone oznaczenia pol Data/Wzrost (aria-invalid) zostaja: rysowanie (CyS -> Hl) je zdejmuje, a lekarz pola nie poprawil. */try{var Cs=c("sex");Cs&&Cs.addEventListener("change",function(){try{var v=String(Cs.value||"").toUpperCase(),Ci=["obesityDate","obesityHeight"].filter(function(Cid){var Ce=c(Cid);return Ce&&Ce.getAttribute("aria-invalid")==="true"});g=v==="M"||v==="F"?v:"";l();Ci.forEach(function(Cid){var Ce=c(Cid);Ce&&Ce.setAttribute("aria-invalid","true")})}catch(Ct){d(Ct)}})}catch(Ct){d(Ct)}try{document.addEventListener("vilda:patient-loaded",function(){g="",setTimeout(O,350),setTimeout(U,350)})}catch{}try{window.addEventListener("storage",function(t){if(!(t&&t.key&&t.key!==B)){z(),Dzramka();try{l()}catch(e){d(e)}(window.obesityTherapyPoints||[]).length||setTimeout(O,350),U(),Dzplan(450)}})}catch{}try{(window.obesityTherapyPoints||[]).length||setTimeout(function(){if(!(window.obesityTherapyPoints||[]).length){z(),Dzlista();try{l()}catch{}(window.obesityTherapyPoints||[]).length||O()}},600)}catch{}}typeof window<"u"&&typeof window.vildaOnReady=="function"?window.vildaOnReady("obesity-therapy-monitor:init",j):typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",j):j())})();
