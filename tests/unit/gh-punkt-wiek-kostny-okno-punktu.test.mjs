// P-WIEK-KOSTNY-ZAPIS: wiek kostny zmieniony w oknie punktu GH dotyczy pomiaru, a pomiar ma też wiersz historii z własną
// wartością, z której liczy aplikacja. Bez tej reguły poprawka w Karcie nie docierała do Analizy ani „Danych i pomiarów”.
// Prawdziwy model okna i prawdziwy odczyt pomiarów z sejfu. Dane wyłącznie FIKCYJNE.
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const kopia = x => JSON.parse(JSON.stringify(x));
const PLIKI = ['vilda_vault.js', 'vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
  'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js', 'vilda_bone_age.js',
  'vilda_data_import_export.js', 'vilda_gh_punkty_karta.js', 'vilda_home_visit_comparison_model.js'];
function okno(pro = true) {
  const magazyn = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  const win = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, crypto: globalThis.crypto, location: { pathname: '/index.html' },
    localStorage: magazyn(), sessionStorage: magazyn(), VildaGrowthMode: { free: () => !pro, pro: () => pro, pending: () => false },
    document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} } };
  win.window = win; win.self = win; win.top = win;
  for (const plik of PLIKI) loadBrowserScript(plik, win);
  return win;
}
const win = okno(), M = win.VildaGhPunktyKarta.model;

const UID = 'm-wizyta-1', DZIEN = '2026-06-01';
const punkt = zmiany => ({ id: 'p-2', type: 'continue', ageYears: 8, ageMonths: 6, weight: 24, height: 122.6, boneAge: null, dose: 0.7 / 24,
  doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.7,
  measurementUid: UID, dateISO: DZIEN, ...zmiany });
const START = punkt({ id: 'p-1', type: 'start', ageYears: 7, ageMonths: 0, weight: 21, height: 117, doseAbs: 0.5, dose: 0.5 / 21, measurementUid: undefined, dateISO: undefined });
const wiersz = zmiany => ({ uid: UID, dateISO: DZIEN, ageMonths: 102, ageYears: 8.5, height: 122.6, weight: 24, boneAgeYears: 9, ...zmiany });
const DAWNY = { measurementUid: undefined, dateISO: undefined };

// Najnowsza zapisana wizyta: 9 l. 0 mies. Poprawka w Karcie bez otwartej wizyty (kanał „poprawka”).
function popraw(punkty, wiersze, wiekKostny, { okno: o = win, zmiany = {}, payload = {} } = {}) {
  const pid = 'pacjent-fikcyjny', row = { patientId: pid, visitId: 'w-2', snapshotId: 's-2', rev: 1, clinicalDateISO: '2026-12-01', origin: 'explicit',
    payload: { name: 'Fikcyjny Test', visit: { version: 1, visitId: 'w-2', patientId: pid, clinicalDateISO: '2026-12-01' },
      user: { sex: 'M', age: 9, ageMonths: 0, height: 125.4, weight: 25.5, measuredAtISO: '2026-12-01', measurementUid: 'm-wizyta-2' },
      advanced: { data: { measurements: kopia(wiersze) } }, intake: { history: [] }, ghTherapyPoints: kopia(punkty), ...payload } };
  const model = o.VildaGhPunktyKarta.model, p = row.payload.ghTherapyPoints.find(x => x.id === 'p-2'), d = model.domyslneEdycji(p, row.payload.ghTherapyPoints);
  const przed = kopia(row), r = model.zbudujPoprawke(row, pid, { rodzaj: 'edycja', id: 'p-2', odcisk: model.odciskPunktu(p),
    pomiar: model.pomiarZPol({ ...d, wiekKostny, ...zmiany }), wybor: { ...d, ...zmiany } }, { wizyty: [row] });
  expect(r.ok, r.komunikat || r.kod).toBe(true);
  expect(row).toEqual(przed);
  return { punkt: r.payload.ghTherapyPoints.find(x => x.id === 'p-2').boneAge ?? null, wiersze: r.payload.advanced.data.measurements,
    odczyt: o.VildaGrowthHistory.tempoMeasurements(r.payload).filter(m => m.ageMonths === 102).map(m => m.boneAgeYears ?? null) };
}
const lata = r => r.wiersze.map(w => w.boneAgeYears ?? null);

describe('poprawka wieku kostnego w oknie punktu GH', () => {
  it.each([
    ['punkt bez wieku kostnego, wiersz ma 9 z wizyty: lekarz wpisuje 9,4', punkt(), wiersz(), '9,4', 9.4],
    ['punkt i wiersz mają 9: lekarz poprawia na 9,4', punkt({ boneAge: 9 }), wiersz(), '9,4', 9.4],
    ['punkt i wiersz mają 9: lekarz usuwa wartość', punkt({ boneAge: 9 }), wiersz(), '', null],
    ['dawny punkt bez identyfikatora i równy wiersz', punkt(DAWNY), wiersz(), '9,4', 9.4],
    ['dawny punkt i dawny wiersz, oba bez identyfikatora', punkt({ ...DAWNY, boneAge: 9 }), wiersz({ uid: undefined, dateISO: undefined }), '9,4', 9.4],
    ['wiersz o poprawionym wzroście, ten sam identyfikator', punkt(), wiersz({ height: 122.9 }), '9,4', 9.4],
  ])('%s: wartość widać w wierszu i w odczycie', (_, p, w, wpis, oczekiwany) => {
    const r = popraw([START, p], [w], wpis);
    expect(r.punkt).toBe(oczekiwany);
    expect(lata(r)).toEqual([oczekiwany]);
    expect(r.odczyt).toEqual([oczekiwany]);
    expect({ ...r.wiersze[0], boneAgeYears: null }).toEqual(kopia({ ...w, boneAgeYears: null }));
  });
  it('wiersz bez własnego wieku kostnego zostaje bez zmian i czyta wartość z punktu', () => {
    const r = popraw([START, punkt()], [wiersz({ boneAgeYears: null })], '9,4');
    expect(lata(r)).toEqual([null]);
    expect(r.odczyt).toEqual([9.4]);
  });
  it('punkt i wiersz różniły się już przed zmianą: liczy się wiersz, jak dotąd', () => {
    const r = popraw([START, punkt({ boneAge: 8.5 })], [wiersz()], '9,4');
    expect([r.punkt, ...lata(r)]).toEqual([9.4, 9]);
  });
  it('sama zmiana dawki, inny pomiar tego miesiąca i nierozstrzygnięta historia: wiersze bez zmian', () => {
    expect(lata(popraw([START, punkt()], [wiersz()], '', { zmiany: { podawana: '0,8' } }))).toEqual([9]);
    const inny = wiersz({ uid: 'm-inny', dateISO: '2026-06-20', boneAgeYears: 8 });
    expect(lata(popraw([START, punkt()], [wiersz(), inny], '9,4'))).toEqual([9.4, 8]);
    expect(lata(popraw([START, punkt()], [wiersz()], '9,4', { payload: { growthHistoryReviewRequired: true } }))).toEqual([9]);
  });
  it('w wersji Free nic się nie zmienia', () => {
    const free = okno(false);
    expect(free.VildaGhPunktyKarta.model.kostnyWiersza([punkt()], punkt({ boneAge: 9.4 }), [wiersz()])).toBeNull();
  });
});
