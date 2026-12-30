import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { stronaZKarta } from '../support/karta-populacja.mjs';

// P-KARTA-POPULACJA: każdy wynik Karty pacjenta zależny od populacji norm (ogólna albo zespół Downa) idzie z rekordu pacjenta,
// którego Karta jest otwarta, a nie z pacjenta wczytanego na stronie. Każde miejsce sprawdzane przy stronie z pacjentem ogólnym
// i z zespołem Downa: wynik ma zależeć wyłącznie od populacji pacjenta Karty. PRODUKCYJNE app.js, silniki, tablice i funkcje Karty
// (tests/support/karta-populacja.mjs). Dane wyłącznie FIKCYJNE: dziewczynka 13 l 5 mies., 153 cm, 71 kg.

const STRONY = ['OGOLNA', 'DS'];
const WIEK = 161, NOTA = 'wg siatki dla zespołu Downa (Zemel 2015)';
const KOD_Q90 = { growthReferenceIcd10: 'Q90.9' }, FLAGA = { downSyndrome: true };
const GH = [{ type: 'start', ageYears: 12, ageMonths: 0, height: 146, dateISO: '2025-06-17' }, { type: 'continue', ageYears: 13, ageMonths: 5, height: 153, dateISO: '2026-11-24' }];
const RODZICE = { motherHeight: 165, fatherHeight: 178 };
const z = (x) => (x == null ? x : +x.toFixed(2));

let okno, strona, Karta, AUTH;
beforeAll(() => { ({ okno, strona, Karta, AUTH } = stronaZKarta()); });
beforeEach(() => { okno.__bledy.length = 0; });
afterEach(() => { expect(okno.__bledy, 'błędy zgłoszone przez Kartę').toEqual([]); strona.populacja = 'OGOLNA'; });

/** Wynik `licz()` przy pacjencie strony ogólnym i z zespołem Downa: ma być ten sam, a kod nie pyta o populację pacjenta strony. */
function niezaleznieOdStrony(licz, { bezPytan = true } = {}) {
  strona.pytania = 0;
  const [a, b] = STRONY.map((s) => { strona.populacja = s; return JSON.parse(JSON.stringify(licz() ?? null)); });
  expect(b).toEqual(a);
  if (bezPytan) expect(strona.pytania, 'pytania o populację pacjenta wczytanego na stronie').toBe(0);
  return a;
}

describe('Karta: centyle i hSDS z populacji pacjenta Karty', () => {
  const stat = (s) => s && [z(s.percentile), z(s.sd)];

  it('En: wzrost i masa; przy zespole Downa także masa przy siatkach Palczewskiej i poniżej 3 lat (bez siatki zastępczej)', () => {
    const En = (wartosc, metryka, siatka, wiekMies, populacja) => niezaleznieOdStrony(() => stat(Karta.En(wartosc, 'F', wiekMies / 12, metryka, siatka, { wiekMies }, populacja)));
    expect(En(153, 'HT', 'OLAF', WIEK, 'OGOLNA')).toEqual([12.17, -1.17]);
    expect(En(153, 'HT', 'OLAF', WIEK, 'DS')).toEqual([97.36, 1.94]);
    expect(En(71, 'WT', 'OLAF', WIEK, 'OGOLNA')).toEqual([96.18, 1.77]);
    expect(En(71, 'WT', 'OLAF', WIEK, 'DS')).toEqual([95.81, 1.73]);
    expect(En(71, 'WT', 'PALCZEWSKA', WIEK, 'DS')).toEqual([95.81, 1.73]);
    expect(En(71, 'WT', 'PALCZEWSKA', WIEK, 'OGOLNA')).not.toEqual([95.81, 1.73]);
    expect(En(11, 'WT', 'OLAF', 24, 'DS')).not.toEqual(En(11, 'WT', 'OLAF', 24, 'OGOLNA'));
  });

  it.each([[null], [undefined], ['']])('bez populacji (%s) nie ma centyla, hSDS ani siatki — wynik nie wraca do pacjenta strony', (populacja) => {
    expect(niezaleznieOdStrony(() => Karta.En(153, 'F', WIEK / 12, 'HT', 'OLAF', null, populacja))).toBeNull();
    expect(niezaleznieOdStrony(() => Karta.ci(153, 'F', 13, 'OLAF', populacja))).toBeNull();
    expect(niezaleznieOdStrony(() => Karta.yn('height', [], 'F', WIEK, 153, null, null, 'OLAF', null, populacja))).toBeNull();
    const kw = niezaleznieOdStrony(() => Karta.Kw_policz(GH, 'F', RODZICE, 'OLAF', populacja));
    expect([kw.wiersze.map((w) => w.hsds), kw.mpSds]).toEqual([[null, null], null]);
    expect(kw.wiersze[1].tempo, 'tempo nie zależy od populacji').toBeGreaterThan(4);
  });

  it('GH: hSDS punktów i odniesienie do wzrostu rodziców; przy zespole Downa mpSDS nie ma (P-OSTATNI-2d)', () => {
    const kw = (populacja) => niezaleznieOdStrony(() => {
      const k = Karta.Kw_policz(GH, 'F', RODZICE, 'OLAF', populacja);
      return { hsds: k.wiersze.map((w) => z(w.hsds)), mpSds: z(k.mpSds), opis: Karta.Kw_opis(k, 'wartosci') };
    });
    expect(kw('OGOLNA')).toEqual({ hsds: [-1.14, -1.17], mpSds: -0.01, opis: expect.stringContaining('odniesienie do wzrostu rodziców') });
    expect(kw('DS')).toEqual({ hsds: [1.27, 1.94], mpSds: null, opis: expect.stringContaining('nie podaje się przy zespole Downa') });
  });

  it('zakładka „Leczenie”: kafle GH i ich nazwa siatki', () => {
    const gh = (populacja) => niezaleznieOdStrony(() => {
      const { tresc, paski } = Karta.Kl_leczenie({ patientId: 'pacjent-fikcyjny', populacja, rekord: { name: 'Fikcyjna Osoba', user: {}, obesityTherapyPoints: [], ghTherapyPoints: GH },
        plec: 'F', zaawansowane: RODZICE, siatka: 'OLAF', notatki: [], user: {}, zakladka: '<span></span>', dzis: '2026-11-24' });
      return { tekst: tresc.textContent, noty: tresc.querySelectorAll('.vilda-gh-siatka-ds').map((x) => x.textContent), dymek: paski.querySelector('.vilda-kl-pasek').title || '' };
    });
    const ds = gh('DS'), ogolna = gh('OGOLNA'), brak = gh(null);
    expect(ds.tekst).toContain('+1,94');
    expect(ds.noty).toEqual([`hSDS ${NOTA}`]);
    expect(ds.dymek, 'pasek nad zakładkami: nazwa siatki w dymku').toBe(`hSDS ${NOTA}`);
    expect(ogolna.tekst).toContain('−1,17');
    expect([ogolna.noty, ogolna.dymek, ogolna.tekst.includes('+1,94')]).toEqual([[], '', false]);
    expect(brak.tekst).not.toMatch(/hSDS [−+]?\d/);
  });

  it('kafelki „Statusu” po nowszym wpisie masy (Sp_kafelki)', () => {
    const S = { wiekMasy: { mies: WIEK, dokl: null }, wiekOdn: { mies: WIEK, dokl: null },
      model: { tryb: 'pelne', masa: { wartosc: 71, dataISO: '2026-11-24', wiekMies: WIEK }, wzrost: { wartosc: 153, dataISO: '2026-11-24', wiekMies: WIEK }, odniesienie: { masa: 70, wzrost: 152, dataISO: '2026-10-24', wiekMies: WIEK } } };
    const xt = (...a) => a.flat(9).map(String).join('|');
    const kafle = (populacja) => niezaleznieOdStrony(() => Karta.Sp_kafelki(S, { xt: (...a) => ({ tekst: xt(a.map((v) => (v && typeof v === 'object' ? JSON.stringify(v) : v))), querySelectorAll: () => [], classList: { add() {} }, appendChild() {}, querySelector: () => null }),
      et: (c) => `${Math.round(c)}. centyl`, St: (v) => String(v), En: Karta.En, bmi: okno.VildaBmi, plec: 'F', zrodlo: 'OLAF', populacja, kafelki: [] }).map((k) => k.tekst));
    expect(kafle('DS').join()).toMatch(/90\. centyl/);
    expect(kafle('OGOLNA').join()).toMatch(/99\. centyl/);
    expect(kafle(null).join()).not.toMatch(/centyl/);
  });

  it('BMI przed 24. miesiącem: zespół Downa — podpis „siatka DS od 2 lat” i kafelek bez koloru; od 24. miesiąca i bez rozpoznania centyl', () => {
    const w = (mies) => ({ mies, dokl: null });
    const bmi = (populacja, mies, tryb) => niezaleznieOdStrony(() => {
      const wzrost = tryb === 'zmierzone' ? null : { wartosc: 74, dataISO: '2026-11-24', wiekMies: mies };
      const model = { tryb, masa: { wartosc: 8.6, dataISO: '2026-11-24', wiekMies: mies }, wzrost, odniesienie: { masa: 8.4, wzrost: 74, dataISO: '2026-10-24', wiekMies: mies } };
      const xt = (nazwa, wartosc, podpis, kolor) => ({ nazwa, podpis: podpis ?? null, kolor: kolor ?? null, querySelectorAll: () => [], classList: { add() {} }, appendChild() {}, querySelector: () => null });
      const k = Karta.Sp_kafelki({ wiekMasy: w(mies), wiekOdn: w(mies), model }, { xt, et: (c) => `${Math.round(c)}. centyl`, St: (v) => String(v), En: Karta.En, bmi: okno.VildaBmi, plec: 'M', zrodlo: 'OLAF', populacja, kafelki: [] }).find((x) => x.nazwa === 'BMI');
      return k && [k.podpis, k.kolor];
    });
    for (const tryb of ['pomiar', 'pelne', 'szacunek', 'zmierzone']) {
      expect(bmi('DS', 15, tryb), tryb).toEqual(['siatka DS od 2 lat', 'neutral']);
      expect(bmi('DS', 24, tryb)[0], tryb).toMatch(/centyl/);
      expect(bmi('OGOLNA', 15, tryb)[0], tryb).toMatch(/centyl/);
    }
    // Zwykły „Status” (bez dziennika) korzysta z tej samej funkcji; w przeglądarce: tests/e2e/karta-populacja.spec.mjs.
    expect([Karta.Sp_bezBmi('DS', 23.9), Karta.Sp_bezBmi('DS', 24), Karta.Sp_bezBmi('OGOLNA', 3), Karta.Sp_bezBmi(null, 3), Karta.Sp_bezBmi('DS', null)]).toEqual(['siatka DS od 2 lat', null, null, null, null]);
  });
});

describe('Karta: siatki centylowe (yn) — linie i statystyka punktu na tej samej siatce', () => {
  const siatka = (metryka, wartosc, populacja, zrodlo = 'OLAF') => niezaleznieOdStrony(() => {
    const svg = Karta.yn(metryka, [{ ageYears: 13, ageMonths: WIEK, height: 153, weight: 71 }], 'F', WIEK, wartosc, null, null, zrodlo, null, populacja), sc = svg._vildaScale;
    const mediana = svg.querySelectorAll('path').find((p) => p.getAttribute('data-vc') === '50').getAttribute('d');
    // Punkt linii 50. centyla w wieku 14 lat (węzły co rok): narysowana wartość obok mediany tej samej siatki.
    const liczby = mediana.match(/-?\d+(\.\d+)?/g).map(Number), x = sc.toX(168);
    const y = liczby[liczby.findIndex((v, k) => k % 2 === 0 && Math.abs(v - x) < 0.11) + 1];
    return { lms: z(sc.lmsAt(WIEK)[1]), punkt: z(sc.tabStatsAt(WIEK, wartosc).percentile), populacja: sc.populacja,
      linia: z(sc.valMin + (1 - (y - sc.padT) / (sc.H - sc.padT - sc.padB)) * (sc.valMax - sc.valMin)), lms14: z(sc.lmsAt(168)[1]) };
  });

  it.each([
    ['height', 153, 'OGOLNA', 160.39, 12.17], ['height', 153, 'DS', 140.71, 97.36],
    ['weight', 71, 'OGOLNA', 49.18, 96.18], ['weight', 71, 'DS', 44.39, 95.81],
    ['bmi', 30.33, 'OGOLNA', 19, 98.94], ['bmi', 30.33, 'DS', 22.46, 90.12],
  ])('%s %s, %s: mediana %s, centyl punktu %s', (metryka, wartosc, populacja, mediana, centyl) => {
    const s = siatka(metryka, wartosc, populacja);
    expect(s).toMatchObject({ lms: mediana, punkt: centyl, populacja });
    expect(Math.abs(s.linia - s.lms14), 'narysowana linia 50. centyla przechodzi przez medianę tej siatki').toBeLessThan(0.7); // wygładzanie i zaokrąglenie rysunku
  });

  it('zespół Downa przy siatkach Palczewskiej: linie z siatki DS, nie z Palczewskiej', () => {
    expect(siatka('height', 153, 'DS', 'PALCZEWSKA').linia).toBe(siatka('height', 153, 'DS').linia);
    expect(siatka('height', 153, 'OGOLNA', 'PALCZEWSKA').linia).not.toBe(siatka('height', 153, 'OGOLNA').linia);
  });
});

describe('Karta: jedno źródło populacji (showPatientCard)', () => {
  const karta = () => AUTH.slice(AUTH.indexOf('var KartaPopulacja=Ob_populacja(s,l);') - 200);

  it('Ob_populacja liczona raz i przekazana do wszystkich odbiorców', () => {
    expect(AUTH.split('KartaPopulacja=Ob_populacja(s,l)').length - 1).toBe(1);
    expect(AUTH.split('=Ob_populacja(').length - 1, 'innego wyliczenia nie ma').toBe(1);
    const kod = karta(), bez = (wzor) => [...kod.matchAll(wzor)].map((m) => m[0]).filter((w) => !w.includes('KartaPopulacja'));
    expect(bez(/[^\w.]yn\([^)]*\)/g), 'siatki').toEqual([]);
    expect(bez(/[^\w.]En\([^{}]*\{[^{}]*\}[^)]*\)/g), 'centyle').toEqual([]);
    for (const fragment of ['VildaPatientSummaryCopy.buildSummaryTextFromPayload(s,{tempo:Tm,populacja:KartaPopulacja})', 'population:KartaPopulacja', '{populacja:KartaPopulacja}']) expect(kod).toContain(fragment);
    expect(kod.includes('VildaPopulacjaPacjenta')).toBe(false);
  });
});

describe('Funkcje wspólne z kartą główną: bez jawnej populacji liczą dla pacjenta strony, jak dotąd', () => {
  it('calcPercentileStats, getChildLMS, getLMS (app.js) i wzrost w normach ciśnienia (bp_module.js)', () => {
    const wzrost = (...p) => z(okno.calcPercentileStats(153, 'F', WIEK / 12, 'HT', null, ...p).percentile);
    const mediana = (...p) => z(okno.getChildLMS('F', WIEK / 12, 'HT', null, ...p)[1]);
    const bmi = (...p) => z(okno.getLMS('F', WIEK, ...p)[1]);
    const wyniki = Object.fromEntries(STRONY.map((s) => { strona.populacja = s; return [s, [wzrost(), mediana(), bmi()]]; }));
    expect(wyniki).toEqual({ OGOLNA: [12.17, 160.39, 19], DS: [97.36, 140.71, 19] }); // linie BMI strony: ogólne, bez zmian
    for (const s of STRONY) {
      strona.populacja = s;
      expect([wzrost('DS'), mediana('DS'), bmi('DS')]).toEqual([97.36, 140.71, 22.46]);
      expect([wzrost('OGOLNA'), mediana('OGOLNA'), bmi('OGOLNA')]).toEqual([12.17, 160.39, 19]);
    }
  });
});

describe('„Skopiuj podsumowanie” z Karty', () => {
  const rekord = { name: 'Fikcyjna Osoba', user: { sex: 'F', age: 13, ageMonths: 5, height: 153, weight: 71 }, zscore: { dataSource: 'OLAF' },
    advanced: { data: { ...RODZICE, targetHeight: 165, targetStats: { percentile: 49, sd: -0.02 }, measurements: [] } } };
  const tekst = (opcje) => okno.VildaPatientSummaryCopy.buildSummaryTextFromPayload(rekord, opcje);

  it('populacja z opcji, nie ze strony; siatka DS nazwana; bez centyla MPH przy zespole Downa', () => {
    const ds = niezaleznieOdStrony(() => tekst({ populacja: 'DS' })), ogolna = niezaleznieOdStrony(() => tekst({ populacja: 'OGOLNA' }));
    expect(ds).toMatch(/153[^\n]*97/);
    expect(ds).toContain('Zemel 2015');
    expect(ogolna).toMatch(/153[^\n]*12/);
    expect(ogolna).not.toContain('Zemel');
    const mph = (t) => t.split('\n').filter((w) => /MPH|docelow/i.test(w)).join('\n');
    expect(mph(ogolna)).toMatch(/centyl/);
    expect(mph(ds)).not.toMatch(/centyl/);
  });

  it('dokładny wiek pomiaru przycinają granice siatek pacjenta Karty: 19 l. 0 mies. i 14 dni, zespół Downa', () => {
    const dorosla = { name: 'Fikcyjna Osoba', user: { sex: 'F', age: 19, ageMonths: 0, height: 150, weight: 62, dobISO: '2007-11-10', measuredAtISO: '2026-11-24' }, zscore: { dataSource: 'OLAF' }, advanced: { data: { measurements: [] } } };
    const wiek = (populacja) => niezaleznieOdStrony(() => okno.vildaWiekPomiaruMies(dorosla, null, 228, populacja));
    expect(wiek('DS')).toBeGreaterThan(228.4);
    expect(niezaleznieOdStrony(() => okno.VildaPatientSummaryCopy.buildSummaryTextFromPayload(dorosla, { populacja: 'DS' }))).toContain('Cole’a: 92,0% wg siatki dla zespołu Downa');
    expect(STRONY.map((s) => { strona.populacja = s; return okno.vildaWiekPomiaruMies(dorosla, null, 228) === wiek(s); }), 'bez jawnej populacji — jak dotąd').toEqual([true, true]);
  });

  // P-RR-CDC: NHBPEP liczy się z SDS wzrostu CDC 2000 (dotąd z siatki ogólnej: 94. i 70. centyl u dziewczynki 10 l., 92. i 89. u chłopca 4 l.).
  it('ciśnienie: zespół Downa — ten sam centyl NHBPEP co na ekranie i bez rozpoznania (SDS wzrostu CDC 2000); OLAF bez zmian', () => {
    const rr = (sex, age, height, bp, populacja, norma) => {
      const dawne = okno.document.getElementById;
      okno.document.getElementById = (id) => (id === 'bpDataToggle' ? { checked: norma === 'NHBPEP' } : null);
      try {
        return niezaleznieOdStrony(() => okno.VildaPatientSummaryCopy.buildSummaryTextFromPayload({ name: 'Fikcyjna Osoba', user: { sex, age, ageMonths: 0, height, weight: 28 }, zscore: { dataSource: 'OLAF' },
          bp: { systolic: bp[0], diastolic: bp[1] }, advanced: { data: { measurements: [] } } }, { populacja }), { bezPytan: false }).split('\n').filter((w) => w.startsWith('RR '));
      } finally { okno.document.getElementById = dawne; }
    };
    const dziesiec = ['F', 10, 132, [116, 65]], cztery = ['M', 4, 98, [104, 62]];
    const ekran = okno.bpModuleApi.computePediatricBp({ sex: 'F', ageYears: 10, heightCm: 132, sbp: 116, dbp: 65, datasetChoice: 'NHBPEP' });
    expect([ekran.percSbp, ekran.percDbp].map(Math.round)).toEqual([93, 69]);
    for (const populacja of ['DS', 'OGOLNA']) expect(rr(...dziesiec, populacja, 'NHBPEP')).toEqual(['RR skurczowe: 116 mmHg, 93 centyl', 'RR rozkurczowe: 65 mmHg, 69 centyl']);
    for (const populacja of ['DS', 'OGOLNA']) expect(rr(...dziesiec, populacja, 'OLAF')).toEqual(['RR skurczowe: 116 mmHg, 85 centyl', 'RR rozkurczowe: 65 mmHg, 70 centyl']);
    for (const norma of ['OLAF', 'NHBPEP']) { // 3–6 lat: zawsze NHBPEP
      for (const populacja of ['DS', 'OGOLNA']) expect(rr(...cztery, populacja, norma)).toEqual(['RR skurczowe: 104 mmHg, 89 centyl', 'RR rozkurczowe: 62 mmHg, 87 centyl']);
    }
  });

  it('populacja nieznana: bez centyli i SDS; bez opcji — jak dotąd pacjent strony', () => {
    const brak = niezaleznieOdStrony(() => tekst({ populacja: null }), { bezPytan: false });
    expect(brak).toContain('BMI: 30,3 kg/m²');
    expect(brak).not.toMatch(/centyl|SDS/i);
    const [ogolna, ds] = STRONY.map((s) => { strona.populacja = s; return tekst({}); });
    expect(ds).not.toBe(ogolna);
  });
});

describe('Walidacja prognoz: hSDS i mediana dorosłych z jawnej populacji', () => {
  it('ten sam rekord przy obu stronach daje ten sam wynik; bez opcji — jak dotąd pacjent strony', () => {
    const rekord = { user: { sex: 'M', age: 18, ageMonths: 0, height: 160, weight: 62 }, advanced: { motherHeight: 158, fatherHeight: 172, boneAgeYears: 18, growthExclusion: 'nie', testicularVolume: 'lt4', familyDelayedPuberty: 'yes',
      data: { measurements: [{ ageMonths: 120, height: 125, weight: 25, boneAgeYears: 7.5 }, { ageMonths: 144, height: 137, weight: 32, boneAgeYears: 9.5 }, { ageMonths: 168, height: 148, weight: 40, boneAgeYears: 11.5 }] } }, puberty: {} };
    const M = okno.VildaGrowthPredictionValidationModel;
    const licz = (opcje) => JSON.stringify(M.policzDlaPayloadu(rekord, opcje));
    const ds = niezaleznieOdStrony(() => licz({ populacja: 'DS' })), ogolna = niezaleznieOdStrony(() => licz({ populacja: 'OGOLNA' })), brak = niezaleznieOdStrony(() => licz({ populacja: null }));
    expect(new Set([ds, ogolna, brak]).size, 'populacja zmienia wynik').toBeGreaterThan(1);
    expect(STRONY.map((s) => { strona.populacja = s; return licz(); })).toEqual([ogolna, ds]);
  });
});

describe('Lista pacjentów i eksport zbiorczy: populacja z rekordu każdego pacjenta (VildaDsSource.populacjaZSejfu)', () => {
  const wizyta = (clinical) => ({ user: { sex: 'F' }, ...(clinical && { clinical }) });
  function regula({ tryb, zaznaczenie = false } = {}) {
    const odczyty = [];
    const w = { document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] }, addEventListener() {},
      __VILDA_HOME_GABINET_PREVIEW__: true, VildaPopulacjaPacjenta: () => { throw new Error('populacja pacjenta strony'); },
      ...(tryb === 'wizyta' && { VildaPerinatalSource: { visitPayload: () => null, usesVisitData: () => true, patientCardData: (r) => r.profile.data } }) };
    loadBrowserScript('vilda_ds_source.js', w);
    const vault = { getPatient: async (id) => { odczyty.push(id); return id === 'brak' ? null : { profile: { status: 'ready', data: { clinical: { downSyndrome: zaznaczenie } } }, snapshots: [] }; } };
    return { S: w.VildaDsSource, vault, odczyty };
  }

  it('w PRO decyduje wizyta (kod Q90 albo zaznaczenie), bez czytania całego rekordu', async () => {
    const { S, vault, odczyty } = regula({ tryb: 'wizyta', zaznaczenie: true });
    expect(S.zrodloZaznaczenia()).toBe('wizyta');
    expect(await Promise.all([KOD_Q90, FLAGA, null].map((c) => S.populacjaZSejfu(vault, 'p', wizyta(c))))).toEqual(['DS', 'DS', 'OGOLNA']);
    expect(odczyty).toEqual([]);
  });

  it('w Klirensie i planie Free zaznaczenie z kartoteki, kod Q90 z wizyty', async () => {
    const tak = regula({ zaznaczenie: true }), nie = regula();
    expect(tak.S.zrodloZaznaczenia()).toBe('kartoteka');
    expect(await tak.S.populacjaZSejfu(tak.vault, 'p', wizyta())).toBe('DS');
    expect(await Promise.all([null, KOD_Q90].map((c) => nie.S.populacjaZSejfu(nie.vault, 'p', wizyta(c))))).toEqual(['OGOLNA', 'DS']);
    expect(await nie.S.populacjaZSejfu(nie.vault, 'p', null), 'brak wizyty').toBeNull();
    expect(await nie.S.populacjaZSejfu(nie.vault, 'brak', wizyta()), 'brak rekordu').toBeNull();
  });

  it('ghPatient i obesityPatient: ΔhSDS i ΔBMI-SDS z podanej populacji, bez niej — brak', () => {
    const L = okno.VildaPatientsList, B = okno.VildaBmi, C = okno.VildaCykleLeczenia, K = okno.ObesityResponseCriteria;
    const lek = (type, dateISO, mies, weight, height) => ({ type, dateISO, ageYears: 13, ageMonths: mies, weight, height, drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)' });
    const gh = [{ type: 'start', ageYears: 12, ageMonths: 0, height: 146 }, { type: 'continue', ageYears: 13, ageMonths: 0, height: 150 }];
    const rekord = { user: { sex: 'F' }, zscore: { dataSource: 'OLAF' }, clinical: KOD_Q90, ghTherapyPoints: gh };
    const licz = (populacja) => niezaleznieOdStrony(() => {
      const g = L.ghPatient(rekord, { tempo: okno.VildaTempoWzrastania, kursy: okno.VildaTrajectoryAnalysis.ghKursy, sds: (a) => okno.VildaSdsWzrostu.policz(a)?.sds ?? null, populacja });
      const o = L.obesityPatient(rekord, [lek('start', '2026-05-20', 0, 72, 151), lek('continue', '2026-11-18', 6, 71, 153)], { cykle: C.podziel, lek: C.nazwaLeku, tygodnie: (a, b) => K.tygodnieOceny(a, b)?.tygodnie ?? null,
        bmi: B.bmi, dorosly: B.dorosly, bmiSds: (a) => B.policz(a)?.sds ?? null, thresholds: [], populacja });
      return [z(g.deltaSds), o.child, Object.values(o.windows).filter(Boolean).map((w) => z(w.bmiSds)).filter((x) => x !== null)];
    });
    const ds = licz('DS'), ogolna = licz('OGOLNA');
    expect(ds[0]).toBeGreaterThan(0);
    expect(ogolna[0]).toBeLessThan(0);
    expect([ds[2].length, ogolna[2].length]).toEqual([1, 1]);
    expect(ds[2]).not.toEqual(ogolna[2]);
    for (const nieznana of [null, undefined]) expect(licz(nieznana)).toEqual([null, true, []]);
  });

  it('strona bez modułu rozpoznań (populacja nieznana): 18–19 lat bez podziału na dzieci i dorosłych, a statystyka to liczy', () => {
    const L = okno.VildaPatientsList, B = okno.VildaBmi, C = okno.VildaCykleLeczenia;
    const osoba = (lat, populacja) => ({ id: `${lat}`, ob: L.obesityPatient({ user: { sex: 'F' } }, [{ type: 'start', dateISO: '2026-05-20', ageYears: lat, ageMonths: 0, weight: 90, height: 160 }],
      { cykle: C.podziel, lek: () => 'Lek', tygodnie: () => null, bmi: B.bmi, dorosly: B.dorosly, thresholds: [], populacja }) });
    const licz = (populacja) => { const k = L.obesityCohort([17, 18, 19, 20].map((lat) => osoba(lat, populacja))); return [k.treated, k.children, k.adults, k.ageUnknown]; };
    expect(licz(null)).toEqual([4, 1, 1, 2]);
    expect(licz('OGOLNA')).toEqual([4, 1, 3, 0]);
    expect(licz('DS')).toEqual([4, 3, 1, 0]);
  });
});
