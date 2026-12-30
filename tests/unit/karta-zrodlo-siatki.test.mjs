import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { stronaZKarta } from '../support/karta-populacja.mjs';

// P-KARTA-ZRODLO: siatka (OLAF / WHO / Palczewska) z wizyty pacjenta Karty, nigdy siatka pacjenta wczytanego na stronie.
// Produkcyjne pliki strony i funkcje Karty (tests/support/karta-populacja.mjs); dane fikcyjne.
const { okno, Karta, AUTH } = stronaZKarta();
const SIATKI = ['OLAF', 'WHO', 'PALCZEWSKA'];
const z = (x) => (typeof x === 'number' && isFinite(x) ? Math.round(x * 100) / 100 : null);
// Jak na stronie: `let bmiSource` pacjenta wczytanego i okno.bmiSource, które Karta podmienia tylko na czas rysowania.
const strona = (s) => vm.runInContext(`bmiSource = "${s}"; window.bmiSource = "${s}";`, okno);
function niezaleznieOdStrony(licz) {
  const wyniki = SIATKI.map((s) => { strona(s); return licz(); });
  strona('OLAF');
  for (const w of wyniki) expect(w).toEqual(wyniki[0]);
  return wyniki[0];
}
const c = (x) => (x ? Math.round(x.percentile) : null);

describe('Kafelki Karty (En, ci)', () => {
  const chlopiec = (zr) => niezaleznieOdStrony(() => [
    c(Karta.En(120, 'M', 7, 'HT', zr, { wiekMies: null }, 'OGOLNA')), c(Karta.En(24, 'M', 7, 'WT', zr, { wiekMies: null }, 'OGOLNA')), z(Karta.ci(120, 'M', 7, zr, 'OGOLNA'))]);
  it('chłopiec 7;0, 120 cm, 24 kg: centyl wzrostu i masy oraz hSDS z siatki wizyty', () => {
    expect(chlopiec('OLAF').slice(0, 2)).toEqual([18, 46]);
    expect(chlopiec('WHO').slice(0, 2)).toEqual([37, 63]);
    expect(new Set(SIATKI.map((s) => chlopiec(s)[2])).size).toBe(3);
  });
  it('wizyta bez zapisanej siatki: OLAF, jak BMI — nie siatka strony', () => {
    expect(chlopiec(null)).toEqual(chlopiec('OLAF'));
  });
  it('zespół Downa: jedna siatka DS, niezależnie od wyboru', () => {
    const ds = SIATKI.map((zr) => niezaleznieOdStrony(() => c(Karta.En(120, 'M', 7, 'HT', zr, null, 'DS'))));
    expect(new Set(ds).size).toBe(1);
    expect(ds[0]).toBeGreaterThan(50);
  });
});

describe('Siatki centylowe Karty (yn)', () => {
  const pomiary = [{ ageMonths: 72, height: 114, weight: 21 }, { ageMonths: 84, height: 120, weight: 24 }];
  const siatka = (miara, wartosc, zr) => {
    const svg = Karta.yn(miara, pomiary, 'M', 84, wartosc, null, null, zr, null, 'OGOLNA'), sc = svg._vildaScale;
    // dymek liczy się później, gdy strona ma już z powrotem swoją siatkę
    return { zrodlo: sc.zrodlo, mediana: z((sc.lmsAt(84) || [])[1]), punkt: sc.tabStatsAt(84, wartosc), linie: [z(sc.valMin), z(sc.valMax)] };
  };
  it.each([['height', 120], ['weight', 24], ['bmi', 16.67]])('%s: linie i punkt pod palcem z siatki wizyty', (miara, wartosc) => {
    const w = Object.fromEntries(SIATKI.map((zr) => [zr, niezaleznieOdStrony(() => siatka(miara, wartosc, zr))]));
    expect(SIATKI.map((s) => w[s].zrodlo)).toEqual(SIATKI);
    expect(w.OLAF.mediana).not.toBe(w.WHO.mediana);
    expect(w.OLAF.punkt.percentile).not.toBeCloseTo(w.WHO.punkt.percentile, 0);
    expect(niezaleznieOdStrony(() => siatka(miara, wartosc, null))).toEqual(w.OLAF);
  });
  it('dymek, wskaźnik Cole’a, porównanie pomiarów i trajektoria nie czytają siatki strony', () => {
    expect(AUTH).not.toMatch(/(zrodlo|source|_s|_csrc)[:=][^,;]*i\.bmiSource/);
  });
});

describe('„Skopiuj podsumowanie”', () => {
  it('wzrost i masa z siatki wizyty', () => {
    const tekst = (zr) => niezaleznieOdStrony(() => okno.VildaPatientSummaryCopy.buildSummaryTextFromPayload({ name: 'Fikcyjna Osoba', user: { sex: 'M', age: 7, ageMonths: 0, height: 120, weight: 24 },
      ...(zr && { zscore: { dataSource: zr } }), advanced: { data: { measurements: [] } } }, { populacja: 'OGOLNA' }));
    expect(tekst('OLAF')).toMatch(/120[^\n]*18 centyl/);
    expect(tekst('OLAF')).toMatch(/24[^\n]*46 centyl/);
    expect(tekst('WHO')).toMatch(/120[^\n]*37 centyl/);
    expect(tekst('WHO')).toMatch(/24[^\n]*63 centyl/);
    expect(tekst(null), 'bez zapisanej siatki — OLAF, jak kafelki').toBe(tekst('OLAF'));
  });
});

describe('Sprawdzanie prognoz wzrostu', () => {
  const rekord = (zr) => ({ user: { sex: 'M', age: 18, ageMonths: 0, height: 172, weight: 62 }, ...(zr && { zscore: { dataSource: zr } }), advanced: { motherHeight: 160, fatherHeight: 176, boneAgeYears: 18, growthExclusion: 'nie',
    data: { measurements: [{ ageMonths: 120, height: 133, weight: 28, boneAgeYears: 9 }, { ageMonths: 144, height: 144, weight: 35, boneAgeYears: 11 }] } }, puberty: {} });
  const licz = (zr, opcje = { populacja: 'OGOLNA' }) => JSON.stringify(okno.VildaGrowthPredictionValidationModel.policzDlaPayloadu(rekord(zr), opcje));
  it('siatka z rekordu; bez zapisu OLAF, a dla pacjenta strony (bez opcji) siatka strony, jak dotąd', () => {
    const w = SIATKI.map((zr) => niezaleznieOdStrony(() => licz(zr)));
    expect(new Set(w).size).toBeGreaterThan(1);
    expect(niezaleznieOdStrony(() => licz(null))).toBe(w[0]);
    expect(SIATKI.map((s) => { strona(s); return licz(null, {}); })).toEqual(w);
    strona('OLAF');
  });
});

describe('Funkcje wspólne: bez jawnej siatki liczą na siatce strony, jak dotąd', () => {
  it('calcPercentileStats, getChildLMS, getLMS', () => {
    const f = (...s) => [c(okno.calcPercentileStats(120, 'M', 7, 'HT', null, 'OGOLNA', ...s)), c(okno.calcPercentileStats(24, 'M', 7, 'WT', null, 'OGOLNA', ...s)), z(okno.getChildLMS('M', 7, 'HT', null, 'OGOLNA', ...s)[1]), z(okno.getLMS('M', 84, 'OGOLNA', ...s)[1])];
    for (const s of ['OLAF', 'WHO']) { const jawna = niezaleznieOdStrony(() => f(s)); strona(s); expect(f()).toEqual(jawna); }
    strona('OLAF');
  });
});
