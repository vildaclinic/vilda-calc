import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { fictionalDevice, closeDevices } from '../support/care-plans-pr4-legacy-fixture.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// Etap 2b „Walidacji prognoz" (decyzja właściciela 2026-09-15). Eksport zbiorczy niósł jedną
// kolumnę `prognoza_cm` i nie mówił, że aplikacja cokolwiek z tą liczbą zrobiła: analityk
// dostawał wartość z publikacji i nie miał jak odróżnić metody użytej w konsensusie od
// wykluczonej bramką `GROWTH-PRED-DOBOR` ani zobaczyć kwoty korekty `GROWTH-PRED-BIAS`.
// Trzy nowe kolumny (`korekta_aplikacji_cm`, `w_konsensusie_cm`, `poza_konsensusem`) domykają
// to, co karta pokazuje przełącznikiem „Z publikacji / W konsensusie".
//
// Silniki podstawione stubami — test pilnuje SKŁADU pliku, nie wartości medycznych.
// Dane wyłącznie fikcyjne.

function load(win = {}) {
  win.calcPercentileStats = () => ({ sd: -2.1 });       // niskorosły chłopiec
  win.getChildLMS = () => [1, 177, 0.04];               // mediana wzrostu dorosłego
  win.calculateBayleyPinneauPrediction = () => ({ available: true, predictedAdultHeightCm: 176, errorBoundHalfWidthCm: 5.7 });
  win.calculateRWTPrediction = () => ({ available: true, predictedAdultHeightCm: 172, errorBoundHalfWidthCm: 4.9 });
  win.calculateReinehrCdgpPrediction = () => ({ available: true, predictedAdultHeightCm: 173 });
  win.calculateKhamisRochePrediction = () => ({ available: true, predictedAdultHeightCm: 170 });
  loadBrowserScript('vilda_blum_iss.js', win);
  loadBrowserScript('vilda_growth_card_c.js', win);
  loadBrowserScript('vilda_growth_prediction_validation_model.js', win);
  loadBrowserScript('vilda_growth_prediction_validation.js', win);
  return win.VildaGrowthPredictionValidation;
}

// Chłopiec z KOWD: wiek kostny ok. 2,5 roku za metrykalnym (Δ ≤ −24 mies. → korekta BP −2,0 cm
// i wykluczenie Khamis–Roche z konsensusu), wzrost ostateczny 171 cm w 18 l.
const measurements = [
  { ageMonths: 120, ageYears: 10, height: 125, weight: 25, boneAgeYears: 7.5 },
  { ageMonths: 144, ageYears: 12, height: 137, weight: 32, boneAgeYears: 9.5 },
  { ageMonths: 168, ageYears: 14, height: 148, weight: 40, boneAgeYears: 11.5 },
  { ageMonths: 192, ageYears: 16, height: 163, weight: 54, boneAgeYears: 14 },
];
const PAYLOAD = {
  user: { sex: 'M', age: 18, ageMonths: 216, height: 171, weight: 62 },
  advanced: { motherHeight: 158, fatherHeight: 172, boneAgeYears: 18, data: { measurements } },
};

const API = load();
const HEAD = API._cohortHead;
const kol = (n) => {
  const i = HEAD.indexOf(n);
  expect(i, `kolumna ${n} musi istnieć w nagłówku`).toBeGreaterThanOrEqual(0);
  return i;
};
const model = API.computeForPayload(PAYLOAD);
const rows = API._cohortRowsForEntry({ id: 'p1', name: 'Testowy Pacjent', model });
const wiersz = (metoda, ageMonths) => rows.filter(
  (r) => r[kol('metoda')] === metoda && r[kol('wiek_metr_mies')] === ageMonths)[0];

describe('Eksport zbiorczy — kolumny korekty aplikacji', () => {
  it('model liczy się i daje punkty do wyeksportowania', () => {
    expect(model.ok).toBe(true);
    expect(model.mode).toBe('validation');   // jest FH → tryb walidacji
    expect(rows.length).toBeGreaterThan(0);
  });

  it('nagłówek ma trzy nowe kolumny tuż za wartością z publikacji', () => {
    const i = kol('prognoza_cm');
    expect(HEAD[i + 1]).toBe('korekta_aplikacji_cm');
    expect(HEAD[i + 2]).toBe('w_konsensusie_cm');
    expect(HEAD[i + 3]).toBe('poza_konsensusem');
  });

  // Najtańszy strażnik przesunięcia kolumn: dodanie nagłówka bez wartości (albo odwrotnie)
  // przesuwa cały plik o jedno pole i nikt tego nie zauważy w arkuszu.
  it('każdy wiersz ma dokładnie tyle pól, ile nagłówek', () => {
    rows.forEach((r, i) => {
      expect(r.length, `wiersz ${i}: ${JSON.stringify(r)}`).toBe(HEAD.length);
    });
  });

  it('prognoza_cm to wartość z publikacji, a nie ta po naszej korekcie', () => {
    const bp = wiersz('Bayley–Pinneau', 168);
    expect(bp[kol('prognoza_cm')]).toBe(176);              // tyle podaje silnik
    expect(bp[kol('korekta_aplikacji_cm')]).toBe(-2);      // GROWTH-PRED-BIAS: chłopiec, Δ ≤ −24
    expect(bp[kol('w_konsensusie_cm')]).toBe(174);         // tą liczbą liczył się konsensus
  });

  it('kwota korekty i wartość w konsensusie zgadzają się ze sobą w każdym wierszu', () => {
    rows.forEach((r) => {
      const pub = r[kol('prognoza_cm')];
      const kons = r[kol('w_konsensusie_cm')];
      if (typeof pub !== 'number' || typeof kons !== 'number') return;
      expect(Math.abs(pub + r[kol('korekta_aplikacji_cm')] - kons),
        `${r[kol('metoda')]} @ ${r[kol('wiek_metr_mies')]}`).toBeLessThan(0.051);
    });
  });

  it('metoda bez korekty ma 0, a nie puste pole — plik ma się liczyć bez podstawiania', () => {
    const re = wiersz('Reinehr/CDGP', 168);
    expect(re[kol('korekta_aplikacji_cm')]).toBe(0);
    expect(re[kol('w_konsensusie_cm')]).toBe(re[kol('prognoza_cm')]);
    expect(rows.every((r) => typeof r[kol('korekta_aplikacji_cm')] === 'number')).toBe(true);
  });

  it('metoda wykluczona bramką jest zmierzona, ale oznaczona jako poza konsensusem', () => {
    const kr = wiersz('Khamis–Roche', 168);
    expect(kr[kol('poza_konsensusem')]).toBe('tak');        // |Δ| ≥ 24 mies. → GROWTH-PRED-DOBOR
    expect(typeof kr[kol('prognoza_cm')]).toBe('number');   // mimo to wciąż mierzona
    expect(kr[kol('blad_cm')]).toBe(-1);                    // 170 − 171 (FH)
    const bp = wiersz('Bayley–Pinneau', 168);
    expect(bp[kol('poza_konsensusem')]).toBe('nie');
  });

  it('błąd liczy się wobec wartości z publikacji — tej, którą widać na kartach', () => {
    const bp = wiersz('Bayley–Pinneau', 168);
    expect(bp[kol('FH_cm')]).toBe(171);
    expect(bp[kol('blad_cm')]).toBe(5);                     // 176 − 171, nie 174 − 171
    expect(bp[kol('blad_bezwzgl_cm')]).toBe(5);
  });

  it('lista metod w eksporcie idzie z modelu — Blum/ISS też trafia do pliku', () => {
    const metody = Array.from(new Set(rows.map((r) => r[kol('metoda')])));
    expect(metody).toContain('Blum/ISS');
    expect(metody).toContain('MPH (potencjał genetyczny)');
    expect(metody.length).toBeGreaterThanOrEqual(model.methods.length);
  });

  it('arkusz zbiorczy zaczyna się nagłówkiem i skleja pacjentów bez gubienia pól', () => {
    const aoa = API._buildCohortAoa([
      { id: 'p1', name: 'Pacjent Jeden', model },
      { id: 'p2', name: 'Pacjent Dwa', model },
    ]);
    expect(aoa[0]).toEqual(HEAD);
    expect(aoa.length).toBe(1 + rows.length * 2);
    expect(aoa.every((r) => r.length === HEAD.length)).toBe(true);
  });
});

const xlsx = createRequire(import.meta.url)('../../xlsx.full.min.js');

describe('Tekst i liczby w pobieranym pliku kohorty', () => {
  it.each(['brak XLSX', 'błąd zapisania XLSX'])('przy %s pobiera CSV z tekstem, ID i pomiarami', async (mode) => {
    const patientName = '  \t=Fikcyjna etykieta; "Łódź"\rŻółć';
    const regular = 'Żaneta; "Przykładowa"';
    let blob, filename;
    const library = mode === 'brak XLSX' ? null : {
      utils: xlsx.utils,
      writeFile() { throw new Error('Fikcyjny niedostępny zapis XLSX'); },
    };
    const api = load({ XLSX: library, Blob, URL: { createObjectURL(value) { blob = value; return 'blob:fictional'; } },
      setTimeout() {}, document: { createElement: () => ({ click() { filename = this.download; } }),
        body: { appendChild() {} } } });
    const entries = [{ id: '0001', name: patientName, model }, { id: 17, name: regular, model }];
    expect(api.exportCohort(entries, 'próba')).toBe('csv');
    expect(filename).toMatch(/\.csv$/);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([239, 187, 191]);
    const text = new TextDecoder().decode(bytes);
    const book = xlsx.read(text, { type: 'string', FS: ';' });
    const sheet = book.Sheets[book.SheetNames[0]];
    const cells = xlsx.utils.sheet_to_json(sheet, { header: 1 });
    expect(cells[0]).toEqual(HEAD);
    expect(sheet.B2).toMatchObject({ t: 's', v: "'" + patientName });
    expect(sheet.B2.f).toBeUndefined();
    expect(cells.at(-1)[kol('pacjent')]).toBe(regular);
    expect(cells.at(-1)[kol('id_pacjenta')]).toBe("'17");
    expect(text).toContain(';176;-2;174;');
    expect(entries.at(-1).id).toBe(17);
    expect(cells[1][kol('id_pacjenta')]).toBe("'0001");
    expect(typeof cells[1][kol('wiek_metr_mies')]).toBe('number');
    expect(api._aoaToCsv([[1.25, -2.5, ' @Etykieta', '\u00a0+Grupa', '-Grupa']]))
      .toBe("1,25;-2,5;' @Etykieta;'\u00a0+Grupa;'-Grupa");
    expect(entries[0].name).toBe(patientName);
  });

  it('wpisuje identyfikatory liczbowe i z zerami wiodącymi jako tekst w XLSX', () => {
    let bytes;
    const api = load({ XLSX: { utils: xlsx.utils, writeFile(book) { bytes = xlsx.write(book, { type: 'buffer', bookType: 'xlsx' }); } } });
    const typed = [
      { id: 0, name: 17, model },
      { id: '00017', name: { label: 'Fikcyjna złożona etykieta' }, model },
    ];
    const original = structuredClone(typed);
    expect(api.exportCohort(typed, 'fikcyjne typy')).toBe('xlsx');
    const sheet = xlsx.read(bytes, { type: 'buffer' }).Sheets['Prognozy (long)'];
    expect(sheet.A2).toMatchObject({ t: 's', v: '0' });
    expect(sheet.B2).toMatchObject({ t: 's', v: '17' });
    const last = xlsx.utils.decode_range(sheet['!ref']).e.r + 1;
    expect(sheet['A' + last]).toMatchObject({ t: 's', v: '00017' });
    expect(sheet['B' + last]).toMatchObject({ t: 's', v: '' });
    expect(typed).toEqual(original);
  });

  it('zachowuje spacje, znaki niewidoczne i etykiety podczas zapisu tekstu CSV', () => {
    const values = ['  +Próba', '\tZwykła nazwa', '\u200b＝Próba', '\u00a0－Próba', '00017', 'PRAWDA'];
    for (const value of values) expect(API._aoaToCsv([[value]])).toBe("'" + value);
  });

  it('zachowuje nazwę zaimportowanej karty w sejfie i zapisuje jawny typ tekstowy w rzeczywistym XLSX', async () => {
    const devices = [];
    try {
      const account = await fictionalDevice(devices);
      const patientName = '=Fikcyjna etykieta; "Łódź"';
      const imported = await account.vault.importLegacyJsonPatient({ ...structuredClone(PAYLOAD), name: patientName });
      const visit = await account.vault.getLatestSnapshot(imported.patientId);
      expect(visit.payload.name).toBe(patientName);
      let bytes;
      const api = load({ XLSX: { utils: xlsx.utils, writeFile(book) { bytes = xlsx.write(book, { type: 'buffer', bookType: 'xlsx' }); } } });
      const entry = { id: imported.patientId, name: visit.payload.name, model: api.computeForPayload(visit.payload) };
      expect(api.exportCohort([entry], 'fikcyjna')).toBe('xlsx');
      const book = xlsx.read(bytes, { type: 'buffer' });
      const sheet = book.Sheets['Prognozy (long)'];
      expect(sheet.B2).toMatchObject({ t: 's', v: patientName });
      expect(sheet.B2.f).toBeUndefined();
      expect(sheet.E2.t).toBe('n');
      expect(xlsx.utils.sheet_to_json(sheet).some(row => row.korekta_aplikacji_cm === -2)).toBe(true);
      expect((await account.vault.getLatestSnapshot(imported.patientId)).payload.name).toBe(patientName);
    } finally { closeDevices(devices); }
  });
});
