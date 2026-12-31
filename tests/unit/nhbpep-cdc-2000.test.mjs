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
const BP = zrodlo('bp_module.js'), DANE = zrodlo('vilda_growth_reference_data.js'), HTN = zrodlo('hypertension_therapy.js');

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
// Wiersze pliku https://www.cdc.gov/growthcharts/data/zscore/lenageinf.csv (długość ciała mierzona na leżąco), te same kolumny.
const CDC_DLUGOSC = [
  [1, 11.5, -0.902800887, 74.92129717, 0.038615501, 69.83200143, 70.43397431, 71.38045547, 73.01711846, 74.92129717, 76.92224328, 78.81201697, 79.98578218, 80.76602067],
  [1, 12.5, -0.753908107, 76.11837536, 0.038703461, 70.91087824, 71.52941204, 72.50054958, 74.17581483, 76.11837536, 78.15195849, 80.06520155, 81.24990316, 82.03585474],
  [1, 15.5, -0.291974772, 79.4273405, 0.039063356, 73.8583906, 74.5287119, 75.57634333, 77.36973004, 79.4273405, 81.55620169, 83.53567593, 84.75006241, 85.55094704],
  [1, 18.5, 0.165304169, 82.40543643, 0.039494365, 76.47095628, 77.19523002, 78.32168023, 80.23453383, 82.40543643, 84.62514968, 86.66541349, 87.90595157, 88.71949558],
  [1, 21.5, 0.600544631, 85.13269658, 0.039946388, 78.83308172, 79.61270882, 80.81918694, 82.85129371, 85.13269658, 87.43878685, 89.53533266, 90.79950901, 91.62428129],
  [1, 22.5, 0.739438953, 85.9956488, 0.040097181, 79.57484556, 80.37315285, 81.6064575, 83.67811296, 85.9956488, 88.32957471, 90.44401549, 91.71563468, 92.54392389],
  [1, 23.5, 0.875000447, 86.8381751, 0.04024706, 80.29655659, 81.11363482, 82.37380806, 84.48487091, 86.8381751, 89.19947894, 91.33142741, 92.6103075, 93.44202663],
  [1, 24.5, 1.00720807, 87.66160934, 0.040395626, 80.9995873, 81.83551818, 83.12258949, 85.27290404, 87.66160934, 90.04984549, 92.19893497, 93.48490873, 94.31998042],
  [2, 11.5, 1.532852892, 73.1850104, 0.03929642, 67.66371146, 68.36924855, 69.44813905, 71.23128342, 73.1850104, 75.11132946, 76.82282345, 77.83742285, 78.49256622],
  [2, 12.5, 1.51550947, 74.39564379, 0.039369875, 68.77612694, 69.49379917, 70.5914881, 72.40632639, 74.39564379, 76.35790617, 78.10201973, 79.13625191, 79.80418693],
  [2, 15.5, 1.426006009, 77.75700986, 0.039674542, 71.85807481, 72.60914323, 73.75923909, 75.66416403, 77.75700986, 79.82612621, 81.66903345, 82.76350174, 83.47098066],
  [2, 18.5, 1.307609654, 80.79851532, 0.040048084, 74.63907612, 75.42012252, 76.61796557, 78.60677999, 80.79851532, 82.9721104, 84.91352766, 86.06887316, 86.81662924],
  [2, 21.5, 1.179594365, 83.59532461, 0.040449904, 77.19055854, 77.9991046, 79.24119737, 81.30892951, 83.59532461, 85.87054197, 87.9090764, 89.12499925, 89.91305149],
  [2, 22.5, 1.136564448, 84.48233206, 0.040586283, 77.99868072, 78.81595272, 80.07215803, 82.16524937, 84.48233206, 86.79076712, 88.8612716, 90.09723454, 90.89865612],
  [2, 23.5, 1.093731947, 85.34923624, 0.040723015, 78.78800783, 79.61381456, 80.88385147, 83.00187362, 85.34923624, 87.69056226, 89.79281852, 91.04872752, 91.86347264],
  [2, 24.5, 1.051272912, 86.1973169, 0.040859727, 79.55974326, 80.39390918, 81.67751732, 83.82006698, 86.1973169, 88.57120953, 90.70499153, 91.98074369, 92.80875921],
];
const CENTYLE_Z = [-1.880794, -1.644854, -1.281552, -0.674490, 0, 0.674490, 1.281552, 1.644854, 1.880794];
const tabliceCdc = () => { const okno = {}; new Function('window', DANE)(okno); return okno.VildaCdc2000Data; };
const plec = (sex) => (sex === 1 ? 'M' : 'F');

// Strona z polami formularza. `siatka` i `sds` udają wybór siatek i silnik oceny wzrastania (także populację pacjenta):
// po zmianie nie mogą mieć wpływu na normy NHBPEP.
function strona({ siatka = 'OLAF', sds = 0, pola = {}, nhbpep = true, tablice = true } = {}) {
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
  vm.createContext(okno);
  if (tablice) vm.runInContext(DANE, okno);
  vm.runInContext(BP, okno);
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
    const T = tabliceCdc().stature;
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
    for (const p of [['M', 11.99, 75], ['F', 6, 66], ['M', 216.01, 176], ['X', 120, 138], [undefined, 120, 138], ['M', NaN, 138], ['M', null, 138],
      ['M', 120, 0], ['M', 120, -5], ['M', 120, null], ['M', 120, NaN], ['M', 120, Infinity]]) {
      expect(api.heightSdsCdc2000(...p), JSON.stringify(p)).toBeNull();
    }
  });
});

describe('Tablice CDC 2000 są danymi, nie częścią silnika', () => {
  it('silnik bierze źródło z argumentu, a domyślnie z pliku danych; źródło niesie nazwę, populację i zakres wieku', () => {
    const zrodloCdc = tabliceCdc();
    expect(zrodloCdc).toMatchObject({ id: 'CDC_2000', population: 'USA', method: 'LMS', ageRangeMonths: [12, 216] });
    const bez = strona({ tablice: false }).api;
    expect(bez.heightSdsCdc2000('M', 120, 138, zrodloCdc)).toBe(api.heightSdsCdc2000('M', 120, 138));
    expect(bez.heightSdsCdc2000('F', 18, 80, zrodloCdc)).toBe(api.heightSdsCdc2000('F', 18, 80));
  });

  it('bez pliku danych nie ma centyla ani SDS, nigdy z = 0, a ekran mówi dlaczego', () => {
    const { api: bez, wynik } = strona({ tablice: false });
    expect(bez.heightSdsCdc2000('M', 120, 138)).toBeNull();
    expect(wynik()).toContain('Nie policzono SDS wzrostu');
  });

  it('każda strona z modułem ciśnienia wczytuje wcześniej plik danych', () => {
    for (const plik of ['index.html', 'docpro.html']) {
      const html = zrodlo(plik), dane = html.search(/<script[^>]+src="vilda_growth_reference_data\.js/);
      expect(dane, plik).toBeGreaterThan(-1);
      expect(html.search(/<script[^>]+src="bp_module\.js/), plik).toBeGreaterThan(dane);
    }
    const strony = fs.readdirSync(korzen).filter((p) => p.endsWith('.html') && /src="bp_module\.js/.test(zrodlo(p)));
    expect(strony.sort()).toEqual(['docpro.html', 'index.html']);
  });
});

describe('Tablica CDC 2000 length-for-age (12-24 mies.)', () => {
  const lms = (tablica, sex, wiek) => {
    const w = tablica.filter((r) => r[0] === sex), b = w.findIndex((r) => r[1] >= wiek), [a, c] = [w[b - 1] ?? w[b], w[b]];
    const t = a === c ? 0 : (wiek - a[1]) / (c[1] - a[1]);
    return [2, 3, 4].map((k) => a[k] + t * (c[k] - a[k]));
  };
  const sds = ([L, M, S], h) => ((h / M) ** L - 1) / (L * S);

  it('odtwarza centyle P3-P97 z pliku CDC dla obu płci', () => {
    for (const [sex, wiek, , , , ...centyle] of CDC_DLUGOSC) {
      if (wiek < 12 || wiek >= 24) continue;
      centyle.forEach((dlugosc, i) => {
        expect(api.heightSdsCdc2000(plec(sex), wiek, dlugosc), `${plec(sex)} ${wiek} mies.`).toBeCloseTo(CENTYLE_Z[i], 5);
      });
    }
  });

  it('każda liczba L, M, S jest równa liczbie z pliku CDC (skrót 28 wierszy, 11,5-24,5 mies.)', () => {
    const T = tabliceCdc().length;
    const wiersze = ['M', 'F'].flatMap((p) => T[p].L.map((L, i) => [L, T[p].M[i], T[p].S[i]]));
    expect(wiersze).toHaveLength(28);
    for (const [sex, wiek, L, M, S] of CDC_DLUGOSC) expect(wiersze[(sex - 1) * 14 + wiek - 11.5]).toEqual([L, M, S]);
    expect(createHash('sha256').update(JSON.stringify(wiersze)).digest('hex')).toBe('adc14fd0c1f5b031007ba05f8496cc8469512d7a5d1e245a01563ac182c21043');
  });

  it('granica 12 mies.: poniżej brak wyniku, od 12 mies. średnia sąsiednich węzłów tablicy długości', () => {
    for (const [sex, h] of [[1, 75], [2, 73]]) {
      expect(api.heightSdsCdc2000(plec(sex), 11.999, h)).toBeNull();
      expect(api.heightSdsCdc2000(plec(sex), 12, h)).toBeCloseTo(sds(lms(CDC_DLUGOSC, sex, 12), h), 9);
    }
  });

  it('granica 24 mies.: przed nią tablica długości, od niej wzrostu; skok równa się różnicy tablic CDC', () => {
    for (const [sex, h] of [[1, 86], [1, 80], [2, 85], [2, 92]]) {
      const przed = api.heightSdsCdc2000(plec(sex), 23.99, h), po = api.heightSdsCdc2000(plec(sex), 24, h);
      const [dlugosc, wzrost] = [sds(lms(CDC_DLUGOSC, sex, 23.99), h), sds(lms(CDC, sex, 24), h)];
      expect(przed).toBeCloseTo(dlugosc, 9);
      expect(po).toBeCloseTo(wzrost, 9);
      expect(po - przed).toBeCloseTo(wzrost - dlugosc, 9);
      expect(po - przed).toBeGreaterThan(0.1); // długość na leżąco jest o ok. 0,8 cm większa niż wzrost na stojąco
      expect(po - przed).toBeLessThan(0.35);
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
  const kawalek = HTN.slice(HTN.indexOf('function wiekLataMianownik('), HTN.indexOf('function ke('));
  const modul = (window) => new Function('window', 'normalCDF', 'calcPercentileStats', `${kawalek}return{Zht,Re,Se,Ee};`)(
    window, () => 0.5, () => ({ sd: 1.6, percentile: 95 }));

  it('progi biorą SDS CDC z modułu ciśnienia, a hSDS oceny wzrastania zostaje z siatki aplikacji', () => {
    const dane = { sex: 'F', ageYears: 2.5, heightCm: 84 }, m = modul({ bpModuleApi: api });
    expect(m.Zht(dane)).toBe(api.heightSdsCdc2000('F', 30, 84));
    expect(m.Zht(dane)).toBeLessThan(-1);
    expect(m.Se(dane).sd).toBe(1.6);
    expect(m.Re(2.5, 'F', m.Zht(dane)).sbp95).toBeLessThan(m.Re(2.5, 'F', 1.6).sbp95);
  });

  // Tabele 3 (chłopcy) i 4 (dziewczęta) raportu, s. 10 i 12: wiersze P50, P90, P95, P99 dla wieku 1 i 2 lat; kolumny to wzrost
  // na 5., 10., 25., 50., 75., 90. i 95. centylu, najpierw skurczowe, potem rozkurczowe. Raport obcina ułamki mm Hg w dół.
  const Z_WZROSTU = [-1.645, -1.28, -0.68, 0, 0.68, 1.28, 1.645]; // wartości z przypisu pod tabelami
  it.each([
    ['M', 1, [
      [80, 81, 83, 85, 87, 88, 89, 34, 35, 36, 37, 38, 39, 39],
      [94, 95, 97, 99, 100, 102, 103, 49, 50, 51, 52, 53, 53, 54],
      [98, 99, 101, 103, 104, 106, 106, 54, 54, 55, 56, 57, 58, 58],
      [105, 106, 108, 110, 112, 113, 114, 61, 62, 63, 64, 65, 66, 66]]],
    ['M', 2, [
      [84, 85, 87, 88, 90, 92, 92, 39, 40, 41, 42, 43, 44, 44],
      [97, 99, 100, 102, 104, 105, 106, 54, 55, 56, 57, 58, 58, 59],
      [101, 102, 104, 106, 108, 109, 110, 59, 59, 60, 61, 62, 63, 63],
      [109, 110, 111, 113, 115, 117, 117, 66, 67, 68, 69, 70, 71, 71]]],
    ['F', 1, [
      [83, 84, 85, 86, 88, 89, 90, 38, 39, 39, 40, 41, 41, 42],
      [97, 97, 98, 100, 101, 102, 103, 52, 53, 53, 54, 55, 55, 56],
      [100, 101, 102, 104, 105, 106, 107, 56, 57, 57, 58, 59, 59, 60],
      [108, 108, 109, 111, 112, 113, 114, 64, 64, 65, 65, 66, 67, 67]]],
    ['F', 2, [
      [85, 85, 87, 88, 89, 91, 91, 43, 44, 44, 45, 46, 46, 47],
      [98, 99, 100, 101, 103, 104, 105, 57, 58, 58, 59, 60, 61, 61],
      [102, 103, 104, 105, 107, 108, 109, 61, 62, 62, 63, 64, 65, 65],
      [109, 110, 111, 112, 114, 115, 116, 69, 69, 70, 70, 71, 72, 72]]],
  ])('progi równe gotowym tabelom raportu: %s, wiek %i', (sex, wiek, tabela) => {
    const progi = Z_WZROSTU.map((z) => modul({ bpModuleApi: api }).Re(wiek, sex, z));
    const wiersze = ['Mu', '90', '95', '99'].map((p) => ['sbp', 'dbp'].flatMap((c) => progi.map((t) => Math.floor(t[c + p]))));
    expect(wiersze).toEqual(tabela);
  });

  it('w dniu 3. urodzin progi są takie same jak w module ciśnienia, a tuż przed nim bez skoku', () => {
    const { Re, Zht } = modul({ bpModuleApi: api });
    for (const [sex, heightCm] of [['M', 88], ['M', 96], ['M', 104], ['F', 86], ['F', 94], ['F', 102]]) {
      const z = Zht({ sex, ageYears: 3, heightCm }), t = Re(3, sex, z);
      const p = api.computePediatricBp({ ageYears: 3, sex, heightCm, sbp: 100, dbp: 60 }).thresholds;
      const tuzPrzed = Re(2.999, sex, Zht({ sex, ageYears: 2.999, heightCm }));
      for (const k of ['sbp90', 'sbp95', 'sbp99', 'dbp90', 'dbp95', 'dbp99']) {
        expect(t[k]).toBeCloseTo(p[k], 9);
        expect(Math.abs(tuzPrzed[k] - t[k])).toBeLessThan(0.05);
      }
    }
  });

  it('progi tylko dla 1-18 lat, znanej płci i policzonego SDS; karta ciśnienia dalej zaczyna normy od 3 lat', () => {
    const { Re } = modul({ bpModuleApi: api });
    for (const zle of [[0.999, 'M', 0], [0, 'F', 0], [18.01, 'M', 0], [null, 'M', 0], [2, null, 0], [2, 'M', null], [2, 'M', NaN]]) {
      expect(Re(...zle), JSON.stringify(zle)).toBeNull();
    }
    for (const w of [undefined, {}, { bpModuleApi: {} }]) expect(modul(w).Re(2, 'M', 0)).toBeNull();
    const mlodsze = { ageYears: 2.99, sex: 'M', heightCm: 95 };
    expect(api.computePediatricBp({ ...mlodsze, sbp: 125, dbp: 80 }).ok).toBe(false);
    expect(api.getPediatricBpReference(mlodsze).ok).toBe(false);
    expect(api.buildPressurePreview({ ...mlodsze, heightRaw: '95', sbpRaw: '125', dbpRaw: '80' }).status).toBe('unavailable');
  });

  it('bez modułu ciśnienia albo poza zakresem 1-18 lat nie ma SDS, więc nie ma progów z innej siatki', () => {
    const dane = { sex: 'F', ageYears: 10, heightCm: 132 };
    for (const w of [undefined, {}, { bpModuleApi: {} }]) expect(modul(w).Zht(dane)).toBeNull();
    const m = modul({ bpModuleApi: api });
    for (const zle of [{ ...dane, ageYears: 0.9 }, { ...dane, ageYears: null }, { ...dane, heightCm: null }, { ...dane, sex: null }]) expect(m.Zht(zle)).toBeNull();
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

  // Dzieci z tabeli przyjętej przez właściciela 2026-12-30. Progi i oceny policzył osobny program (Python) z plików CDC
  // i tabeli B-1 raportu. P90/P95/P99 skurczowe, potem rozkurczowe.
  const [NORMA, WYSOKIE, I, II] = ['Prawidłowe (<90.', 'Wysokie prawidłowe', 'Nadciśnienie (I stopień)', 'Nadciśnienie (II stopień)'];
  it.each([
    ['M', 1, 0, 76, 98, 50, [100, 104, 111], [52, 57, 65], NORMA],
    ['M', 1, 0, 76, 100, 58, [100, 104, 111], [52, 57, 65], I],
    ['F', 1, 0, 74, 105, 56, [100, 104, 111], [54, 58, 66], I],
    ['M', 1, 6, 80, 100, 62, [99, 103, 111], [54, 58, 66], I],
    ['F', 1, 6, 80, 108, 58, [101, 105, 112], [57, 61, 68], I],
    ['M', 1, 6, 80, 125, 80, [99, 103, 111], [54, 58, 66], II],
    ['F', 1, 6, 76, 118, 70, [99, 102, 109], [56, 60, 67], II],
    ['M', 1, 11, 85, 108, 66, [101, 105, 112], [56, 60, 68], I],
    ['M', 2, 0, 87, 106, 64, [103, 107, 114], [57, 62, 70], I],
    ['F', 2, 0, 85, 108, 66, [102, 106, 113], [59, 63, 71], I],
    ['M', 2, 6, 91, 112, 72, [104, 108, 115], [59, 64, 72], I],
    ['F', 2, 6, 90, 107, 60, [103, 106, 114], [61, 65, 73], I],
    ['F', 1, 6, 76, 100, 55, [99, 102, 109], [56, 60, 67], WYSOKIE],
    // Wysoki chłopiec: próg II stopnia to 125,6 mm Hg. Dawny wzór dawał 124,3, czyli II stopień.
    ['M', 2, 11, 102, 125, 60, [109, 113, 121], [64, 68, 76], I],
  ])('od 1 roku do 3 lat progi i ocena jak w raporcie: %s, %i l. %i mies., %i cm, %i/%i', (sex, age, ageMonths, height, sbp, dbp, s, d, ocena) => {
    const tekst = zalecenia({ sex, age, ageMonths, height, sbp, dbp });
    expect(tekst).toContain(`${sbp}/${dbp} mm Hg → ${ocena}`);
    for (const [skrot, p] of [['SBP', s], ['DBP', d]]) {
      expect(tekst).toMatch(new RegExp(`${skrot} ~\\d+\\. centyl \\(P90≈${p[0]}, P95≈${p[1]}, P99≈${p[2]} mm Hg\\)`));
    }
    expect(tekst).toContain('Szybka ścieżka kliniczna');
    expect(tekst).not.toContain('Nie policzono SDS');
  });

  it('poniżej 1 roku moduł mówi, że nie ma centyla, oceny ani zaleceń, i nie każe sprawdzać poprawnych danych', () => {
    for (const dziecko of [{ age: 0, ageMonths: 11, height: 75 }, { age: 0, ageMonths: 6, height: 68 }]) {
      const tekst = zalecenia(dziecko);
      expect(tekst).toContain('normy ciśnienia zaczynają się od ukończenia 1. roku życia');
      expect(tekst).toContain('125/80 mm Hg — bez centyli moduł nie podaje oceny (np. stopnia nadciśnienia) ani zaleceń.');
      expect(tekst).toContain('konsultację pediatryczną');
      expect(tekst.toLowerCase()).not.toContain('sprawdź');
      expect(tekst).not.toContain('potrzebne są');
      expect(tekst).not.toMatch(/II stopień|SBP ~|Szybka ścieżka/);
    }
  });

  it('przy braku wzrostu lub płci od 1 roku prosi o sprawdzenie danych', () => {
    for (const dziecko of [{ age: 10, height: '' }, { age: 1, ageMonths: 6, height: '' }, { age: 2, ageMonths: 6, height: 90, sex: '' }]) {
      const tekst = zalecenia(dziecko);
      expect(tekst).toContain('(sprawdź płeć, wiek i wzrost; normy obejmują wiek 1–18 lat)');
      expect(tekst).toContain('Dla pediatrii potrzebne są: płeć, wiek i wzrost');
      expect(tekst).not.toContain('Szybka ścieżka');
    }
  });
});
