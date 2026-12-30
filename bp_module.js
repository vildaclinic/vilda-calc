(function(){function Y(t,n,e){if(!t)return!1;const i=n==null?"":String(n);try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.setTrustedHtml=="function"?window.VildaHtml.setTrustedHtml(t,i,{context:e||"bp-module"}):(t.textContent=i,!0)}catch(a){return typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("bp_module.js",a,{helper:"bpSetTrustedHtml",context:e||""}),!1}}const w=1.281552,Z=1.644854,W=2.326348;function J(t){const n=.31938153,e=-.356563782,i=1.781477937,a=-1.821255978,o=1.330274429,l=1/(1+.2316419*Math.abs(t)),c=((((o*l+a)*l+i)*l+e)*l+n)*l,u=1-Math.exp(-.5*t*t)/Math.sqrt(2*Math.PI)*c;return t>=0?u:1-u}const ne={SBP:{alpha:102.19768,beta1:1.82416,beta2:.12776,beta3:.00249,beta4:-.00135,gamma1:2.73157,gamma2:-.19618,gamma3:-.04659,gamma4:.00947,sigma:10.7128},DBP:{alpha:61.01217,beta1:.68314,beta2:-.09835,beta3:.01711,beta4:45e-5,gamma1:1.46993,gamma2:-.07849,gamma3:-.03144,gamma4:.00967,sigma:11.6032}},oe={SBP:{alpha:102.01027,beta1:1.94397,beta2:.00598,beta3:-.00789,beta4:-59e-5,gamma1:2.03526,gamma2:.02534,gamma3:-.01884,gamma4:.00121,sigma:10.4855},DBP:{alpha:60.5051,beta1:1.01301,beta2:.01157,beta3:.00424,beta4:-.00137,gamma1:1.16641,gamma2:.12795,gamma3:-.03869,gamma4:-79e-5,sigma:10.9573}},ie=[1,5,10,25,50,75,90,95,99],ae={7:{SBP:{1:83,5:88,10:91,25:96,50:101,75:107,90:113,95:117,99:124},DBP:{1:43,5:47,10:50,25:54,50:59,75:64,90:68,95:71,99:77}},8:{SBP:{1:84,5:89,10:92,25:97,50:102,75:108,90:114,95:118,99:125},DBP:{1:44,5:48,10:50,25:55,50:59,75:64,90:69,95:72,99:78}},9:{SBP:{1:85,5:90,10:93,25:98,50:103,75:110,90:116,95:119,99:126},DBP:{1:44,5:49,10:51,25:55,50:60,75:65,90:70,95:73,99:78}},10:{SBP:{1:85,5:91,10:94,25:99,50:105,75:111,90:117,95:121,99:128},DBP:{1:44,5:49,10:51,25:56,50:61,75:66,90:70,95:73,99:79}},11:{SBP:{1:86,5:92,10:95,25:100,50:106,75:112,90:118,95:122,99:129},DBP:{1:45,5:49,10:52,25:56,50:61,75:66,90:71,95:74,99:79}},12:{SBP:{1:87,5:93,10:96,25:101,50:107,75:114,90:120,95:124,99:132},DBP:{1:45,5:50,10:52,25:56,50:61,75:66,90:71,95:74,99:80}},13:{SBP:{1:89,5:95,10:98,25:104,50:110,75:117,90:123,95:127,99:135},DBP:{1:46,5:50,10:53,25:57,50:62,75:67,90:72,95:75,99:81}},14:{SBP:{1:92,5:98,10:101,25:107,50:113,75:120,90:127,95:131,99:139},DBP:{1:46,5:51,10:53,25:58,50:63,75:68,90:73,95:76,99:82}},15:{SBP:{1:94,5:100,10:104,25:110,50:117,75:124,90:131,95:135,99:144},DBP:{1:47,5:52,10:55,25:59,50:64,75:69,90:74,95:77,99:83}},16:{SBP:{1:95,5:102,10:105,25:111,50:118,75:126,90:133,95:138,99:147},DBP:{1:48,5:53,10:55,25:60,50:65,75:71,90:76,95:79,99:85}},17:{SBP:{1:96,5:103,10:106,25:112,50:120,75:127,90:135,95:139,99:148},DBP:{1:49,5:53,10:56,25:60,50:66,75:71,90:76,95:79,99:85}},18:{SBP:{1:97,5:103,10:107,25:113,50:121,75:128,90:136,95:140,99:150},DBP:{1:49,5:54,10:56,25:61,50:66,75:72,90:77,95:80,99:86}}},se={7:{SBP:{1:82,5:87,10:90,25:95,50:101,75:107,90:113,95:117,99:125},DBP:{1:43,5:48,10:50,25:55,50:60,75:65,90:69,95:72,99:78}},8:{SBP:{1:83,5:88,10:91,25:96,50:102,75:109,90:115,95:119,99:126},DBP:{1:44,5:48,10:51,25:55,50:60,75:65,90:70,95:73,99:78}},9:{SBP:{1:84,5:90,10:93,25:98,50:104,75:110,90:116,95:120,99:128},DBP:{1:44,5:49,10:51,25:56,50:61,75:66,90:71,95:73,99:79}},10:{SBP:{1:86,5:91,10:94,25:99,50:105,75:112,90:118,95:122,99:130},DBP:{1:45,5:50,10:52,25:56,50:61,75:66,90:71,95:74,99:79}},11:{SBP:{1:87,5:93,10:96,25:101,50:107,75:114,90:120,95:124,99:132},DBP:{1:46,5:50,10:53,25:57,50:62,75:67,90:72,95:75,99:80}},12:{SBP:{1:89,5:94,10:97,25:103,50:109,75:116,90:122,95:127,99:135},DBP:{1:46,5:51,10:54,25:58,50:63,75:68,90:73,95:75,99:81}},13:{SBP:{1:90,5:96,10:99,25:104,50:111,75:118,90:125,95:129,99:137},DBP:{1:47,5:52,10:54,25:59,50:64,75:69,90:73,95:76,99:82}},14:{SBP:{1:91,5:97,10:100,25:106,50:112,75:119,90:126,95:130,99:139},DBP:{1:48,5:53,10:55,25:59,50:64,75:69,90:74,95:77,99:82}},15:{SBP:{1:92,5:97,10:101,25:106,50:113,75:120,90:127,95:131,99:139},DBP:{1:48,5:53,10:56,25:60,50:65,75:70,90:74,95:77,99:83}},16:{SBP:{1:92,5:98,10:101,25:106,50:113,75:120,90:127,95:131,99:139},DBP:{1:49,5:53,10:56,25:60,50:65,75:70,90:74,95:77,99:83}},17:{SBP:{1:92,5:97,10:101,25:106,50:113,75:120,90:127,95:131,99:139},DBP:{1:49,5:54,10:56,25:60,50:65,75:70,90:75,95:77,99:83}},18:{SBP:{1:92,5:97,10:100,25:106,50:112,75:119,90:126,95:130,99:139},DBP:{1:50,5:54,10:57,25:61,50:65,75:70,90:75,95:78,99:83}}};function le(t,n){const e=Object.keys(t).map(b=>parseFloat(b)).sort((b,g)=>b-g),i=e[0],a=e[e.length-1];let o=Math.floor(n),s=Math.ceil(n);n<=i&&(o=s=i),n>=a&&(o=s=a),(!t[String(o)]||!t[String(s)])&&(o=s=e[0]);const l=t[String(o)],c=t[String(s)];if(o===s)return JSON.parse(JSON.stringify(l));const r=(n-o)/(s-o),u={SBP:{},DBP:{}};return ie.forEach(b=>{const g=String(b),S=l.SBP[g],F=c.SBP[g];u.SBP[g]=S+(F-S)*r;const E=l.DBP[g],O=c.DBP[g];u.DBP[g]=E+(O-E)*r}),u}function K(t,n,e){if(t<=e[0])return n[0];if(t>=e[e.length-1])return n[e.length-1];for(let i=1;i<e.length;i++)if(t<=e[i]){const a=e[i-1],o=e[i],s=n[i-1],l=n[i],c=(t-a)/(o-a);return s+c*(l-s)}return n[0]}const ue={normal:"Prawid\u0142owe ci\u015Bnienie \u2013 skurczowe i rozkurczowe BP poni\u017Cej 90. centyla dla wieku, p\u0142ci i wzrostu.",high:"Wysokie prawid\u0142owe (pre\u2011nadci\u015Bnienie) \u2013 warto\u015Bci od 90. do poni\u017Cej 95. centyla lub \u2265\xA0120/80\xA0mm\xA0Hg u nastolatk\xF3w.",stage1:"Nadci\u015Bnienie I\xA0stopnia \u2013 warto\u015Bci skurczowego lub rozkurczowego BP w zakresie 95.\u201399. centyla plus 5\xA0mm\xA0Hg.",stage2:"Nadci\u015Bnienie II\xA0stopnia \u2013 warto\u015Bci przekraczaj\u0105ce 99. centyl plus wi\u0119cej ni\u017C 5\xA0mm\xA0Hg."},be='<p class="source-note">\u0179r\xF3d\u0142o: Wytyczne Europejskiego Towarzystwa Nadci\u015Bnienia T\u0119tniczego (ESH)</p>';function me(t,a){const n=t.population==="hospital"?"Bonafide et al. 2013":"Fleming et al. 2011";let i="\u0179r\xF3d\u0142o: "+n;a&&a.temperatureApplied&&t.temperature!==void 0&&t.temperature!==null&&(i+="; wynik skorygowano o temperatur\u0119 (Daymont et al. 2015; Davies i Maconochie 2009)");a&&a.temperatureIgnoredForHospital&&(i+=". Korekt temperatury nie stosuje si\u0119 do norm szpitalnych \u2014 dane Bonafide et al. pochodz\u0105 od dzieci hospitalizowanych, w tym gor\u0105czkuj\u0105cych.");let s='<p class="source-note">'+i+"</p>";return a&&a.temperatureApplied===!1&&!a.temperatureIgnoredForHospital&&t.temperature!==void 0&&t.temperature!==null&&(s+='<p class="source-note">Korekta temperaturowa (Daymont et al. 2015; Davies i Maconochie 2009) jest stosowana od 36 \xB0C \u2014 podanej temperatury nie uwzgl\u0119dniono w wyniku.</p>'),s}function bpHrTone(el,sev){sev==="warning"?(el.classList.add("rr-warning"),applyPulse(el,"warning")):sev==="danger"&&(el.classList.add("rr-danger"),applyPulse(el,"danger"))}function U(t,n,e){const i=t-10,a=n,o=i*i,s=o*i,l=s*i,c=a*a,r=c*a,u=r*a;return e.alpha+e.beta1*i+e.beta2*o+e.beta3*s+e.beta4*l+e.gamma1*a+e.gamma2*c+e.gamma3*r+e.gamma4*u}function q(t,n,e){return!t||!e||!isFinite(t)||!isFinite(n)||!isFinite(e)?NaN:(t-n)/e}
/* P-RR-CDC (decyzja wlasciciela 2026-12-30): Zht do wielomianu NHBPEP (Fourth Report, Appendix B, krok 1) pochodzi z siatek
   CDC 2000, dla ktorych model powstal: ponizej 24 mies. dlugosc ciala (CDC_2000_LENGTH), od 24 mies. wzrost. Nie zalezy od siatki oceny wzrastania ani od populacji pacjenta.
   Jedyne miejsce tablic i wzoru; inne moduly biora wynik z window.bpModuleApi.heightSdsCdc2000.
   Zrodlo liczb, bez zaokraglen: https://www.cdc.gov/growthcharts/data/zscore/statage.csv.
   Wezly wieku (mies.): 24, 24.5, 25.5, ..., 216.5. M: chlopcy (Sex 1), F: dziewczeta (Sex 2). */
const CDC_2000_STATURE = {
  M: {
    L: [
    .941523967,1.00720807,.837251351,.681492975,.538779654,.407697153,.286762453,.174489485,.069444521,-.029720564,
    -.124251789,-.215288396,-.30385434,-.390918369,-.254801167,-.125654535,-.00316735,.11291221,.222754969,
    .326530126,.42436156,.516353108,.602595306,.683170764,.758158406,.827636736,.891686306,.95039153,1.003830006,
    1.05213569,1.0953669,1.133652119,1.167104213,1.195845353,1.220004233,1.239715856,1.255121285,1.266367398,
    1.273606657,1.276996893,1.276701119,1.272887366,1.265728536,1.255402281,1.242090871,1.225981067,1.207263978,
    1.186140222,1.162796198,1.137442868,1.110286487,1.081536236,1.05140374,1.020102497,.987847213,.954853043,
    .921334742,.887505723,.85357703,.819756239,.786246296,.753244292,.720940222,.689515708,.659142731,.629997853,
    .602203984,.575908038,.55123134,.528279901,.507143576,.487895344,.470590753,.455267507,.441945241,.430625458,
    .421291648,.413909588,.408427813,.404778262,.402877077,.402625561,.40391127,.406609232,.410583274,.415687443,
    .421767514,.428662551,.436206531,.44423,.45256176,.461030578,.469466904,.477704608,.48558272,.492947182,
    .499652617,.505564115,.510559047,.514528903,.517381177,.519041285,.519454524,.518588072,.516433004,.513006312,
    .508352901,.502547502,.495696454,.487939275,.479449924,.470437652,.461147305,.451858946,.442886661,.434576385,
    .427302633,.421464027,.417477538,.415771438,.416777012,.420919142,.428606007,.440218167,.456097443,.476536014,
    .501766234,.531951655,.567179725,.607456565,.652704121,.702759868,.757379106,.816239713,.878947416,.945053486,
    1.014046108,1.085383319,1.158487278,1.232768816,1.307628899,1.382473225,1.456720479,1.529810247,1.601219573,
    1.670433444,1.736995571,1.800483802,1.860518777,1.916765525,1.968934444,2.016781776,2.060109658,2.098765817,
    2.132642948,2.16167779,2.185849904,2.205180153,2.219728869,2.2295937,2.234907144,2.235833767,2.232567138,
    2.2253265,2.214353232,2.199905902,2.182262864,2.161704969,2.138524662,2.113023423,2.085490286,2.0562195,
    2.025496648,1.993598182,1.960789092,1.927320937,1.89343024,1.859337259,1.825245107,1.791339209,1.757787065,
    1.724738292,1.692324905,1.660661815,1.629847495,1.599964788,1.571081817,1.543252982,1.516519998,1.490912963,
    1.466451429,1.44314546,1.420996665,1.399999187
    ],
    M: [
    86.45220101,86.86160934,87.65247282,88.42326434,89.17549228,89.91040853,90.62907762,91.33242379,92.02127167,
    92.69637946,93.35846546,94.00822923,94.64636981,95.27359106,95.91474929,96.54734328,97.17191309,97.78897727,
    98.3990283,99.00254338,99.599977,100.191764,100.7783198,101.3600411,101.9373058,102.5104735,103.0798852,
    103.645864,104.208713,104.7687256,105.3261638,105.8812823,106.4343146,106.9854769,107.534968,108.0829695,
    108.6296457,109.1751441,109.7195954,110.2631136,110.8057967,111.3477265,111.8889694,112.4295761,112.9695827,
    113.5090108,114.0478678,114.5861486,115.1238315,115.6608862,116.1972691,116.732925,117.2677879,117.8017819,
    118.3348215,118.8668123,119.397652,119.9272309,120.455433,120.9821362,121.5072136,122.0305342,122.5519634,
    123.0713645,123.588599,124.1035312,124.6160161,125.1259182,125.6331012,126.1374319,126.6387804,127.1370217,
    127.6320362,128.1237104,128.6119383,129.096622,129.5776723,130.0550101,130.5285669,130.9982857,131.4641218,
    131.9260439,132.3840348,132.838092,133.2882291,133.7344759,134.1768801,134.6155076,135.0504433,135.4817925,
    135.9096813,136.3342577,136.7556923,137.1741794,137.5899378,138.0032114,138.4142703,138.8234114,139.2309592,
    139.6372663,140.042714,140.4477127,140.8527022,141.2581515,141.6645592,142.072452,142.4823852,142.8949403,
    143.3107241,143.7303663,144.1545167,144.5838414,145.0190192,145.4607359,145.9096784,146.3665278,146.8319513,
    147.3065929,147.7910635,148.2859294,148.7917006,149.3088178,149.8376391,150.3784267,150.9313331,151.4963887,
    152.0734897,152.6623878,153.2626819,153.8738124,154.495058,155.1255365,155.7642086,156.4098858,157.0612415,
    157.7168289,158.3750929,159.034399,159.6930501,160.3493168,161.0014586,161.6477515,162.2865119,162.9161202,
    163.535045,164.1418486,164.7352199,165.3139755,165.8770715,166.4236087,166.9528354,167.4641466,167.9570814,
    168.4313175,168.8866644,169.3230548,169.7405351,170.139255,170.5194567,170.881464,171.2256717,171.5525345,
    171.8625576,172.1562865,172.4342983,172.6971935,172.9455898,173.180112,173.4013896,173.6100518,173.8067179,
    173.9919998,174.1664951,174.3307855,174.4854344,174.6309856,174.7679617,174.8968634,175.0181691,175.1323345,
    175.2397926,175.340954,175.4362071,175.5259191,175.6104358,175.690083,175.7651671,175.8359757,175.9027788,
    175.9658293,176.0253641,176.081605,176.1347593,176.1850208
    ],
    S: [
    .040321528,.040395626,.040577525,.040723122,.040833194,.040909059,.040952433,.04096533,.040949976,.040908737,
    .040844062,.040758431,.040654312,.04053412,.040572876,.04061691,.040666414,.040721467,.040782045,.040848042,
    .040919281,.040995524,.041076485,.041161838,.041251224,.041344257,.041440534,.041539635,.041641136,.041744602,
    .041849607,.041955723,.042062532,.042169628,.042276619,.042383129,.042488804,.042593311,.042696342,.042797615,
    .042896877,.042993904,.043088503,.043180513,.043269806,.043356287,.043439893,.043520597,.043598407,.043673359,
    .043745523,.043815003,.043881929,.043946461,.044008785,.044069112,.044127675,.044184725,.044240532,.044295379,
    .044349559,.044403374,.04445713,.044511135,.044565693,.044621104,.044677662,.044735646,.044795322,.044856941,
    .04492073,.044986899,.045055632,.045127088,.045201399,.045278671,.045358979,.045442372,.045528869,.045618459,
    .045711105,.045806742,.045905281,.046006604,.046110573,.046217028,.04632579,.046436662,.04654943,.046663871,
    .046779748,.046896817,.047014827,.047133525,.047252654,.047371961,.047491194,.047610108,.047728463,.04784603,
    .047962592,.048077942,.048191889,.048304259,.048414893,.048523648,.048630402,.04873505,.048837504,.048937694,
    .049035564,.049131073,.049224189,.049314887,.049403145,.049488934,.049572216,.049652935,.049731004,.0498063,
    .04987865,.049947823,.050013518,.050075353,.050132858,.050185471,.050232532,.050273285,.050306885,.050332406,
    .05034886,.050355216,.050350423,.050333444,.050303283,.050259018,.050199837,.050125062,.05003418,.049926861,
    .049802977,.04966261,.049506051,.049333801,.049146553,.04894519,.048730749,.048504404,.048267442,.04802123,
    .047767192,.047506783,.047241456,.04697265,.046701759,.046430122,.046159004,.045889585,.045622955,.045360101,
    .045101913,.044849174,.044602566,.044362674,.044129985,.043904897,.043687723,.043478698,.043277987,.043085685,
    .042901835,.042726424,.042559396,.042400652,.042250063,.042107465,.041972676,.041845488,.041725679,.041613015,
    .041507249,.041408129,.041315398,.041228796,.04114806,.041072931,.04100315,.040938463,.040878617,.040823368,
    .040772475,.040725706,.040682834,.04064364
    ]
  },
  F: {
    L: [
    1.07244896,1.051272912,1.041951175,1.012592236,.970541909,.921129988,.868221392,.81454413,.761957977,.711660228,
    .664323379,.620285102,.57955631,.54198094,.511429832,.482799937,.455521041,.429150288,.403351725,.377878239,
    .352555862,.327270297,.301955463,.276583851,.251158446,.225705996,.20027145,.174913356,.149700081,.12470671,
    .100012514,.075698881,.051847635,.02853967,.005853853,-.016133871,-.037351181,-.057729947,-.077206672,
    -.09572283,-.113225128,-.129665689,-.145002179,-.159197885,-.172221748,-.184048358,-.194660215,-.204030559,
    -.212174408,-.219069129,-.224722166,-.229140412,-.232335686,-.234324563,-.235128195,-.234772114,-.233286033,
    -.230703633,-.227062344,-.222403111,-.216770161,-.210210748,-.202774891,-.194515104,-.185486099,-.175744476,
    -.165348396,-.15435722,-.142831123,-.130830669,-.118416354,-.105648092,-.092584657,-.079283065,-.065797888,
    -.0521805,-.03847825,-.024733545,-.010982868,.002744306,.016426655,.030052231,.043619747,.05713988,.070636605,
    .08414848,.097729873,.111452039,.125404005,.13969316,.154445482,.169805275,.185934346,.203010488,.2212252,
    .240780542,.261885086,.284748919,.309577733,.336566048,.365889711,.397699038,.432104409,.46917993,.508943272,
    .551354277,.596307363,.643626542,.693062173,.744289752,.79691098,.85045728,.904395871,.958138449,1.011054559,
    1.062474568,1.111727029,1.158135105,1.201050821,1.239852328,1.274006058,1.303044695,1.326605954,1.344443447,
    1.356437773,1.362602695,1.363085725,1.358162799,1.348227142,1.333772923,1.315374704,1.293664024,1.269304678,
    1.242968236,1.21531127,1.186955477,1.158471522,1.130367088,1.103079209,1.076970655,1.052329922,1.029374161,
    1.008254396,.989062282,.971837799,.95657215,.94324228,.931767062,.922058291,.914012643,.907516917,.902452436,
    .898698641,.896143482,.894659668,.89413892,.894475371,.895569834,.897330209,.899671635,.902516442,.905793969,
    .909440266,.913397733,.91761471,.922045055,.926647697,.931386217,.93622842,.941145943,.94611388,.95111043,
    .956116576,.961115792,.966093766,.971038162,.975938391,.980785418,.985571579,.99029042,.994936555,.999505539,
    1.003993753,1.0083983,1.012716921,1.016947912,1.021090055,1.025142554,1.029104983,1.032977233,1.036759475,
    1.040452117,1.044055774,1.047571238
    ],
    M: [
    84.97555512,85.3973169,86.29026318,87.15714182,87.9960184,88.8055115,89.58476689,90.33341722,91.0515436,
    91.7396352,92.39854429,93.02945392,93.63382278,94.21335709,94.79643239,95.37391918,95.94692677,96.51644912,
    97.08337211,97.6484807,98.21246579,98.77593069,99.33939735,99.9033122,100.4680516,101.033927,101.6011898,
    102.1700358,102.7406094,103.3130077,103.8872839,104.4634511,105.0414853,105.6213287,106.2028921,106.7860583,
    107.3706841,107.9566031,108.5436278,109.1315521,109.7201531,110.3091934,110.8984228,111.4875806,112.0763967,
    112.6645943,113.2518902,113.8380006,114.4226317,115.0054978,115.5863089,116.1647782,116.7406221,117.3135622,
    117.8833259,118.4496481,119.0122722,119.5709513,120.1254495,120.6755427,121.22102,121.7616844,122.2973542,
    122.827864,123.3530652,123.8728276,124.38704,124.8956114,125.398472,125.895574,126.3868929,126.8724284,
    127.3522056,127.8262759,128.2947187,128.757642,129.2151839,129.6675143,130.1148354,130.5573839,130.995432,
    131.4292887,131.8593015,132.2858574,132.7093845,133.1303527,133.5492749,133.9667073,134.3832499,134.7995463,
    135.2162826,135.634186,136.0540223,136.4765925,136.9027281,137.3332846,137.7691339,138.2111552,138.6602228,
    139.1171933,139.5828898,140.0580848,140.5434787,141.0396832,141.5471945,142.0663731,142.59742,143.1403553,
    143.6949981,144.2609497,144.8375809,145.4240246,146.0191748,146.621692,147.2300177,147.8423918,148.4568879,
    149.0714413,149.6838943,150.2920328,150.8936469,151.4865636,152.0686985,152.6380955,153.1929631,153.7317031,
    154.2529332,154.755501,155.2384904,155.7012216,156.1432438,156.564323,156.9644258,157.3436995,157.7024507,
    158.0411233,158.3602756,158.6605588,158.9426964,159.2074654,159.455679,159.688172,159.9057871,160.1093647,
    160.299733,160.4776996,160.6440526,160.7995428,160.9448916,161.0807857,161.2078755,161.3267744,161.4380593,
    161.5422726,161.639917,161.7314645,161.8173534,161.8979913,161.9737558,162.0449969,162.1120386,162.17518,
    162.2346979,162.2908474,162.343864,162.3939652,162.4413513,162.4862071,162.5287029,162.5689958,162.6072309,
    162.6435418,162.6780519,162.7108751,162.7421168,162.7718741,162.8002371,162.8272889,162.8531067,162.8777619,
    162.9013208,162.9238449,162.9453912,162.9660131,162.9857599,163.0046776,163.0228094,163.0401953,163.0568727,
    163.0728768,163.0882404,163.1029943,163.1171673,163.1307866
    ],
    S: [
    .040791394,.040859727,.041142161,.041349399,.041500428,.041610508,.041691761,.04175368,.041803562,.041846882,
    .041887626,.041928568,.041971514,.042017509,.042104522,.042199507,.042300333,.042405225,.042512706,.042621565,
    .042730809,.042839638,.042947412,.043053626,.043157889,.043259907,.043359463,.043456406,.043550638,.043642107,
    .043730791,.043816701,.043899867,.043980337,.044058171,.04413344,.044206218,.044276588,.044344632,.044410436,
    .044474084,.044535662,.044595254,.044652942,.044708809,.044762936,.044815402,.044866288,.044915672,.044963636,
    .045010259,.045055624,.045099817,.045142924,.045185036,.045226249,.045266662,.045306383,.045345524,.045384203,
    .045422551,.045460702,.045498803,.045537012,.045575495,.045614432,.045654016,.04569445,.045735953,.045778759,
    .045823114,.04586928,.045917535,.045968169,.04602149,.046077818,.046137487,.046200842,.04626824,.046340046,
    .046416629,.046498361,.046585611,.046678741,.046778099,.04688401,.046996769,.047116633,.047243801,.047378413,
    .047520521,.047670085,.047826946,.04799081,.048161228,.04833757,.048519011,.048704503,.048892759,.049082239,
    .049271137,.049457371,.049638596,.049812203,.049975355,.050125012,.050257992,.050371024,.050460835,.050524236,
    .050558224,.050560083,.050527494,.050458634,.050352269,.050207825,.050025434,.049805967,.049551023,.049262895,
    .048944504,.048599314,.048231224,.047844442,.047443362,.04703243,.046616026,.046198356,.04578335,.045374597,
    .044975281,.044588148,.044215488,.043859135,.04352048,.043200497,.042899776,.042618565,.042356812,.042114211,
    .041890247,.04168424,.041495379,.041322765,.041165437,.041022401,.040892651,.040775193,.040669052,.040573288,
    .040487005,.040409354,.040339537,.040276811,.040220488,.040169932,.040124562,.040083845,.040047295,.040014473,
    .03998498,.039958458,.039934584,.039913066,.039893644,.039876087,.039860185,.039845754,.039832629,.039820663,
    .039809725,.0397997,.039790485,.039781991,.039774136,.03976685,.03976007,.039753741,.039747815,.039742249,
    .039737004,.039732048,.039727352,.03972289,.03971864,.039714581,.039710697,.039706971,.039703391,.039699945,
    .039696623,.039693415,.039690313,.039687311
    ]
  }
};
/* CDC 2000 length-for-age (dlugosc mierzona na lezaco), bez zaokraglen: https://www.cdc.gov/growthcharts/data/zscore/lenageinf.csv.
   Wezly wieku (mies.): 11.5, 12.5, ..., 24.5. Tylko wiek 12-24 mies.: normy NHBPEP zaczynaja sie od 1 roku. */
const CDC_2000_LENGTH = {
  M: {
    L: [
    -.902800887,-.753908107,-.601263523,-.446805039,-.291974772,-.13784767,.014776155,.165304169,.313301809,
    .458455471,.600544631,.739438953,.875000447,1.00720807
    ],
    M: [
    74.92129717,76.11837536,77.26479911,78.36622309,79.4273405,80.45209492,81.44383603,82.40543643,83.33938063,
    84.24783394,85.13269658,85.9956488,86.8381751,87.66160934
    ],
    S: [
    .038615501,.038703461,.038810557,.038931784,.039063356,.039202382,.039346629,.039494365,.039644238,.039795189,
    .039946388,.040097181,.04024706,.040395626
    ]
  },
  F: {
    L: [
    1.532852892,1.51550947,1.490765028,1.460458255,1.426006009,1.388507095,1.348818127,1.307609654,1.265408149,
    1.222627732,1.179594365,1.136564448,1.093731947,1.051272912
    ],
    M: [
    73.1850104,74.39564379,75.5578544,76.67685871,77.75700986,78.80198406,79.81491852,80.79851532,81.75512092,
    82.6867881,83.59532461,84.48233206,85.34923624,86.1973169
    ],
    S: [
    .03929642,.039369875,.039459832,.039562382,.039674542,.03979401,.039918994,.040048084,.040180162,.04031434,
    .040449904,.040586283,.040723015,.040859727
    ]
  }
};
/* Wiek ulamkowy w miesiacach: od 12 do <24 tablica dlugosci, 24-216 tablica wzrostu; liniowa interpolacja L, M i S.
   Poza zakresem lub przy zlych danych null, nigdy z = 0. */
function heightSdsCdc2000(sex, ageMonths, heightCm) {
  const age = Number(ageMonths), height = Number(heightCm), infant = age < 24;
  const table = sex === "M" || sex === "F" ? (infant ? CDC_2000_LENGTH : CDC_2000_STATURE)[sex] : null;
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
