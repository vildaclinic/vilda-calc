(function(){function Y(t,n,e){if(!t)return!1;const i=n==null?"":String(n);try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.setTrustedHtml=="function"?window.VildaHtml.setTrustedHtml(t,i,{context:e||"bp-module"}):(t.textContent=i,!0)}catch(a){return typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("bp_module.js",a,{helper:"bpSetTrustedHtml",context:e||""}),!1}}const w=1.281552,Z=1.644854,W=2.326348;function J(t){const n=.31938153,e=-.356563782,i=1.781477937,a=-1.821255978,o=1.330274429,l=1/(1+.2316419*Math.abs(t)),c=((((o*l+a)*l+i)*l+e)*l+n)*l,u=1-Math.exp(-.5*t*t)/Math.sqrt(2*Math.PI)*c;return t>=0?u:1-u}const ne={SBP:{alpha:102.19768,beta1:1.82416,beta2:.12776,beta3:.00249,beta4:-.00135,gamma1:2.73157,gamma2:-.19618,gamma3:-.04659,gamma4:.00947,sigma:10.7128},DBP:{alpha:61.01217,beta1:.68314,beta2:-.09835,beta3:.01711,beta4:45e-5,gamma1:1.46993,gamma2:-.07849,gamma3:-.03144,gamma4:.00967,sigma:11.6032}},oe={SBP:{alpha:102.01027,beta1:1.94397,beta2:.00598,beta3:-.00789,beta4:-59e-5,gamma1:2.03526,gamma2:.02534,gamma3:-.01884,gamma4:.00121,sigma:10.4855},DBP:{alpha:60.5051,beta1:1.01301,beta2:.01157,beta3:.00424,beta4:-.00137,gamma1:1.16641,gamma2:.12795,gamma3:-.03869,gamma4:-79e-5,sigma:10.9573}},ie=[1,5,10,25,50,75,90,95,99],ae={7:{SBP:{1:83,5:88,10:91,25:96,50:101,75:107,90:113,95:117,99:124},DBP:{1:43,5:47,10:50,25:54,50:59,75:64,90:68,95:71,99:77}},8:{SBP:{1:84,5:89,10:92,25:97,50:102,75:108,90:114,95:118,99:125},DBP:{1:44,5:48,10:50,25:55,50:59,75:64,90:69,95:72,99:78}},9:{SBP:{1:85,5:90,10:93,25:98,50:103,75:110,90:116,95:119,99:126},DBP:{1:44,5:49,10:51,25:55,50:60,75:65,90:70,95:73,99:78}},10:{SBP:{1:85,5:91,10:94,25:99,50:105,75:111,90:117,95:121,99:128},DBP:{1:44,5:49,10:51,25:56,50:61,75:66,90:70,95:73,99:79}},11:{SBP:{1:86,5:92,10:95,25:100,50:106,75:112,90:118,95:122,99:129},DBP:{1:45,5:49,10:52,25:56,50:61,75:66,90:71,95:74,99:79}},12:{SBP:{1:87,5:93,10:96,25:101,50:107,75:114,90:120,95:124,99:132},DBP:{1:45,5:50,10:52,25:56,50:61,75:66,90:71,95:74,99:80}},13:{SBP:{1:89,5:95,10:98,25:104,50:110,75:117,90:123,95:127,99:135},DBP:{1:46,5:50,10:53,25:57,50:62,75:67,90:72,95:75,99:81}},14:{SBP:{1:92,5:98,10:101,25:107,50:113,75:120,90:127,95:131,99:139},DBP:{1:46,5:51,10:53,25:58,50:63,75:68,90:73,95:76,99:82}},15:{SBP:{1:94,5:100,10:104,25:110,50:117,75:124,90:131,95:135,99:144},DBP:{1:47,5:52,10:55,25:59,50:64,75:69,90:74,95:77,99:83}},16:{SBP:{1:95,5:102,10:105,25:111,50:118,75:126,90:133,95:138,99:147},DBP:{1:48,5:53,10:55,25:60,50:65,75:71,90:76,95:79,99:85}},17:{SBP:{1:96,5:103,10:106,25:112,50:120,75:127,90:135,95:139,99:148},DBP:{1:49,5:53,10:56,25:60,50:66,75:71,90:76,95:79,99:85}},18:{SBP:{1:97,5:103,10:107,25:113,50:121,75:128,90:136,95:140,99:150},DBP:{1:49,5:54,10:56,25:61,50:66,75:72,90:77,95:80,99:86}}},se={7:{SBP:{1:82,5:87,10:90,25:95,50:101,75:107,90:113,95:117,99:125},DBP:{1:43,5:48,10:50,25:55,50:60,75:65,90:69,95:72,99:78}},8:{SBP:{1:83,5:88,10:91,25:96,50:102,75:109,90:115,95:119,99:126},DBP:{1:44,5:48,10:51,25:55,50:60,75:65,90:70,95:73,99:78}},9:{SBP:{1:84,5:90,10:93,25:98,50:104,75:110,90:116,95:120,99:128},DBP:{1:44,5:49,10:51,25:56,50:61,75:66,90:71,95:73,99:79}},10:{SBP:{1:86,5:91,10:94,25:99,50:105,75:112,90:118,95:122,99:130},DBP:{1:45,5:50,10:52,25:56,50:61,75:66,90:71,95:74,99:79}},11:{SBP:{1:87,5:93,10:96,25:101,50:107,75:114,90:120,95:124,99:132},DBP:{1:46,5:50,10:53,25:57,50:62,75:67,90:72,95:75,99:80}},12:{SBP:{1:89,5:94,10:97,25:103,50:109,75:116,90:122,95:127,99:135},DBP:{1:46,5:51,10:54,25:58,50:63,75:68,90:73,95:75,99:81}},13:{SBP:{1:90,5:96,10:99,25:104,50:111,75:118,90:125,95:129,99:137},DBP:{1:47,5:52,10:54,25:59,50:64,75:69,90:73,95:76,99:82}},14:{SBP:{1:91,5:97,10:100,25:106,50:112,75:119,90:126,95:130,99:139},DBP:{1:48,5:53,10:55,25:59,50:64,75:69,90:74,95:77,99:82}},15:{SBP:{1:92,5:97,10:101,25:106,50:113,75:120,90:127,95:131,99:139},DBP:{1:48,5:53,10:56,25:60,50:65,75:70,90:74,95:77,99:83}},16:{SBP:{1:92,5:98,10:101,25:106,50:113,75:120,90:127,95:131,99:139},DBP:{1:49,5:53,10:56,25:60,50:65,75:70,90:74,95:77,99:83}},17:{SBP:{1:92,5:97,10:101,25:106,50:113,75:120,90:127,95:131,99:139},DBP:{1:49,5:54,10:56,25:60,50:65,75:70,90:75,95:77,99:83}},18:{SBP:{1:92,5:97,10:100,25:106,50:112,75:119,90:126,95:130,99:139},DBP:{1:50,5:54,10:57,25:61,50:65,75:70,90:75,95:78,99:83}}};function le(t,n){const e=Object.keys(t).map(b=>parseFloat(b)).sort((b,g)=>b-g),i=e[0],a=e[e.length-1];let o=Math.floor(n),s=Math.ceil(n);n<=i&&(o=s=i),n>=a&&(o=s=a),(!t[String(o)]||!t[String(s)])&&(o=s=e[0]);const l=t[String(o)],c=t[String(s)];if(o===s)return JSON.parse(JSON.stringify(l));const r=(n-o)/(s-o),u={SBP:{},DBP:{}};return ie.forEach(b=>{const g=String(b),S=l.SBP[g],F=c.SBP[g];u.SBP[g]=S+(F-S)*r;const E=l.DBP[g],O=c.DBP[g];u.DBP[g]=E+(O-E)*r}),u}function K(t,n,e){if(t<=e[0])return n[0];if(t>=e[e.length-1])return n[e.length-1];for(let i=1;i<e.length;i++)if(t<=e[i]){const a=e[i-1],o=e[i],s=n[i-1],l=n[i],c=(t-a)/(o-a);return s+c*(l-s)}return n[0]}const ue={normal:"Prawid\u0142owe ci\u015Bnienie \u2013 skurczowe i rozkurczowe BP poni\u017Cej 90. centyla dla wieku, p\u0142ci i wzrostu.",high:"Wysokie prawid\u0142owe (pre\u2011nadci\u015Bnienie) \u2013 warto\u015Bci od 90. do poni\u017Cej 95. centyla lub \u2265\xA0120/80\xA0mm\xA0Hg u nastolatk\xF3w.",stage1:"Nadci\u015Bnienie I\xA0stopnia \u2013 warto\u015Bci skurczowego lub rozkurczowego BP w zakresie 95.\u201399. centyla plus 5\xA0mm\xA0Hg.",stage2:"Nadci\u015Bnienie II\xA0stopnia \u2013 warto\u015Bci przekraczaj\u0105ce 99. centyl plus wi\u0119cej ni\u017C 5\xA0mm\xA0Hg."},be='<p class="source-note">\u0179r\xF3d\u0142o: Wytyczne Europejskiego Towarzystwa Nadci\u015Bnienia T\u0119tniczego (ESH)</p>';function me(t,a){const n=t.population==="hospital"?"Bonafide et al. 2013":"Fleming et al. 2011";let i="\u0179r\xF3d\u0142o: "+n;a&&a.temperatureApplied&&t.temperature!==void 0&&t.temperature!==null&&(i+="; wynik skorygowano o temperatur\u0119 (Daymont et al. 2015; Davies i Maconochie 2009)");a&&a.temperatureIgnoredForHospital&&(i+=". Korekt temperatury nie stosuje si\u0119 do norm szpitalnych \u2014 dane Bonafide et al. pochodz\u0105 od dzieci hospitalizowanych, w tym gor\u0105czkuj\u0105cych.");let s='<p class="source-note">'+i+"</p>";return a&&a.temperatureApplied===!1&&!a.temperatureIgnoredForHospital&&t.temperature!==void 0&&t.temperature!==null&&(s+='<p class="source-note">Korekta temperaturowa (Daymont et al. 2015; Davies i Maconochie 2009) jest stosowana od 36 \xB0C \u2014 podanej temperatury nie uwzgl\u0119dniono w wyniku.</p>'),s}function bpHrTone(el,sev){sev==="warning"?(el.classList.add("rr-warning"),applyPulse(el,"warning")):sev==="danger"&&(el.classList.add("rr-danger"),applyPulse(el,"danger"))}function U(t,n,e){const i=t-10,a=n,o=i*i,s=o*i,l=s*i,c=a*a,r=c*a,u=r*a;return e.alpha+e.beta1*i+e.beta2*o+e.beta3*s+e.beta4*l+e.gamma1*a+e.gamma2*c+e.gamma3*r+e.gamma4*u}function q(t,n,e){return!t||!e||!isFinite(t)||!isFinite(n)||!isFinite(e)?NaN:(t-n)/e}
/* P-RR-CDC (decyzja wlasciciela 2026-12-30): Zht do wielomianu NHBPEP (Fourth Report, Appendix B, krok 1) pochodzi z siatek
   CDC 2000, dla ktorych model powstal: ponizej 24 mies. dlugosc ciala (length), od 24 mies. wzrost (stature). Nie zalezy od siatki oceny
   wzrastania ani od populacji pacjenta. Tablice: vilda_growth_reference_data.js (VildaCdc2000Data); bez nich brak wyniku.
   Jedyne miejsce wzoru; inne moduly biora wynik z window.bpModuleApi.heightSdsCdc2000. */
/* Wiek ulamkowy w miesiacach: od 12 do <24 tablica dlugosci, 24-216 tablica wzrostu; liniowa interpolacja L, M i S.
   Poza zakresem lub przy zlych danych null, nigdy z = 0. */
function heightSdsCdc2000(sex, ageMonths, heightCm, source = typeof window < "u" ? window.VildaCdc2000Data : null) {
  const age = Number(ageMonths), height = Number(heightCm), infant = age < 24;
  const table = source && (sex === "M" || sex === "F") ? (infant ? source.length : source.stature)[sex] : null;
  if (!table || !(age >= 12 && age <= 216) || !(height > 0 && height < Infinity)) return null;
  const i = infant ? Math.floor(age - 11.5) : age < 24.5 ? 0 : Math.floor(age - 23.5);
  const from = infant ? 11.5 + i : i ? 23.5 + i : 24, to = infant ? 12.5 + i : 24.5 + i;
  const part = (age - from) / (to - from);
  const [L, M, S] = ["L", "M", "S"].map(key => table[key][i] + part * (table[key][i + 1] - table[key][i]));
  const z = Math.abs(L) < 1e-6 ? Math.log(height / M) / S : (Math.pow(height / M, L) - 1) / (L * S);
  return isFinite(z) ? z : null;
}
if (typeof window < "u") {
  window.bpModuleApi = window.bpModuleApi || {};
  window.bpModuleApi.heightSdsCdc2000 = heightSdsCdc2000;
  window.bpModuleApi.nhbpepThresholds = nhbpepThresholds;
}
/* Progi NHBPEP (Fourth Report, Appendix B, tabela B-1) dla wieku 1-18 lat i SDS wzrostu CDC 2000: srednia, odchylenie, P90, P95 i P99.
   Dla "Leczenia nadcisnienia" ponizej 3 lat; karta cisnienia zaczyna normy od 3 lat. Bez wieku z zakresu, plci lub SDS null. */
function nhbpepThresholds(ageYears, sex, zht) {
  const p = sex === "M" ? ne : sex === "F" ? oe : null;
  if (!p || typeof zht != "number" || !isFinite(zht) || !(ageYears * 12 >= 12 && ageYears * 12 <= 216)) return null;
  const sbpMu = U(ageYears, zht, p.SBP), dbpMu = U(ageYears, zht, p.DBP), sbpSigma = p.SBP.sigma, dbpSigma = p.DBP.sigma;
  return { sbpMu, sbpSigma, dbpMu, dbpSigma,
    sbp90: sbpMu + w * sbpSigma, sbp95: sbpMu + Z * sbpSigma, sbp99: sbpMu + W * sbpSigma,
    dbp90: dbpMu + w * dbpSigma, dbp95: dbpMu + Z * dbpSigma, dbp99: dbpMu + W * dbpSigma };
}
function re(t,n,e){return heightSdsCdc2000(t,n,e)}

function readPediatricAge() { return typeof getAgeDecimal=="function"?getAgeDecimal():parseFloat(document.getElementById("age").value)||0; }
function pediatricAgeSupplied() { return !!((document.getElementById("age")&&String(document.getElementById("age").value).trim()!=="")||(document.getElementById("ageMonths")&&String(document.getElementById("ageMonths").value).trim()!=="")); }
function readPediatricProfessionalMode() { return typeof professionalMode<"u"&&professionalMode||typeof window<"u"&&window.professionalMode; }
function pediatricReferenceSelectable(age) { return typeof age === "number" && !isNaN(age) && age >= 7 && age <= 18; }
function readPediatricPreviewContext() {
  const ageYears = readPediatricAge();
  const height = document.getElementById("height");
  const sex = document.getElementById("sex");
  const toggle = document.getElementById("bpDataToggle");
  const referenceSelectable = pediatricReferenceSelectable(ageYears) && Boolean(toggle);
  const referenceManual = Boolean(toggle?.dataset.manual);
  const referenceChecked = Boolean(toggle?.checked);
  return {
    ageYears, heightRaw: height ? height.value : "", sex: sex ? sex.value : "M",
    ageFieldsFilled: pediatricAgeSupplied(), professional: Boolean(readPediatricProfessionalMode()),
    referenceSelectable, referenceManual, referenceChecked,
    reference: referenceSelectable && !(referenceManual && referenceChecked) ? "OLAF" : "NHBPEP"
  };
}

// Exact native pulse presentation. Impact on the combined card is handled by pe().
function buildPediatricPulseModel(input, nativeEngine, pulseOptions) {
  const e = input.ageYears, c = input.pulse, cr = input.pulseRaw, crAge = input.ageFieldsFilled;
  let r = "", u = false, b = "", hrSeverity = "";
  if(cr!==""&&isFinite(c)) {
    if(!crAge)r='<p>T\u0119tno: wpisz wiek dziecka (pola \u201EWiek\u201D u g\xF3ry), aby obliczy\u0107 centyl.</p>';
    else if(isNaN(e)||e<0)r="";
    else if(e>18)r='<p>Normy t\u0119tna dla dzieci obejmuj\u0105 wiek 0\u201318 lat \u2014 dla doros\u0142ych skorzystaj z karty \u201ECi\u015Bnienie i t\u0119tno u doros\u0142ych\u201D.</p>';
    else if(c<30||c>220)r='<p>T\u0119tno poza zakresem 30\u2013220/min \u2014 sprawd\u017A wpisan\u0105 warto\u015B\u0107.</p>';
    else try {
      const p=typeof nativeEngine==="function"?nativeEngine():nativeEngine;
      if(p&&typeof p.getHrPercentile=="function") {
      const { population: A, temperatureRaw: C } = pulseOptions();
      let j=C&&!isNaN(parseFloat(C))?parseFloat(C):null,hrTempNote="";j!==null&&(j<34||j>42)&&(hrTempNote='<p class="source-note">Temperatura poza zakresem pomiarowym 34\u201342 \xB0C \u2014 sprawd\u017A warto\u015B\u0107; korekty temperaturowej nie zastosowano.</p>',j=null);
      const v={population:A};j!==null&&(v.temperature=j);
      const $A=typeof p.getHrAssessment=="function"?p.getHrAssessment(e,c,v):{percentile:p.getHrPercentile(e,c,v)},$=$A?$A.percentile:NaN;
      if(typeof $=="number"&&!isNaN($)){let G;$<3?G="&lt;3. centyla":$>97?G="&gt;97. centyla":G=Math.round($)+". centyl";let hrLine=`T\u0119tno: <strong>${c.toFixed(0)}&nbsp;ud./min</strong> \u2013 ${G}`;
        const hrPro=input.professional;hrPro&&typeof $A.z=="number"&&isFinite($A.z)&&(hrLine+=` (Z\u2011score = ${$A.z.toFixed(2)})`);
        let hrV="";$<3?(hrSeverity="danger",hrV="T\u0119tno znacznie poni\u017Cej normy dla wieku (<3. centyla)."):$<10?(hrSeverity="warning",hrV="T\u0119tno poni\u017Cej typowego zakresu (3.\u201310. centyl)."):$<=90?hrV="T\u0119tno w normie dla wieku.":$<=97?(hrSeverity="warning",hrV="T\u0119tno powy\u017Cej typowego zakresu (90.\u201397. centyl)."):(hrSeverity="danger",hrV="T\u0119tno znacznie powy\u017Cej normy dla wieku (>97. centyla).");
        r=`<p>${hrLine}</p><p><strong>${hrV}</strong></p>`,u=!0,b=me(v,$A)+hrTempNote
      }
    }
    } catch {r="",u=!1,b="";}
  }
  return { body: r, foot: b, severity: hrSeverity, status: u ? "ready" : cr ? "unavailable" : "empty" };
}
function buildPediatricPulsePreview(input, nativeEngine) {
  const pulseRaw = input.pulseRaw.trim();
  const result = buildPediatricPulseModel({ ...input, pulseRaw, pulse: parseFloat(pulseRaw) }, nativeEngine, () => input);
  return { html: result.body + result.foot, severity: result.severity, status: result.status };
}

// The native renderer and detached draft share these exact branches and formulas.
function buildPediatricPressureModel(input, F, publishCentiles) {
  const e = input.ageYears, a = input.sex, o = input.heightCm, s = input.sbp, l = input.dbp;
  if (!e || !o || !s || !l || !isFinite(e) || !isFinite(o)) {
    return { html: '<p class="bp-placeholder">Wpisz warto\u015Bci ci\u015Bnienia skurczowego i rozkurczowego powy\u017Cej, aby zobaczy\u0107 wynik.</p>', severity: "", status: s && l ? "unavailable" : "empty", incomplete: true };
  }
  if (e * 12 < 36 || e * 12 > 216) {
    return { html: "<p>Normy ci\u015Bnienia s\u0105 dost\u0119pne dla wieku 3\u201318&nbsp;lat.</p>", severity: "", status: "unavailable" };
  }
  /* SDS wzrostu (CDC 2000) potrzebują tylko normy NHBPEP. Gałąź OLAF (Kułaga) go nie używa. */
  const z = F === "OLAF" ? null : heightSdsCdc2000(a, e * 12, o);
  if(F!=="OLAF"&&(typeof z!="number"||isNaN(z))){
    return { html: "<p>Nie policzono SDS wzrostu wed\u0142ug siatek CDC\u00A02000 (sprawd\u017A p\u0142e\u0107, wiek i wzrost) \u2014 normy NHBPEP wymagaj\u0105 SDS wzrostu, wi\u0119c centyla ci\u015Bnienia nie obliczono.</p>", severity: "", status: "unavailable" };
  }
  let L,y,k,M,x,T,d,h,D,H,P,B;
  if(F==="OLAF"){const m=le(a==="M"?ae:se,e),N=ie,A=N.map(de=>m.SBP[String(de)]),C=N.map(de=>m.DBP[String(de)]);L=K(s,N,A),y=K(l,N,C),k=m.SBP[90],M=m.SBP[95],x=m.SBP[99],T=x+5,d=m.DBP[90],h=m.DBP[95],D=m.DBP[99],H=D+5;const j=m.SBP[10],v=m.SBP[50],$=k,G=m.DBP[10],he=m.DBP[50],we=d,ee=($-j)/(2*w),te=(we-G)/(2*w);ee&&isFinite(ee)&&ee>0?P=(s-v)/ee:P=NaN,te&&isFinite(te)&&te>0?B=(l-he)/te:B=NaN}
  else{const p=a==="M"?ne:oe,m=U(e,z,p.SBP),N=U(e,z,p.DBP),A=p.SBP.sigma,C=p.DBP.sigma,j=q(s,m,A),v=q(l,N,C);L=J(j)*100,y=J(v)*100,k=m+w*A,M=m+Z*A,x=m+W*A,T=x+5,d=N+w*C,h=N+Z*C,D=N+W*C,H=D+5,P=j,B=v}
  if (publishCentiles) publishCentiles(L, y, P, B);
  let f="normal";s>=T||l>=H?f="stage2":s>=M||l>=h?(s>=x||l>=D,f="stage1"):s>=k||l>=d||s>=120||l>=80?f="high":f="normal";
  const Q=p=>p<1?"&lt;1":p>99?"&gt;99":Math.round(p);
  let I="";
  const X=input.professional;
  let R=`Ci\u015Bnienie skurczowe: <strong>${s.toFixed(0)}&nbsp;mm&nbsp;Hg</strong> \u2013 ${Q(L)}. centyl`;X&&typeof P=="number"&&!isNaN(P)&&(R+=` (Z\u2011score = ${P.toFixed(2)})`);
  let V=`Ci\u015Bnienie rozkurczowe: <strong>${l.toFixed(0)}&nbsp;mm&nbsp;Hg</strong> \u2013 ${Q(y)}. centyl`;X&&typeof B=="number"&&!isNaN(B)&&(V+=` (Z\u2011score = ${B.toFixed(2)})`),I+=`<p>${R}</p>`,I+=`<p>${V}</p>`;
  let _="";f==="normal"?_="Ci\u015Bnienie w normie.":f==="high"?_="Ci\u015Bnienie wysokie prawid\u0142owe (pre\u2011nadci\u015Bnienie).":f==="stage1"?_="Nadci\u015Bnienie I\xA0stopnia.":f==="stage2"&&(_="Nadci\u015Bnienie II\xA0stopnia."),I+=`<p><strong>${_}</strong></p>`;
  const ge=ue[f];ge?I+=`<div class="bp-definition"><p>${ge}</p>${be}</div>`:I+=be;
  if (F !== "OLAF") I += '<p class="source-note">Normy NHBPEP (Fourth Report, 2004); SDS wzrostu do tych norm: siatki CDC\u00A02000.</p>';
  return { html: I, severity: f === "stage1" || f === "stage2" ? "danger" : f === "high" ? "warning" : "", status: "ready" };
}

function buildPediatricPressurePreview(input) {
  const result = buildPediatricPressureModel({ ...input,
    heightCm: parseFloat(input.heightRaw), sbp: parseFloat(input.sbpRaw), dbp: parseFloat(input.dbpRaw)
  }, input.referenceSelectable ? input.reference : "NHBPEP");
  return { html: result.html, severity: result.severity, status: result.status };
}

function resetPediatricCentiles(){if(!(typeof window>"u")){try{window.percSbp=void 0}catch(p){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("bp_module.js",p,{line:352})}try{window.percDbp=void 0}catch(p){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("bp_module.js",p,{line:353})}try{window.zSbp=void 0}catch(p){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("bp_module.js",p,{line:354})}try{window.zDbp=void 0}catch(p){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("bp_module.js",p,{line:355})}}}
function publishPediatricCentiles(L, y, P, B) { typeof window<"u"&&(window.percSbp=typeof L=="number"&&isFinite(L)?L:void 0,window.percDbp=typeof y=="number"&&isFinite(y)?y:void 0,window.zSbp=typeof P=="number"&&isFinite(P)?P:void 0,window.zDbp=typeof B=="number"&&isFinite(B)?B:void 0); }
function pe() {
  const t = document.getElementById("bpResult");
  if (!t) return;
  const e=readPediatricAge(),i=document.getElementById("sex"),a=i?i.value:"M",o=parseFloat(document.getElementById("height")?.value),s=parseFloat(document.getElementById("bpSystolic")?.value),l=parseFloat(document.getElementById("bpDiastolic")?.value),c=parseFloat(document.getElementById("heartRate")?.value);
  const cr = String(document.getElementById("heartRate")?.value ?? "").trim(), crAge = pediatricAgeSupplied();
  const pulse = buildPediatricPulseModel({ ageYears: e, pulse: c, pulseRaw: cr, ageFieldsFilled: crAge,
    get professional() { return readPediatricProfessionalMode(); }
  }, () => typeof window < "u" ? window.vitalSigns : null, () => {
    const population = document.getElementById("hrPopulation"), temperature = document.getElementById("hrTemperature");
    return { population: population ? population.value : "healthy", temperatureRaw: temperature ? temperature.value : "" };
  });
  const g=document.getElementById("bpToggleContainer"),S=document.getElementById("bpDataToggle");let F="NHBPEP";const E = pediatricReferenceSelectable(e);
  if (g) g.style.display = E ? "flex" : "none";
  if (E && S) {
    if (!S.dataset.manual) S.checked = false;
    F = S.checked ? "NHBPEP" : "OLAF";
  }
  const pressure = buildPediatricPressureModel({ ageYears: e, sex: a, heightCm: o, sbp: s, dbp: l,
    get professional() { return readPediatricProfessionalMode(); }
  }, F, publishPediatricCentiles);
  if (pressure.status !== "ready") resetPediatricCentiles();
  if (pressure.incomplete) {
    clearPulse(t);
    t.className = "result-box";
    t.classList.remove("rr-warning", "rr-danger");
  }
  Y(t, pulse.body + pressure.html + pulse.foot, "bp-module:resultEl");
  if (!pressure.incomplete) {
    clearPulse(t);
    t.className = "result-box";
    if (pressure.status === "ready") t.classList.remove("rr-warning", "rr-danger");
  }
  const tones = [pressure.severity, pulse.severity];
  bpHrTone(t, tones.includes("danger") ? "danger" : tones.includes("warning") ? "warning" : "");
}
function fe(t){try{const n=Number(t?.ageYears),e=(t?.sex||"").toUpperCase(),i=Number(t?.heightCm);if(!isFinite(n)||!isFinite(i))return{ok:!1,error:"Brak wymaganych danych (wiek/wzrost)."};if(!(e==="M"||e==="F"))return{ok:!1,error:"Brak danych o p\u0142ci (M/K)."};const a=n*12;if(a<36||a>216)return{ok:!1,error:"Normy ci\u015Bnienia s\u0105 dost\u0119pne dla wieku 3\u201318 lat."};let o=(t?.datasetChoice||"").toUpperCase();if(!(o==="OLAF"||o==="NHBPEP")){const c=n>=7&&n<=18,r=document.getElementById("bpDataToggle");c&&r?o=r.checked?"NHBPEP":"OLAF":o="NHBPEP"}o==="OLAF"&&n<7&&(o="NHBPEP");const s=re(e,a,i);if(typeof s!="number"||isNaN(s))return{ok:!1,error:"Nie mo\u017Cna obliczy\u0107 Z-score wzrostu (brak danych LMS)."};let l;if(o==="OLAF"){const r=le(e==="M"?ae:se,n);l={sbpP10:r.SBP[10],sbpP50:r.SBP[50],sbpP90:r.SBP[90],sbpP95:r.SBP[95],dbpP10:r.DBP[10],dbpP50:r.DBP[50],dbpP90:r.DBP[90],dbpP95:r.DBP[95]}}else{const c=e==="M"?ne:oe,r=U(n,s,c.SBP),u=U(n,s,c.DBP),b=c.SBP.sigma,g=c.DBP.sigma;l={sbpP10:r-w*b,sbpP50:r,sbpP90:r+w*b,sbpP95:r+Z*b,dbpP10:u-w*g,dbpP50:u,dbpP90:u+w*g,dbpP95:u+Z*g}}return{ok:!0,datasetChoice:o,ageYears:n,ageMonths:a,sex:e,heightCm:i,zht:s,reference:l}}catch{return{ok:!1,error:"B\u0142\u0105d oblicze\u0144 RR (bp_module)."}}}function Pe(t){try{const n=Number(t?.ageYears),e=(t?.sex||"").toUpperCase(),i=Number(t?.heightCm),a=Number(t?.sbp),o=Number(t?.dbp);if(!isFinite(n)||!isFinite(i)||!isFinite(a)||!isFinite(o))return{ok:!1,error:"Brak wymaganych danych (wiek/wzrost/SBP/DBP)."};if(!(e==="M"||e==="F"))return{ok:!1,error:"Brak danych o p\u0142ci (M/K)."};const s=n*12;if(s<36||s>216)return{ok:!1,error:"Normy ci\u015Bnienia s\u0105 dost\u0119pne dla wieku 3\u201318 lat."};let l=(t?.datasetChoice||"").toUpperCase();if(!(l==="OLAF"||l==="NHBPEP")){const T=n>=7&&n<=18,d=document.getElementById("bpDataToggle");T&&d?l=d.checked?"NHBPEP":"OLAF":l="NHBPEP"}l==="OLAF"&&n<7&&(l="NHBPEP");const c=re(e,s,i);if(typeof c!="number"||isNaN(c))return{ok:!1,error:"Nie mo\u017Cna obliczy\u0107 Z\u2011score wzrostu (brak danych LMS)."};let r,u,b,g,S,F,E,O,z,L,y,k;if(l==="OLAF"){const d=le(e==="M"?ae:se,n),h=ie,D=h.map(_=>d.SBP[String(_)]),H=h.map(_=>d.DBP[String(_)]);r=K(a,h,D),u=K(o,h,H),b=d.SBP[90],g=d.SBP[95],S=d.SBP[99],F=S+5,E=d.DBP[90],O=d.DBP[95],z=d.DBP[99],L=z+5;const P=d.SBP[10],B=d.SBP[50],f=b,Q=d.DBP[10],I=d.DBP[50],X=E,R=(f-P)/(2*w),V=(X-Q)/(2*w);y=R&&isFinite(R)&&R>0?(a-B)/R:NaN,k=V&&isFinite(V)&&V>0?(o-I)/V:NaN}else{const T=e==="M"?ne:oe,d=U(n,c,T.SBP),h=U(n,c,T.DBP),D=T.SBP.sigma,H=T.DBP.sigma,P=q(a,d,D),B=q(o,h,H);r=J(P)*100,u=J(B)*100,b=d+w*D,g=d+Z*D,S=d+W*D,F=S+5,E=h+w*H,O=h+Z*H,z=h+W*H,L=z+5,y=P,k=B}let M="normal";a>=F||o>=L?M="stage2":a>=g||o>=O?M="stage1":a>=b||o>=E||a>=120||o>=80?M="high":M="normal";const x={normal:"Ci\u015Bnienie w normie.",high:"Ci\u015Bnienie wysokie prawid\u0142owe (pre\u2011nadci\u015Bnienie).",stage1:"Nadci\u015Bnienie I\xA0stopnia.",stage2:"Nadci\u015Bnienie II\xA0stopnia."};return{ok:!0,datasetChoice:l,ageYears:n,ageMonths:s,sex:e,heightCm:i,zht:c,sbp:a,dbp:o,percSbp:r,percDbp:u,zSbp:typeof y=="number"&&isFinite(y)?y:null,zDbp:typeof k=="number"&&isFinite(k)?k:null,thresholds:{sbp90:b,sbp95:g,sbp99:S,sbp99Plus5:F,dbp90:E,dbp95:O,dbp99:z,dbp99Plus5:L},severity:M,interp:x[M]||"",definition:ue[M]||null}}catch{return{ok:!1,error:"B\u0142\u0105d oblicze\u0144 RR (bp_module)."}}}try{typeof window<"u"&&(window.bpModuleApi=window.bpModuleApi||{},window.bpModuleApi.computePediatricBp=Pe,window.bpModuleApi.getPediatricBpReference=fe,window.bpModuleApi.readPreviewContext=readPediatricPreviewContext,window.bpModuleApi.buildPressurePreview=buildPediatricPressurePreview,window.bpModuleApi.buildPulsePreview=buildPediatricPulsePreview)}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("bp_module.js",t,{line:896})}function Be(){const t=document.getElementById("bpSystolic"),n=document.getElementById("bpDiastolic");if(!t||!n)return;const e=(a,o)=>{a&&a.addEventListener(o,pe)};e(t,"input"),e(n,"input"),e(document.getElementById("heartRate"),"input"),e(document.getElementById("hrPopulation"),"change"),e(document.getElementById("hrTemperature"),"input"),e(document.getElementById("age"),"input"),e(document.getElementById("ageMonths"),"input"),e(document.getElementById("sex"),"change"),e(document.getElementById("height"),"input"),e(document.getElementById("bpDataToggle"),"change");const i=document.getElementById("resultsModeToggle");i&&i.addEventListener("change",pe),pe()}function Se(){const t=document.getElementById("bpDataToggle");t&&t.addEventListener("change",function(){this.dataset.manual="1"})}function ce(){Be(),Se()}typeof window<"u"&&typeof window.vildaOnReady=="function"?window.vildaOnReady("bp-module:init",ce):document.readyState==="loading"?document.addEventListener("DOMContentLoaded",ce,{once:!0}):ce()})();
