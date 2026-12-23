import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { fictionalEpicrisis } from '../support/fictional-epicrisis.mjs';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';
import { appSrc, funkcjaZ, oknoZSilnikiem, wytnij } from '../support/silnik-bmi.mjs';

// GROWTH-PRED-REINEHR, „Zero to brak danych” (zgoda właściciela 2026-12-23): 0 cm w polu wzrostu matki lub ojca znaczy „brak danych”,
// dokładnie tak jak puste pole: ten sam wynik i te same komunikaty. Dotąd 0 wchodziło do potencjału genetycznego
// wzrostu (MPH), a przez niego do wspólnej prognozy (chłopiec niżej: MPH 95,5 cm i 159,2 cm zamiast 175,1 cm).
// Każdy odczyt wzrostu rodziców sprawdzamy dwa razy: zero = puste pole, a prawdziwi rodzice = wynik jak przed zmianą.
// Testy wołają kod aplikacji (moduły albo funkcje z nich wycięte). Dane fikcyjne.

const PLIKI = [
  'bayley_pinneau_data.js', 'rwt_data.js', 'reinehr_cdgp_data.js', 'tw2_data.js',
  'advanced_growth_kowd.js', 'vilda_khamis_roche.js', 'vilda_blum_iss.js', 'vilda_tw2_prediction.js',
  'vilda_growth_card_c.js', 'vilda_advanced_growth.js',
];
const CHLOPIEC = {
  age: 14, ageMonths: 0, sex: 'M', height: 150, weight: 40, advBoneAge: 12,
  advTesticularVolume: '4to6', advFamilyDelayedPuberty: 'yes', advGrowthExclusion: 'no',
};
const DZIEWCZYNKA = { age: 11, ageMonths: 0, sex: 'F', height: 138, weight: 32, advBoneAge: 9.5 };
const MATKA = 165;
const OJCIEC = 178;
// [opis, matka, ojciec, matka jak puste pole, ojciec jak puste pole]
const ZERA = [
  ['matka 0', 0, OJCIEC, '', OJCIEC],
  ['ojciec 0', MATKA, 0, MATKA, ''],
  ['oboje 0', 0, 0, '', ''],
  ['matka „0.0”', '0.0', OJCIEC, '', OJCIEC],
  ['ojciec ujemny', MATKA, -5, MATKA, ''],
];

function strona(pola) {
  const elementy = Object.fromEntries(Object.entries(pola).map(([id, v]) => [id, { value: String(v), style: {} }]));
  elementy.advResults = { innerHTML: '', style: {}, querySelector: () => null, querySelectorAll: () => [] };
  return {
    getElementById: (id) => elementy[id] || null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
  };
}
function modulyWzrastania() {
  const okno = {};
  for (const plik of PLIKI) loadBrowserScript(plik, okno);
  return okno;
}
/** Dane wizyty (advancedGrowthData, bez odcisku pól wejściowych), karta i zdania podsumowania z prawdziwego formularza. */
function policz(dziecko, advMotherHeight, advFatherHeight) {
  const okno = modulyWzrastania();
  okno.document = strona({ ...dziecko, advMotherHeight, advFatherHeight });
  okno.VildaAdvancedGrowth.calculateGrowthAdvanced({
    document: okno.document, professionalMode: true, getAgeDecimal: () => dziecko.age,
    vildaAppSetTrustedHtml: (el, html) => { el.innerHTML = html; },
  });
  const dane = JSON.parse(JSON.stringify(okno.advancedGrowthData));
  delete dane.calculationFingerprint;
  return {
    dane, karta: okno.document.getElementById('advResults').innerHTML,
    linie: okno.VildaAdvancedGrowth.advGrowthBuildConsensusSummaryLines(okno.advancedGrowthData.finalHeightPrediction),
  };
}

describe('Obliczenia wzrostowe: rodzic 0 cm = puste pole', () => {
  for (const [kto, dziecko] of [['chłopiec', CHLOPIEC], ['dziewczynka', DZIEWCZYNKA]]) {
    it.each(ZERA)(`${kto}, %s: te same dane wizyty, ta sama karta i to samo podsumowanie`, (_, m, o, mPuste, oPuste) => {
      const zero = policz(dziecko, m, o), puste = policz(dziecko, mPuste, oPuste);
      expect(zero).toEqual(puste);
      expect(zero.dane.targetHeight).toBeNull();
      expect(zero.dane.rwt).toMatchObject({ available: false });
      expect(zero.karta).not.toContain('Potencjał genetyczny wzrostu (MPH):');
    });
  }

  it('chłopiec: wspólna prognoza bez jednego rodzica 175,1 cm (dotąd przy zerze 159,2 cm)', () => {
    expect(policz(CHLOPIEC, 0, OJCIEC).dane.finalHeightPrediction.cm).toBeCloseTo(175.10332804830244, 10);
  });

  it('prawdziwi rodzice: wyniki jak przed zmianą, co do cyfry', () => {
    const chlopiec = policz(CHLOPIEC, MATKA, OJCIEC).dane;
    expect(chlopiec.targetHeight).toBe(178);
    expect(chlopiec.rwt.predictedAdultHeightCm).toBe(176.1);
    expect(chlopiec.finalHeightPrediction.cm).toBeCloseTo(175.7768115800076, 10);
    const dziewczynka = policz(DZIEWCZYNKA, MATKA, OJCIEC).dane;
    expect(dziewczynka.targetHeight).toBe(165);
    expect(dziewczynka.rwt.predictedAdultHeightCm).toBe(166.5);
    expect(dziewczynka.finalHeightPrediction.cm).toBeCloseTo(163.81544409221362, 10);
  });

  it('małe wartości większe od zera liczą się jak dotąd (zakresu nie wprowadzamy)', () => {
    expect(policz(CHLOPIEC, 90, OJCIEC).dane.targetHeight).toBe(140.5);
  });
});

describe('Wzory prognoz z wzrostem rodziców: 0 = brak', () => {
  const win = modulyWzrastania();
  const dane = (sex) => ({
    sex, chronologicalAgeYears: 11, chronologicalAgeMonths: 132, boneAgeYears: 10, currentHeightCm: 135, currentWeightKg: 30,
    motherHeightCm: MATKA, fatherHeightCm: OJCIEC, heightSds: -2, boneAgeSource: 'GP',
  });
  it.each([
    ['RWT', 'calculateRWTPrediction'], ['Khamis–Roche', 'calculateKhamisRochePrediction'], ['Blum/ISS', 'calculateBlumIssPrediction'],
  ])('%s', (_, funkcja) => {
    for (const sex of ['M', 'F']) {
      expect(win[funkcja](dane(sex)).available).toBe(true);
      for (const pole of ['motherHeightCm', 'fatherHeightCm']) {
        const puste = win[funkcja]({ ...dane(sex), [pole]: null });
        for (const zero of [0, '0', -5]) expect(win[funkcja]({ ...dane(sex), [pole]: zero }), `${sex} ${pole} ${zero}`).toEqual(puste);
      }
    }
  });
});

describe('Raport wzrastania i analiza punktu z historii', () => {
  function raport(matka, ojciec, sex = 'M') {
    const okno = modulyWzrastania();
    okno.document = strona({ sex, age: '', ageMonths: '', advMotherHeight: matka, advFatherHeight: ojciec });
    const zastepcze = {
      document: okno.document, advHistoryGetPreferredSource: () => 'OLAF', getAgeDecimal: () => 0,
      advHistoryCalcAnthroStatsForSource: () => ({ sd: 0, percentile: 50 }), vildaMpSdsStats: () => ({ sd: 0, percentile: 50 }),
      advHistoryBuildSourceSummary: () => '', collectAdvancedMeasurements: () => [],
    };
    const poprzednie = {};
    for (const [k, v] of Object.entries(zastepcze)) { poprzednie[k] = globalThis[k]; globalThis[k] = v; okno[k] = v; }
    try {
      const { motherHeight, fatherHeight, targetHeight } = okno.VildaAdvancedGrowth.advGrowthBuildReportRows();
      return { motherHeight, fatherHeight, targetHeight };
    } finally {
      for (const k of Object.keys(zastepcze)) { if (poprzednie[k] === undefined) delete globalThis[k]; else globalThis[k] = poprzednie[k]; }
    }
  }
  it.each(ZERA)('raport, %s: jak puste pole', (_, m, o, mPuste, oPuste) => {
    const zero = raport(m, o);
    expect(zero).toEqual(raport(mPuste, oPuste));
    expect(zero.targetHeight).toBeNull();
    expect(Object.values(zero)).not.toContain(0);
  });
  it('raport, prawdziwi rodzice: jak przed zmianą', () => {
    expect(raport(MATKA, OJCIEC)).toEqual({ motherHeight: 165, fatherHeight: 178, targetHeight: 178 });
    expect(raport(MATKA, OJCIEC, 'F')).toEqual({ motherHeight: 165, fatherHeight: 178, targetHeight: 165 });
  });

  // app.js: funkcje wycięte z pliku produkcyjnego; siatki i historia podstawione prostymi funkcjami.
  function analizaPunktu(matka, ojciec, sex = 'M') {
    const wiersz = {};
    const zaleznosci = {
      isAdvancedGrowthMainPage: () => true, document: strona({ sex, advMotherHeight: matka, advFatherHeight: ojciec }), window: {},
      collectAdvancedMeasurements: () => [{ rowEl: wiersz, ageMonths: 120, height: 140, weight: 32 }],
      advHistoryGetPreferredSource: () => 'OLAF', advHistoryFormatAgeMonths: (m) => `${m} mies.`,
      advHistoryFormatNumber: (x, n) => Number(x).toFixed(n), advHistoryEscapeHtml: String, advHistoryPercentileText: String,
      advHistoryResolveMetric: () => ({ result: { sd: 0, percentile: 50 }, source: 'OLAF', reason: '' }), BMI: undefined,
      advHistoryCalcAnthroStatsForSource: (mph) => ({ sd: (mph - 178) / 6, percentile: 50 }), calcPercentileStatsPal: undefined,
      advHistoryBuildSourceSummary: () => 'OLAF', advHistoryCreateMetricLine: () => '', advHistoryBuildTextMetricLine: () => '',
    };
    const f = new Function(...Object.keys(zaleznosci), `${funkcjaZ(appSrc, 'buildHistoricalPointAnalysis')};return buildHistoricalPointAnalysis;`);
    return JSON.stringify(f(...Object.values(zaleznosci))(wiersz));
  }
  it.each(ZERA)('punkt z historii, %s: „brak danych o wzroście rodziców”, jak puste pole', (_, m, o, mPuste, oPuste) => {
    expect(analizaPunktu(m, o)).toBe(analizaPunktu(mPuste, oPuste));
    expect(analizaPunktu(m, o)).toContain('MPH (mid-parental height):</strong> brak danych o wzroście rodziców');
  });
  it('punkt z historii, prawdziwi rodzice: MPH 178,0 i 165,0 cm, jak przed zmianą', () => {
    expect(analizaPunktu(MATKA, OJCIEC)).toContain('MPH (mid-parental height):</strong> 178.0 cm');
    expect(analizaPunktu(MATKA, OJCIEC, 'F')).toContain('MPH (mid-parental height):</strong> 165.0 cm');
  });

  // Zapasowy odczyt formularza w app.js (strona bez modułu wzrastania).
  function zapasowyOdczyt(matka, ojciec, sex = 'M') {
    const kod = `${funkcjaZ(appSrc, 'collectAdvancedGrowthCalculationInput')};return collectAdvancedGrowthCalculationInput;`;
    const { motherH, fatherH, targetHeight, rwtDataComplete } = new Function('vildaAdvancedGrowthCalculationAdapterCall', kod)((n, a, zapas) => zapas())({
      document: strona({ ...CHLOPIEC, sex, advMotherHeight: matka, advFatherHeight: ojciec }), getAgeDecimal: () => 14,
    });
    return { motherH, fatherH, targetHeight, rwtDataComplete };
  }
  it('zapasowy odczyt formularza w app.js: tak samo', () => {
    for (const [, m, o, mPuste, oPuste] of ZERA) {
      expect(zapasowyOdczyt(m, o)).toEqual(zapasowyOdczyt(mPuste, oPuste));
      expect(zapasowyOdczyt(m, o)).toMatchObject({ targetHeight: null, rwtDataComplete: false });
    }
    expect(zapasowyOdczyt(MATKA, OJCIEC)).toEqual({ motherH: 165, fatherH: 178, targetHeight: 178, rwtDataComplete: true });
    expect(zapasowyOdczyt(MATKA, OJCIEC, 'F').targetHeight).toBe(165);
  });
});

describe('Wspólny kontekst (Karta, porównania, wskaźniki GH) i monitor GH', () => {
  const w = { vildaMpSdsStats: (mph) => ({ sd: (mph - 178) / 6, percentile: 50 }) };
  loadBrowserScript('vilda_trajectory_analysis.js', w);
  const kontekst = (m, o, sex = 'M') => w.VildaTrajectoryAnalysis.buildClinicalContext({ motherHeightCm: m, fatherHeightCm: o, sex, source: 'OLAF' });

  it('kontekst: 0 = brak MPH i mpSDS; prawdziwi rodzice bez zmian', () => {
    for (const brak of [0, -5]) {
      expect(kontekst(brak, OJCIEC)).toEqual(kontekst(NaN, OJCIEC));
      expect(kontekst(MATKA, brak)).toEqual(kontekst(MATKA, NaN));
      expect(kontekst(brak, brak)).toBeNull(); // sam brak danych: kontekstu nie ma, jak przy pustych polach
      expect(kontekst(NaN, NaN)).toBeNull();
    }
    expect(kontekst(MATKA, OJCIEC)).toMatchObject({ mph: 178, mpSds: 0 });
    expect(kontekst(MATKA, OJCIEC, 'F')).toMatchObject({ mph: 165, mpSds: (165 - 178) / 6 });
  });

  const punkt = (id, type, ageYears, height) => ({
    id, type, ageYears, ageMonths: 0, weight: 20, height, boneAge: null, dose: 0.03, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg',
    program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.6,
  });
  function monitor(matka, ojciec, zapamietane = null) {
    const a = utworzAtrapeMonitoraGh({
      punkty: [punkt('w', 'start', 7, 110), punkt('k', 'continue', 8, 118)], metryki: true,
      calcPercentileStats: (h, _plec, wiek) => ({ sd: (h - (77 + 6 * wiek)) / 5.5 }), vildaMpSdsStats: (mph) => ({ sd: (mph - 178) / 6 }),
    });
    for (const [id, v] of [['advMotherHeight', matka], ['advFatherHeight', ojciec]]) {
      const pole = a.doc.createElement('input');
      pole.id = id; pole.value = String(v);
      a.pole('doctorForm').appendChild(pole);
    }
    a.win.VildaPersistence.readSharedPersist = () => (zapamietane ? { root: zapamietane, byId: {} } : null);
    a.win.advancedGrowthData = { targetHeight: null, targetStats: null };
    a.win.refreshGHTherapyMonitor();
    return JSON.parse(JSON.stringify(a.win.ghTherapyMetrics));
  }
  it('monitor GH: różnica hSDS − mpSDS przy zerze jest pusta jak przy pustym polu', () => {
    for (const [, m, o, mPuste, oPuste] of ZERA) {
      const zero = monitor(m, o);
      expect(zero).toEqual(monitor(mPuste, oPuste));
      expect(zero.map((x) => x.hDiff_abs ?? null)).toEqual([null, null]);
    }
    const pelne = monitor(MATKA, OJCIEC);
    expect(pelne[1].hDiff_abs).toBeCloseTo((118 - 125) / 5.5, 10); // mpSDS 0 przy MPH 178 cm
  });
  it('monitor GH: przy zerze w polu bierze zapamiętany wzrost rodzica, jak przy pustym polu; zapamiętane zero pomija', () => {
    const zapamietane = { advMotherHeight: '165', advFatherHeight: '178' };
    expect(monitor(0, 0, zapamietane)).toEqual(monitor('', '', zapamietane));
    expect(monitor(0, 0, zapamietane)).toEqual(monitor(MATKA, OJCIEC));
    expect(monitor('', OJCIEC, { advMotherHeight: '0' })).toEqual(monitor('', OJCIEC));
  });
});

describe('Strategia żywieniowa dziecka z nadmiarem masy: rodzic 0 cm nie wyłącza stabilizacji', () => {
  // app.js wyłącza stabilizację masy, gdy według prognozy (a bez prognozy: MPH) dziecko nie zdąży wyrosnąć z nadwagi.
  // Bez wieku kostnego i jednego rodzica prognozy nie ma, więc zaniżony MPH 95,5 cm sam wymuszał redukcję masy.
  const DZIECKO = { age: 8, ageMonths: 0, sex: 'M', height: 130, weight: 34 };
  const { VildaBmi } = oknoZSilnikiem();
  const cel = (_masa, wzrostCm, wiekLat, plec) => VildaBmi.celNormy({ plec, wiekMies: wiekLat * 12, zrodlo: 'OLAF', wzrostCm }).bmiCel;
  const gotowosc = appSrc.indexOf('"app:stabilization-strategy-toggle"');
  const przelacznikStrategii = wytnij(appSrc, appSrc.indexOf('function(){', gotowosc));
  function strategia(matka, ojciec, weight = DZIECKO.weight) {
    const dziecko = { ...DZIECKO, weight };
    const { dane } = policz(dziecko, matka, ojciec);
    const el = (v = {}) => ({ style: {}, title: '', disabled: false, checked: false, addEventListener() {}, ...v });
    const elementy = {
      stabilizationToggle: el({ checked: true }), reduceToggle: el(), stabilizationGroup: el(), stabilizationInfoIcon: el(),
      ...Object.fromEntries(Object.entries(dziecko).map(([id, v]) => [id, el({ value: String(v) })])),
    };
    const okno = { advancedGrowthData: dane, getAgeDecimal: () => DZIECKO.age };
    new Function('window', 'document', 'toNormalBMITarget', `(${przelacznikStrategii})();`)(okno, { getElementById: (id) => elementy[id] || null }, cel);
    return {
      prognoza: dane.finalHeightPrediction, zablokowana: okno.vildaStabilizacjaZablokowanaPrognoza(),
      stabilizacja: elementy.stabilizationToggle.checked, redukcja: elementy.reduceToggle.checked, dymek: elementy.stabilizationInfoIcon.title,
    };
  }
  it('8 lat, 130 cm, 34 kg: przy zerze ta sama strategia co przy pustym polu (stabilizacja)', () => {
    for (const [opis, m, o, mPuste, oPuste] of ZERA) {
      expect(strategia(m, o), opis).toEqual(strategia(mPuste, oPuste));
      expect(strategia(m, o), opis).toEqual({ prognoza: null, zablokowana: false, stabilizacja: true, redukcja: false, dymek: '' });
    }
  });
  it('prawdziwi rodzice: jak przed zmianą; przy masie 95 kg prognoza nadal wyłącza stabilizację', () => {
    expect(strategia(MATKA, OJCIEC)).toMatchObject({ zablokowana: false, stabilizacja: true, redukcja: false });
    expect(strategia(MATKA, OJCIEC, 95)).toMatchObject({ zablokowana: true, stabilizacja: false, redukcja: true });
  });
});

describe('Opis pacjenta i epikryza', () => {
  function opis(matka, ojciec) {
    const g = { document: null, navigator: {} };
    loadBrowserScript('vilda_patient_narrative_ui.js', g);
    g.document = strona({ advMotherHeight: matka, advFatherHeight: ojciec });
    const { motherHeight, fatherHeight } = g.VildaPatientNarrativeUI.buildInput({ targetHeight: null }, null);
    return { motherHeight, fatherHeight };
  }
  it('opis pacjenta nie dostaje „wzrostu matki 0 cm”', () => {
    for (const [, m, o, mPuste, oPuste] of ZERA) {
      expect(opis(m, o)).toEqual(opis(mPuste, oPuste));
      expect(Object.values(opis(m, o))).not.toContain(0);
    }
    expect(opis(MATKA, OJCIEC)).toEqual({ motherHeight: 165, fatherHeight: 178 });
  });

  it('epikryza: bez MPH nie ma zdania o wzroście rodziców, także gdy w polu stoi 0', () => {
    const tekst = (m) => fictionalEpicrisis().generate({ sex: 'M', ageYears: 14, ageMonths: 0, fatherHeight: OJCIEC, ...m }, {}).text;
    expect(tekst({ motherHeight: 0, mph: null })).toBe(tekst({ motherHeight: null, mph: null }));
    expect(tekst({ motherHeight: MATKA, mph: 178 })).toContain('wzrost matki 165 cm, wzrost ojca 178 cm');
  });
});
