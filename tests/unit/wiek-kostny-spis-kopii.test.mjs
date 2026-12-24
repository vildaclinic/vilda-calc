// P-WIEK-KOSTNY-ODCZYT: dawna wartość bez daty badania należy do pierwszego pomiaru, przy którym stoi. Spis pomiarów z tą liczbą
// (copies), pierwszy z nich (first) i pomiary wskazane przez lekarza (named) przy łączeniu danych: drugie urządzenie, wizyta
// otwarta wcześniej, „Scal pacjentów”. Znaleziska niezależnej kontroli z 23.12.2026. Prawdziwy sejf z szyfrowaniem, scalanie
// i wspólna reguła odczytu. Dane wyłącznie fikcyjne.
import {afterEach, describe, expect, it} from 'vitest';
import {dwaUrzadzenia, klon, koniec, tryb, wiersz, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';
import {formularz} from '../support/formularz-wzrastania.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {szybka} from '../support/szybka-sciezka-sejf.mjs';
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
  // V1 (138 mies.) z pomiarami 120, 126 i 132 mies. B ma już otwartą następną wizytę, gdy A zmienia Kartę.
  async function scena(kostne, last, current = null) {
    const s = await dwaUrzadzenia(p => {
      p.ghTherapyPoints = [];
      p.advanced.data.measurements.unshift(wiersz(120, 128.6, 25.1));
      p.advanced.data.measurements.forEach(r => { if (kostne[r.ageMonths]) r.boneAgeYears = kostne[r.ageMonths]; });
      wpiszKontekst(p, {current, last});
    });
    for (const okno of [s.A.win, s.B.win, s.okno]) loadBrowserScript('vilda_tempo_wzrastania.js', okno); // na stronie sejf i formularz mają tę regułę
    zegar(1);
    const nowa = await s.otworzNowa(s.b);
    let minuta = 1;
    return {...s, nowa,
      wKarcie: async (uid, zmiana) => {
        zegar(++minuta);
        const e = (await s.a.listPatientTimelineEvents(s.patientId)).find(x => x.type === 'measurement' && (uid ? x.rowRef?.uid === uid : x.rowRef?.current));
        await s.a.updateMeasurementRow(s.patientId, e.rowRef, {ageMonths: e.ageMonths, height: e.height, weight: e.weight, dateISO: e.dateISO, ...zmiana});
      },
      zapiszNaB: async () => { await s.sync(s.a, s.b); zegar(++minuta); await nowa.zapisz(); return s.glowa(s.b); }};
  }

  it.each([
    ['przy kopii (liczba bez zmian)', {120: 9, 126: 9, 132: 9}, [[9, 132], [126]]],
    ['przy pomiarze bez wieku kostnego', {120: 9, 126: 9}, [[9, 132], [126]]],
  ])('badanie wskazane na A %s zostaje po zapisie wizyty otwartej wcześniej na B', async (_nazwa, kostne, wynik) => {
    const s = await scena(kostne, legacy(9, 138));
    await s.wKarcie('m-f-132', {boneAgeYears: 9});
    expect(odczyt(await s.glowa(s.a))).toEqual(wynik);
    expect(odczyt(await s.zapiszNaB())).toEqual(wynik);
    await s.sync(s.b, s.a);
    expect(odczyt(await s.glowa(s.a))).toEqual(wynik);
  });

  it('nowe badanie wpisane na A nie zamienia kopii w badania po zapisie na B', async () => {
    const s = await scena({120: 9, 126: 9, 132: 9}, legacy(9, 138));
    await s.wKarcie('m-f-132', {boneAgeYears: 10});
    expect(odczyt(await s.zapiszNaB())).toEqual([[10, 132], [126]]);
  });

  it('wskazany pomiar z datą poprawioną na A zostaje badaniem po przyjęciu na B', async () => {
    const s = await scena({120: 9, 126: 9, 132: 9}, legacy(9, 138));
    await s.wKarcie('m-f-132', {boneAgeYears: 9});
    await s.wKarcie('m-f-132', {ageMonths: 130, dateISO: '2025-10-20', height: 134.2});
    expect(odczyt(await s.zapiszNaB())).toEqual([[9, 130], [126]]);
  });

  it.each([
    ['data pierwszego pomiaru: badanie idzie za nim', 'm-f-120', {ageMonths: 122, dateISO: '2025-02-20', height: 129.4}, [[9, 122], [126, 132]], null],
    ['data kopii: badaniem zostaje pierwszy pomiar', 'm-f-126', {ageMonths: 118, dateISO: '2024-10-20', height: 128.1}, [[9, 120], [118, 132]], null],
    ['wiek kostny skasowany przy pierwszym pomiarze: kopie zostają kopiami', 'm-f-120', {boneAgeYears: null}, [null, [126, 132]], 9],
  ])('dawna wartość bez daty po „Przyjmij dane z bazy”, %s', async (_nazwa, uid, zmiana, wynik, bezCzasu) => {
    const s = await scena({120: 9, 126: 9, 132: 9}, legacy(9, 138));
    await s.wKarcie(uid, zmiana);
    const glowa = await s.zapiszNaB();
    expect(s.pytania.b.map(p => p.map(x => x.pomiar.uid))).toEqual([[uid]]);
    expect([odczyt(glowa), T.badaniaZapisu(glowa).bezCzasu]).toEqual([wynik, bezCzasu]);
    await s.sync(s.b, s.a);
    expect(odczyt(await s.glowa(s.a))).toEqual(wynik);
  });

  it('dawna wartość z pola poprzedniej wizyty: wiersz tej wizyty na B ma ją tylko wtedy, gdy to pierwszy pomiar', async () => {
    const wiersz138 = p => p.advanced.data.measurements.find(r => r.ageMonths === 138);
    const pierwsza = await scena({}, null, legacy(9, 138));
    expect(wiersz138(pierwsza.nowa.f).boneAgeYears).toBe(9);
    expect(odczyt(await pierwsza.zapiszNaB())).toEqual([[9, 138], []]);
    await koniec();
    const kopia = await scena({120: 9, 126: 9}, null, legacy(9, 138));
    expect(wiersz138(kopia.nowa.f)).not.toHaveProperty('boneAgeYears');
    expect(odczyt(await kopia.zapiszNaB())).toEqual([[9, 120], [126]]);
    await koniec();
    // Skasowana na A, zanim B zapisze swoją wizytę: znika też z wiersza, a „ostatni znany” z formularza jej nie przywraca.
    const skasowana = await scena({}, null, legacy(9, 138));
    await skasowana.wKarcie(null, {boneAgeYears: null});
    const glowa = await skasowana.zapiszNaB();
    expect(wiersz138(glowa).boneAgeYears ?? null).toBe(null);
    expect([odczyt(glowa), T.badaniaZapisu(glowa).bezCzasu]).toEqual([[null, []], null]);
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
  const kopie = () => [row(120, 9), row(126, 9), row(132, 9)], p = m => ({uid: 'm-' + m, atAgeMonths: m});
  const spis = {years: 9, atAgeMonths: 132, copies: [120, 126, 132].map(p), first: [p(120)], named: []};

  it.each([
    ['wartość bez daty', {current: null, last: legacy(9, 132)}, [[9, 120], [126, 132]]],
    ['znacznik po nowszym badaniu', {current: null, last: st(9.5, 133), undated: [{years: 9, atAgeMonths: 132, named: []}]}, [[9.5, 133], [126, 132]]],
    ['wskazany pomiar', {current: null, last: legacy(9, 132), undated: [{...spis, named: [p(126)]}]}, [[9, 126], [132]]],
  ])('przejęte wiersze: %s', async (_nazwa, kontekst, wynik) => {
    expect(odczyt(await scal(karta(134, kopie(), kontekst, '2014-12-10'), karta(138, [], {current: null, last: null})))).toEqual(wynik);
  });

  // Pierwszy pomiar (120 mies.) stracił tę liczbę w karcie źródłowej, a kopia przy 132 mies. została: wartości nie da się przypisać.
  // Wizyta karty źródłowej (134 mies.) z tą liczbą w polu staje się wierszem i kolejną jej kopią.
  it.each([
    ['w polu', {current: legacy(9, 134), last: null}, {current: null, last: null}, 9],
    ['jako „ostatni znany”', {current: null, last: legacy(9, 133)}, {current: null, last: null}, 9],
    ['a karta docelowa ma własną', {current: legacy(9, 134), last: null}, {current: null, last: legacy(8, null)}, 8],
    ['a karta docelowa ma badanie z datą', {current: legacy(9, 134), last: null}, {current: st(10, 138), last: null}, 9],
  ])('wartość z karty źródłowej, której nie da się przypisać (%s), zostaje widoczna', async (_nazwa, zrodlo, cel, wynik) => {
    const wyslana = {...zrodlo, undated: [{...spis, copies: [p(120), p(132)]}]};
    const scalona = await scal(karta(134, [row(120), row(132, 9)], wyslana, '2014-12-10'), karta(138, [], cel));
    expect(T.badaniaZapisu(scalona).bezCzasu).toBe(wynik);
    expect(odczyt(scalona)).toEqual([cel.current && [10, 138], zrodlo.current ? [132, 134] : [132]]);
    expect(scalona.advanced.boneAgeContext.current).toEqual(cel.current);
  });

  it.each([
    ['w polu', {current: legacy(9, 134), last: null}, {current: null, last: null}, [9, 120], [132, 134]],
    ['jako „ostatni znany”', {current: null, last: legacy(9, 133)}, {current: null, last: null}, [9, 120], [132]],
    ['a karta docelowa ma własną', {current: legacy(9, 134), last: null}, {current: null, last: legacy(8, 136)}, [8, 136], [132, 134]],
    ['a karta docelowa ma badanie z datą', {current: legacy(9, 134), last: null}, {current: st(10, 138), last: null}, [10, 138], [132, 134]],
  ])('dawna wartość z karty źródłowej (%s) zostaje badaniem jej pierwszego pomiaru', async (_nazwa, zrodlo, cel, wynik, kopie) => {
    const scalona = await scal(karta(134, [row(120, 9), row(132, 9)], zrodlo, '2014-12-10'), karta(138, [], cel));
    // Wizyta karty źródłowej (134 mies.) jest teraz wierszem historii. Z dawną liczbą w polu to kolejna jej kopia.
    expect(odczyt(scalona)).toEqual([wynik, kopie]);
    // Na dzień sprzed ostatniej wizyty karty źródłowej liczy się to badanie, niezależnie od wyników karty docelowej.
    expect(T.badaniaZapisu(scalona, {ageMonths: 133, height: 133, weight: 26}).badanie).toMatchObject({lata: 9, atAgeMonths: 120, przyjete: true});
    expect(scalona.advanced.boneAgeContext.current).toEqual(cel.current);
  });

  it.each([
    ['w polu', {current: legacy(9, 134), last: null}, null, [9, 134], 'historia'],
    ['jako „ostatni znany”', {current: null, last: legacy(9, 134)}, null, [9, 134], 'wczesniejsza-wizyta'],
    ['a karta docelowa ma nowsze badanie', {current: legacy(9, 134), last: null}, st(10, 138), [10, 138], 'historia'],
  ])('dawna wartość tylko z ostatniej wizyty karty źródłowej (%s) jest badaniem z tej wizyty', async (_nazwa, zrodlo, current, wynik, zrodloBadania) => {
    const scalona = await scal(karta(134, [row(132)], zrodlo, '2014-12-10'), karta(138, [], {current, last: null}));
    expect(odczyt(scalona)).toEqual([wynik, []]);
    expect(T.badaniaZapisu(scalona).poprzednie).toMatchObject({lata: 9, atAgeMonths: 134, zrodlo: zrodloBadania, przyjete: true});
  });

  it('własne kopie karty docelowej i osobne badanie z drugiej karty z tą samą liczbą', async () => {
    const zrodlo = karta(127, [row(126, 9, 'm-z')], {current: null, last: st(9, 126)}, '2014-12-10');
    const cel = karta(138, [row(120, 9), row(132, 9)], {current: null, last: legacy(9, 132)});
    expect(odczyt(await scal(zrodlo, cel))).toEqual([[9, 126], [132]]);
  });

  it('ta sama dawna wartość w obu kartach: badaniem jest najwcześniejszy pomiar, w którą stronę by nie scalać', async () => {
    const wczesniej = dob => karta(134, [row(120, 9)], {current: null, last: legacy(9, 121)}, dob);
    const pozniej = dob => karta(138, [row(126, 9), row(132, 9)], {current: null, last: legacy(9, 132)}, dob);
    expect(odczyt(await scal(wczesniej('2014-12-10'), pozniej()))).toEqual([[9, 120], [126, 132]]);
    await sprzatnij();
    expect(odczyt(await scal(pozniej('2014-12-10'), wczesniej()))).toEqual([[9, 120], [126, 132]]);
  });
});

// Druga niezależna kontrola z 23.12.2026: spis powstaje także wtedy, gdy zmienia się sam pomiar wizyty.
describe('poprawka pomiaru wizyty i następna wizyta', () => {
  const VID = '11111111-2222-4333-8444-555555555555', UID = 'm-visit-' + VID;
  const row = (ageMonths, boneAgeYears, reszta) => ({uid: 'm-' + ageMonths, ageMonths, ageYears: ageMonths / 12, height: 100 + ageMonths / 4, weight: 26,
    ...(boneAgeYears == null ? {} : {boneAgeYears}), ...reszta});
  const karta = (rows, kontekst, {punkty = [], skalar} = {}) => {
    const p = {name: 'Testowa Kostka', visit: {version: 1, visitId: VID, patientId: null, clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T08:00:00.000Z', origin: 'explicit'},
      user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', age: 11, ageMonths: 6, height: 138, weight: 29.5}, advanced: {data: {measurements: rows}}, ghTherapyPoints: punkty};
    if (skalar) Object.assign(p.advanced, {boneAgeYears: skalar}); else wpiszKontekst(p, kontekst);
    return p;
  };
  const punktWizyty = boneAge => ({id: 'g', type: 'continue', ageYears: 11, ageMonths: 6, height: 138, weight: 29.5, boneAge, dose: 0.7, measurementUid: UID});
  async function wSejfie(p) {
    const d = await urzadzenie({krypto: false});
    d.win.VildaGrowthMode = tryb('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const {patientId} = await d.v.savePatient(p, {dedup: false});
    const wpis = async uid => (await d.v.listPatientTimelineEvents(patientId)).find(e => e.type === 'measurement' && e.rowRef && e.uid === uid);
    return {
      glowa: async () => (await d.v.getPatient(patientId)).snapshots[0].payload,
      popraw: async (uid, zmiany) => { const e = await wpis(uid); await d.v.updateMeasurementRow(patientId, e.rowRef, {ageMonths: e.ageMonths, height: e.height, weight: e.weight, ...zmiany}); },
      usun: async uid => d.v.deleteMeasurementRow(patientId, (await wpis(uid)).rowRef),
    };
  }
  // Otwarcie następnej wizyty z zapisu poprzedniej: prawdziwy formularz i prawdziwe przeniesienie poprzedniego pomiaru do historii.
  function otworzNastepna(p, wiek = {age: 12, ageMonths: 0}) {
    const zapis = klon(p), h = formularz({pola: {...wiek, height: 142, weight: 31, advBoneAge: ''}, punkty: zapis.ghTherapyPoints});
    h.win.VildaBoneAge.load(zapis);
    h.win.VildaDataImportExport._ensureCurrentMeasurementInHistory(zapis);
    h.tabela(...zapis.advanced.data.measurements);
    return {h, wiersz: zapis.advanced.data.measurements.find(r => r.uid === UID)};
  }
  function nastepna(p, wiek) {
    const r = otworzNastepna(p, wiek).h.kosc.study(), b = r.badanie;
    return [b && [b.lata, b.atAgeMonths], r.przepisane.map(x => x.ageMonths)];
  }
  // Pierwszy pomiar z dawną wartością (120 mies.) i dwie kopie.
  const KOPIE = () => [row(120, 9), row(126, 9), row(132, 9)];

  it('nowy wynik dawnej wizyty nie zamienia kopii w badania na następnej wizycie', async () => {
    const wKarcie = await wSejfie(karta(KOPIE(), {current: legacy(9, 138), last: null}));
    await wKarcie.popraw(UID, {boneAgeYears: 10});
    expect(odczyt(await wKarcie.glowa())).toEqual([[10, 138], [126, 132]]);
    expect(nastepna(await wKarcie.glowa())).toEqual([[10, 138], [126, 132]]);
    // To samo po zapisie z formularza („Edytuj wizytę”), który spisu jeszcze nie ma.
    expect(nastepna(karta(KOPIE(), {current: st(10, 138), last: legacy(9, 138)}))).toEqual([[10, 138], [126, 132]]);
  });

  it('inny wynik w punkcie GH dawnej wizyty nie zamienia kopii w badania na następnej wizycie', () => {
    expect(nastepna(karta(KOPIE(), {current: null, last: legacy(9, 138)}, {punkty: [punktWizyty(9.5)]}))).toEqual([[9.5, 138], [126, 132]]);
  });

  it('szybka ścieżka: następna wizyta dostaje spis z zapisu poprzedniej', async () => {
    const d = await szybka('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    d.draft.advanced.data.measurements = KOPIE();
    wpiszKontekst(d.draft, {current: st(10, d.draft.user.age * 12 + (d.draft.user.ageMonths || 0)), last: legacy(9, 138)});
    const {patientId} = await d.save('2026-11-22');
    d.draft.advanced = {data: {measurements: []}};
    d.draft.user.weight = 29.8;
    expect(await d.save('2026-11-23', {choice: {patientId}})).toMatchObject({status: 'saved'});
    const {boneAgeContext} = (await d.vault.getPatientVisits(patientId))[0].payload.advanced;
    expect(boneAgeContext.undated).toMatchObject([{years: 9, copies: [{uid: 'm-120'}, {uid: 'm-126'}, {uid: 'm-132'}], first: [{uid: 'm-120'}]}]);
  });

  it('„Usuń pomiar” wizyty zostawia badania i kopie takimi, jakie były', async () => {
    // 9; 9,5; 9; 9: osobne badanie ze 120 mies. i dawna wartość, której pierwszy pomiar to 130 mies.
    const k = await wSejfie(karta([row(120, 9), row(126, 9.5), row(130, 9), row(132, 9)], {current: null, last: legacy(9, 138)}));
    expect(odczyt(await k.glowa())).toEqual([[9, 130], [132]]);
    await k.usun(UID);
    expect(odczyt(await k.glowa())).toEqual([[9, 130], [132]]);
    // Bez pomiaru, który rozdzielał te liczby, nadal decyduje spis.
    await k.usun('m-126');
    expect(odczyt(await k.glowa())).toEqual([[9, 130], [132]]);
    await k.usun('m-130');
    expect(odczyt(await k.glowa())).toEqual([[9, 120], [132]]);
  });

  it('poprawiony wiek wizyty nie robi badania z kopii w jej punkcie GH ani w wierszu z tego miesiąca', async () => {
    const zPunktem = await wSejfie(karta([row(120, 9), row(126, 9)], {current: legacy(9, 138), last: null}, {punkty: [punktWizyty(9)]}));
    await zPunktem.popraw(UID, {ageMonths: 139});
    expect(T.badaniaZapisu(await zPunktem.glowa()).wizyta).toBe(null);
    expect(odczyt(await zPunktem.glowa())).toEqual([[9, 120], [126]]);
    const bezKontekstu = await wSejfie(karta([row(126, 8), row(130, 9), row(132, 9)], null, {skalar: 9}));
    await bezKontekstu.popraw(UID, {ageMonths: 131});
    expect(nastepna(await bezKontekstu.glowa(), {age: 11, ageMonths: 8})).toEqual([[9, 130], [132]]);
  });

  it('wynik wpisany przy wizycie i skasowany nie robi badania z innego pomiaru tego miesiąca', async () => {
    const k = await wSejfie(karta([row(126, 8.5), row(132, 9), row(138, 9, {uid: 'm-inny', height: 137.6})], {current: null, last: legacy(9, 138)}));
    await k.popraw(UID, {boneAgeYears: 9});
    expect(odczyt(await k.glowa())).toEqual([[9, 138], [138]]);
    await k.popraw(UID, {boneAgeYears: null});
    expect(odczyt(await k.glowa())).toEqual([[9, 132], [138]]);
  });

  // Wiek tej wizyty, która jest pierwszym pomiarem z dawną wartością, i następna wizyta.
  it('poprawiony wiek wizyty nie zabiera jej dawnej wartości, a jej punkt GH nie staje się osobnym badaniem', async () => {
    for (const punkty of [[], [punktWizyty(9)]]) {
      const k = await wSejfie(karta([row(132)], {current: legacy(9, 138), last: null}, {punkty}));
      await k.popraw(UID, {ageMonths: 136});
      expect(odczyt(await k.glowa())).toEqual([[9, 136], []]);
      expect(nastepna(await k.glowa())).toEqual([[9, 136], []]);
      await sprzatnij();
    }
  });

  it('następna wizyta: wiersz poprzedniej dostaje dawną wartość tylko wtedy, gdy to jej pierwszy pomiar', () => {
    const dawna = {current: legacy(9, 138), last: null}, otwarta = (rows, kontekst, opis) => {
      const {h, wiersz} = otworzNastepna(karta(rows, kontekst, opis)), b = h.kosc.study().badanie;
      expect(h.win.vildaBoneAgeContext.last).toEqual(legacy(9, 138)); // zostaje w karcie jako „ostatni znany”
      return [wiersz.boneAgeYears ?? null, [b.lata, b.atAgeMonths, b.przyjete]];
    };
    for (const [kontekst, opis] of [[dawna], [null, {skalar: 9}]]) {
      expect(otwarta([row(132)], kontekst, opis)).toEqual([9, [9, 138, true]]);
      expect(otwarta([row(120, 9), row(132, 8.5)], kontekst, opis)).toEqual([9, [9, 138, true]]); // inny wynik kończy ciąg
      expect(otwarta([row(120, 9), row(132)], kontekst, opis)).toEqual([null, [9, 120, true]]);
      expect(otwarta(KOPIE(), kontekst, opis)).toEqual([null, [9, 120, true]]);
    }
  });

  it('otwarcie karty i jej formularza niczego w niej nie zmienia', async () => {
    const k = await wSejfie(karta(KOPIE(), {current: legacy(9, 138), last: null})), zapis = await k.glowa(), kopia = klon(zapis);
    const h = formularz({pola: {advBoneAge: ''}});
    h.win.VildaBoneAge.load(zapis, {restore: true});
    h.tabela(...zapis.advanced.data.measurements);
    expect(h.kosc.study().badanie).toMatchObject({lata: 9, atAgeMonths: 120, przyjete: true});
    expect(h.kosc.capture()).toEqual({...kopia.advanced.boneAgeContext});
    expect(h.kosc.captureReadOnly()).toEqual({...kopia.advanced.boneAgeContext});
    expect(zapis).toEqual(kopia);
    expect(await k.glowa()).toEqual(kopia);
  });

  const dawnaWPolu = {version: 1, current: legacy(9, 138), last: null};
  // Pierwszy pomiar (126 mies.) stracił tę liczbę, kopie przy 132 mies. i w polu zostały: nie wiadomo, z którego pomiaru jest wynik.
  const bezPierwszego = {...dawnaWPolu, undated: [{years: 9, atAgeMonths: 138, first: [{uid: 'm-126', atAgeMonths: 126}], named: [],
    copies: [{uid: 'm-126', atAgeMonths: 126}, {uid: 'm-132', atAgeMonths: 132}, {uid: null, atAgeMonths: 138}]}]};
  it.each([
    ['potwierdzona przyciskiem', dawnaWPolu, [], h => h.kosc.confirmStudy(null), null, ''],
    ['potwierdzona tą samą liczbą w polu', dawnaWPolu, [], h => h.wpisz('advBoneAge', '9'), null, ''],
    ['inna liczba w polu, a dawna stoi też przy innym pomiarze', bezPierwszego, [row(126), row(132, 9)], h => h.wpisz('advBoneAge', '10'), legacy(9, 138),
      'Ostatni znany wiek kostny: 9 lat (czas oznaczenia nieznany).'],
  ])('dawna wartość z pola po skasowaniu nowego wyniku wraca tylko wtedy, gdy ma ją też inny pomiar: %s', (_nazwa, kontekst, wiersze, zmiana, ostatni, napis) => {
    const h = formularz().wczytaj(kontekst, wiersze, {restore: true});
    zmiana(h);
    expect(h.napis()).toBe(h.kosc.study().badanie.lata === 10 ? 'W karcie jest też 9 lat o nieznanym czasie oznaczenia.' : '');
    h.doc.dispatchEvent({type: 'change', target: h.pola.get('advBoneAge'), isTrusted: true});
    h.wpisz('advBoneAge', '');
    expect(h.win.vildaBoneAgeContext).toMatchObject({current: null, last: ostatni});
    if (napis) expect(h.napis()).toContain(napis); else expect(h.napis()).toBe('');
  });

  it('dawna wartość, którą ma tylko ta wizyta, jest zastąpiona wynikiem wpisanym w polu i nie wraca po jego skasowaniu', () => {
    const h = formularz().wczytaj(dawnaWPolu, [row(126)], {restore: true});
    h.wpisz('advBoneAge', '10');
    h.doc.dispatchEvent({type: 'change', target: h.pola.get('advBoneAge'), isTrusted: true});
    expect(h.kosc.study().badanie).toMatchObject({lata: 10, atAgeMonths: 138});
    expect(h.napis()).toBe('');
    h.wpisz('advBoneAge', '');
    expect([h.kosc.study().badanie, h.napis(), h.win.vildaBoneAgeContext]).toEqual([null, '', {version: 1, current: null, last: null}]);
  });
});
