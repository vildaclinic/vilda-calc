// G10, druga strona reguły P-GH-NOWY-POMIAR: usunięcie albo poprawa punktu GH przywraca pomiar wcześniejszej wizyty, którego
// „Nowy pomiar” nie dopisał z powodu tego punktu (pomiaryPoOdpieciuGH w vilda_gh_punkty_karta.js). Zapisy sprzed poprawki
// G10 nie mają tego wiersza, choć punkt nie ma wieku kostnego wizyty — pomiar musi wrócić z wiekiem kostnym także z nich.
// Prawdziwy sejf i prawdziwy model Karty (jak gh-punkty-karta-poprawka.test.mjs). Dane wyłącznie FIKCYJNE.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const kopia = (x) => JSON.parse(JSON.stringify(x));
function magazyn() {
  const dane = new Map();
  return { getItem: (k) => dane.get(k) ?? null, setItem: (k, v) => dane.set(k, String(v)), removeItem: (k) => dane.delete(k),
    key: (i) => [...dane.keys()][i] ?? null, get length() { return dane.size; } };
}
async function sejf() {
  const win = { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: magazyn(), sessionStorage: magazyn(), setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false } };
  win.window = win; win.self = win; win.top = win; win.localStorage.setItem('vildaRetention', '0');
  loadBrowserScript('vilda_crypto.js', win); loadBrowserScript('vilda_retention.js', win); loadBrowserScript('vilda_vault.js', win);
  const vault = win.VildaVault;
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  await vault.createUser('Fikcyjne#G10!2026Aa', { label: 'Fikcyjny test G10', iterations: 10000 });
  return vault;
}
const PLIKI = ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
  'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js', 'vilda_bone_age.js',
  'vilda_data_import_export.js', 'vilda_gh_punkty_karta.js', 'vilda_home_visit_comparison_model.js'];
const okno = { __VILDA_HOME_GABINET_PREVIEW__: true, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
  location: { pathname: '/index.html' }, localStorage: magazyn(), sessionStorage: magazyn(), crypto: globalThis.crypto,
  VildaGrowthMode: { free: () => false, pro: () => true, pending: () => false },
  document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} } };
okno.window = okno; okno.self = okno;
for (const plik of PLIKI) loadBrowserScript(plik, okno);
const M = okno.VildaGhPunktyKarta.model, CMP = okno.VildaHomeVisitComparisonModel;
afterEach(() => vi.useRealTimers());

const punkt = (id, type, lata, mies, masa, wzrost, mg, extra = {}) => ({ id, type, ageYears: lata, ageMonths: mies, weight: masa, height: wzrost,
  boneAge: null, dose: mg / masa, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL',
  igf1DaysSinceDose: null, doseAbs: mg, ...extra });
const UID = 'm-wizyta-1';
// Wizyta 1: 8 l. 6 mies., 122,6 cm, 24 kg; punkt „p-2” dodany z tej wizyty, wiek kostny `ba` wizyty wpisany później.
const PUNKTY = (boneAge) => [punkt('p-1', 'start', 7, 0, 21, 117, 0.5),
  punkt('p-2', 'continue', 8, 6, 24, 122.6, 0.7, { boneAge, measurementUid: UID, dateISO: '2026-06-01' })];
const studium = (years, atAgeMonths) => ({ years, atAgeMonths, dateISO: null, source: 'measured' });
function ladunek(dzien, lata, mies, wzrost, masa, { uid, kontekst, wiersze = [], punkty }) {
  return { name: 'Fikcyjny Test G10', user: { firstName: 'Antoni', lastName: 'Fikcyjny', sex: 'M', dobISO: '2017-12-01', age: lata, ageMonths: mies,
    height: wzrost, weight: masa, measuredAtISO: dzien, measurementUid: uid },
  advanced: { boneAgeYears: kontekst.current?.years ?? null, boneAgeContext: kontekst, data: { boneAgeContext: kopia(kontekst), measurements: wiersze } },
  intake: { history: [] }, ghTherapyPoints: kopia(punkty),
  visit: { version: 1, visitId: globalThis.crypto.randomUUID(), patientId: null, clinicalDateISO: dzien,
    createdAtISO: new Date().toISOString(), origin: 'explicit' } };
}
async function dwieWizyty({ baWizyty, baPunktu, wierszeWizyty2 = [] }) {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-06-01T10:00:00.000Z'));
  const vault = await sejf(), punkty = PUNKTY(baPunktu);
  const badanie = baWizyty == null ? null : studium(baWizyty, 102);
  const a = await vault.savePatient(ladunek('2026-06-01', 8, 6, 122.6, 24, { uid: UID,
    kontekst: { version: 1, current: badanie, last: null }, punkty }), { dedup: false });
  vi.setSystemTime(new Date('2026-12-01T10:00:00.000Z'));
  await vault.savePatient(ladunek('2026-12-01', 9, 0, 125.4, 25.5, { uid: 'm-wizyta-2',
    kontekst: { version: 1, current: null, last: badanie }, wiersze: wierszeWizyty2, punkty }), { patientId: a.patientId, dedup: false });
  const wizyty = await vault.getPatientVisits(a.patientId);
  return { wizyty, aktualna: CMP.latest(a.patientId, wizyty) };
}
const usun = (aktualna, wizyty) => {
  const lista = aktualna.payload.ghTherapyPoints, r = M.zbudujPoprawke(aktualna, aktualna.patientId,
    { rodzaj: 'usuniecie', id: 'p-2', odcisk: M.odciskPunktu(lista[1]) }, { wizyty });
  expect(r.ok, r.komunikat || r.kod).toBe(true);
  return r.payload.advanced.data.measurements.map((x) => [x.uid, x.ageMonths, x.height, x.weight, x.boneAgeYears ?? null, x.dateISO]);
};
const POMIAR = (ba) => [[UID, 102, 122.6, 24, ba, '2026-06-01']];

describe('P-GH-NOWY-POMIAR — odłączenie punktu GH przywraca pomiar wcześniejszej wizyty razem z jej wiekiem kostnym', () => {
  it('zapis sprzed poprawki (bez wiersza), punkt bez wieku kostnego: pomiar wraca z wiekiem kostnym wizyty', async () => {
    const { wizyty, aktualna } = await dwieWizyty({ baWizyty: 9, baPunktu: null });
    const oryginaly = kopia(wizyty);
    expect(usun(aktualna, wizyty)).toEqual(POMIAR(9));
    expect(wizyty).toEqual(oryginaly);
  });
  it('zapis sprzed poprawki, inny wiek kostny w punkcie: pomiar wraca z wiekiem kostnym wizyty', async () => {
    const { wizyty, aktualna } = await dwieWizyty({ baWizyty: 9.5, baPunktu: 9 });
    expect(usun(aktualna, wizyty)).toEqual(POMIAR(9.5));
  });
  it('kontrola: ten sam wiek kostny albo brak wieku kostnego wizyty — jak dotąd', async () => {
    let x = await dwieWizyty({ baWizyty: 9, baPunktu: 9 });
    expect(usun(x.aktualna, x.wizyty)).toEqual(POMIAR(9));
    x = await dwieWizyty({ baWizyty: null, baPunktu: null });
    expect(usun(x.aktualna, x.wizyty)).toEqual(POMIAR(null));
  });
  it('zapis po poprawce (wiersz jest): usunięcie punktu nie dodaje drugiego wiersza ani nie zmienia poprawionego', async () => {
    const wiersz = { uid: UID, ageYears: 8.5, ageMonths: 102, height: 122.6, weight: 24, boneAgeYears: 9, dateISO: '2026-06-01' };
    let x = await dwieWizyty({ baWizyty: 9, baPunktu: null, wierszeWizyty2: [wiersz] });
    expect(usun(x.aktualna, x.wizyty)).toEqual(POMIAR(9));
    x = await dwieWizyty({ baWizyty: 9, baPunktu: null, wierszeWizyty2: [{ ...wiersz, height: 122.4, boneAgeYears: 9.25 }] });
    expect(usun(x.aktualna, x.wizyty)).toEqual([[UID, 102, 122.4, 24, 9.25, '2026-06-01']]);
  });
});
