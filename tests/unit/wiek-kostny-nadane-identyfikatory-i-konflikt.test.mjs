import { webcrypto } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { badanie, kontekst, kopia, wiersz as wierszTabeli } from '../support/formularz-wzrastania.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';

// P-WIEK-KOSTNY-ODCZYT i P-ZGODNA-KOPIA: ten sam dawny pomiar może mieć dwa różne identyfikatory nadane przez sejf, a wizyta
// z „Konfliktem korekt” nie podaje swoich pomiarów. W obu razach kopia dawnego wieku kostnego nie staje się badaniem.
// Prawdziwy sejf, prawdziwy odczyt pliku JSON i wspólna reguła. Dane wyłącznie fikcyjne.
afterEach(sprzatnij);
const PRO = { pro: () => true, free: () => false, pending: () => false };
const LICZBY = { 106: 8, 112: 9, 130: 9, 134: 9 };
const pomiary = () => Object.entries(LICZBY).map(([m, lata]) => ({ ageMonths: +m, ageYears: m / 12, height: 100 + m / 4, weight: 26.5, boneAgeYears: lata }));
const wizyta = dzien => ({ version: 1, visitId: webcrypto.randomUUID(), clinicalDateISO: dzien, createdAtISO: dzien + 'T10:00:00.000Z', origin: 'explicit' });
const kartoteka = dawneDane => kopia({
  name: 'Fikcyjna Zofia', visit: wizyta('2026-06-17'), ghTherapyPoints: [],
  user: { firstName: 'Zofia', lastName: 'Fikcyjna', sex: 'F', age: 11, ageMonths: 6, height: 134.5, weight: 30 },
  advanced: { boneAgeYears: null, boneAgeContext: kontekst(null, badanie(9, 134, 'legacy')),
    data: { boneAgeContext: kontekst(null, badanie(9, 134, 'legacy')), boneAgeMonths: 108, measurements: pomiary() } },
  ...(dawneDane && { growthBasic: { data: { measurements: pomiary().map(({ boneAgeYears, ...r }) => r) } } }),
});
const wynik = r => [r.badanie && [r.badanie.lata, r.badanie.atAgeMonths, !!r.badanie.przyjete], r.doPrognozy, r.bezCzasu, r.przepisane.map(x => x.ageMonths)];
const PIERWSZY = [[9, 112, true], null, null, [130, 134]]; // badanie sprzed 26 miesięcy: bez prognozy
function gotowe(d) { d.win.VildaGrowthMode = PRO; loadBrowserScript('vilda_tempo_wzrastania.js', d.win); return d; }
// Kartę z zapisem podstawowym zapisała starsza wersja, bez trybu PRO.
async function dawnyZapis(d, p) {
  const { VildaGrowthMode } = d.win;
  delete d.win.VildaGrowthMode;
  const { patientId } = await d.v.savePatient(p, { dedup: false, forceNew: true });
  d.win.VildaGrowthMode = VildaGrowthMode;
  return patientId;
}
const glowa = async (d, id) => (await d.v.getPatient(id)).snapshots[0].payload;
async function popraw(d, id, miesiac, zmiany) {
  const e = (await d.v.listPatientTimelineEvents(id)).find(x => x.type === 'measurement' && x.rowRef && x.ageMonths === miesiac);
  await d.v.updateMeasurementRow(id, e.rowRef, { ageMonths: e.ageMonths, height: e.height, weight: e.weight, ...zmiany });
}
function plikJson(dane) {
  const mapa = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  const document = { readyState: 'loading', addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  const win = { document, localStorage: mapa(), sessionStorage: mapa(), location: { pathname: '/index.html', hash: '' }, crypto: webcrypto,
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, setTimeout: () => 1, clearTimeout() {}, vildaOnReady: (_k, fn) => fn(), VildaGrowthMode: PRO };
  win.window = win.self = win;
  for (const plik of ['vilda_vault.js', 'vilda_tempo_wzrastania.js', 'vilda_bone_age.js', 'vilda_data_import_export.js', 'vilda_crypto.js']) loadBrowserScript(plik, win);
  const { visit: _bezWizyty, ...dawny } = dane;
  return win.VildaDataImportExport.parseJsonImportText(JSON.stringify(dawny), {});
}

describe('dawny pomiar z identyfikatorem nadanym przez sejf', () => {
  // Identyfikator `m-para-…` zależy od numeru pacjenta, którego plik JSON nie ma. Wiersze z pliku mają więc inne numery niż spis karty.
  it.each([['z dawnym zapisem podstawowym', true], ['bez niego', false]])('dawny plik JSON dopisany do karty %s: kopie zostają kopiami', async (_nazwa, dawneDane) => {
    const d = gotowe(await urzadzenie({ krypto: false })), patientId = await dawnyZapis(d, kartoteka(dawneDane));
    await popraw(d, patientId, 106, { boneAgeYears: 7.5 }); // zapisuje spis pomiarów z tą samą dawną liczbą
    expect(wynik(d.win.VildaTempoWzrastania.badaniaZapisu(await glowa(d, patientId)))).toEqual(PIERWSZY);
    const formularz = plikJson(kartoteka(dawneDane)), baselinePayload = kopia(formularz);
    formularz.visit = wizyta('2026-08-20');
    d.v.setPatientIdentityResolver(q => ({ akcja: 'dopisz', patientId: q.candidates[0].patientId }));
    d.v.setSaveConflictResolver(() => 'scal');
    expect((await d.v.savePatient(formularz, { baselinePayload, requirePatientChoice: true })).patientId).toBe(patientId);
    expect(wynik(d.win.VildaTempoWzrastania.badaniaZapisu(await glowa(d, patientId)))).toEqual(PIERWSZY);
  });

  // Dawna wartość jest z wizyty w wieku 130 mies., więc 9 lat przy pomiarze 134 mies. to osobne badanie. Lekarz poprawia jego wiek na miesiąc kopii.
  it.each([['z dawnym zapisem podstawowym', true], ['bez niego', false]])('badanie zostaje badaniem po poprawce wieku na miesiąc kopii, karta %s', async (_nazwa, dawneDane) => {
    const d = gotowe(await urzadzenie({ krypto: false })), p = kartoteka(dawneDane);
    for (const dane of [p.advanced, p.advanced.data]) dane.boneAgeContext = kontekst(null, badanie(9, 130, 'legacy'));
    const patientId = await dawnyZapis(d, p), czytaj = async () => wynik(d.win.VildaTempoWzrastania.badaniaZapisu(await glowa(d, patientId)))[0];
    expect(await czytaj()).toEqual([9, 134, false]);
    await popraw(d, patientId, 134, { ageMonths: 130 });
    expect(await czytaj()).toEqual([9, 130, false]);
  });

  // Spis karty zna pomiary 112, 130 i 134 mies. W miesiącu 134 stoi jeszcze jeden wiersz z tą samą liczbą.
  it.each([
    ['z identyfikatorem od „Sprawdź pomiary” jest kopią', 'm-review-inny', [[9, 112, true], null]],
    ['z identyfikatorem od zgodnej kopii jest kopią', 'm-para-ffffffffffffffff', [[9, 112, true], null]],
    ['z własnym identyfikatorem jest osobnym badaniem', 'm-nowy-pomiar', [[9, 134, false], [9, 134]]],
  ])('dopisany pomiar %s', (_nazwa, uid, [oczekiwane, doPrognozy]) => {
    const okno = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: PRO }), nr = m => 'm-para-0000000000000' + m;
    const reguly = loadBrowserScript('vilda_tempo_wzrastania.js', okno).VildaTempoWzrastania;
    const copies = [112, 130, 134].map(m => ({ uid: nr(m), atAgeMonths: m }));
    const p = kartoteka(false);
    p.advanced.boneAgeContext = { ...kontekst(null, badanie(9, 134, 'legacy')), undated: [{ years: 9, atAgeMonths: 134, named: [], copies, first: [copies[0]] }] };
    p.advanced.data.measurements = [...[112, 130, 134].map(m => wierszTabeli(m, 9, { uid: nr(m) })), wierszTabeli(134, 9, { uid, height: 133.9 })];
    const r = reguly.badaniaZapisu(p);
    expect([wynik(r)[0], r.doPrognozy && [r.doPrognozy.lata, r.doPrognozy.atAgeMonths]]).toEqual([oczekiwane, doPrognozy]);
  });
});

// Dwa urządzenia tego samego konta poprawiają dwa różne pomiary tej samej wizyty. Po synchronizacji urządzenie A ma „Konflikt korekt”.
async function dwaUrzadzenia() {
  const urz = async () => {
    const d = await urzadzenie({ krypto: false });
    d.v.lock();
    await profilTegoSamegoKonta(d.win, d.A.haslo, { label: 'Fikcyjna lekarka', iterations: 10000 });
    return gotowe(d);
  };
  const a = await urz(), b = await urz();
  return { a, b, wyslij: async () => b.v.mergeSyncPayload(await a.v.exportSyncPayload()),
    konflikt: async (...karty) => {
      for (const id of karty) {
        await popraw(a, id, 106, { height: 126.7 });
        await popraw(b, id, 134, { height: 134 });
      }
      await a.v.mergeSyncPayload(await b.v.exportSyncPayload());
      for (const id of karty) expect((await glowa(a, id))._visitCorrection.alternatives).toHaveLength(1);
    } };
}

describe('„Konflikt korekt” z dwóch urządzeń', () => {
  // Dwa urządzenia poprawiają dwa różne pomiary tej samej wizyty. Do porównania zapisów sejf nie podaje jej pomiarów.
  it('dawna wartość bez daty nie ma wtedy czasu i nie wchodzi do prognozy, a badanie z datą zostaje', async () => {
    const { a, wyslij, konflikt } = await dwaUrzadzenia(), zDatem = kartoteka(false);
    for (const dane of [zDatem.advanced, zDatem.advanced.data]) dane.boneAgeContext = kontekst(null, badanie(9, 134));
    const karty = [];
    for (const p of [kartoteka(true), kartoteka(false), zDatem]) karty.push(await dawnyZapis(a, p));
    await wyslij();
    const czytaj = async id => wynik(a.win.VildaTempoWzrastania.badaniaZapisu(await glowa(a, id)));
    for (const id of karty.slice(0, 2)) expect(await czytaj(id)).toEqual(PIERWSZY);
    await konflikt(...karty);
    for (const id of karty.slice(0, 2)) expect(await czytaj(id)).toEqual([null, null, 9, []]);
    expect((await czytaj(karty[2])).slice(0, 1)).toEqual([[9, 134, false]]);
  });

  // Obie czynności powstają z głównej wersji wizyty, a konflikt znika z nowego zapisu. Wynik ma być taki jak bez konfliktu.
  it('następna wizyta i „Scal pacjentów” czytają pomiary karty z konfliktem', async () => {
    const { a, wyslij, konflikt } = await dwaUrzadzenia(), T = a.win.VildaTempoWzrastania, zapisz = async p => (await a.v.savePatient(p, { dedup: false, forceNew: true })).patientId;
    const karta = (liczby, kontekstKarty) => {
      const p = kartoteka(false);
      p.advanced.data.measurements = p.advanced.data.measurements.map(({ boneAgeYears, ...r }) => ({ ...r, ...(liczby[r.ageMonths] && { boneAgeYears: liczby[r.ageMonths] }) }));
      Object.assign(p.advanced, { boneAgeYears: kontekstKarty.current?.years ?? null, boneAgeContext: kontekstKarty });
      Object.assign(p.advanced.data, { boneAgeContext: kopia(kontekstKarty) });
      return p;
    };
    // Dawne 9 lat tylko przy tej wizycie: jej wiersz ma je dostać przy zamknięciu.
    const zPola = await zapisz(karta({ 106: 8 }, kontekst(badanie(9, 138, 'legacy')))), cele = [];
    for (let i = 0; i < 2; i += 1) cele.push(await zapisz(karta({ 112: 9, 130: 9 }, kontekst(null, badanie(9, 130, 'legacy')))));
    await wyslij();
    const zamknij = async () => { const p = kopia(await glowa(a, zPola)); return [T.zamknijWizyte(p), p.advanced.boneAgeContext]; };
    const przed = await zamknij();
    expect(przed[0]).toBe(9);
    await konflikt(zPola, cele[1]);
    expect(await zamknij()).toEqual(przed);
    const wyniki = [];
    for (const cel of cele) {
      const zrodlo = kartoteka(false);
      Object.assign(zrodlo.user, { age: 11, ageMonths: 2, height: 133.5 });
      zrodlo.visit = wizyta('2026-02-17');
      zrodlo.advanced.data.measurements = [wierszTabeli(118, 9)];
      for (const dane of [zrodlo.advanced, zrodlo.advanced.data]) dane.boneAgeContext = kontekst(null, badanie(9, 118));
      await a.v.mergePatients(await zapisz(zrodlo), cel);
      wyniki.push(wynik(T.badaniaZapisu(await glowa(a, cel))));
    }
    expect(wyniki[1]).toEqual(wyniki[0]);
    expect(wyniki[0].slice(0, 2)).toEqual([[9, 118, false], null]);
  });
});
