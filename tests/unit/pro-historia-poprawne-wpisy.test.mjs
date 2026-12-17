import {afterEach, describe, expect, it} from 'vitest';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

afterEach(sprzatnij);
async function policy() {
  const d = await urzadzenie({krypto:false});
  return d.win.VildaGrowthHistory;
}
const old = {ageYears:10,ageMonths:120,height:141,weight:33};
function automatic() {
  // Layout produced by the pre-UID client b401713f on a fictional card.
  const last = {ageMonths:162,height:158,weight:75};
  const context = {name:'Fikcyjna Karta',sex:'F',currentHeight:158,currentWeight:75,currentAgeMonths:162,
    tempo:{wersja:'1',rodzaj:'ostatni-odcinek',gapM:42,cmPerYear:4.857142857142857,
      para:{od:{ageMonths:120,height:141},do:{ageMonths:162,height:158}}}};
  return {user:{age:13,ageMonths:6,sex:'F',height:158,weight:75,measuredAtISO:'2026-12-17'},
    advanced:{data:{...context,measurements:[{...old,domIndex:0}],calculationFingerprint:'F~13~6~158~75~120/141.00/33.00/'}},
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
  it('zgodny stary pomiar bez masy z podanym dniem jest widoczny raz',async () => {
    const api = await policy(),source = automatic();
    const sample = {ageMonths:120,height:141,dateISO:'2023-06-17'};
    source.advanced.data.measurements = [{...sample,weight:null}];
    source.growthBasic.data.measurements = [sample];
    expect(api.review(source)).toEqual([]);
    source.advanced.data.measurements.push({...sample});
    expect(api.review(source)).toHaveLength(1);
  });
  it('sprzecznych identyfikatorów i powtarzających się liczb bez pochodzenia nie uznaje za dowód',async () => {
    const api = await policy(),source = automatic();
    delete source.user.height;
    expect(api.review(source)).toHaveLength(1);
    const sample = {ageMonths:120,height:141,dateISO:'2023-06-17'};
    source.advanced.data.measurements = [{...sample,uid:'first'}];
    source.growthBasic.data.measurements = [{...sample,uid:'second'}];
    expect(api.review(source)).toHaveLength(1);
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
