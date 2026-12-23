// P-WIEK-KOSTNY-ODCZYT: spis pomiarów z przepisaną wartością bez daty badania (copies) i pomiarów wskazanych przez lekarza
// (named) przy łączeniu danych: drugie urządzenie, wizyta otwarta wcześniej, „Scal pacjentów”. Znaleziska niezależnej kontroli
// z 23.12.2026. Prawdziwy sejf z szyfrowaniem, scalanie i wspólna reguła odczytu. Dane wyłącznie fikcyjne.
import {afterEach, describe, expect, it} from 'vitest';
import {dwaUrzadzenia, klon, koniec, tryb, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

afterEach(async () => { await koniec(); await sprzatnij(); });
const okno = loadBrowserScript('vilda_vault.js', {VildaGrowthMode: tryb('pro')});
const T = loadBrowserScript('vilda_tempo_wzrastania.js', okno).VildaTempoWzrastania;
const odczyt = p => { const r = T.badaniaZapisu(p), b = r.badanie; return [b && [b.lata, b.atAgeMonths], r.przepisane.map(x => x.ageMonths)]; };
const st = (years, atAgeMonths, source = 'measured') => ({years, atAgeMonths, dateISO: null, source});
const legacy = (years, atAgeMonths) => st(years, atAgeMonths, 'legacy');
function wpiszKontekst(p, kontekst) {
  const {current, last} = kontekst, latest = current || last;
  Object.assign(p.advanced, {boneAgeYears: current?.years ?? null, boneAgeContext: {version: 1, ...kontekst}});
  Object.assign(p.advanced.data, {boneAgeContext: klon(p.advanced.boneAgeContext), boneAgeMonths: latest ? latest.years * 12 : null});
}

describe('drugie urządzenie', () => {
  // V1 (138 mies.) z pomiarami 126 i 132 mies. B ma już otwartą następną wizytę, gdy A zmienia Kartę.
  async function scena(kostne, last) {
    const s = await dwaUrzadzenia(p => {
      p.ghTherapyPoints = [];
      p.advanced.data.measurements.forEach(r => { if (kostne[r.ageMonths]) r.boneAgeYears = kostne[r.ageMonths]; });
      wpiszKontekst(p, {current: null, last});
    });
    for (const d of [s.A, s.B]) loadBrowserScript('vilda_tempo_wzrastania.js', d.win); // na stronie sejf ma tę regułę
    zegar(1);
    const nowa = await s.otworzNowa(s.b);
    let minuta = 1;
    return {...s, nowa,
      wKarcie: async (uid, zmiana) => {
        zegar(++minuta);
        const e = (await s.a.listPatientTimelineEvents(s.patientId)).find(x => x.type === 'measurement' && x.rowRef?.uid === uid);
        await s.a.updateMeasurementRow(s.patientId, e.rowRef, {ageMonths: e.ageMonths, height: e.height, weight: e.weight, dateISO: e.dateISO, ...zmiana});
      },
      zapiszNaB: async () => { await s.sync(s.a, s.b); zegar(++minuta); await nowa.zapisz(); return s.glowa(s.b); }};
  }

  it.each([
    ['przy kopii (liczba bez zmian)', {126: 9, 132: 9}, [[9, 132], [126]]],
    ['przy pomiarze bez wieku kostnego', {126: 9}, [[9, 132], [126]]],
  ])('badanie wskazane na A %s zostaje po zapisie wizyty otwartej wcześniej na B', async (_nazwa, kostne, wynik) => {
    const s = await scena(kostne, legacy(9, 138));
    await s.wKarcie('m-f-132', {boneAgeYears: 9});
    expect(odczyt(await s.glowa(s.a))).toEqual(wynik);
    expect(odczyt(await s.zapiszNaB())).toEqual(wynik);
    await s.sync(s.b, s.a);
    expect(odczyt(await s.glowa(s.a))).toEqual(wynik);
  });

  it('nowe badanie wpisane na A nie zamienia kopii w badania po zapisie na B', async () => {
    const s = await scena({126: 9, 132: 9}, legacy(9, 138));
    await s.wKarcie('m-f-132', {boneAgeYears: 10});
    expect(odczyt(await s.zapiszNaB())).toEqual([[10, 132], [126]]);
  });

  it('wskazany pomiar z datą poprawioną na A zostaje badaniem po przyjęciu na B', async () => {
    const s = await scena({126: 9, 132: 9}, legacy(9, 138));
    await s.wKarcie('m-f-132', {boneAgeYears: 9});
    await s.wKarcie('m-f-132', {ageMonths: 130, dateISO: '2025-10-20', height: 134.2});
    expect(odczyt(await s.zapiszNaB())).toEqual([[9, 130], [126]]);
  });
});

describe('„Scal pacjentów”', () => {
  const row = (ageMonths, boneAgeYears, uid = 'm-' + ageMonths) => ({uid, ageMonths, ageYears: ageMonths / 12, height: 100 + ageMonths / 4, weight: 26, boneAgeYears});
  const karta = (m, rows, kontekst, dobISO) => {
    const p = {name: 'Testowa Kostka', user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', dobISO, age: Math.floor(m / 12), ageMonths: m % 12,
      height: 100 + m / 4, weight: 30}, advanced: {data: {measurements: rows}}};
    wpiszKontekst(p, kontekst);
    return p;
  };
  async function scal(zrodlo, cel) {
    const d = await urzadzenie({krypto: false});
    d.win.VildaGrowthMode = tryb('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const {patientId: z} = await d.v.savePatient(zrodlo, {dedup: false}), {patientId: c} = await d.v.savePatient(cel, {dedup: false, forceNew: true});
    await d.v.mergePatients(z, c);
    return (await d.v.getPatient(c)).snapshots[0].payload;
  }
  const kopie = () => [row(120, 9), row(126, 9), row(132, 9)], spis = {years: 9, atAgeMonths: 132, copies: [120, 126, 132].map(m => ({uid: 'm-' + m, atAgeMonths: m}))};

  it.each([
    ['wartość bez daty', {current: null, last: legacy(9, 132)}, [null, [120, 126, 132]]],
    ['znacznik po nowszym badaniu', {current: null, last: st(9.5, 133), undated: [{years: 9, atAgeMonths: 132, named: []}]}, [null, [120, 126, 132]]],
    ['wskazany pomiar', {current: null, last: legacy(9, 132), undated: [{...spis, named: [{uid: 'm-126', atAgeMonths: 126}]}]}, [[9, 126], [120, 132]]],
  ])('przejęte wiersze: %s', async (_nazwa, kontekst, wynik) => {
    expect(odczyt(await scal(karta(134, kopie(), kontekst, '2014-12-10'), karta(138, [], {current: null, last: null})))).toEqual(wynik);
  });

  it('własne kopie karty docelowej i osobne badanie z drugiej karty z tą samą liczbą', async () => {
    const zrodlo = karta(127, [row(126, 9, 'm-z')], {current: null, last: st(9, 126)}, '2014-12-10');
    const cel = karta(138, [row(120, 9), row(132, 9)], {current: null, last: legacy(9, 132)});
    expect(odczyt(await scal(zrodlo, cel))).toEqual([[9, 126], [120, 132]]);
  });
});
