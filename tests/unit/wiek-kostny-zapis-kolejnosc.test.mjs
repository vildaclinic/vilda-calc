// P-WIEK-KOSTNY-ZAPIS: zapis w bazie nie zawsze jest nowszy od formularza, a lekarz mogl sam poprawic ten sam pomiar.
// Prawdziwy sejf, scalanie i archiwizacja poprzedniej wizyty. V1 to 17.06.2026, 138 mies., 138 cm, 29,5 kg. Dane fikcyjne.
import {randomUUID} from 'node:crypto';
import {afterEach, describe, expect, it} from 'vitest';
import {dwaUrzadzenia, klon, koniec, kostne, tryb, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';

afterEach(koniec);
const historia = loadBrowserScript('vilda_vault.js', {VildaGrowthMode: tryb('pro'), crypto: globalThis.crypto}).VildaGrowthHistory;
const wiersz = (p, m) => p.advanced.data.measurements.find(x => x.ageMonths === m);
const wynikWizyty = (p, lata) => {
  const c = {version: 1, current: lata === null ? null : {years: lata, atAgeMonths: 138, dateISO: null, source: 'measured', id: 'ba-' + lata}, last: null};
  Object.assign(p.advanced, {boneAgeYears: lata, boneAgeContext: c});
  Object.assign(p.advanced.data, {boneAgeContext: klon(c), boneAgeMonths: lata === null ? null : Math.round(lata * 12)});
};
const punktV1 = (p, boneAge) => p.ghTherapyPoints.push({id: 'gh-2', type: 'cont', ageYears: 11, ageMonths: 6, height: 138, weight: 29.5, boneAge,
  dose: '0.8', doseUnit: 'mg', drug: 'Omnitrope 5 mg', program: 'SNP', measurementUid: 'm-visit-' + p.visit.visitId, dateISO: '2026-06-17'});
// Pytanie o sam punkt (dawka): P-GH-PUNKT-DWA-URZADZENIA.
const opis = pytania => pytania.map(p => p.filter(x => x.gdzie !== 'ghTherapyPoints')).filter(p => p.length).map(p => p.map(x => [x.rodzaj, x.pomiar.ageMonths, x.pomiar.height, x.pomiar.boneAgeYears ?? null]));

describe('jedno urzadzenie: najpozniej zapisana wizyta nie jest ta, z ktorej otwarto formularz', () => {
  // Nowa wizyta z ostatniej (V1 albo V2), choc na czele rekordu stoi inna, starsza trescia.
  async function nowaWizyta(d, odpowiedz) {
    if (odpowiedz) d.odpowiadaj(odpowiedz); else d.a.setSaveConflictResolver(null);
    const nowa = await d.otworzNowa(d.a), przed = kostne(nowa.f);
    await nowa.zapisz();
    return {przed, po: kostne(await d.glowa(d.a)), pytania: opis(d.pytania.a)};
  }
  async function wczesniejszaData() {
    const d = await dwaUrzadzenia();
    zegar(1); const v0 = await d.otworzNowa(d.a);
    v0.f.visit.clinicalDateISO = '2026-03-20';
    Object.assign(v0.f.user, {age: 11, ageMonths: 3, height: 136.4, weight: 28.8, measuredAtISO: '2026-03-20'});
    await v0.zapisz();
    zegar(2);
    return d;
  }
  it.each([['„Przyjmij”', 'scal'], ['bez okna pytania', null]])('po dopisaniu wizyty z wczesniejsza data wynik 9,5 dopisany w V1 zostaje bez pytania (%s)', async (_n, odpowiedz) => {
    const d = await wczesniejszaData();
    await d.popraw(d.a, p => wynikWizyty(p, 9.5));
    zegar(3); const r = await nowaWizyta(d, odpowiedz);
    expect(r.pytania).toEqual([]);
    expect(r.po).toEqual(r.przed);
    expect(r.po).toContainEqual([138, 138, 29.5, 9.5]);
  });
  it('tak samo wiek kostny dopisany w wierszu historii V1', async () => {
    const d = await wczesniejszaData();
    await d.popraw(d.a, p => { wiersz(p, 126).boneAgeYears = 9.5; });
    zegar(3); const r = await nowaWizyta(d, 'scal');
    expect(r.pytania).toEqual([]);
    expect(r.po).toContainEqual([126, 131.5, 26.5, 9.5]);
  });
  it('po przywroceniu starszej wersji V1 wiek kostny wpisany w historii V2 zostaje', async () => {
    const d = await dwaUrzadzenia();
    zegar(1); const v1 = await d.ostatnia(d.a), v2 = await d.otworzNowa(d.a);
    wiersz(v2.f, 138).boneAgeYears = 9; await v2.zapisz();
    zegar(2); await d.a.restoreSnapshotAsNew(d.patientId, v1.snapshotId);
    zegar(3); const r = await nowaWizyta(d, 'scal');
    expect(r.pytania).toEqual([]);
    expect(r.po).toContainEqual([138, 138, 29.5, 9]);
  });
});

it('V2 trafila gdzie indziej do Kosza: brak wyniku w V1 nie kasuje wieku kostnego, ktory V3 ma z V2', async () => {
  const d = await dwaUrzadzenia(); d.odpowiadaj('scal');
  zegar(1); const v2 = await d.otworzNowa(d.a); wiersz(v2.f, 138).boneAgeYears = 9;
  zegar(2); await v2.zapisz(); await d.sync(d.a, d.b);
  const row = await d.ostatnia(d.b), wczytane = klon(row.payload); delete wczytane._visitCorrection;
  d.okno.VildaDataImportExport._ensureCurrentMeasurementInHistory(wczytane);
  const v3 = klon(wczytane);
  v3.visit = {version: 1, visitId: randomUUID(), clinicalDateISO: '2026-12-20', createdAtISO: new Date().toISOString(), origin: 'explicit', patientId: d.patientId};
  Object.assign(v3.user, {age: 12, ageMonths: 0, height: 141, weight: 31, measuredAtISO: '2026-12-20'}); delete v3.user.measurementUid;
  zegar(3); const naA = await d.ostatnia(d.a);
  await d.a.moveVisitToTrash(d.patientId, naA.visitId, {snapshotId: naA.snapshotId, revision: naA.rev, contentDigest: d.a.visitContentDigest(naA.payload), isCurrent: () => true});
  await d.sync(d.a, d.b);
  zegar(4); await d.b.savePatient(v3, {patientId: d.patientId, dedup: false, baselinePayload: wczytane});
  expect(opis(d.pytania.b)).toEqual([]);
  expect(kostne(await d.glowa(d.b))).toContainEqual([138, 138, 29.5, 9]);
});

// A poprawia zapisana V1, B ma juz otwarta nowa wizyte ze starszej kopii i zapisuje ja po synchronizacji.
async function dwieStrony({start, naA, naB, odpowiedz = 'scal'}) {
  const d = await dwaUrzadzenia(start);
  if (odpowiedz) d.odpowiadaj(odpowiedz); else d.b.setSaveConflictResolver(null);
  zegar(1); const nowa = await d.otworzNowa(d.b); naB?.(nowa.f);
  zegar(2); await d.popraw(d.a, naA); await d.sync(d.a, d.b);
  zegar(3); await nowa.zapisz();
  const g = await d.glowa(d.b);
  return {pytania: opis(d.pytania.b), g, w: m => kostne(g).filter(x => x[0] === m)};
}

describe('wiek kostny punktu GH poprzedniej wizyty poprawiony w formularzu nowej', () => {
  const odczyt = g => historia.tempoMeasurements(g).filter(q => q.ageMonths === 138).map(q => q.boneAgeYears);
  it.each([['„Przyjmij”', 'scal'], ['bez okna pytania', null]])('9 zmienione na 10, a na A zmieniono tylko dawke: zostaje 10 (%s)', async (_n, odpowiedz) => {
    const r = await dwieStrony({start: p => { wynikWizyty(p, 9); punktV1(p, 9); }, odpowiedz,
      naA: p => { p.ghTherapyPoints[0].dose = '0.9'; }, naB: f => { f.ghTherapyPoints[1].boneAge = 10; }});
    expect(r.pytania).toEqual([]);
    expect(r.g.ghTherapyPoints[0].dose).toBe('0.9'); // Dawka: P-GH-PUNKT-DWA-URZADZENIA.
    expect(odczyt(r.g)).toEqual([10]);
  });
  it('lekarz na B wpisuje 9, na A wizyta dostaje 9,5: wlasna wartosc wygrywa (K3)', async () => {
    const r = await dwieStrony({start: p => punktV1(p, null), naA: p => wynikWizyty(p, 9.5), naB: f => { f.ghTherapyPoints[1].boneAge = 9; }});
    expect(r.pytania).toEqual([]);
    expect(odczyt(r.g)).toEqual([9]);
  });
});

it('punkt GH w formularzu ma 9, a na A wizyta dostala 9,5: pytanie podaje obie wartosci, po „Przyjmij” jest 9,5', async () => {
  const d = await dwaUrzadzenia(p => { wynikWizyty(p, 9); punktV1(p, 9); });
  zegar(1); const nowa = await d.otworzNowa(d.b);
  zegar(2); await d.popraw(d.a, p => wynikWizyty(p, 9.5)); await d.sync(d.a, d.b);
  zegar(3); await nowa.zapisz();
  expect(d.pytania.b).toEqual([[expect.objectContaining({rodzaj: 'dodany', wPunkcie: {boneAgeYears: 9}, pomiar: expect.objectContaining({ageMonths: 138, boneAgeYears: 9.5})})]]);
  expect(historia.tempoMeasurements(await d.glowa(d.b)).filter(q => q.ageMonths === 138).map(q => q.boneAgeYears)).toEqual([9.5]);
});

describe('wynik dopisany w poprzedniej wizycie, gdy jej wymiary sa juz rozne', () => {
  it.each([['wzrost', {height: 138.4}, [138, 138.4, 29.5, 9.5]], ['masa', {weight: 29.9}, [138, 138, 29.9, 9.5]]])(
    'lekarz na B poprawil jej wiersz (%s): jedno pytanie, po „Przyjmij” sa obie zmiany', async (_n, zmiana, wynik) => {
      const r = await dwieStrony({naA: p => wynikWizyty(p, 9.5), naB: f => { Object.assign(wiersz(f, 138), zmiana); }});
      expect(r.pytania).toEqual([[['zmieniony', ...wynik.slice(0, 2), 9.5]]]);
      expect(r.w(138)).toEqual([wynik]);
    });
  it('A poprawil jej wzrost i dopisal 9,5: jedno pytanie o obie zmiany (P-BRAMA-WIEK-DZIEN)', async () => {
    const r = await dwieStrony({naA: p => { p.user.height = 138.6; wynikWizyty(p, 9.5); }});
    expect(r.pytania).toEqual([[['zmieniony', 138, 138.6, 9.5]]]);
    expect(r.w(138)).toEqual([[138, 138.6, 29.5, 9.5]]);
  });
});

describe('dawny wiersz bez uid zmieniony po obu stronach (kazde urzadzenie nadaje mu inny uid)', () => {
  const start = p => { delete wiersz(p, 126).uid; };
  const naA = p => { Object.assign(wiersz(p, 126), {boneAgeYears: 9.5, uid: 'm-earlier-A'}); };
  // PRO pyta od P-BRAMA-DWA-OKNA (C3, decyzja wlasciciela 2026-12-24); dotad zostawalo 10 bez pytania.
  it('lekarz na B wpisal 10: jedno pytanie i jeden wiersz z przyjetym 9,5', async () => {
    const r = await dwieStrony({start, naA, naB: f => { Object.assign(wiersz(f, 126), {boneAgeYears: 10, uid: 'm-earlier-B'}); }});
    expect(r.pytania).toEqual([[['zmieniony', 126, 131.5, 9.5]]]);
    expect(r.w(126)).toEqual([[126, 131.5, 26.5, 9.5]]);
  });
  it('lekarz na B poprawil mase: jedno pytanie, jeden wiersz z obiema zmianami', async () => {
    const r = await dwieStrony({start, naA, naB: f => { Object.assign(wiersz(f, 126), {weight: 26.9, uid: 'm-earlier-B'}); }});
    expect(r.pytania).toEqual([[['zmieniony', 126, 131.5, 9.5]]]);
    expect(r.w(126)).toEqual([[126, 131.5, 26.9, 9.5]]);
  });
  it('A dopisal tez dzien badania: jeden wiersz z 9,5', async () => {
    const r = await dwieStrony({start, naA: p => { naA(p); wiersz(p, 126).dateISO = '2025-06-20'; }});
    expect(r.pytania).toEqual([[['zmieniony', 126, 131.5, 9.5]]]);
    expect(r.w(126)).toEqual([[126, 131.5, 26.5, 9.5]]);
  });
  it('lekarz na B usunal ten wiersz: nie wraca i nie ma pytania', async () => {
    const r = await dwieStrony({start, naA, naB: f => { f.advanced.data.measurements = f.advanced.data.measurements.filter(x => x.ageMonths !== 126); }});
    expect(r.pytania).toEqual([]);
    expect(r.w(126)).toEqual([]);
  });
});
