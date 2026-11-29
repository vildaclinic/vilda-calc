(function(){const We="Niklasson, A., Albertsson-Wikland, K. Continuous growth reference from 24th week of gestation to 24 months by gender. BMC Pediatr 8, 8 (2008). https://doi.org/10.1186/1471-2431-8-8",Ce="INTERGROWTH-21st International Newborn Size References/Standards (24+0-42+6 tc): Villar et al. Lancet 2014;384:857-68 oraz Villar et al. Lancet 2016;387:844-5.",Re="Malewski i wsp. (populacja polska, lata 1986\u20131994) \u2013 tabela masy urodzeniowej wg wieku ci\u0105\u017Cowego.",$e=[-3,-2,-1,0,1,2,3],we=[-1.6448536269514729,-1.2815515655446004,-.6744897501960817,0,.6744897501960817,1.2815515655446004,1.6448536269514722],B={niklasson:{shortLabel:"Niklasson / Albertsson-Wikland",helperLabel:"Wyniki obliczone wg Niklasson 2008.",sourceLabel:We},intergrowth:{shortLabel:"INTERGROWTH-21st",helperLabel:"Wyniki obliczone wg INTERGROWTH-21st.",sourceLabel:Ce},malewski:{shortLabel:"Malewski i wsp. (PL, masa)",helperLabel:"Wyniki obliczone wg tabeli Malewski i wsp.",sourceLabel:Re}},Z=["niklasson","intergrowth","malewski"],He={male:{24:{lengthMean:31.9,lengthSd:1.3,weightMean:-.165,weightSd:.064,headMean:22.4,headSd:1.5},25:{lengthMean:33.7,lengthSd:1.3,weightMean:-.092,weightSd:.063,headMean:23.6,headSd:1.5},26:{lengthMean:35.4,lengthSd:1.3,weightMean:-.023,weightSd:.062,headMean:24.7,headSd:1.5},27:{lengthMean:37,lengthSd:1.3,weightMean:.041,weightSd:.061,headMean:25.8,headSd:1.5},28:{lengthMean:38.5,lengthSd:1.4,weightMean:.1,weightSd:.061,headMean:26.8,headSd:1.5},29:{lengthMean:39.9,lengthSd:1.4,weightMean:.156,weightSd:.06,headMean:27.8,headSd:1.4},30:{lengthMean:41.2,lengthSd:1.4,weightMean:.207,weightSd:.059,headMean:28.7,headSd:1.4},31:{lengthMean:42.5,lengthSd:1.4,weightMean:.256,weightSd:.058,headMean:29.6,headSd:1.4},32:{lengthMean:43.7,lengthSd:1.4,weightMean:.301,weightSd:.058,headMean:30.4,headSd:1.4},33:{lengthMean:44.8,lengthSd:1.4,weightMean:.343,weightSd:.057,headMean:31.2,headSd:1.4},34:{lengthMean:45.9,lengthSd:1.5,weightMean:.382,weightSd:.056,headMean:32,headSd:1.4},35:{lengthMean:47,lengthSd:1.5,weightMean:.419,weightSd:.056,headMean:32.7,headSd:1.4},36:{lengthMean:48,lengthSd:1.5,weightMean:.453,weightSd:.055,headMean:33.4,headSd:1.4},37:{lengthMean:48.9,lengthSd:1.5,weightMean:.485,weightSd:.055,headMean:34,headSd:1.4},38:{lengthMean:49.8,lengthSd:1.5,weightMean:.515,weightSd:.054,headMean:34.7,headSd:1.3},39:{lengthMean:50.7,lengthSd:1.6,weightMean:.544,weightSd:.053,headMean:35.2,headSd:1.3},40:{lengthMean:51.6,lengthSd:1.6,weightMean:.57,weightSd:.053,headMean:35.8,headSd:1.3},41:{lengthMean:51.89,lengthSd:1.87,weightMean:.58,weightSd:.05,headMean:35.71,headSd:1.35},42:{lengthMean:52.4,lengthSd:1.91,weightMean:.59,weightSd:.05,headMean:36.05,headSd:1.36}},female:{24:{lengthMean:32.1,lengthSd:1.2,weightMean:-.178,weightSd:.069,headMean:22.7,headSd:1.5},25:{lengthMean:33.8,lengthSd:1.2,weightMean:-.105,weightSd:.067,headMean:23.7,headSd:1.5},26:{lengthMean:35.3,lengthSd:1.3,weightMean:-.036,weightSd:.066,headMean:24.8,headSd:1.5},27:{lengthMean:36.8,lengthSd:1.3,weightMean:.027,weightSd:.065,headMean:25.8,headSd:1.5},28:{lengthMean:38.2,lengthSd:1.3,weightMean:.086,weightSd:.064,headMean:26.7,headSd:1.4},29:{lengthMean:39.6,lengthSd:1.3,weightMean:.141,weightSd:.063,headMean:27.6,headSd:1.4},30:{lengthMean:40.8,lengthSd:1.3,weightMean:.193,weightSd:.062,headMean:28.5,headSd:1.4},31:{lengthMean:42,lengthSd:1.4,weightMean:.241,weightSd:.061,headMean:29.3,headSd:1.4},32:{lengthMean:43.2,lengthSd:1.4,weightMean:.285,weightSd:.06,headMean:30,headSd:1.4},33:{lengthMean:44.3,lengthSd:1.4,weightMean:.327,weightSd:.059,headMean:30.8,headSd:1.4},34:{lengthMean:45.3,lengthSd:1.4,weightMean:.366,weightSd:.058,headMean:31.5,headSd:1.4},35:{lengthMean:46.3,lengthSd:1.4,weightMean:.402,weightSd:.057,headMean:32.1,headSd:1.3},36:{lengthMean:47.3,lengthSd:1.5,weightMean:.436,weightSd:.057,headMean:32.8,headSd:1.3},37:{lengthMean:48.2,lengthSd:1.5,weightMean:.468,weightSd:.056,headMean:33.4,headSd:1.3},38:{lengthMean:49.1,lengthSd:1.5,weightMean:.498,weightSd:.055,headMean:34,headSd:1.3},39:{lengthMean:50,lengthSd:1.5,weightMean:.525,weightSd:.054,headMean:34.5,headSd:1.3},40:{lengthMean:50.8,lengthSd:1.5,weightMean:.551,weightSd:.054,headMean:35,headSd:1.3},41:{lengthMean:51.01,lengthSd:1.83,weightMean:.57,weightSd:.05,headMean:35.04,headSd:1.28},42:{lengthMean:51.44,lengthSd:1.85,weightMean:.57,weightSd:.05,headMean:35.32,headSd:1.3}}};function ie(t){if(t==null)return null;const a=String(t).trim().replace(/\s+/g,"").replace(",",".");if(!a)return null;const i=Number(a);return Number.isFinite(i)?i:NaN}function F(t){if(t==null||t==="")return null;const a=Number(t);return Number.isFinite(a)?a:null}function Oe(t,a,i){if(!t)return!1;const s=a==null?"":String(a);try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.setTrustedHtml=="function"?window.VildaHtml.setTrustedHtml(t,s,{context:i||"sgaBirth"}):(t.textContent=s,!0)}catch(d){return typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",d,{helper:"sgaBirthSetTrustedHtml",context:i||""}),!1}}function _(t){if(!t)return!1;try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.clearHtml=="function"?window.VildaHtml.clearHtml(t):(t.textContent="",!0)}catch(a){return typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",a,{helper:"sgaBirthClearHtml"}),!1}}function ae(t,a){return Number.isFinite(t)?t.toLocaleString("pl-PL",{minimumFractionDigits:a,maximumFractionDigits:a}):"\u2013"}function O(t,a){return Number.isFinite(t)?t.toLocaleString("pl-PL",{minimumFractionDigits:0,maximumFractionDigits:a}):"\u2013"}function xe(t){if(!Number.isFinite(t))return NaN;const a=Math.abs(t),i=1/(1+.2316419*a),s=.3989422804014327*Math.exp(-a*a/2),d=((((1.330274429*i-1.821255978)*i+1.781477937)*i-.356563782)*i+.31938153)*i,u=1-s*d;return t>=0?u:1-u}function ye(t){const a=xe(t)*100;return Number.isFinite(a)?a<.1?"<0,1 c":a>99.9?">99,9 c":ae(a,1)+" c":"\u2013"}function x(t){return Number.isFinite(t)?t<-2?"poni\u017Cej -2 SDS":t>2?"powy\u017Cej +2 SDS":"w zakresie referencyjnym":"\u2013"}function w(t){return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.escapeHtml=="function"?window.VildaHtml.escapeHtml(arguments[0]):String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function Se(t,a,i){const d=He[t==="female"?"female":"male"],u=d[String(a)];if(!u)return null;if(!Number.isFinite(i)||i<=0||a>=42)return Object.assign({},u);const r=d[String(a+1)];if(!r)return Object.assign({},u);const M=Math.min(Math.max(i/7,0),1),N=["lengthMean","lengthSd","weightMean","weightSd","headMean","headSd"],H={};return N.forEach(j=>{H[j]=u[j]+M*(r[j]-u[j])}),H}function V(t,a,i,s){try{const d=typeof window<"u"&&window.SGA_INTERGROWTH_ZS&&typeof window.SGA_INTERGROWTH_ZS=="object"?window.SGA_INTERGROWTH_ZS:null,u=t==="female"?"female":"male",r=d&&d[u]&&typeof d[u]=="object"?d[u]:null,M=r&&r[a]&&typeof r[a]=="object"?r[a]:null,N=String(i)+"+"+String(s);return M&&Array.isArray(M[N])?M[N].slice():null}catch{return null}}function be(t,a){const i=t/1e3;return!Number.isFinite(i)||i<=0?null:(Math.log10(i)-a.weightMean)/a.weightSd}function U(t,a,i){return!Number.isFinite(t)||!Number.isFinite(a)||!Number.isFinite(i)||i<=0?null:(t-a)/i}function re(t,a,i,s,d){return!Number.isFinite(t)||!Number.isFinite(a)||!Number.isFinite(i)||!Number.isFinite(s)||!Number.isFinite(d)?null:a===i?s:s+(t-a)/(i-a)*(d-s)}function D(t,a,i){const s=Array.isArray(i)&&i.length===a.length?i:$e;if(!Number.isFinite(t)||!Array.isArray(a)||a.length!==s.length)return null;const d=a.map(r=>Number(r));if(d.some(r=>!Number.isFinite(r)))return null;if(t<=d[0])return re(t,d[0],d[1],s[0],s[1]);for(let r=0;r<d.length-1;r+=1)if(t<=d[r+1])return re(t,d[r],d[r+1],s[r],s[r+1]);const u=d.length-1;return re(t,d[u-1],d[u],s[u-1],s[u])}function pt(t,a){const s=t==="female"?{singular:"dziewczynek",noun:"dziewczynka",short:"dziewczynek"}:{singular:"ch\u0142opc\xF3w",noun:"ch\u0142opiec",short:"ch\u0142opc\xF3w"};return s[a]||s.short}function De(t){return B[t]?B[t].shortLabel:t}function oe(t){return t==="niklasson"?"24\u201342 tc":t==="intergrowth"?"24+0 do 42+6 tc":t==="malewski"?"22\u201343 tc (tylko masa urodzeniowa)":""}function P(t,a,i,s,storedCentile){return`
      <div class="sga-birth-result-card">
        <h4>${w(t)}</h4>
        <dl>
          <div><dt>Warto\u015B\u0107</dt><dd>${w(a)}</dd></div>
          <div><dt>SDS</dt><dd>${ae(i,2)}</dd></div>
          <div><dt>Percentyl</dt><dd>${storedCentile===undefined?ye(i):w(storedCentile)}</dd></div>
          <div><dt>Ocena</dt><dd>${w(s)}</dd></div>
        </dl>
      </div>
    `}function K(t,a,i,s){return{title:t,valueLabel:a,sds:i,percentile:ye(i),interpretation:s,unavailable:!1}}function Me(t,a){return{title:t,valueLabel:"\u2013",sds:null,percentile:"\u2013",interpretation:a||"Niedost\u0119pne w tym \u017Ar\xF3dle",unavailable:!0}}function ve(t){return Number.isFinite(t)&&t>=24&&t<=42}function ke(t,a){return Number.isFinite(t)&&t>=24&&t<=42&&Number.isFinite(a)&&a>=0&&a<=6}function Ne(t){return Number.isFinite(t)&&t>=22&&t<=43}function se(t,a,i){return t==="intergrowth"?ke(a,i):t==="malewski"?Ne(a):ve(a)}function Le(t,a){try{const i=typeof window<"u"&&window.SGA_MALEWSKI_WEIGHT&&typeof window.SGA_MALEWSKI_WEIGHT=="object"?window.SGA_MALEWSKI_WEIGHT:null,s=t==="female"?"female":"male",d=i&&i[s]&&typeof i[s]=="object"?i[s]:null,u=d?d[String(a)]:null;return u&&typeof u=="object"?u:null}catch{return null}}function ze(t,a,i){return!Number.isFinite(t)||!Number.isFinite(a)||a<=0?null:Math.round(t+(i==="lower"?-1:1)*1.6448536269514722*a)}function Te(t,a){if(!t||typeof t!="object")return null;const i={week:Number(a),n:F(t.n),meanG:F(t.meanG),sdG:F(t.sdG),p5G:F(t.p5G),p10G:F(t.p10G),p25G:F(t.p25G),p50G:F(t.p50G),p75G:F(t.p75G),p90G:F(t.p90G),p95G:F(t.p95G),estimatedTailFields:[]};if(!Number.isFinite(i.p5G)){const s=ze(i.meanG,i.sdG,"lower");Number.isFinite(s)&&(i.p5G=s,i.estimatedTailFields.push("p5G"))}if(!Number.isFinite(i.p95G)){const s=ze(i.meanG,i.sdG,"upper");Number.isFinite(s)&&(i.p95G=s,i.estimatedTailFields.push("p95G"))}return Number.isFinite(i.p5G)&&Number.isFinite(i.p10G)&&i.p5G>=i.p10G&&(i.p5G=i.p10G-1),Number.isFinite(i.p90G)&&Number.isFinite(i.p95G)&&i.p95G<=i.p90G&&(i.p95G=i.p90G+1),i}function Pe(t,a,i){const s=["meanG","sdG","p5G","p10G","p25G","p50G","p75G","p90G","p95G"];if(!t)return null;if(!a||!Number.isFinite(i)||i<=0)return Object.assign({},t,{interpolated:!1,baseWeek:t.week,nextWeek:null,ratio:0,clampedToLastWeek:!1,estimatedTailFields:Array.isArray(t.estimatedTailFields)?t.estimatedTailFields.slice():[]});const d={week:t.week+i,n:null,interpolated:!0,baseWeek:t.week,nextWeek:a.week,ratio:i,clampedToLastWeek:!1,estimatedTailFields:Array.from(new Set([...t.estimatedTailFields||[],...a.estimatedTailFields||[]]))};return s.forEach(u=>{const r=F(t[u]),M=F(a[u]);Number.isFinite(r)&&Number.isFinite(M)?d[u]=r+i*(M-r):Number.isFinite(r)?d[u]=r:Number.isFinite(M)?d[u]=M:d[u]=null}),d}function Fe(t,a,i){const s=Te(Le(t,a),a);if(!s)return null;if(!Number.isFinite(i)||i<=0||a>=43)return Object.assign({},s,{interpolated:!1,baseWeek:a,nextWeek:null,ratio:0,clampedToLastWeek:Number.isFinite(i)&&i>0&&a>=43,estimatedTailFields:Array.isArray(s.estimatedTailFields)?s.estimatedTailFields.slice():[]});const d=Te(Le(t,a+1),a+1);if(!d)return Object.assign({},s,{interpolated:!1,baseWeek:a,nextWeek:null,ratio:0,clampedToLastWeek:!1,estimatedTailFields:Array.isArray(s.estimatedTailFields)?s.estimatedTailFields.slice():[]});const u=Math.min(Math.max(i/7,0),1);return Pe(s,d,u)}function Ke(t,a,i,s,d,u){const r=Se(t,a,i);return r?{weightSds:Number.isFinite(s)?be(s,r):null,lengthSds:Number.isFinite(d)?U(d,r.lengthMean,r.lengthSd):null,headSds:Number.isFinite(u)?U(u,r.headMean,r.headSd):null,lengthAvailable:!0,headAvailable:!0}:{error:"Brak danych referencyjnych Niklasson dla podanego wieku ci\u0105\u017Cowego."}}function Ve(t,a,i,s,d,u){if(!(typeof window<"u"&&window.SGA_INTERGROWTH_ZS))return{error:"Brak za\u0142adowanych danych referencyjnych INTERGROWTH-21st."};const r=V(t,"weight",a,i),M=V(t,"length",a,i),N=V(t,"head",a,i);return{weightSds:Number.isFinite(s)&&r?D(s/1e3,r):null,lengthSds:Number.isFinite(d)&&M?D(d,M):null,headSds:Number.isFinite(u)&&N?D(u,N):null,lengthAvailable:!0,headAvailable:!0}}function Ue(t,a,i,s,d,u){if(!(typeof window<"u"&&window.SGA_MALEWSKI_WEIGHT))return{error:"Brak za\u0142adowanych danych referencyjnych Malewski i wsp."};if(!Number.isFinite(s))return{weightSds:null,lengthSds:null,headSds:null,lengthAvailable:!1,headAvailable:!1};const r=Fe(t,a,i);if(!r)return{error:"Nie uda\u0142o si\u0119 odczyta\u0107 danych referencyjnych Malewski i wsp. dla podanego wieku ci\u0105\u017Cowego."};const M=[r.p5G,r.p10G,r.p25G,r.p50G,r.p75G,r.p90G,r.p95G];let N=D(s,M,we);return Number.isFinite(N)||(N=U(s,r.meanG,r.sdG)),{weightSds:N,lengthSds:null,headSds:null,lengthAvailable:!1,headAvailable:!1,interpolated:!!r.interpolated,estimatedTailFields:Array.isArray(r.estimatedTailFields)?r.estimatedTailFields.slice():[]}}function Ze(t){return t==="female"||t==="F"||t==="f"?"female":"male"}function qe(t,a){const i=a&&typeof a=="object"?a:{},s=Z.indexOf(t)!==-1?t:"niklasson",d=Ze(i.sex),u=F(i.weeks),r=F(i.days),M=Number.isFinite(r)?r:0,N=F(i.weightG),H=F(i.lengthCm),j=F(i.headCm),G=B[s]||{},S={sourceKey:s,sourceShortLabel:G.shortLabel||s,sourceLabel:G.sourceLabel||"",weightSds:null,lengthSds:null,headSds:null,weightAvailable:!0,lengthAvailable:s!=="malewski",headAvailable:s!=="malewski",supportedForAge:Number.isFinite(u)?se(s,u,M):!1,note:null,error:null};if(!Number.isFinite(u))return S.error="Brak wieku ci\u0105\u017Cowego (tygodnie).",S;if(!S.supportedForAge)return S.error="\u0179r\xF3d\u0142o \u201E"+S.sourceShortLabel+'" nie obejmuje podanego wieku ci\u0105\u017Cowego (zakres: '+oe(s)+").",S;let m;return s==="intergrowth"?m=Ve(d,u,M,N,H,j):s==="malewski"?m=Ue(d,u,M,N,H,j):m=Ke(d,u,M,N,H,j),m&&m.error?(S.error=m.error,S):(S.weightSds=m&&Number.isFinite(m.weightSds)?m.weightSds:null,S.lengthSds=m&&Number.isFinite(m.lengthSds)?m.lengthSds:null,S.headSds=m&&Number.isFinite(m.headSds)?m.headSds:null,m&&m.lengthAvailable===!1&&(S.lengthAvailable=!1),m&&m.headAvailable===!1&&(S.headAvailable=!1),m&&m.interpolated&&(S.note="Warto\u015Bci interpolowane mi\u0119dzy pe\u0142nymi tygodniami ci\u0105\u017Cy."),S)}function je(e){const n=new Set;let o=[];Array.isArray(e)?o=e:e&&typeof e=="object"&&Array.isArray(e.sourceKeys)?o=e.sourceKeys:String(e)==="compare"?o=Z.slice():e!=null&&e!==""&&(o=[e]);const l=o.map(h=>String(h)).filter(h=>Z.includes(h)).filter(h=>n.has(h)?!1:(n.add(h),!0));return l.length?l:["niklasson"]}
function tt(e,n,o){const l=[];return Number.isFinite(e)&&(e<300||e>7e3)&&l.push("Wpisana masa urodzeniowa jest nietypowa. Sprawd\u017A, czy nie ma pomy\u0142ki."),Number.isFinite(n)&&(n<20||n>65)&&l.push("Wpisana d\u0142ugo\u015B\u0107 urodzeniowa jest nietypowa. Sprawd\u017A, czy nie ma pomy\u0142ki."),Number.isFinite(o)&&(o<15||o>45)&&l.push("Wpisany obw\xF3d g\u0142owy jest nietypowy. Sprawd\u017A, czy nie ma pomy\u0142ki."),l}
function ge(e,n,o){const l=o&&typeof o=="object"?o:{},h=l.weightUnavailable?"Niedost\u0119pne w tym \u017Ar\xF3dle":e==null?"Brak danych":e<-2?"TAK":"NIE",p=l.lengthUnavailable?"Niedost\u0119pne w tym \u017Ar\xF3dle":n==null?"Brak danych":n<-2?"TAK":"NIE";return{weightStatus:h,lengthStatus:p}}
function nt(e,n,o,l,h,p){const c=Se(e,n,o);if(!c)return{error:"Nie uda\u0142o si\u0119 odczyta\u0107 danych referencyjnych Niklasson dla podanego wieku ci\u0105\u017Cowego."};const v=[],g={};let b=null,y=null,f=null;if(Number.isFinite(l)){b=be(l,c);const L=x(b),z=`${O(l,0)} g`;v.push(P("Masa cia\u0142a przy urodzeniu",z,b,L)),g.weight=K("Masa cia\u0142a przy urodzeniu",z,b,L)}if(Number.isFinite(h)){y=U(h,c.lengthMean,c.lengthSd);const L=x(y),z=`${O(h,1)} cm`;v.push(P("D\u0142ugo\u015B\u0107 cia\u0142a przy urodzeniu",z,y,L)),g.length=K("D\u0142ugo\u015B\u0107 cia\u0142a przy urodzeniu",z,y,L)}if(Number.isFinite(p)){f=U(p,c.headMean,c.headSd);const L=x(f),z=`${O(p,1)} cm`;v.push(P("Obw\xF3d g\u0142owy przy urodzeniu",z,f,L)),g.head=K("Obw\xF3d g\u0142owy przy urodzeniu",z,f,L)}const W=[];return n===42&&Number(o)>0&&W.push("Dla 42 tygodni i dodatkowych dni zastosowano referencj\u0119 dla 42. tygodnia, bo dane Niklasson ko\u0144cz\u0105 si\u0119 na warto\u015Bciach tygodniowych."),{sourceKey:"niklasson",title:B.niklasson.shortLabel,helperLabel:B.niklasson.helperLabel,sourceLabel:B.niklasson.sourceLabel,cards:v,metrics:g,cardCount:v.length,notes:W,summary:ge(b,y)}}
function it(e,n,o,l,h,p){if(!(typeof window<"u"&&window.SGA_INTERGROWTH_ZS))return{error:"Brak za\u0142adowanych danych referencyjnych INTERGROWTH-21st."};const c=V(e,"weight",n,o),v=V(e,"length",n,o),g=V(e,"head",n,o);if(!c&&Number.isFinite(l)||!v&&Number.isFinite(h)||!g&&Number.isFinite(p))return{error:"Nie uda\u0142o si\u0119 odczyta\u0107 danych referencyjnych INTERGROWTH-21st dla podanego wieku ci\u0105\u017Cowego."};const b=[],y={};let f=null,W=null,L=null;if(Number.isFinite(l)){f=D(l/1e3,c);const k=x(f),E=`${O(l,0)} g`;b.push(P("Masa cia\u0142a przy urodzeniu",E,f,k)),y.weight=K("Masa cia\u0142a przy urodzeniu",E,f,k)}if(Number.isFinite(h)){W=D(h,v);const k=x(W),E=`${O(h,1)} cm`;b.push(P("D\u0142ugo\u015B\u0107 cia\u0142a przy urodzeniu",E,W,k)),y.length=K("D\u0142ugo\u015B\u0107 cia\u0142a przy urodzeniu",E,W,k)}if(Number.isFinite(p)){L=D(p,g);const k=x(L),E=`${O(p,1)} cm`;b.push(P("Obw\xF3d g\u0142owy przy urodzeniu",E,L,k)),y.head=K("Obw\xF3d g\u0142owy przy urodzeniu",E,L,k)}const z=[];return n<28&&z.push("Dla wieku ci\u0105\u017Cowego poni\u017Cej 28 tygodni interpretuj wynik INTERGROWTH-21st ostro\u017Cnie ze wzgl\u0119du na mniejsz\u0105 liczebno\u015B\u0107 pr\xF3by referencyjnej."),{sourceKey:"intergrowth",title:B.intergrowth.shortLabel,helperLabel:B.intergrowth.helperLabel,sourceLabel:B.intergrowth.sourceLabel,cards:b,metrics:y,cardCount:b.length,notes:z,summary:ge(f,W)}}
function at(e,n,o,l,h,p){if(!(typeof window<"u"&&window.SGA_MALEWSKI_WEIGHT))return{error:"Brak za\u0142adowanych danych referencyjnych Malewski i wsp."};if(!Number.isFinite(l))return{error:"\u0179r\xF3d\u0142o Malewski obejmuje tylko mas\u0119 urodzeniow\u0105. Podaj mas\u0119 cia\u0142a przy urodzeniu."};const c=Fe(e,n,o);if(!c)return{error:"Nie uda\u0142o si\u0119 odczyta\u0107 danych referencyjnych Malewski i wsp. dla podanego wieku ci\u0105\u017Cowego."};const v=[c.p5G,c.p10G,c.p25G,c.p50G,c.p75G,c.p90G,c.p95G];let g=D(l,v,we);Number.isFinite(g)||(g=U(l,c.meanG,c.sdG));const b=[P("Masa cia\u0142a przy urodzeniu",`${O(l,0)} g`,g,x(g))],y={weight:K("Masa cia\u0142a przy urodzeniu",`${O(l,0)} g`,g,x(g))};Number.isFinite(h)&&(y.length=Me("D\u0142ugo\u015B\u0107 cia\u0142a przy urodzeniu","Niedost\u0119pne w tym \u017Ar\xF3dle")),Number.isFinite(p)&&(y.head=Me("Obw\xF3d g\u0142owy przy urodzeniu","Niedost\u0119pne w tym \u017Ar\xF3dle"));const f=[];return c.interpolated&&Number.isFinite(o)&&o>0&&c.nextWeek?f.push(`Dla ${n}+${o} tc zastosowano interpolacj\u0119 liniow\u0105 mi\u0119dzy ${c.baseWeek}. a ${c.nextWeek}. tygodniem ci\u0105\u017Cy.`):c.clampedToLastWeek&&f.push("Dla 43 tygodni i dodatkowych dni zastosowano referencj\u0119 dla 43. tygodnia, bo \u017Ar\xF3d\u0142o ko\u0144czy si\u0119 na warto\u015Bciach tygodniowych."),Array.isArray(c.estimatedTailFields)&&c.estimatedTailFields.length&&f.push("W najwcze\u015Bniejszych tygodniach fotografia tabeli nie zawiera\u0142a 5. i/lub 95. centyla; brakuj\u0105ce skrajne punkty oszacowano z podanej \u015Bredniej i SD wy\u0142\u0105cznie na potrzeby oblicze\u0144 SDS/percentyla."),{sourceKey:"malewski",title:B.malewski.shortLabel,helperLabel:B.malewski.helperLabel,sourceLabel:B.malewski.sourceLabel,cards:b,metrics:y,cardCount:b.length,notes:f,metaLines:[],summary:ge(g,null,{lengthUnavailable:!0})}}
function te(e){return e==="TAK"?"is-sga":e==="Brak danych"||e==="Niedost\u0119pne w tym \u017Ar\xF3dle"?"is-missing":"is-ok"}
function Ee(e){return!Array.isArray(e)||!e.length?"":`
        <div class="sga-birth-note-box">
          ${e.map(n=>`<p>${w(n)}</p>`).join("")}
        </div>
      `}
function me(e){const n=e.summary||{},o=e.cardCount===1?"sga-birth-result-grid is-single":"sga-birth-result-grid",l=Array.isArray(e.metaLines)?e.metaLines:[];return`
        <section class="sga-birth-source-block" data-source="${w(e.sourceKey)}">
          <div class="sga-birth-source-header">
            <h3>${w(e.title)}</h3>
            <p>${w(e.helperLabel||"")}</p>
          </div>
          <div class="sga-birth-summary-box">
            <h3>Podsumowanie</h3>
            <div class="sga-birth-summary-grid">
              <div class="sga-birth-summary-item ${te(n.weightStatus)}"><span class="sga-birth-summary-label">SGA po masie urodzeniowej</span><strong class="sga-birth-summary-value">${w(n.weightStatus||"Brak danych")}</strong></div>
              <div class="sga-birth-summary-item ${te(n.lengthStatus)}"><span class="sga-birth-summary-label">SGA po d\u0142ugo\u015Bci urodzeniowej</span><strong class="sga-birth-summary-value">${w(n.lengthStatus||"Brak danych")}</strong></div>
            </div>
          </div>
          <div class="${o}">
            ${e.cards.join("")}
          </div>
          ${Ee(e.notes)}
          <div class="sga-birth-meta-box">
            <p><strong>\u0179r\xF3d\u0142o referencyjne:</strong> ${w(e.sourceLabel)}</p>
            ${l.map(h=>`<p>${w(h)}</p>`).join("")}
          </div>
        </section>
      `}
function rt(e){return e?Ge(e.interpretation):"is-missing"}
function Ge(e){const n=String(e||"").trim();return!n||n==="\u2013"||n==="Brak danych"||n==="Brak pomiaru"||n==="Niedost\u0119pne w tym \u017Ar\xF3dle"?"is-missing":n==="poni\u017Cej -2 SDS"||n==="TAK"?"is-sga":"is-ok"}
function pe(e,n){const o=n||Ge(e);return`<span class="sga-birth-compare-badge ${w(o)}">${w(e||"\u2013")}</span>`}
function Ie(e,n,o){return`
        <section class="sga-birth-compare-table-block">
          <h3>${w(e)}</h3>
          <div class="sga-birth-compare-table-wrap">
            <table class="sga-birth-compare-table">
              <thead>
                <tr>
                  <th scope="col">\u0179r\xF3d\u0142o</th>
                  ${n.map(l=>`<th scope="col">${w(l)}</th>`).join("")}
                </tr>
              </thead>
              <tbody>
                ${o.map(l=>`
                  <tr>
                    <th scope="row">${w(l.source)}</th>
                    ${l.cells.map(h=>`<td data-label="${w(h.label)}">${h.html}</td>`).join("")}
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </section>
      `}
function ot(e){return!Array.isArray(e)||!e.length?"":`
        <div class="sga-birth-meta-box sga-birth-compare-reference-box">
          <h3>\u0179r\xF3d\u0142a referencyjne</h3>
          ${e.map(n=>`<p><strong>${w(n.title)}:</strong> ${w(n.sourceLabel)}</p>`).join("")}
        </div>
      `}
function st(e){const n=[];return(Array.isArray(e)?e:[]).forEach(o=>{const l=o&&o.title?o.title:"",h=Array.isArray(o&&o.notes)?o.notes:[],p=Array.isArray(o&&o.metaLines)?o.metaLines:[];h.forEach(c=>{c&&n.push({title:l,text:c})}),p.forEach(c=>{c&&n.push({title:l,text:c})})}),n.length?`
        <div class="sga-birth-note-box sga-birth-compare-footnotes">
          <h3>Uwagi</h3>
          ${n.map(o=>`<p><strong>${w(o.title)}:</strong> ${w(o.text)}</p>`).join("")}
        </div>
      `:""}
function lt(e,n,o){const l=o&&typeof o=="object"?o:{},h=Array.isArray(e)?e:[],p=h.map(g=>{const b=g&&g.summary?g.summary:{};return{source:g.title,cells:[{label:"SGA po masie",html:pe(b.weightStatus||"Brak danych",te(b.weightStatus||"Brak danych"))},{label:"SGA po d\u0142ugo\u015Bci",html:pe(b.lengthStatus||"Brak danych",te(b.lengthStatus||"Brak danych"))}]}}),c=[Ie("Podsumowanie SGA",["SGA po masie urodzeniowej","SGA po d\u0142ugo\u015Bci urodzeniowej"],p)],v=[];return l.weight&&v.push({key:"weight",title:"Masa cia\u0142a przy urodzeniu"}),l.length&&v.push({key:"length",title:"D\u0142ugo\u015B\u0107 cia\u0142a przy urodzeniu"}),l.head&&v.push({key:"head",title:"Obw\xF3d g\u0142owy przy urodzeniu"}),v.forEach(g=>{const b=h.map(y=>{const f=y&&y.metrics&&y.metrics[g.key]?y.metrics[g.key]:null,W=f?f.valueLabel:"\u2013",L=f&&Number.isFinite(f.sds)?ae(f.sds,2):"\u2013",z=f&&f.percentile?f.percentile:"\u2013",k=f?f.interpretation:"Brak pomiaru";return{source:y.title,cells:[{label:"Warto\u015B\u0107",html:`<span class="sga-birth-compare-value">${w(W)}</span>`},{label:"SDS",html:`<span class="sga-birth-compare-value">${w(L)}</span>`},{label:"Percentyl",html:`<span class="sga-birth-compare-value">${w(z)}</span>`},{label:"Ocena",html:pe(k,rt(f))}]}});c.push(Ie(g.title,["Warto\u015B\u0107","SDS","Percentyl","Ocena"],b))}),`
        <div class="sga-birth-compare-note">
          ${n.map(g=>`<p>${w(g)}</p>`).join("")}
        </div>
        <div class="sga-birth-compare-table-stack">
          ${c.join("")}
        </div>
        ${ot(h)}
        ${st(h)}
      `}
// Replay a validated assessment using its stored values and reference labels.
function savedSgaPresentation(state) {
  const saved=window.VildaBirthAssessment?.read(state);
  if(!saved)return null;
  const models=saved.sources, notes=saved.notes;
  let html;
  if(models.length>=3) {
    const inputs=saved.inputs;
    html=lt(models,notes,{weight:inputs.weightG!==null,length:inputs.lengthCm!==null,head:inputs.headCm!==null});
  } else {
    const blocks=models.map(source=>{
      const cards=["weight","length","head"].map(key=>source.metrics[key]).filter(metric=>metric&&!metric.unavailable)
        .map(metric=>P(metric.title,metric.valueLabel,metric.sds,metric.interpretation,metric.percentile));
      return me({...source,cards,cardCount:cards.length});
    });
    html=Ee(notes)+(blocks.length===1?blocks[0]:'<div class="sga-birth-compare-grid">'+blocks.join("")+"</div>");
  }
  return {error:null,html,models,notes};
}
function buildSgaPresentation(state) {
  const n=je(state.sourceKeys||state.sourceChoice||"niklasson"),o=n.length>1,l=state.sex,
    h=Number(state.weeks),p=Number(state.days==null?"":state.days),
    c=ie(state.weight),v=ie(state.length),g=ie(state.head);
  if([c,v,g].some((value,index)=>{const raw=[state.weight,state.length,state.head][index];return String(raw==null?"":raw).trim()!==""&&!Number.isFinite(value)})){return { error: "Sprawd\u017A format liczb. Mo\u017Cesz u\u017Cy\u0107 przecinka lub kropki jako separatora dziesi\u0119tnego." };}if(l!=="male"&&l!=="female"){return { error: "Wybierz p\u0142e\u0107 dziecka." };}if(!Number.isFinite(h)||h<22||h>43){return { error: "Wybierz pe\u0142ne tygodnie ci\u0105\u017Cy w zakresie 22\u201343 tc." };}const y={weight:Number.isFinite(c),length:Number.isFinite(v),head:Number.isFinite(g)};if(!(y.weight||y.length||y.head)){return { error: "Podaj co najmniej jeden parametr urodzeniowy: mas\u0119, d\u0142ugo\u015B\u0107 lub obw\xF3d g\u0142owy." };}if(!o){const T=n[0]||"niklasson";if(T==="niklasson"&&!ve(h)){return { error: "\u0179r\xF3d\u0142o Niklasson jest dost\u0119pne dla wieku ci\u0105\u017Cowego 24\u201342 tc." };}if(T==="intergrowth"&&!ke(h,p)){return { error: "\u0179r\xF3d\u0142o INTERGROWTH-21st jest dost\u0119pne dla wieku ci\u0105\u017Cowego 24+0 do 42+6 tc." };}if(T==="malewski"&&!Ne(h)){return { error: "\u0179r\xF3d\u0142o Malewski jest dost\u0119pne dla wieku ci\u0105\u017Cowego 22\u201343 tc." };}if(T==="malewski"&&!y.weight){return { error: "\u0179r\xF3d\u0142o Malewski obejmuje tylko mas\u0119 urodzeniow\u0105. Podaj mas\u0119 cia\u0142a przy urodzeniu." };}}const W=tt(c,v,g),L=[];let z=[];if(o){if(n.forEach(T=>{if(!se(T,h,p)){L.push(`\u0179r\xF3d\u0142o ${De(T)} pomini\u0119to, bo obejmuje ${oe(T)}.`);return}if(T==="malewski"&&!y.weight){L.push("\u0179r\xF3d\u0142o Malewski pomini\u0119to w trybie por\xF3wnawczym, bo nie podano masy urodzeniowej.");return}z.push(T)}),!z.length){return { error: "Dla wybranego wieku ci\u0105\u017Cowego i podanych parametr\xF3w nie ma dost\u0119pnego \u017Ar\xF3d\u0142a do oblicze\u0144. Dodaj mas\u0119 urodzeniow\u0105 albo wybierz wiek 24\u201342 tc." };}}else z=[n[0]||"niklasson"];const k=[];for(let T=0;T<z.length;T+=1){const $=z[T];let A=null;if($==="intergrowth"?A=it(l,h,p,c,v,g):$==="malewski"?A=at(l,h,p,c,v,g):A=nt(l,h,p,c,v,g),A&&A.error){return { error: A.error };}k.push(A)}let E="";if(o){const T=k.map(A=>A.title),$=[];k.length>1?$.push(`Tryb por\xF3wnawczy: te same dane policzono r\xF3wnolegle wed\u0142ug ${T.join(", ")}.`):$.push(`Tryb por\xF3wnawczy: dla tego wieku ci\u0105\u017Cowego i podanych parametr\xF3w dost\u0119pne by\u0142o tylko \u017Ar\xF3d\u0142o ${T[0]}.`),$.push(...L),k.length>=3&&n.length>=3?E=lt(k,$,y):k.length>1?E=`
            <div class="sga-birth-compare-note">
              ${$.map(A=>`<p>${w(A)}</p>`).join("")}
            </div>
            <div class="sga-birth-compare-grid">
              ${k.map(me).join("")}
            </div>
          `:E=`
            <div class="sga-birth-compare-note">
              ${$.map(A=>`<p>${w(A)}</p>`).join("")}
            </div>
            ${me(k[0])}
          `}else E=me(k[0]);return { error: null, html: `
        ${Ee(W)}
        ${E}
      `, models:k, notes:[...W,...L] };
}
var Ae={SOURCE_KEYS:Z.slice(),sourceShortLabel:function(t){return B[t]?B[t].shortLabel:t},sourceRange:oe,isSupportedForAge:se,compute:qe,evaluatePresentation:buildSgaPresentation,savedPresentation:savedSgaPresentation};typeof window<"u"&&(window.VildaSgaBirth=Ae),typeof module<"u"&&module.exports&&(module.exports=Ae);function Bs0(){try{if(typeof window>"u")return!1;window.vildaBirthData=null;return!0}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",e,{context:"clear-birth-record"})}return!1}function Bs1(){try{const t=typeof window<"u"&&window.vildaSession?window.vildaSession:null;if(t&&typeof t.schedule=="function")return t.schedule(),!0}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",e,{context:"clear-birth-session"})}return!1}function le(){const t=document.getElementById("sgaBirthButtonWrapper"),a=document.getElementById("toggleSgaBirth"),i=document.getElementById("sgaBirthCard"),s=document.getElementById("computeSgaBirth"),d=document.getElementById("resetSgaBirth"),u=document.getElementById("sgaBirthMessage"),r=document.getElementById("sgaBirthResults"),M=document.getElementById("zscoreCard");let N=null;let birthAssessmentSnapshot=null;let birthProducerGeneration=0,birthPrefillRequestSequence=0,birthUiLifecycle=0,birthUiBoundaryCounter=0,birthOwnLoadCounter=0;let birthResetIntent=null,birthResetInputs=null,birthResetSaveScope=null,birthObservedInputs=null,birthPendingUiRestore=null;const SGA_UI_RESTORE=Object.freeze({});if(!a||!i||!u||!r)return;const H=Array.from(document.querySelectorAll('input[name="sgaBirthSource"]')),j=Array.from(document.querySelectorAll('input[name="sgaBirthSex"]')),G=document.getElementById("sgaBirthWeeks"),S=document.getElementById("sgaBirthDays"),m=document.getElementById("sgaBirthWeight"),C=document.getElementById("sgaBirthLength"),R=document.getElementById("sgaBirthHead");function q(e,n){!e||n==null||n===""||String(e.value).trim()===""&&(e.value=String(n))}/* P-SGA-DNI (2026-10-06, zlecenie wlasciciela): pole dni (#sgaBirthDays) to lista 0-6, ktora przy starcie strony i po czyszczeniu karty stoi na "0", wiec q() nigdy nie wpisywalo dni z "Danych okoloporodowych" - rekord 34+2 tc dawal w karcie 34+0 tc (SDS i sciaga B.64 dla 34+0, falszywe ostrzezenie o rozbieznosci). Gdy karta nie miala tygodni, a wypelnianie je wpisalo, dni z rekordu (0-6) ida razem z nimi; wiek ciazowy juz obecny w karcie (lekarz, sekcja birth) zostaje nietkniety. Rejestr: docs/clinical/ALGORITHMS.md, P-SGA-DNI. */function Bsd_dni(s,g,d){try{if(!s||!g||String(g.value).trim()==="")return;var t=d==null?"":String(d).trim();/^[0-6]$/.test(t)&&(s.value=t)}catch{}}/* Automatic perinatal prefill belongs to the uncomputed form that requested it.
 * A later Save/sync must not add an optional input beneath an explicit result.
 * Account, patient, restore and edit changes also invalidate an in-flight read. */
function birthPrefillPatient(){
  try{return window.sessionStorage&&window.sessionStorage.getItem("vildaCurrentPatientId")||window._vildaCurrentPatientId||null}catch{return null}
}
function birthPrefillSequence(){
  const api=window.VildaDataImportExport;
  return api&&typeof api.getApplyLoadedDataSequence==="function"?api.getApplyLoadedDataSequence():null;
}
function birthPrefillInputs(){
  return JSON.stringify([[G,S,m,C,R].map(field=>field?String(field.value||""):""),
    j.map(field=>!!field.checked),H.map(field=>!!field.checked)]);
}
// Reset is UI intent, never a field of the clinical birth snapshot. A new
// patient/visit restore ends it; own Save and restoring this working UI do not.
const BIRTH_PREFILL_FIELDS=Object.freeze(["weeks","weight","length","head"]);
function birthInputValues(){return {weeks:G?String(G.value||""):"",weight:m?String(m.value||""):"",length:C?String(C.value||""):"",head:R?String(R.value||""):""}}
function birthObserveInputs(){birthObservedInputs=birthInputValues()}
function birthTabId(){
  try{const api=window.VildaPersistence;return api&&typeof api.getTabId==="function"?api.getTabId():window.sessionStorage&&window.sessionStorage.getItem("vildaTabIdV1")||null}catch{return null}
}
function birthParseLoadStamp(value){
  const text=String(value||""),separator=text.lastIndexOf(":");
  if(separator<=0)return null;
  const counter=Number(text.slice(separator+1));
  return Number.isSafeInteger(counter)&&counter>0?{tabId:text.slice(0,separator),counter}:null;
}
function birthLoadStamp(){
  try{return birthParseLoadStamp(window.localStorage&&window.localStorage.getItem("vilda:sharedLoadSeq"))}catch{return null}
}
function birthLoadCounter(){const stamp=birthLoadStamp();return Math.max(birthOwnLoadCounter,stamp?stamp.counter:0)}
function birthLoadAdvanced(counter){const stamp=birthLoadStamp(),tabId=birthTabId();return birthOwnLoadCounter>counter||!!(stamp&&tabId&&stamp.tabId===tabId&&stamp.counter>counter)}
function birthAcceptedSharedLoad(event){
  if(!event||event.key!=="vilda:sharedLoadSeq"||event.storageArea!==window.localStorage)return;
  const stamp=birthParseLoadStamp(event.newValue),tabId=birthTabId();
  // The existing signal is published only by accepted explicit loads. A
  // queued signal cannot clear an edit/Reset made after that load committed.
  if(!stamp||!tabId||stamp.tabId!==tabId)return;
  birthOwnLoadCounter=Math.max(birthOwnLoadCounter,stamp.counter);
  if(stamp.counter<=birthUiBoundaryCounter)return;
  J({hideCard:true});
}
function birthAccountId(){
  try{const vault=window.VildaVault,user=vault&&typeof vault.getCurrentUser==="function"?vault.getCurrentUser():null;return user&&typeof user.userId==="string"?user.userId:null}catch{return null}
}
function birthNotifyUiAction(){
  try{if(typeof window.CustomEvent==="function"&&typeof document.dispatchEvent==="function")document.dispatchEvent(new window.CustomEvent("vilda:sga-ui-intent-changed"))}catch{}
}
function birthEndUiIntent(){
  birthUiLifecycle+=1;birthUiBoundaryCounter=birthLoadCounter();birthResetIntent=null;birthResetInputs=null;birthResetSaveScope=null;birthPendingUiRestore=null;birthNotifyUiAction();
}
function birthCaptureUiRestoreScope(expectedState){
  const vault=window.VildaVault;
  const scope={lifecycle:birthUiLifecycle,patientId:birthPrefillPatient(),ownerId:birthAccountId(),vault,hasSession:false,loadCounter:birthLoadCounter()};
  try{
    if(vault&&typeof vault.isUnlocked==="function"&&vault.isUnlocked()&&typeof vault.captureSyncOperationSession==="function"&&typeof vault.assertSyncOperationSession==="function"){
      scope.token=vault.captureSyncOperationSession();vault.assertSyncOperationSession(scope.token);scope.hasSession=true;
    }
  }catch{return null}
  if(arguments.length)birthPendingUiRestore={scope,stateJSON:JSON.stringify(expectedState||null)};
  return scope;
}
function birthUiRestoreCurrent(scope){
  try{
    if(!scope||scope.lifecycle!==birthUiLifecycle||scope.patientId!==birthPrefillPatient()||scope.vault!==window.VildaVault||birthLoadAdvanced(scope.loadCounter))return false;
    const owner=birthAccountId();if(scope.ownerId&&owner!==scope.ownerId)return false;
    if(scope.hasSession)scope.vault.assertSyncOperationSession(scope.token);
    return true;
  }catch{return false}
}
function birthCaptureUiState(){
  // A locked/booting account has no right to discard the still-unverified UI
  // candidate. It also cannot prefill; owner matching is required after unlock.
  const owner=birthAccountId();
  if(!birthResetIntent||!birthResetIntent.ownerId||birthResetIntent.patientId!==birthPrefillPatient()||owner&&owner!==birthResetIntent.ownerId)return null;
  return {...birthResetIntent,...(birthResetIntent.clearedFields?{clearedFields:[...birthResetIntent.clearedFields]}:{})};
}
function birthRestoreUiState(state,metadata,scope){
  if(!birthUiRestoreCurrent(scope))return true;
  const owner=birthAccountId();
  if(metadata&&metadata.version===1&&typeof metadata.ownerId==="string"&&metadata.ownerId){
    if(metadata.patientId!==birthPrefillPatient()||owner&&owner!==metadata.ownerId)return true;
    const vault=window.VildaVault;
    if(!owner||!vault||typeof vault.isUnlocked!=="function"||!vault.isUnlocked()||typeof vault.captureSyncOperationSession!=="function"||typeof vault.assertSyncOperationSession!=="function")return false;
    try{vault.assertSyncOperationSession(vault.captureSyncOperationSession())}catch{return false}
  }
  if(!ht(state,SGA_UI_RESTORE))return false;
  if(state&&metadata&&metadata.version===1&&typeof metadata.ownerId==="string"&&metadata.ownerId&&metadata.patientId===birthPrefillPatient()){
    const owner=birthAccountId();
    const empty=state.hasComputed===false&&["sex","weeks","weight","length","head"].every(key=>state[key]==="");
    const cleared=Array.isArray(metadata.clearedFields)?BIRTH_PREFILL_FIELDS.filter(key=>metadata.clearedFields.includes(key)&&state[key]===""):[];
    if((!owner||owner===metadata.ownerId)&&(empty&&metadata.prefillCleared===true||cleared.length)){
      birthResetIntent={version:1,ownerId:metadata.ownerId,patientId:metadata.patientId,
        ...(empty&&metadata.prefillCleared===true?{prefillCleared:true}:{}),...(cleared.length?{clearedFields:cleared}:{})};
      birthResetInputs=birthPrefillInputs();
    }
  }
  if(birthPendingUiRestore&&birthPendingUiRestore.scope===scope)birthPendingUiRestore=null;
  return true;
}
function birthRestoreSessionState(state){
  const intent=birthResetIntent,inputs=birthResetInputs,saveScope=birthResetSaveScope;
  const incoming=JSON.stringify(state||null),current=JSON.stringify(dt(SGA_READONLY_CAPTURE));
  const matchingUi=!!(birthPendingUiRestore&&birthUiRestoreCurrent(birthPendingUiRestore.scope)&&birthPendingUiRestore.stateJSON===incoming);
  // A genuinely different incoming working state wins over an older delayed
  // UI candidate. Only an exact matching state may keep that restore scope.
  if(incoming!==current&&!matchingUi)birthEndUiIntent();
  const restored=ht(state,SGA_UI_RESTORE);
  if(restored&&intent&&(incoming===current||matchingUi)&&intent.patientId===birthPrefillPatient()&&intent.ownerId===birthAccountId()&&inputs===birthPrefillInputs()){
    birthResetIntent=intent;birthResetInputs=inputs;birthResetSaveScope=saveScope;
  }
  return restored;
}
function birthResetBlocksPrefill(){
  return !!(birthResetIntent&&birthResetIntent.prefillCleared===true&&birthResetIntent.patientId===birthPrefillPatient()&&birthResetIntent.ownerId===birthAccountId()&&birthResetInputs===birthPrefillInputs());
}
function birthPrefillFieldCleared(key){
  return !!(birthResetIntent&&birthResetIntent.patientId===birthPrefillPatient()&&birthResetIntent.ownerId===birthAccountId()&&Array.isArray(birthResetIntent.clearedFields)&&birthResetIntent.clearedFields.includes(key));
}
function birthRememberClearedFields(previousIntent){
  const current=birthInputValues();
  const previous=previousIntent&&previousIntent.patientId===birthPrefillPatient()&&previousIntent.ownerId===birthAccountId()?previousIntent:null;
  const cleared=BIRTH_PREFILL_FIELDS.filter(key=>current[key]===""&&
    (birthObservedInputs&&String(birthObservedInputs[key]||"").trim()!==""||previous&&(previous.prefillCleared===true||Array.isArray(previous.clearedFields)&&previous.clearedFields.includes(key))));
  birthObserveInputs();
  if(!cleared.length)return;
  birthResetIntent={version:1,ownerId:birthAccountId(),patientId:birthPrefillPatient(),clearedFields:cleared};
  birthResetInputs=birthPrefillInputs();
  birthResetSaveScope=birthCaptureUiRestoreScope();
  if(birthResetSaveScope)birthResetSaveScope.sequence=birthPrefillSequence();
}
function birthBeginCalculation(){
  birthUiLifecycle+=1;birthUiBoundaryCounter=birthLoadCounter();birthPendingUiRestore=null;
  birthResetSaveScope=birthResetIntent?birthCaptureUiRestoreScope():null;
  if(birthResetSaveScope)birthResetSaveScope.sequence=birthPrefillSequence();
  birthNotifyUiAction();
}
function birthMarkExplicitReset(){
  birthResetIntent={version:1,prefillCleared:true,ownerId:birthAccountId(),patientId:birthPrefillPatient()};
  birthResetInputs=birthPrefillInputs();
  birthResetSaveScope=birthCaptureUiRestoreScope();
  if(birthResetSaveScope)birthResetSaveScope.sequence=birthPrefillSequence();
}
function birthAcceptOwnSave(detail,expectedScope=birthResetSaveScope){
  // The first verified Save may assign an ID to this exact anonymous form.
  // Merely observing another shared patient ID must never transfer the intent.
  const scope=birthResetSaveScope;
  if(scope!==expectedScope||!birthResetIntent||birthResetIntent.patientId!==null||!scope||!scope.hasSession||!detail||detail.referenceVerified!==true||!detail.snapshotId||!detail.patientId)return;
  try{
    if(scope.lifecycle!==birthUiLifecycle||scope.vault!==window.VildaVault||!scope.ownerId||scope.ownerId!==birthAccountId()||scope.sequence!==birthPrefillSequence()||detail.applySequence!==scope.sequence||detail.patientId!==birthPrefillPatient())return;
    scope.vault.assertSyncOperationSession(scope.token);
    birthResetIntent={...birthResetIntent,patientId:detail.patientId};
  }catch{}
}
function birthPrefillUiReady(){
  const api=window.VildaDocproStatePersistence;
  return !api||typeof api.isReady!=="function"||api.isReady();
}
function birthPrefillScope(patientId,vault){
  try{
    if(!birthPrefillUiReady()||birthResetBlocksPrefill()||r.dataset.hasComputed==="1"||birthPrefillPatient()!==patientId)return null;
    const hasSession=typeof vault.captureSyncOperationSession==="function"&&typeof vault.assertSyncOperationSession==="function";
    const token=hasSession?vault.captureSyncOperationSession():null;
    if(hasSession)vault.assertSyncOperationSession(token);
    const user=typeof vault.getCurrentUser==="function"?vault.getCurrentUser():null;
    if(typeof vault.getCurrentUser==="function"&&!(user&&user.userId))return null;
    return {patientId,vault,token,hasSession,userId:user&&user.userId||null,
      generation:birthProducerGeneration,request:++birthPrefillRequestSequence,sequence:birthPrefillSequence(),loadCounter:birthLoadCounter(),inputs:birthPrefillInputs()};
  }catch{return null}
}
function birthPrefillCurrent(scope){
  try{
    if(!scope||window.VildaVault!==scope.vault||!scope.vault.isUnlocked()||
      scope.patientId!==birthPrefillPatient()||scope.generation!==birthProducerGeneration||scope.request!==birthPrefillRequestSequence||
      scope.sequence!==birthPrefillSequence()||birthLoadAdvanced(scope.loadCounter)||scope.inputs!==birthPrefillInputs()||!birthPrefillUiReady()||birthResetBlocksPrefill()||r.dataset.hasComputed==="1")return false;
    const user=typeof scope.vault.getCurrentUser==="function"?scope.vault.getCurrentUser():null;
    if(scope.userId!==(user&&user.userId||null))return false;
    if(scope.hasSession)scope.vault.assertSyncOperationSession(scope.token);
    return true;
  }catch{return false}
}
function de(e){
  const vault=window.VildaVault;
  if(!e||!vault||typeof vault.isUnlocked!=="function"||!vault.isUnlocked()||typeof vault.getPatient!=="function")return;
  const scope=birthPrefillScope(e,vault);
  if(!scope)return;
  const source=window.VildaPerinatalSource;
  const visitScoped=source?.usesVisitData ? source.usesVisitData() : window.__VILDA_HOME_GABINET_PREVIEW__===true;
  const candidate=visitScoped?Promise.resolve(null):vault.getPatient(e);
  candidate.then(function(record){
    if(!birthPrefillCurrent(scope))return;
    const latest=record&&Array.isArray(record.snapshots)&&record.snapshots.length?record.snapshots[0]:null;
    const payload=visitScoped?source?.visitPayload(e):source?.patientCardData?source.patientCardData(record):latest&&latest.payload;
    // A visit birth carry is a complete form state, including deliberately empty fields.
    if(!payload||visitScoped&&(window.vildaBirthData||payload.birth))return;
    const perinatal=payload.perinatal;
    if(!perinatal||typeof perinatal!=="object")return;
    const emptyWeeks=!!G&&String(G.value).trim()==="";
    if(!birthPrefillFieldCleared("weeks")){q(G,perinatal.gestationalWeeks);q(S,perinatal.gestationalDays);}
    if(emptyWeeks&&!birthPrefillFieldCleared("weeks"))Bsd_dni(S,G,perinatal.gestationalDays);
    if(!birthPrefillFieldCleared("weight"))q(m,perinatal.birthWeightG);
    if(!birthPrefillFieldCleared("length"))q(C,perinatal.birthLengthCm);
    if(!birthPrefillFieldCleared("head"))q(R,perinatal.birthHeadCircCm);
    const sex=payload.user&&payload.user.sex;
    if(sex&&!j.some(function(field){return field.checked})){
      const value=sex==="K"||sex==="F"||sex==="f"||sex==="female"?"female":"male";
      const field=j.find(function(input){return input.value===value});
      if(field)field.checked=true;
    }
    birthObserveInputs();
  }).catch(function(){});
}
if(!window.__vildaSgaBirthPrefillBound){window.__vildaSgaBirthPrefillBound=!0,document.addEventListener("vilda:patient-loaded",function(e){const supplied=e&&e.detail||{},detail=Object.freeze({source:supplied.source,patientId:supplied.patientId,snapshotId:supplied.snapshotId,referenceVerified:supplied.referenceVerified,applySequence:supplied.applySequence});if(detail.source==="save"){
  const scope=birthResetSaveScope;
  birthAcceptOwnSave(detail,scope);
  // custom-fixes publishes the first assigned PID later in this same event.
  // Retry only this verified receipt and its original exact writer scope.
  if(birthResetIntent&&birthResetIntent.patientId===null&&detail.referenceVerified===true)
    Promise.resolve().then(function(){birthAcceptOwnSave(detail,scope)});
}else birthEndUiIntent();detail.patientId&&de(detail.patientId)});var Y=function(){try{var e=birthPrefillPatient();e&&de(e)}catch{}};window.addEventListener("storage",birthAcceptedSharedLoad),document.addEventListener("vilda:main-session-restored",Y),document.addEventListener("vilda:docpro-state-ready",Y),document.addEventListener("vilda:auth-hidden",Y),document.addEventListener("vilda:sync-status-changed",Y),window.addEventListener("vilda:sync-status-changed",Y),document.readyState!=="loading"?setTimeout(Y,0):document.addEventListener("DOMContentLoaded",function(){setTimeout(Y,0)})}try{var birthInitialPatient=birthPrefillPatient();birthInitialPatient&&de(birthInitialPatient)}catch{}function ue(){const e=document.getElementById("sgaBirthToast");if(clearTimeout(N),e)try{e.remove()}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",n,{line:582})}}function Je(e){if(!e||e.style&&e.style.display==="none")return!1;try{return window.getComputedStyle(e).display!=="none"}catch{return e.style.display!=="none"&&e.style.display!==""}}function Q(e,n){e&&(e.style.order=n==null?"":String(n))}function X(){Je(M)?(Q(t,7),Q(i,8)):(Q(t,null),Q(i,null))}function Qe(e){if(!e)return;ue();const n=document.createElement("div");n.id="sgaBirthToast",n.className="sga-birth-toast",n.textContent=e,document.body.appendChild(n),requestAnimationFrame(()=>{n.classList.add("is-visible")}),clearTimeout(N),N=setTimeout(()=>{n.classList.remove("is-visible"),setTimeout(()=>{try{n.remove()}catch(o){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",o,{line:627})}},220)},2e3)}function I(e,n){u.textContent=e||"",u.classList.remove("is-error","is-success","is-warning","is-visible"),e&&n&&u.classList.add("is-"+n,"is-visible"),e?(ue(),u.style.display="block"):u.style.display="none"}function Xe(){return H.filter(e=>e.checked).map(e=>String(e.value)).filter(e=>Z.includes(e))}function ce(e){const n=je(e);return H.forEach(o=>{o.checked=n.includes(String(o.value))}),n}function he(e){const n=Xe();return n.length?n:ce(e||"niklasson")}function Be(){const e=j.find(n=>n.checked);return e?e.value:""}function ee(){i.style.display="none",a.classList.remove("active-toggle"),X()}function et(){try{const e=document.getElementById("bisphosCard"),n=document.getElementById("toggleBisphos");e&&e.style.display!=="none"&&e.style.display!==""&&(e.style.display="none",n&&n.classList.remove("active-toggle"))}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",e,{line:712})}i.style.display="block",a.classList.add("active-toggle"),X()}function fe(e=!0){
  e!==!1&&(birthBeginCalculation(),birthProducerGeneration+=1,birthAssessmentSnapshot=null);
  const state=dt(SGA_READONLY_CAPTURE);
  const archived=e===false&&window.__VILDA_HOME_GABINET_PREVIEW__===true&&birthAssessmentSnapshot
    ?savedSgaPresentation({...state,hasComputed:true,assessment:birthAssessmentSnapshot}):null;
  const view=archived||buildSgaPresentation(state);
  if(view.error){I(view.error,"error"),r.style.display="none",_(r);return}
  Oe(r,view.html,"sga-birth:resultsEl"),r.style.display="block",r.dataset.hasComputed="1",I("","");
  e!==!1&&window.VildaBirthAssessment&&(birthAssessmentSnapshot=window.VildaBirthAssessment.create(dt(SGA_READONLY_CAPTURE),view.models,void 0,view.notes));
  e&&Qe("Wykonano obliczenia.");
}function J(e){birthEndUiIntent();birthProducerGeneration+=1;birthAssessmentSnapshot=null;const n=e&&typeof e=="object"?e:{};ce("niklasson"),j.forEach(o=>{o.checked=!1}),G&&(G.value=""),S&&(S.value="0"),m&&(m.value=""),C&&(C.value=""),R&&(R.value=""),r.style.display="none",_(r),r.dataset.hasComputed="0",I("",""),ue(),Bs0(),birthObserveInputs(),n.clearRecord&&(birthMarkExplicitReset(),Bs1()),n.hideCard&&ee()}function ne(){
  // The existing validator checks every semantic input and requested source.
  // A replay of unchanged values is not a new calculation or a clinical edit.
  if(birthAssessmentSnapshot&&dt(SGA_READONLY_CAPTURE).assessment)return;
  if(birthResetIntent&&birthResetInputs===birthPrefillInputs())return;
  const previousIntent=birthResetIntent;
  birthEndUiIntent();
  // The shell still replays controls in its parked DocPro document.
  // Only the visible editor can attribute a cleared field to the clinician.
  const pane=window.frameElement;
  if(pane?.hidden&&pane.classList.contains("app-pane"))birthObserveInputs();
  else birthRememberClearedFields(previousIntent);
  birthProducerGeneration+=1;
  birthAssessmentSnapshot=null;
  if(r.dataset.hasComputed==="1"){fe(!1);if(r.style.display==="none")r.dataset.hasComputed="0";}
}const SGA_READONLY_CAPTURE=Object.freeze({});function dt(mode){
  const selected=mode===SGA_READONLY_CAPTURE?Xe():null;
  const e=selected?(selected.length?selected:je("niklasson")):he("niklasson");
  const state={sourceChoice:e.length>1?"compare":e[0],sourceKeys:e,sex:Be(),weeks:G?String(G.value||""):"",days:S?String(S.value||""):"",weight:m?String(m.value||""):"",length:C?String(C.value||""):"",head:R?String(R.value||""):"",hasComputed:r.dataset.hasComputed==="1"};
  const saved=birthAssessmentSnapshot&&window.VildaBirthAssessment?window.VildaBirthAssessment.read({...state,assessment:birthAssessmentSnapshot}):null;
  if(saved)state.assessment=saved;
  return state;
}function ut(){try{const e=typeof window<"u"&&window.VildaPersistence&&typeof window.VildaPersistence.readSharedPersist=="function"?window.VildaPersistence:null;return e?e.readSharedPersist({ensurePersist:!1}):null}catch{return null}}function ct(){const e=ut();if(!e)return null;try{const n=e.byId&&typeof e.byId=="object"?e.byId:{},o=e.radio&&typeof e.radio=="object"?e.radio:{},l={sourceChoice:o.sgaBirthSource||"niklasson",sourceKeys:je(o.sgaBirthSource||"niklasson"),sex:o.sgaBirthSex||"",weeks:n.sgaBirthWeeks||"",days:n.sgaBirthDays||"",weight:n.sgaBirthWeight||"",length:n.sgaBirthLength||"",head:n.sgaBirthHead||""};return[l.sex,l.weeks,l.days,l.weight,l.length,l.head].some(p=>String(p||"")!=="")?(l.hasComputed=!!(l.sex&&l.weeks&&(l.weight||l.length||l.head)),l):null}catch{return null}}function ht(e,mode){const n=e&&typeof e=="object"?e:ct();return!n||typeof n!="object"?!1:(mode!==SGA_UI_RESTORE?birthEndUiIntent():(birthResetIntent=null,birthResetInputs=null,birthResetSaveScope=null),birthProducerGeneration+=1,ce(n.sourceKeys||n.sourceChoice||"niklasson"),j.forEach(o=>{o.checked=!!(n.sex&&String(o.value)===String(n.sex))}),G&&n.weeks!=null&&(G.value=String(n.weeks||"")),S&&n.days!=null&&(S.value=n.days===""?"":String(n.days||"0")),m&&n.weight!=null&&(m.value=String(n.weight||"")),C&&n.length!=null&&(C.value=String(n.length||"")),R&&n.head!=null&&(R.value=String(n.head||"")),birthAssessmentSnapshot=window.VildaBirthAssessment?window.VildaBirthAssessment.read(n):null,n.hasComputed?fe(!1):(r.style.display="none",_(r),r.dataset.hasComputed="0",I("","")),birthObserveInputs(),!0)}function gt(){J({hideCard:!0})}function mt(e){const n=e&&e.detail&&typeof e.detail=="object"?e.detail:{},o=String(n.scope||"all").toLowerCase();(o==="all"||o==="*"||o==="sga")&&J({hideCard:!0})}try{typeof window<"u"&&(window.vildaSgaBirthPersistApi={captureState:dt,captureStateReadOnly:function(){return dt(SGA_READONLY_CAPTURE)},restoreState:ht,restoreSessionState:birthRestoreSessionState,resetState:J,captureUiState:birthCaptureUiState,captureUiRestoreScope:birthCaptureUiRestoreScope,restoreUiState:birthRestoreUiState},!window.__vildaSgaBirthUserStateClearedBound&&typeof window.addEventListener=="function"&&(window.__vildaSgaBirthUserStateClearedBound=!0,window.addEventListener("vilda:user-state-cleared",gt),window.addEventListener("vilda:module-state-cleared",mt)))}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",e,{line:1551})}if(a.addEventListener("click",function(){i.style.display!=="none"&&i.style.display!==""?ee():et();try{typeof adjustTestButtonWidths=="function"&&requestAnimationFrame(()=>adjustTestButtonWidths())}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",n,{line:1564})}}),s&&s.addEventListener("click",function(e){fe(e);if(r.style.display==="none")r.dataset.hasComputed="0"}),d&&d.addEventListener("click",function(){J({clearRecord:!0})}),[G,S,m,C,R].forEach(e=>{e&&(e.addEventListener("input",ne),e.addEventListener("change",ne))}),j.forEach(e=>{e.addEventListener("change",ne)}),H.forEach(e=>{e.addEventListener("change",function(){he(this&&this.value?this.value:"niklasson"),ne()})}),M)try{new MutationObserver(()=>{X()}).observe(M,{attributes:!0,attributeFilter:["style","class"]})}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("sga_birth_module.js",e,{line:1598})}const _e=document.getElementById("toggleBisphos");_e&&_e.addEventListener("click",function(){ee()},!0),t&&t.style.display===""&&(t.style.display="none"),ee(),J(),X()}function Ye(){if(!(typeof document>"u")){if(typeof window<"u"&&typeof window.vildaOnReady=="function"){window.vildaOnReady("sga-birth-module:setup",le);return}document.readyState==="loading"?document.addEventListener("DOMContentLoaded",le,{once:!0}):le()}}Ye()})();
