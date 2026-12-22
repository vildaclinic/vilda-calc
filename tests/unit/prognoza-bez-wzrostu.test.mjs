import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// GROWTH-PRED-REINEHR (poprawka zaakceptowana przez właściciela 2026-12-22): bez aktualnego wzrostu
// prognozy nie ma. Pusty wzrost trafiał do modelu Reinehr 2019 jako null, a Number(null) = 0, więc karta
// pokazywała „0,0 cm ±6,4 cm” zamiast informacji o brakujących danych. Testy wołają prawdziwe funkcje
// aplikacji: silnik, kartę i calculateGrowthAdvanced. Dane fikcyjne.

const BRAK_DANYCH = 'Aby obliczyć model Reinehr 2019, uzupełnij aktualny wzrost oraz wiek kostny.';
const PLIKI = [
  'bayley_pinneau_data.js', 'rwt_data.js', 'reinehr_cdgp_data.js', 'tw2_data.js',
  'advanced_growth_kowd.js', 'vilda_khamis_roche.js', 'vilda_blum_iss.js', 'vilda_tw2_prediction.js',
  'vilda_growth_card_c.js', 'vilda_advanced_growth.js',
];

function zaladuj() {
  const win = {};
  for (const plik of PLIKI) loadBrowserScript(plik, win);
  return win;
}
const win = zaladuj();
const reinehr = (zmiany = {}) => win.advGrowthCalculateReinehrCdgpPrediction({
  sex: 'M', chronologicalAgeYears: 14, chronologicalAgeMonths: 168, boneAgeYears: 12, currentHeightCm: 150,
  boneAgeDelayYears: 2, profileModel: { shouldShowReinehr: true }, ...zmiany,
});

describe('Silnik Reinehr 2019: brak danych to komunikat, nie wynik', () => {
  it.each([[null], [undefined], [''], [' '], [0], ['0'], [-5], ['-5'], ['brak'], [NaN], [Infinity]])(
    'aktualny wzrost %o → komunikat o uzupełnieniu, bez liczby', (currentHeightCm) => {
      expect(reinehr({ currentHeightCm })).toEqual({ available: false, displayBlock: true, message: BRAK_DANYCH });
    },
  );

  it.each([[null], [undefined], [''], [0], ['0'], [-1], ['brak']])(
    'wiek kostny %o → komunikat o uzupełnieniu, nie o zbyt małym opóźnieniu ani o zakresie tabeli', (boneAgeYears) => {
      for (const boneAgeDelayYears of [null, undefined]) {
        expect(reinehr({ boneAgeYears, boneAgeDelayYears }))
          .toEqual({ available: false, displayBlock: true, message: BRAK_DANYCH });
      }
    },
  );

  it.each([[150], ['150']])('wzrost %j → 174,8 cm ±6,4, jak dotąd', (currentHeightCm) => {
    expect(reinehr({ currentHeightCm })).toMatchObject({
      available: true, currentHeightCm: 150, percentAdultHeight: 85.8, predictedAdultHeightCm: 174.8,
      remainingGrowthCm: 24.8, errorBoundHalfWidthCm: 6.4, delayGroupKey: 'gte2',
    });
  });

  it('kolejność pozostałych warunków bez zmian: płeć i profil bez bloku, potem wiek, na końcu opóźnienie i zakres', () => {
    expect(reinehr({ sex: 'F', currentHeightCm: null })).toEqual({ available: false, displayBlock: false, message: '' });
    expect(reinehr({ profileModel: null, currentHeightCm: null })).toEqual({ available: false, displayBlock: false, message: '' });
    expect(reinehr({ chronologicalAgeYears: 11.5, currentHeightCm: null }).message).toContain('od wieku metrykalnego 12 lat');
    expect(reinehr({ boneAgeYears: 13.5, boneAgeDelayYears: 0.5 }).message).toContain('przekraczającym 1 rok');
    expect(reinehr({ boneAgeYears: 9, boneAgeDelayYears: 5 }).message).toContain('10-6–15-6 lat');
  });
});

describe('Karta wyników i podsumowanie bez wzrostu', () => {
  const wejscie = (currentHeightCm) => ({
    sex: 'M', ageYears: 14, ageMonths: 168, boneAgeYears: 12, currentHeightCm, mphCm: 178,
    reinehr: reinehr({ currentHeightCm }), tw2: { available: false },
  });
  it.each([[null], [''], [0]])('wzrost %j: bez wpisu „Reinehr/CDGP”, bez zera i bez wspólnego wyniku', (wzrost) => {
    const C = win.VildaGrowthCardC, dane = wejscie(wzrost), html = C.render(dane);
    expect(C._buildEntries(dane).map((e) => e.key)).toEqual([]);
    expect(C.computeFinalHeightPrediction(dane)).toBeNull();
    expect(html).not.toContain('Reinehr');
    expect(html).not.toMatch(/≈ 0 cm|>0,0 cm/);
    expect(html).toContain('Uzupełnij dane (wzrost, masę, wzrost rodziców, wiek kostny), aby policzyć prognozę.');
    expect(win.advGrowthAssessReinehrCdgpReliability(dane.reinehr, null)).toBeNull();
    expect(win.advGrowthBuildReinehrCdgpSummaryText(dane.reinehr)).toBeNull();
    expect(win.advGrowthBuildReinehrCdgpSummaryCardLine(dane.reinehr)).toBe('');
    expect(win.advGrowthBuildReinehrCdgpResultHtml(dane.reinehr)).toContain(BRAK_DANYCH);
  });
  it('wzrost 150: jedyna metoda to Reinehr 174,8 cm ±6,4', () => {
    expect(win.VildaGrowthCardC.computeFinalHeightPrediction(wejscie(150)))
      .toMatchObject({ methodCount: 1, source: 'reinehr', halfWidthCm: 6.4, minCm: 174.8, maxCm: 174.8 });
  });
});

describe('calculateGrowthAdvanced: pole „Wzrost” puste → wpisane → skasowane', () => {
  // Zastępczy dokument trzyma same wartości pól; adapter, silniki i karta są produkcyjne.
  function formularz() {
    const okno = zaladuj();
    const pola = {
      age: 14, ageMonths: 0, sex: 'M', height: '', weight: 40, advBoneAge: 12, advMotherHeight: 165, advFatherHeight: 178,
      advTesticularVolume: '4to6', advFamilyDelayedPuberty: 'yes', advGrowthExclusion: 'no',
    };
    const elementy = Object.fromEntries(Object.entries(pola).map(([id, v]) => [id, { value: String(v), style: {} }]));
    elementy.advResults = { innerHTML: '', style: {}, querySelector: () => null, querySelectorAll: () => [] };
    okno.document = {
      getElementById: (id) => elementy[id] || null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
    };
    return (zmiany) => {
      for (const [id, v] of Object.entries(zmiany)) elementy[id].value = String(v);
      okno.VildaAdvancedGrowth.calculateGrowthAdvanced({
        document: okno.document, professionalMode: true, getAgeDecimal: () => Number(elementy.age.value),
        vildaAppSetTrustedHtml: (el, html) => { el.innerHTML = html; },
      });
      const dane = okno.advancedGrowthData;
      return {
        dane, karta: elementy.advResults.innerHTML,
        linie: okno.VildaAdvancedGrowth.advGrowthBuildConsensusSummaryLines(dane.finalHeightPrediction),
      };
    };
  }
  function bezPrognozy({ dane, karta, linie }) {
    expect(dane.predictionProfile.shouldShowReinehr).toBe(true);
    expect(dane.reinehr).toMatchObject({ available: false, displayBlock: true, message: BRAK_DANYCH });
    expect(dane.reinehr).not.toHaveProperty('predictedAdultHeightCm');
    expect(dane.finalHeightPrediction).toBeNull();
    expect(dane.predictionReliability).toBeNull();
    expect(linie).toEqual([]);
    expect(karta).not.toContain('Reinehr/CDGP');
    expect(karta).toContain('Uzupełnij dane (wzrost, masę, wzrost rodziców, wiek kostny), aby policzyć prognozę.');
  }
  it.each([[''], ['0']])('wzrost „%s”: dane do zapisu wizyty, karta i podsumowanie bez liczby', (height) => {
    bezPrognozy(formularz()({ height }));
  });
  it('po wpisaniu 150 cm prognoza wraca (Reinehr 174,8 cm w konsensusie 4 metod i MPH), po skasowaniu znika', () => {
    const policz = formularz();
    bezPrognozy(policz({}));
    const { dane, karta, linie } = policz({ height: 150 });
    expect(dane.reinehr).toMatchObject({ available: true, predictedAdultHeightCm: 174.8 });
    expect(dane.finalHeightPrediction.methods.map((m) => m.key)).toEqual(['rwt', 'bp', 'khamis', 'reinehr', 'tw2']);
    expect(dane.finalHeightPrediction.cm).toBeGreaterThan(170);
    expect(karta).toContain('Reinehr/CDGP</span><span><span class="vgcc-val">174,8 cm</span> <span class="vgcc-pm">±6,4</span>');
    expect(linie).toHaveLength(1);
    bezPrognozy(policz({ height: '' }));
  });
});

describe('Pozostałe metody: brakująca dana nie jest liczona jako zero', () => {
  const pelne = {
    sex: 'M', chronologicalAgeYears: 14, chronologicalAgeMonths: 168, boneAgeYears: 12, currentHeightCm: 150, currentWeightKg: 40,
    motherHeightCm: 165, fatherHeightCm: 178, heightSds: -2, boneAgeSource: 'GP',
  };
  const METODY = {
    'Bayley–Pinneau': ['calculateBayleyPinneauPrediction', ['currentHeightCm', 'boneAgeYears']],
    RWT: ['calculateRWTPrediction', ['currentHeightCm', 'currentWeightKg', 'boneAgeYears', 'motherHeightCm', 'fatherHeightCm']],
    'Khamis–Roche': ['calculateKhamisRochePrediction', ['currentHeightCm', 'currentWeightKg', 'motherHeightCm', 'fatherHeightCm']],
    'Blum/ISS': ['calculateBlumIssPrediction', ['currentHeightCm']],
    'TW Mark II': ['calculateTW2Prediction', ['currentHeightCm', 'boneAgeYears']],
  };
  it.each(Object.entries(METODY))('%s', (_, [funkcja, wymagane]) => {
    expect(win[funkcja](pelne).available).toBe(true);
    for (const pole of wymagane) {
      for (const brak of [null, '', 0, '0']) {
        const wynik = win[funkcja]({ ...pelne, [pole]: brak });
        expect(wynik.available, `${pole} = ${JSON.stringify(brak)}`).toBe(false);
        expect(wynik).not.toHaveProperty('predictedAdultHeightCm');
      }
    }
  });
  it('Blum/ISS bez wieku kostnego lub rodziców wybiera równanie bez tej zmiennej, a nie z zerem', () => {
    const blum = win.calculateBlumIssPrediction;
    for (const brak of [null, '', 0]) {
      expect(blum({ ...pelne, boneAgeYears: brak }).modelId).toBe(3);
      expect(blum({ ...pelne, motherHeightCm: brak }).modelId).toBe(8);
      expect(blum({ ...pelne, motherHeightCm: brak, fatherHeightCm: brak }).modelId).toBe(10);
    }
  });
});
