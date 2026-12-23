// P-WIEK-KOSTNY-ODCZYT: „Przyjmij dane z bazy”. Badanie w kontekście zapisywanej wizyty (`last`) powtarza wcześniejszy pomiar
// bez jego identyfikatora. Gdy lekarz przyjmuje ten pomiar poprawiony na innym urządzeniu, badanie idzie za nim, tak samo jak
// po poprawce w Karcie. Prawdziwy sejf, scalanie, poprawka w Karcie i wspólna reguła odczytu. Dane fikcyjne.
import {afterEach, describe, expect, it} from 'vitest';
import {dwaUrzadzenia, klon, koniec, tryb, wiersz, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

afterEach(async () => { await koniec(); await sprzatnij(); });
const okno = loadBrowserScript('vilda_vault.js', {VildaGrowthMode: tryb('pro')});
loadBrowserScript('vilda_tempo_wzrastania.js', okno);
const badanie = p => { const b = okno.VildaTempoWzrastania.badaniaZapisu(p).badanie; return b && [b.lata, b.atAgeMonths, b.zrodlo]; };
const DZIEN = '2025-12-20', PRZED = '2024-12-20';
const st = (years, atAgeMonths, reszta) => ({years, atAgeMonths, dateISO: null, source: 'measured', ...reszta});
const kontekst = (current, last) => ({version: 1, current, last});
function wpiszKontekst(p, current, last) {
  const latest = current || last;
  Object.assign(p.advanced, {boneAgeYears: current?.years ?? null, boneAgeContext: kontekst(current, last)});
  Object.assign(p.advanced.data, {boneAgeContext: klon(kontekst(current, last)), boneAgeMonths: latest ? latest.years * 12 : null});
}
// Wszystkie miejsca wieku kostnego poza wierszami historii.
const kostny = ({advanced: a}) => ({pole: a.boneAgeYears, kontekst: a.boneAgeContext, kopia: a.data.boneAgeContext, mies: a.data.boneAgeMonths});
const zapis = (current, last) => ({pole: current?.years ?? null, kontekst: kontekst(current, last), kopia: kontekst(current, last),
  mies: current || last ? (current || last).years * 12 : null});

// V1 (138 mies.) ma w historii pomiar 132 mies. z wiekiem kostnym 9 lat, który jest też „ostatnim znanym” badaniem.
// B otwiera nową wizytę (141 mies.), a A poprawia dane w Karcie. B zapisuje swoją wizytę ze starej kopii.
async function scena({v1, wFormularzu, last = st(9, 132)} = {}) {
  const s = await dwaUrzadzenia(p => {
    Object.assign(p.advanced.data.measurements[1], {boneAgeYears: 9, dateISO: DZIEN});
    p.ghTherapyPoints = [];
    wpiszKontekst(p, null, last);
    v1?.(p);
  });
  zegar(1);
  const nowa = await s.otworzNowa(s.b);
  wFormularzu?.(nowa.f);
  const wyslany = kostny(klon(nowa.f));
  let minuta = 1;
  const wKarcie = async (uid, zmiana) => {
    zegar(++minuta);
    const e = (await s.a.listPatientTimelineEvents(s.patientId)).find(x => x.type === 'measurement' && x.rowRef?.uid === uid);
    await s.a.updateMeasurementRow(s.patientId, e.rowRef, {ageMonths: e.ageMonths, height: e.height, weight: e.weight, dateISO: e.dateISO, ...zmiana});
  };
  const zapisz = async () => {
    await s.sync(s.a, s.b);
    zegar(++minuta);
    await nowa.zapisz();
    return s.glowa(s.b);
  };
  return {...s, nowa, wyslany, wKarcie, zapisz, pozniej: () => zegar(++minuta), ile: () => s.pytania.b.map(p => p.length)};
}

describe('przyjęty pomiar poprawiony na innym urządzeniu', () => {
  it.each([
    ['wyczyszczony wiek kostny: badania nie ma', {boneAgeYears: null}, null, null],
    ['inny wiek kostny', {boneAgeYears: 11}, st(11, 132), [11, 132, 'historia']],
    ['inny miesiąc i wzrost', {ageMonths: 120, dateISO: PRZED, height: 129}, st(9, 120), [9, 120, 'historia']],
    ['inny miesiąc, wzrost i wiek kostny', {ageMonths: 120, dateISO: PRZED, height: 129, boneAgeYears: 8.5}, st(8.5, 120), [8.5, 120, 'historia']],
    ['sam wzrost: badanie bez zmian', {height: 134.1}, st(9, 132), [9, 132, 'historia']],
  ])('%s', async (_nazwa, zmiana, last, wynik) => {
    const s = await scena();
    await s.wKarcie('m-f-132', zmiana);
    const glowa = await s.zapisz();
    expect(s.ile()).toEqual([1]);
    expect(kostny(glowa)).toEqual(zapis(null, last));
    expect(badanie(glowa)).toEqual(wynik);

    // Formularz dostaje ten sam kontekst, co zapis. Następny zapis tej wizyty o nic nie pyta i niczego nie cofa.
    expect(kostny(s.nowa.f)).toEqual(kostny(glowa));
    s.pozniej();
    await s.b.savePatient(klon(s.nowa.f), {patientId: s.patientId, dedup: false, baselinePayload: klon(s.nowa.f)});
    expect(s.ile()).toEqual([1]);
    expect(kostny(await s.glowa(s.b))).toEqual(kostny(glowa));
    await s.sync(s.b, s.a);
    expect(badanie(await s.glowa(s.a))).toEqual(wynik);
  });

  it('dzień badania idzie za dniem pomiaru', async () => {
    const s = await scena({last: st(9, 132, {dateISO: DZIEN, id: 'b-1'})});
    await s.wKarcie('m-f-132', {ageMonths: 120, dateISO: PRZED, height: 129});
    expect((await s.zapisz()).advanced.boneAgeContext.last).toEqual(st(9, 120, {dateISO: PRZED, id: 'b-1'}));
  });

  it.each([['wyczyszczony', null, null, null], ['zmieniony', 11, st(11, 138, {id: 'b-1'}), [11, 138, 'historia']]])(
    'wynik poprzedniej wizyty %s w jej polu', async (_nazwa, boneAgeYears, last, wynik) => {
      const s = await scena({v1: p => { delete p.advanced.data.measurements[1].boneAgeYears; wpiszKontekst(p, st(9, 138, {id: 'b-1'}), null); }});
      expect(s.wyslany).toEqual(zapis(null, st(9, 138, {id: 'b-1'})));
      zegar(2);
      await s.popraw(s.a, p => wpiszKontekst(p, boneAgeYears && st(boneAgeYears, 138, {id: 'b-1'}), null));
      const glowa = await s.zapisz();
      expect(s.ile()).toEqual([1]);
      expect(kostny(glowa)).toEqual(zapis(null, last));
      expect(badanie(glowa)).toEqual(wynik);
    });

  it('wartość, którą pomiar ma tylko ze swojego punktu GH, też idzie za pomiarem', async () => {
    const s = await scena({v1: p => {
      delete p.advanced.data.measurements[1].boneAgeYears;
      p.ghTherapyPoints = [{id: 'gh-1', type: 'start', ageYears: 11, ageMonths: 0, height: 134.9, weight: 28, boneAge: 9, dose: 0.8, measurementUid: 'm-f-132'}];
    }});
    await s.wKarcie('m-f-132', {ageMonths: 120, dateISO: PRZED, height: 129});
    const glowa = await s.zapisz();
    expect(kostny(glowa)).toEqual(zapis(null, st(9, 120)));
    expect(badanie(glowa)).toEqual([9, 120, 'historia']);
  });

  it('dwa przyjęte pomiary jednego miesiąca: badanie idzie za tym, który ma jego wartość', async () => {
    const s = await scena({v1: p => p.advanced.data.measurements.push(wiersz(132, 135, 28.2, {uid: 'm-f-x', dateISO: '2025-12-28', boneAgeYears: 10}))});
    await s.wKarcie('m-f-x', {ageMonths: 118, dateISO: '2024-10-20', height: 128});
    await s.wKarcie('m-f-132', {ageMonths: 120, dateISO: PRZED, height: 129});
    const glowa = await s.zapisz();
    expect(s.ile()).toEqual([2]);
    expect(kostny(glowa)).toEqual(zapis(null, st(9, 120)));
  });
});

describe('kontekst zapisywanej wizyty zostaje', () => {
  it('wiek kostny wpisany w tej wizycie się nie zmienia, a „ostatni znany” idzie za przyjętym pomiarem', async () => {
    const dzis = st(9.5, 141, {id: 'b-dzis'});
    const s = await scena({wFormularzu: p => wpiszKontekst(p, dzis, st(9, 132))});
    await s.wKarcie('m-f-132', {boneAgeYears: null});
    const glowa = await s.zapisz();
    expect(kostny(glowa)).toEqual(zapis(dzis, null));
    expect(badanie(glowa)).toEqual([9.5, 141, 'wizyta']);
  });

  it('„Zapisz to, co w formularzu” i „Anuluj zapis” zostawiają wysłany kontekst', async () => {
    const s = await scena();
    await s.wKarcie('m-f-132', {boneAgeYears: null});
    s.odpowiadaj('anuluj');
    await expect(s.zapisz()).rejects.toMatchObject({vildaSaveAborted: true});
    expect(kostny(s.nowa.f)).toEqual(s.wyslany);
    s.odpowiadaj('nadpisz');
    const glowa = await s.zapisz();
    expect(kostny(glowa)).toEqual(s.wyslany);
    expect(badanie(glowa)).toEqual([9, 132, 'historia']);
  });

  it.each([
    ['inny pomiar niż ten, z którego jest badanie', {}, 'm-f-126'],
    ['wartość bez czasu oznaczenia', {last: st(9, 132, {source: 'legacy'})}, 'm-f-132'],
    ['badanie z innego miesiąca', {last: st(9, 130)}, 'm-f-132'],
  ])('%s', async (_nazwa, opis, uid) => {
    const s = await scena(opis);
    await s.wKarcie(uid, {boneAgeYears: 11, height: 130.2});
    expect(kostny(await s.zapisz())).toEqual(s.wyslany);
    expect(s.ile()).toEqual([1]);
  });

  it('Free: kontekst bez zmian', async () => {
    const d = await urzadzenie({krypto: false}), minuta = () => new Promise(gotowe => { setTimeout(gotowe, 5); });
    d.win.VildaGrowthMode = tryb('free');
    const karta = (boneAgeYears, weight) => {
      const p = {name: 'Testowa Kostka', user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', dobISO: '2014-12-10', age: 11, ageMonths: 6, height: 138, weight},
        advanced: {data: {measurements: []}}, growthBasic: {data: {measurements: [{ageMonths: 132, ageYears: 11, height: 134.9, weight: 28, boneAgeYears}]}}};
      wpiszKontekst(p, null, st(9, 132));
      return p;
    };
    const {patientId} = await d.v.savePatient(karta(9, 29.5), {dedup: false});
    const glowa = async () => (await d.v.getPatient(patientId)).snapshots[0].payload, baza = klon(await glowa());
    await minuta(); await d.v.savePatient(karta(null, 29.5), {patientId, dedup: false}); await minuta();
    d.v.setSaveConflictResolver(() => 'scal');
    const {przyjeteZBazy} = await d.v.savePatient(karta(9, 29.9), {patientId, dedup: false, baselinePayload: baza});
    expect(przyjeteZBazy.map(x => x.gdzie)).toEqual(['growthBasic']);
    expect((await glowa()).advanced.boneAgeContext).toEqual(kontekst(null, st(9, 132)));
  });
});
