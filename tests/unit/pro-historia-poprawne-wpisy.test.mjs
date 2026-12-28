import {afterEach, describe, expect, it} from 'vitest';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

afterEach(sprzatnij);
async function policy() {
  const d = await urzadzenie({krypto:false});
  return d.win.VildaGrowthHistory;
}
const old = {ageYears:10,ageMonths:120,height:141,weight:33};
// The previous application saved Fp() from the input controls before
// removing therapy mirrors from advanced.data.measurements.
const fingerprint = 'F~13~6~158~75~~165~180~~~~OLAF~{"version":1,"current":null,"last":null}~120/141.00/33.00/~{"etap":null,"etapRodzaj":"Th","wiekEtapuMies":null,"dataEtapuISO":null,"etapZrodlo":null,"etapNieaktualny":false,"etapPominiety":null,"etapOcena":{"kind":"Th","stage":null,"observation":null,"ageMonths":null,"observedAtISO":null,"source":null,"current":false,"usableForGrowth":false,"status":"absent","reason":"absent"},"assessmentContext":{"status":"absent","assessment":null,"legacy":null,"mode":null,"patientId":null,"visit":null,"visitContext":{"sex":"F","measuredAtISO":"2026-12-17","ageMonths":162}},"wiekStartuLat":null,"wiekMenarcheLat":null,"wzrostPrzyMenarcheCm":null,"wiekKostnyPrzyMenarcheLat":null,"gnrhaStatus":"","gnrhaStartLat":null,"gnrhaStopLat":null,"kowd":"","jadra":"","sprzecznosci":[]}';
function automatic() {
  // Layout produced by the pre-UID client b401713f on a fictional card.
  const last = {ageMonths:162,height:158,weight:75};
  const context = {name:'Fikcyjna Karta',sex:'F',currentHeight:158,currentWeight:75,currentAgeMonths:162,
    tempo:{wersja:'1',rodzaj:'ostatni-odcinek',gapM:42,cmPerYear:4.857142857142857,
      para:{od:{ageMonths:120,height:141},do:{ageMonths:162,height:158}}}};
  return {user:{age:13,ageMonths:6,sex:'F',height:158,weight:75,measuredAtISO:'2026-12-17'},
    advanced:{data:{...context,measurements:[{...old,domIndex:0}],calculationFingerprint:fingerprint}},
    growthBasic:{data:{...context,measurements:[{...old}]}},intake:{history:[{...old},last]}};
}

describe('Poprawne wcześniejsze wpisy nie wymagają potwierdzania', () => {
  it('zachowuje prawidłowy zapis automatyczny, także bez dnia i UID',async () => {
    const api = await policy(),source = automatic(),before = JSON.stringify(source);
    expect(api.review(source)).toEqual([]);
    expect(api.clinical(source)).not.toHaveProperty('growthHistoryReviewRequired');
    expect(api.clinical(source).advanced).toEqual(source.advanced);
    expect(api.clinical(source)).not.toHaveProperty('growthBasic');
    expect(JSON.stringify(source)).toBe(before);
  });
  it('dwa prawidłowe pomiary PRO, także bez dat, pozostają niezależne',async () => {
    const api = await policy();
    const source = automatic();
    source.advanced.data.measurements.push({...old});
    delete source.growthBasic;
    expect(api.clinical(source)).toBe(source);
    expect(api.review(source)).toEqual([]);
    source.growthBasic = {data:{measurements:[{},null,{height:null,weight:null}]}};
    expect(api.review(source)).toEqual([]);
    expect(api.clinical(source).advanced.data.measurements).toHaveLength(2);
  });
  it('brak dnia badania w dawnym formacie nie wymaga potwierdzania całej serii przy jednej rozbieżności',async () => {
    const api=await policy(),source=automatic();
    delete source.user.measuredAtISO;
    const earlier={ageYears:9,ageMonths:108,height:135,weight:30};
    source.advanced.data.measurements.push({...earlier,domIndex:1});
    source.advanced.data.calculationFingerprint=fingerprint.replace('33.00/~','33.00/|108/135.00/30.00/~')
      .replace('"measuredAtISO":"2026-12-17"','"measuredAtISO":null');
    source.growthBasic.data.measurements.unshift({...earlier});
    source.intake.history.unshift(earlier);
    expect(api.review(source)).toEqual([]);
    source.growthBasic.data.measurements[0].weight=31;
    expect(api.review(source)).toMatchObject([{source:{ageMonths:108,weight:31},candidates:[{index:1,same:false}]}]);
    expect(api.clinical(source).advanced.data.measurements).toEqual([{...old,domIndex:0},{...earlier,domIndex:1}]);
    source.growthBasic.data.measurements[0]={...old};
    expect(api.review(source)).toHaveLength(2);
  });
  it('zgodny stary pomiar bez masy z podanym dniem jest widoczny raz',async () => {
    const api = await policy(),source = automatic();
    const sample = {ageMonths:120,height:141,dateISO:'2023-06-17'};
    source.advanced.data.measurements = [{...sample,weight:null}];
    source.growthBasic.data.measurements = [sample];
    expect(api.review(source)).toEqual([]);
    source.advanced.data.measurements.push({...sample});
    expect(api.review(source)).toHaveLength(1);
  });
  it('w mieszanej historii pyta wyłącznie o jeden niepewny wpis i nie zmienia pozostałych pomiarów',async () => {
    const api = await policy(), source = automatic();
    const correct = Array.from({length:40}, (_,i) => ({
      uid:'m-confirmed-'+i,ageMonths:62+i,height:117+i/2,weight:22+i/4
    }));
    source.advanced.data.measurements = [...correct,{...old,uid:'m-pro'}];
    source.growthBasic.data.measurements = [{...old,uid:'m-dawny'},...correct.map(row => ({...row})).reverse()];
    const pending = api.review(source);
    expect(pending).toHaveLength(1);
    expect(pending[0].source.ageMonths).toBe(120);
    expect(pending[0].candidates.map(item => item.index)).toEqual([correct.length]);
    const saved = api.resolve(source,[{action:'one',target:correct.length}]);
    expect(saved.advanced.data.measurements.slice(0,-1)).toEqual(correct);
    expect(saved.advanced.data.measurements).toHaveLength(41);
    expect(api.review(saved)).toEqual([]);
  });
  it('sprzecznych identyfikatorów i powtarzających się liczb bez pochodzenia nie uznaje za dowód',async () => {
    const api = await policy(),source = automatic();
    delete source.user.height;
    expect(api.review(source)).toEqual([]);
    source.advanced.data.measurements.push({...old,domIndex:1});
    expect(api.review(source)).toMatchObject([{candidates:[{index:0,same:true},{index:1,same:true}]}]);
    const sample = {ageMonths:120,height:141,dateISO:'2023-06-17'};
    source.advanced.data.measurements = [{...sample,uid:'first'}];
    source.growthBasic.data.measurements = [{...sample,uid:'second'}];
    expect(api.review(source)).toHaveLength(1);
  });
  it('kolejność w tabeli PRO może być odwrotna do porządku wieku w tabeli podstawowej',async () => {
    const api=await policy(),source=automatic();
    const earlier={ageYears:9,ageMonths:108,height:135,weight:30};
    source.advanced.data.measurements.push({...earlier,domIndex:1});
    // Punkt GH, którego kopię dawna wersja zostawiła tylko w tabeli podstawowej: potwierdza go wyłącznie cała seria.
    const mirror={ageMonths:111,height:136,weight:29};
    source.ghTherapyPoints=[{id:'fikcja-gh-3',ageYears:9,ageMonths:3,height:136,weight:29,boneAge:null}];
    source.advanced.data.calculationFingerprint=fingerprint.replace('33.00/~','33.00/|108/135.00/30.00/|111/136.00/29.00/~');
    source.growthBasic.data.measurements.unshift(earlier,mirror);
    source.intake.history.unshift(earlier,mirror);
    const original=JSON.stringify(source);
    expect(api.review(source)).toEqual([]);
    expect(JSON.stringify(source)).toBe(original);
    source.advanced.data.measurements.reverse();
    expect(api.review(source)).toEqual([]);
    source.advanced.data.measurements[0].domIndex=0;
    expect(api.review(source)).toMatchObject([{source:mirror,candidates:[]}]);
  });

  it('wymaga odcisku kompletnych obserwacji i spójnego pomiaru bieżącego',async () => {
    const api=await policy();
    const onlyTreatment=source=>{
      source.advanced.data.measurements=[];
      source.ghTherapyPoints=[{id:'fikcja-gh-4',ageYears:10,ageMonths:0,height:141,weight:33,boneAge:null}];
      return source;
    };
    for(const value of [true,'stary',fingerprint.replace('141.00','140.00'),fingerprint.replace('~158~','~159~'),
      fingerprint.replace('33.00/~','33.00/|108/135.00/30.00/~')]){
      const source=automatic();
      source.advanced.data.calculationFingerprint=value;
      // Zgodną parę w obu tabelach łączy P-ZGODNA-KOPIA. Punkt, który w PRO jest tylko w leczeniu GH, wymaga odcisku.
      expect(api.review(source)).toEqual([]);
      onlyTreatment(source);
      expect(api.review(source)).toHaveLength(1);
    }
    const source=onlyTreatment(automatic());
    expect(api.review(source)).toEqual([]);
    source.intake.history[0].height=140;
    expect(api.review(source)).toHaveLength(1);
  });

  it('rozpoznaje potwierdzony punkt GH, usunięty przez dawny kolektor tylko z PRO',async () => {
    const api=await policy(),source=automatic();
    // GH stores whole years and remaining months. Both other tables store
    // total months. Basic did not copy the monitor ID.
    source.ghTherapyPoints=[{id:'fikcja-gh-1',ageYears:9,ageMonths:3,height:136,weight:29,boneAge:8.5}];
    source.advanced.data.calculationFingerprint=fingerprint.replace('33.00/~','33.00/|111/136.00/29.00/8.50~');
    const mirror={ageMonths:111,ageYears:9.25,height:136,weight:29};
    source.growthBasic.data.measurements.unshift(mirror);
    source.intake.history.unshift(mirror);
    const view=api.clinical(source);
    expect(api.review(source)).toEqual([]);
    expect(view.advanced.data.measurements).toHaveLength(1);
    expect(view.ghTherapyPoints).toEqual(source.ghTherapyPoints);
    expect(view).not.toHaveProperty('growthHistoryReviewRequired');
    const previous={...old,uid:'m-archive-fikcja',dateISO:'2023-06-17'};
    source.advanced.data.measurements=[{...previous}];
    source.growthBasic.data.measurements[1]={...previous};
    expect(api.review(source)).toEqual([]);
    source.growthBasic.data.measurements[1].uid='inny-pomiar';
    expect(api.review(source)).not.toHaveLength(0);
    source.growthBasic.data.measurements[1].uid=previous.uid;
    source.ghTherapyPoints[0].weight=31;
    expect(api.review(source)).not.toHaveLength(0);
    source.ghTherapyPoints[0].weight=29;
    // Kopia także w PRO: obie tabele mówią to samo, a punkt GH nie tworzy drugiego pomiaru w obliczeniach.
    source.advanced.data.measurements.push({...mirror,domIndex:1});
    expect(api.review(source)).toEqual([]);
    expect(api.tempoMeasurements(api.clinical(source)).filter(p=>p.ageMonths===111)).toMatchObject([{height:136,weight:29,boneAgeYears:8.5}]);
    source.advanced.data.measurements.push({...mirror,domIndex:2});
    expect(api.review(source)).toHaveLength(1);
  });

  it('sam monitor GH wystarcza do odtworzenia serii z odcisku, ale nie może przejąć odrębnego wpisu',async () => {
    const api=await policy(),source=automatic();
    source.advanced.data.measurements=[];
    source.ghTherapyPoints=[{id:'fikcja-gh-2',ageYears:10,ageMonths:0,height:141,weight:33,boneAge:null}];
    expect(api.review(source)).toEqual([]);
    source.growthBasic.data.measurements[0].uid='niezależny';
    expect(api.review(source)).toHaveLength(1);
    delete source.growthBasic.data.measurements[0].uid;
    source.growthBasic.data.measurements[0].dateISO='2023-06-17';
    expect(api.review(source)).toHaveLength(1);
  });

  it('nie ukrywa innego wieku kostnego w kopii. Jawny import zachowuje szczegóły obu obserwacji',async () => {
    const api=await policy(),source=automatic();
    const common={...old,uid:'obserwacja',dateISO:'2023-06-17'};
    source.advanced.data.measurements=[{...common,boneAgeYears:9.5}];
    source.growthBasic.data.measurements=[{...common,boneAgeYears:10.25}];
    const [item]=api.review(source);
    expect(item).toMatchObject({source:{boneAgeYears:10.25},candidates:[{index:0,point:{boneAgeYears:9.5},same:false}]});
    expect(()=>api.resolve(source,[{action:'one',target:0}])).toThrow();
    const saved=api.resolve(source,[{action:'both',target:null}]);
    expect(saved.advanced.data.measurements.map(row=>row.boneAgeYears)).toEqual([9.5,10.25]);
    delete source.advanced.data.measurements[0].boneAgeYears;
    expect(api.review(source)).toHaveLength(1);
    source.advanced.data.measurements[0].boneAgeYears=10.25;
    expect(api.review(source)).toEqual([]);
    delete source.growthBasic.data.measurements[0].boneAgeYears;
    expect(api.review(source)).toEqual([]);
  });

  it('izolacja formularza nie zagląda do podstawowego kalkulatora ani jego stanu pomocniczego',async () => {
    const api = await policy();
    const fail = () => { throw new Error('Niedozwolony odczyt Free'); };
    const fields = {get basicGrowthName(){return fail()},advName:'Fikcyjna'};
    const input = {user:{height:null},get growthBasic(){return fail()},
      _vildaPersist:{byId:fields,globals:{get basicGrowthData(){return fail()},loadedComparisonData:{get growthBasic(){return fail()}}}}};
    expect(api.clean(input)).toBe(false);
    const output = api.project(input);
    expect(output).toEqual({user:{height:null},_vildaPersist:{byId:{advName:'Fikcyjna'},globals:{loadedComparisonData:{}}}});
    expect(api.clean(output)).toBe(true);
  });
});
