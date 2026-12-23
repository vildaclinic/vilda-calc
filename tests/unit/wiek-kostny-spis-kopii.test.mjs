// P-WIEK-KOSTNY-ODCZYT: spis pomiarów z przepisaną wartością bez daty badania (copies) i pomiarów wskazanych przez lekarza
// (named) przy łączeniu danych: drugie urządzenie, wizyta otwarta wcześniej, „Scal pacjentów”. Znaleziska niezależnej kontroli
// z 23.12.2026. Prawdziwy sejf z szyfrowaniem, scalanie i wspólna reguła odczytu. Dane wyłącznie fikcyjne.
import {afterEach, describe, expect, it} from 'vitest';
import {dwaUrzadzenia, klon, koniec, tryb, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';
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

  it.each([
    ['w polu', {current: legacy(9, 134), last: null}, {current: null, last: null}, 9],
    ['jako „ostatni znany”', {current: null, last: legacy(9, 133)}, {current: null, last: null}, 9],
    ['a karta docelowa ma własną', {current: legacy(9, 134), last: null}, {current: null, last: legacy(8, 132)}, 8],
    ['a karta docelowa ma badanie z datą', {current: legacy(9, 134), last: null}, {current: st(10, 138), last: null}, 9],
  ])('wartość bez daty z karty źródłowej (%s) zostaje widoczna', async (_nazwa, zrodlo, cel, wynik) => {
    const p = await scal(karta(134, [row(132, 9)], zrodlo, '2014-12-10'), karta(138, [], cel));
    expect(T.badaniaZapisu(p).bezCzasu).toBe(wynik);
    expect(odczyt(p)[1]).toEqual([132]);
    expect(p.advanced.boneAgeContext.current).toEqual(cel.current);
  });

  it('własne kopie karty docelowej i osobne badanie z drugiej karty z tą samą liczbą', async () => {
    const zrodlo = karta(127, [row(126, 9, 'm-z')], {current: null, last: st(9, 126)}, '2014-12-10');
    const cel = karta(138, [row(120, 9), row(132, 9)], {current: null, last: legacy(9, 132)});
    expect(odczyt(await scal(zrodlo, cel))).toEqual([[9, 126], [120, 132]]);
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
  // Otwarcie następnej wizyty z zapisu poprzedniej: prawdziwy formularz, a potem poprzedni pomiar jako wiersz historii.
  function nastepna(p, wiek = {age: 12, ageMonths: 0}) {
    const zapis = klon(p), pomiar = row(p.user.age * 12 + p.user.ageMonths, p.advanced.boneAgeYears, {uid: UID, height: p.user.height, weight: p.user.weight});
    if (p.advanced.boneAgeContext?.current?.source === 'legacy') delete pomiar.boneAgeYears;
    const h = formularz({pola: {...wiek, height: 142, weight: 31, advBoneAge: ''}, punkty: zapis.ghTherapyPoints});
    h.win.VildaBoneAge.load(zapis);
    h.tabela(...zapis.advanced.data.measurements, pomiar);
    const r = h.kosc.study(), b = r.badanie;
    return [b && [b.lata, b.atAgeMonths], r.przepisane.map(x => x.ageMonths)];
  }
  const KOPIE = () => [row(126, 9), row(132, 9)];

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
    expect(boneAgeContext.undated).toMatchObject([{years: 9, copies: [{uid: 'm-126'}, {uid: 'm-132'}]}]);
  });

  it('„Usuń pomiar” wizyty zostawia badania i kopie takimi, jakie były', async () => {
    const k = await wSejfie(karta([row(126, 9), row(132, 9.5)], {current: null, last: legacy(9, 138)}));
    expect(T.badaniaZapisu(await k.glowa()).badanie).toMatchObject({lata: 9.5, atAgeMonths: 132});
    await k.usun(UID);
    expect(odczyt(await k.glowa())).toEqual([[9.5, 132], []]);
    await k.usun('m-132');
    expect(odczyt(await k.glowa())).toEqual([[9, 126], []]);
  });

  it('poprawiony wiek wizyty nie robi badania z kopii w jej punkcie GH ani w wierszu z tego miesiąca', async () => {
    const zPunktem = await wSejfie(karta([row(126, 9)], {current: legacy(9, 138), last: null}, {punkty: [punktWizyty(9)]}));
    await zPunktem.popraw(UID, {ageMonths: 139});
    expect(odczyt(await zPunktem.glowa())).toEqual([null, [126]]);
    const bezKontekstu = await wSejfie(karta([row(126, 8), row(132, 9)], null, {skalar: 9}));
    await bezKontekstu.popraw(UID, {ageMonths: 131});
    expect(nastepna(await bezKontekstu.glowa(), {age: 11, ageMonths: 8})).toEqual([[8, 126], [132]]);
  });

  it('wynik wpisany przy wizycie i skasowany nie robi badania z innego pomiaru tego miesiąca', async () => {
    const k = await wSejfie(karta([row(126, 8.5), row(138, 9, {uid: 'm-inny', height: 137.6})], {current: null, last: legacy(9, 138)}));
    await k.popraw(UID, {boneAgeYears: 9});
    expect(odczyt(await k.glowa())).toEqual([[9, 138], [138]]);
    await k.popraw(UID, {boneAgeYears: null});
    expect(odczyt(await k.glowa())).toEqual([[8.5, 126], [138]]);
  });

  it.each([['przycisk', h => h.kosc.confirmStudy(null)], ['ta sama liczba w polu', h => h.wpisz('advBoneAge', '9')], ['inna liczba w polu', h => h.wpisz('advBoneAge', '10')]])(
    'dawna wartość z pola wizyty wraca jako „ostatni znany” po skasowaniu nowego wyniku (%s)', (_nazwa, zmiana) => {
      const h = formularz().wczytaj({version: 1, current: legacy(9, 138), last: null}, [], {restore: true});
      zmiana(h);
      expect(h.napis()).toBe(h.kosc.study().badanie.lata === 10 ? 'W karcie jest też 9 lat o nieznanym czasie oznaczenia.' : '');
      h.doc.dispatchEvent({type: 'change', target: h.pola.get('advBoneAge'), isTrusted: true});
      h.wpisz('advBoneAge', '');
      expect(h.win.vildaBoneAgeContext).toMatchObject({current: null, last: legacy(9, 138)});
      expect(h.napis()).toContain('Ostatni znany wiek kostny: 9 lat (czas oznaczenia nieznany).');
    });
});
