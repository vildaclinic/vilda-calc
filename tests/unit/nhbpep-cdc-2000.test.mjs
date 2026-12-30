import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// P-RR-CDC (decyzja właściciela 2026-12-30): normy ciśnienia NHBPEP (Fourth Report, Appendix B, krok 1) wymagają SDS
// wzrostu z siatek CDC 2000. Wcześniej wynik zależał od siatki wybranej do oceny wzrastania, a u pacjenta z zespołem
// Downa od siatki Zemel. Wszystkie osoby w teście są fikcyjne.
const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const zrodlo = (plik) => fs.readFileSync(path.join(korzen, plik), 'utf8');
const BP = zrodlo('bp_module.js'), HTN = zrodlo('hypertension_therapy.js');

// Wiersze pliku https://www.cdc.gov/growthcharts/data/zscore/statage.csv przepisane bez zmian:
// Sex, Agemos, L, M, S, P3, P5, P10, P25, P50, P75, P90, P95, P97.
const CDC = [
  [1, 24, 0.941523967, 86.45220101, 0.040321528, 79.91084447, 80.72977321, 81.99171445, 84.10289217, 86.45220101, 88.80524943, 90.92619137, 92.19687928, 93.02265441],
  [1, 36.5, -0.390918369, 95.27359106, 0.04053412, 88.37863651, 89.20472611, 90.49788649, 92.71755946, 95.27359106, 97.92869928, 100.4071992, 101.9323762, 102.940182],
  [1, 66.5, 1.255402281, 112.4295761, 0.043180513, 103.1999595, 104.3690418, 106.1627011, 109.1427246, 112.4295761, 115.6920629, 118.6084238, 120.3449993, 121.4693629],
  [1, 96.5, 0.455267507, 128.1237104, 0.045127088, 117.4999879, 118.8052553, 120.830485, 124.2562127, 128.1237104, 132.0558684, 135.6503652, 137.8267001, 139.2501934],
  [1, 120.5, 0.505564115, 138.8234114, 0.047610108, 126.6677753, 128.1624542, 130.4809221, 134.4008357, 138.8234114, 143.3167691, 147.421432, 149.9053151, 151.5294179],
  [1, 143.5, 0.416777012, 148.7917006, 0.04987865, 135.2131887, 136.8750919, 139.4572873, 143.8349727, 148.7917006, 153.8466466, 158.4806894, 161.2924091, 163.133893],
  [1, 144.5, 0.420919142, 149.3088178, 0.049947823, 135.6621289, 137.3326017, 139.9279871, 144.3276874, 149.3088178, 154.3880792, 159.0439098, 161.8686162, 163.7185106],
  [1, 150.5, 0.531951655, 152.6623878, 0.050273285, 138.5476617, 140.2831346, 142.9751899, 147.5268957, 152.6623878, 157.8800378, 162.6461885, 165.5302497, 167.4159536],
  [1, 180.5, 2.205180153, 170.139255, 0.045889585, 154.6055622, 156.6565818, 159.7529343, 164.7712603, 170.139255, 175.310506, 179.8124447, 182.4428851, 184.1269767],
  [1, 216.5, 1.399999187, 176.1850208, 0.04064364, 162.501063, 164.2423904, 166.9093676, 171.3282079, 176.1850208, 180.9888527, 185.2692255, 187.8120038, 189.4560086],
  [2, 24, 1.07244896, 84.97555512, 0.040791394, 78.43754166, 79.25981989, 80.52476467, 82.63523563, 84.97555512, 87.31121356, 89.40951159, 90.66354871, 91.47728689],
  [2, 36.5, 0.54198094, 94.21335709, 0.042017509, 86.90307328, 87.80528157, 89.20284893, 91.56065781, 94.21335709, 96.9007148, 99.34898744, 100.8275527, 101.7931359],
  [2, 66.5, -0.159197885, 111.4875806, 0.044652942, 102.5639698, 103.6367221, 105.3140925, 108.1876502, 111.4875806, 114.9047572, 118.0845041, 120.03622, 121.3237564],
  [2, 96.5, -0.079283065, 127.8262759, 0.045968169, 117.2736916, 118.5443251, 120.5300007, 123.92854, 127.8262759, 131.8566506, 135.6015364, 137.8974887, 139.411004],
  [2, 120.5, 0.284748919, 138.2111552, 0.048704503, 125.9599043, 127.4524005, 129.7752299, 133.7239135, 138.2111552, 142.8050794, 147.0322225, 149.6043767, 151.2919534],
  [2, 143.5, 1.274006058, 150.8936469, 0.048944504, 136.8191174, 138.6058289, 141.3447662, 145.8893375, 150.8936469, 155.8528786, 160.2796226, 162.9128551, 164.6167234],
  [2, 144.5, 1.303044695, 151.4865636, 0.048599314, 137.4380555, 139.2235689, 141.9594471, 146.4957662, 151.4865636, 156.4280126, 160.8353311, 163.4554684, 165.1502647],
  [2, 150.5, 1.358162799, 154.755501, 0.046198356, 141.0884738, 142.8282787, 145.4925187, 149.9058698, 154.755501, 159.5512908, 163.8238923, 166.3618445, 168.0026622],
  [2, 180.5, 0.895569834, 161.8979913, 0.040083845, 149.7416255, 151.2611287, 153.6039864, 157.5271178, 161.8979913, 166.281224, 170.236624, 172.6083849, 174.1505102],
  [2, 216.5, 1.047571238, 163.1307866, 0.039687311, 150.9318778, 152.464695, 154.8235077, 158.7611821, 163.1307866, 167.4948296, 171.4179802, 173.7637802, 175.2864101],
];
const CENTYLE_Z = [-1.880794, -1.644854, -1.281552, -0.674490, 0, 0.674490, 1.281552, 1.644854, 1.880794];
const plec = (sex) => (sex === 1 ? 'M' : 'F');

// Strona z polami formularza. `siatka` i `sds` udają wybór siatek i silnik oceny wzrastania (także populację pacjenta):
// po zmianie nie mogą mieć wpływu na normy NHBPEP.
function strona({ siatka = 'OLAF', sds = 0, pola = {}, nhbpep = true } = {}) {
  const wartosci = { age: '10', ageMonths: '0', sex: 'F', height: '132', bpSystolic: '116', bpDiastolic: '65', heartRate: '', ...pola };
  const wezly = {};
  for (const [id, value] of Object.entries(wartosci)) wezly[id] = { value, style: {}, dataset: {}, addEventListener() {} };
  wezly.bpDataToggle = { checked: nhbpep, dataset: { manual: '1' }, style: {}, addEventListener() {} };
  wezly.bpResult = { textContent: '', classList: { add() {}, remove() {} } };
  const start = [];
  const okno = {
    document: { getElementById: (id) => wezly[id] || null }, console, bmiSource: siatka,
    advHistoryGetPreferredSource: () => siatka, clearPulse() {}, applyPulse() {},
    getAgeDecimal: () => Number(wartosci.age) + Number(wartosci.ageMonths) / 12,
    vildaOnReady: (_nazwa, f) => start.push(f), VildaSdsWzrostu: { policz: () => ({ sds }) },
  };
  okno.window = okno;
  vm.runInNewContext(BP, okno);
  start.forEach((f) => f());
  return { okno, api: okno.bpModuleApi, wynik: () => wezly.bpResult.textContent };
}
const { api } = strona();

describe('Tablica CDC 2000 stature-for-age', () => {
  it('odtwarza centyle P3-P97 z pliku CDC dla obu płci', () => {
    for (const [sex, wiek, , , , ...centyle] of CDC) {
      if (wiek > 216) continue;
      centyle.forEach((wzrost, i) => {
        expect(api.heightSdsCdc2000(plec(sex), wiek, wzrost), `${plec(sex)} ${wiek} mies.`).toBeCloseTo(CENTYLE_Z[i], 5);
      });
    }
  });

  it('każda liczba L, M, S jest równa liczbie z pliku CDC (skrót 388 wierszy, 24-216,5 mies.)', () => {
    const od = BP.indexOf('const CDC_2000_STATURE'), kon = BP.indexOf('\n};', od) + 3;
    const T = new Function(`${BP.slice(od, kon)}return CDC_2000_STATURE;`)();
    const wiersze = ['M', 'F'].flatMap((p) => T[p].L.map((L, i) => [L, T[p].M[i], T[p].S[i]]));
    expect(wiersze).toHaveLength(388);
    for (const [sex, wiek, L, M, S] of CDC) {
      expect(wiersze[(sex - 1) * 194 + (wiek === 24 ? 0 : wiek - 23.5)]).toEqual([L, M, S]);
    }
    expect(createHash('sha256').update(JSON.stringify(wiersze)).digest('hex')).toBe('a2ee127e284cc0afefc96f61a454d8fd8da360bd19a1327bf89002d9030d4c3c');
  });

  it('między punktami interpoluje L, M i S liniowo, dla dokładnego wieku', () => {
    for (const sex of [1, 2]) {
      const [a, b] = CDC.filter((w) => w[0] === sex && (w[1] === 143.5 || w[1] === 144.5));
      for (const wiek of [143.75, 144, 144.3]) {
        const [L, M, S] = [2, 3, 4].map((k) => a[k] + (wiek - 143.5) * (b[k] - a[k]));
        for (const h of [130, M, 165]) {
          expect(api.heightSdsCdc2000(plec(sex), wiek, h)).toBeCloseTo(((h / M) ** L - 1) / (L * S), 9);
        }
      }
    }
  });

  it('liczy przy L przechodzącym przez zero (chłopcy, ok. 32 mies.) bez skoku', () => {
    // Węzły CDC: 31,5 mies. L=0,069444521 i 32,5 mies. L=-0,029720564.
    const zero = 31.5 + 0.069444521 / (0.069444521 + 0.029720564);
    const [przed, w, po] = [zero - 1e-4, zero, zero + 1e-4].map((m) => api.heightSdsCdc2000('M', m, 100));
    expect(w).toBeGreaterThan(1);
    expect(Math.abs(przed - w)).toBeLessThan(1e-3);
    expect(Math.abs(po - w)).toBeLessThan(1e-3);
  });

  it('poza zakresem i przy złych danych nie ma wyniku, nigdy z = 0', () => {
    for (const p of [['M', 23.99, 86], ['M', 216.01, 176], ['X', 120, 138], [undefined, 120, 138], ['M', NaN, 138], ['M', null, 138],
      ['M', 120, 0], ['M', 120, -5], ['M', 120, null], ['M', 120, NaN], ['M', 120, Infinity]]) {
      expect(api.heightSdsCdc2000(...p), JSON.stringify(p)).toBeNull();
    }
  });
});

describe('Normy NHBPEP z SDS wzrostu CDC 2000', () => {
  const licz = (o, a = api) => a.computePediatricBp({ datasetChoice: 'NHBPEP', ...o });

  it('odtwarza przykład z raportu: chłopiec 12 lat, z = 1,28, 120 mm Hg to 83,7. centyl', () => {
    const [a, b] = CDC.filter((w) => w[0] === 1 && (w[1] === 143.5 || w[1] === 144.5));
    const [L, M, S] = [2, 3, 4].map((k) => (a[k] + b[k]) / 2);
    const wynik = licz({ ageYears: 12, sex: 'M', heightCm: M * (1 + L * S * 1.28) ** (1 / L), sbp: 120, dbp: 70 });
    expect(wynik.zht).toBeCloseTo(1.28, 6);
    expect(wynik.percSbp).toBeCloseTo(83.7, 0);
    expect(wynik.zSbp).toBeCloseTo(0.984, 3);
  });

  // Oczekiwane liczby policzył osobny program (Python) wprost z pliku CDC i współczynników tabeli B-1.
  it.each([
    ['dziewczynka 10 lat, 132 cm', { ageYears: 10, sex: 'F', heightCm: 132, sbp: 116, dbp: 65 }, 93.4, 'high'],
    ['chłopiec 8 lat, 118 cm', { ageYears: 8, sex: 'M', heightCm: 118, sbp: 112, dbp: 70 }, 95.4, 'stage1'],
    ['chłopiec 5 lat, 100 cm', { ageYears: 5, sex: 'M', heightCm: 100, sbp: 106, dbp: 64 }, 93.6, 'high'],
  ])('%s', (_opis, dane, centyl, ocena) => {
    const wynik = licz(dane);
    expect(Math.round(wynik.percSbp * 10) / 10).toBe(centyl);
    expect(wynik.severity).toBe(ocena);
  });

  it('granice 36 i 216 mies. liczą się, a poza nimi norm nie ma', () => {
    for (const ageYears of [3, 18]) expect(licz({ ageYears, sex: 'F', heightCm: ageYears === 3 ? 94 : 163, sbp: 100, dbp: 60 }).ok).toBe(true);
    for (const ageYears of [2.99, 18.01]) expect(licz({ ageYears, sex: 'F', heightCm: 120, sbp: 100, dbp: 60 }).ok).toBe(false);
  });

  // Zemel (zespół Downa) działał przez ten sam silnik SDS, stąd osobna, wyraźnie wyższa wartość.
  const SIATKI = [['OLAF', -1.2], ['WHO', -0.9], ['PALCZEWSKA', -1.1], ['OLAF', 1.6]];
  it('każde wejście daje ten sam wynik przy OLAF, WHO, Palczewskiej i zespole Downa', () => {
    for (const nhbpep of [true, false]) {
      const wyniki = SIATKI.map(([siatka, sds]) => {
        const s = strona({ siatka, sds, nhbpep });
        const dane = { ageYears: 10, sex: 'F', heightCm: 132, sbp: 116, dbp: 65 };
        return JSON.stringify([
          s.wynik(), s.okno.percSbp, s.okno.percDbp, s.okno.zSbp, s.okno.zDbp,
          s.api.buildPressurePreview({ ...s.api.readPreviewContext(), sbpRaw: '116', dbpRaw: '65' }),
          s.api.computePediatricBp(dane), s.api.getPediatricBpReference(dane),
        ]);
      });
      expect(new Set(wyniki).size).toBe(1);
      expect(wyniki[0]).toContain('centyl');
    }
  });

  it('ekran, podgląd, wynik i normy raportu są ze sobą zgodne', () => {
    const s = strona({ sds: 1.6 }), dane = { ageYears: 10, sex: 'F', heightCm: 132, sbp: 116, dbp: 65 };
    const wynik = s.api.computePediatricBp(dane), normy = s.api.getPediatricBpReference(dane).reference;
    expect(s.okno.percSbp).toBeCloseTo(wynik.percSbp, 9);
    expect(normy.sbpP90).toBeCloseTo(wynik.thresholds.sbp90, 9);
    expect(normy.dbpP95).toBeCloseTo(wynik.thresholds.dbp95, 9);
    expect(s.wynik()).toContain(`${Math.round(wynik.percSbp)}. centyl`);
    expect(s.wynik()).toContain('siatki CDC\u00A02000');
  });
});

describe('Moduł nadciśnienia: progi NHBPEP z tego samego SDS CDC', () => {
  const kawalek = HTN.slice(HTN.indexOf('const $e='), HTN.indexOf('function ke('));
  const modul = (window) => new Function('window', 'normInv', 'normalCDF', 'calcPercentileStats', `${kawalek}return{Zht,Re,Se};`)(
    window, (p) => ({ 0.9: 1.281552, 0.95: 1.644854, 0.99: 2.326348 })[p], () => 0.5, () => ({ sd: 1.6, percentile: 95 }));

  it('progi biorą SDS CDC z modułu ciśnienia, a hSDS oceny wzrastania zostaje z siatki aplikacji', () => {
    const dane = { sex: 'F', ageYears: 2.5, heightCm: 84 }, m = modul({ bpModuleApi: api });
    expect(m.Zht(dane)).toBe(api.heightSdsCdc2000('F', 30, 84));
    expect(m.Zht(dane)).toBeLessThan(-1);
    expect(m.Se(dane).sd).toBe(1.6);
    expect(m.Re(2.5, 'F', m.Zht(dane)).sbp95).toBeLessThan(m.Re(2.5, 'F', 1.6).sbp95);
  });

  it('bez modułu ciśnienia albo poza zakresem CDC nie ma SDS, więc nie ma progów z innej siatki', () => {
    const dane = { sex: 'F', ageYears: 10, heightCm: 132 };
    for (const w of [undefined, {}, { bpModuleApi: {} }]) expect(modul(w).Zht(dane)).toBeNull();
    const m = modul({ bpModuleApi: api });
    for (const zle of [{ ...dane, ageYears: 1.5 }, { ...dane, ageYears: null }, { ...dane, heightCm: null }, { ...dane, sex: null }]) expect(m.Zht(zle)).toBeNull();
  });
});

describe('Moduł nadciśnienia: to, co widzi użytkownik', () => {
  // Uruchamia cały moduł na atrapie strony i zwraca tekst do skopiowania (ta sama lista punktów co na ekranie).
  function zalecenia({ age, ageMonths = 0, height, sex = 'M', sbp = 125, dbp = 80 }) {
    const pola = { age, ageMonths, sex, height, weight: 11, htnSbp: sbp, htnDbp: dbp }, wezly = {};
    const wezel = (value = '') => ({
      value: String(value ?? ''), style: {}, dataset: {}, options: [], classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      zdarzenia: {}, addEventListener(typ, f) { this.zdarzenia[typ] = f; }, appendChild() {}, setAttribute() {}, closest: () => null, querySelector: () => null,
    });
    const okno = {
      console, innerWidth: 1200, setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, requestAnimationFrame() {},
      addEventListener() {}, getComputedStyle: () => ({ display: 'block' }), bpModuleApi: api, vildaOnReady: (_nazwa, f) => f(),
      normInv: (p) => ({ 0.9: 1.281552, 0.95: 1.644854, 0.99: 2.326348 })[p], normalCDF: (z) => 1 / (1 + Math.exp(-1.702 * z)),
      document: { body: wezel(), createElement: () => wezel(), getElementById: (id) => (wezly[id] ??= wezel(pola[id])) },
    };
    okno.window = okno;
    vm.runInNewContext(HTN, okno);
    wezly.htnSbp.zdarzenia.input();
    wezly.hypertensionCard.style.display = 'block';
    wezly.htnSbp.zdarzenia.input();
    return Object.values(wezly).map((w) => w.dataset.copyText).find(Boolean) || '';
  }

  it('od 2 lat jest ocena i zalecenia', () => {
    for (const dziecko of [{ age: 2, height: 87 }, { age: 2, ageMonths: 6, height: 90 }]) {
      const tekst = zalecenia(dziecko);
      expect(tekst).toContain('Nadciśnienie (II stopień)');
      expect(tekst).toContain('Szybka ścieżka kliniczna');
      expect(tekst).not.toContain('Nie policzono SDS');
    }
  });

  it('poniżej 2 lat moduł mówi, że nie ma centyla, oceny ani zaleceń, i nie każe sprawdzać poprawnych danych', () => {
    for (const dziecko of [{ age: 1, ageMonths: 6, height: 80 }, { age: 1, ageMonths: 11, height: 85 }]) {
      const tekst = zalecenia(dziecko);
      expect(tekst).toContain('siatki zaczynają się od 2 lat');
      expect(tekst).toContain('125/80 mm Hg — bez centyli moduł nie podaje oceny (np. stopnia nadciśnienia) ani zaleceń.');
      expect(tekst).toContain('konsultację pediatryczną');
      expect(tekst.toLowerCase()).not.toContain('sprawdź');
      expect(tekst).not.toContain('potrzebne są');
      expect(tekst).not.toMatch(/II stopień|SBP ~|Szybka ścieżka/);
    }
  });

  it('przy braku wzrostu lub płci od 2 lat prosi o sprawdzenie danych', () => {
    for (const dziecko of [{ age: 10, height: '' }, { age: 2, ageMonths: 6, height: 90, sex: '' }]) {
      const tekst = zalecenia(dziecko);
      expect(tekst).toContain('(sprawdź płeć, wiek i wzrost; siatki obejmują wiek 2–18 lat)');
      expect(tekst).toContain('Dla pediatrii potrzebne są: płeć, wiek i wzrost');
      expect(tekst).not.toContain('Szybka ścieżka');
    }
  });
});
