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
const zasada = okno.VildaTempoWzrastania;
const badanie = p => { const b = zasada.badaniaZapisu(p).badanie; return b && [b.lata, b.atAgeMonths, b.zrodlo]; };
const ustaw = (p, k) => { p.advanced.boneAgeContext = klon(k); p.advanced.data.boneAgeContext = klon(k); };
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
async function scena({v1, wFormularzu, last = st(9, 132), zasada = false} = {}) {
  const s = await dwaUrzadzenia(p => {
    Object.assign(p.advanced.data.measurements[1], {boneAgeYears: 9, dateISO: DZIEN});
    p.ghTherapyPoints = [];
    wpiszKontekst(p, null, last);
    v1?.(p);
  });
  // Strona ze wspólną zasadą odczytu: bez niej sejf nie prowadzi spisu pomiarów z dawną liczbą.
  if (zasada) for (const {win} of [s.A, s.B]) loadBrowserScript('vilda_tempo_wzrastania.js', win);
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
  const usunWKarcie = async uid => {
    zegar(++minuta);
    const e = (await s.a.listPatientTimelineEvents(s.patientId)).find(x => x.type === 'measurement' && x.rowRef?.uid === uid);
    await s.a.deleteMeasurementRow(s.patientId, e.rowRef);
  };
  return {...s, nowa, wyslany, wKarcie, usunWKarcie, zapisz, pozniej: () => zegar(++minuta), ile: () => s.pytania.b.map(p => p.length)};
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

  // Wynik 12 lat poprzedniej wizyty był pomyłką. Usunięto go razem z poprawką jej pomiaru albo gdy formularz ma własną zmianę masy.
  it.each([
    ['razem z poprawką wzrostu', {height: 138.6}, null, [138.6, 29.5]],
    ['razem z poprawką masy', {weight: 29}, null, [138, 29]],
    ['a formularz ma własną zmianę masy', {}, 30.1, [138, 30.1]],
  ])('wynik poprzedniej wizyty usunięty %s nie wraca', async (_nazwa, zmiana, masa, wymiary) => {
    const wizyty = f => f.advanced.data.measurements.find(w => String(w.uid).startsWith('m-visit-'));
    const s = await scena({v1: p => wpiszKontekst(p, st(12, 138, {id: 'b-1'}), st(9, 132)), zasada: true,
      wFormularzu: f => { if (masa) wizyty(f).weight = masa; }});
    s.pozniej();
    await s.popraw(s.a, p => { Object.assign(p.user, zmiana); wpiszKontekst(p, null, st(9, 132)); });
    const glowa = await s.zapisz(), wiersz138 = wizyty(glowa);
    expect(s.pytania.b).toHaveLength(1);
    expect(s.pytania.b[0]).toMatchObject([{rodzaj: 'zmieniony', pomiar: {boneAgeYears: null}, wZapisie: {boneAgeYears: 12}}]);
    expect([wiersz138.height, wiersz138.weight, wiersz138.boneAgeYears ?? null]).toEqual([...wymiary, null]);
    expect(badanie(glowa)).toEqual([9, 132, 'historia']);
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

// P-BRAMA-USUNIETY: „Przyjmij dane z bazy” usuwa pomiar usunięty na innym urządzeniu. Jego badanie idzie z nim, jak po „Usuń pomiar”.
describe('przyjęte usunięcie pomiaru zrobione na innym urządzeniu', () => {
  it.each([
    ['razem z badaniem, które powtarza', st(9, 132), null],
    ['a badanie jest z innego miesiąca', st(8, 126), st(8, 126)],
  ])('pomiar znika %s', async (_nazwa, last, zostaje) => {
    const s = await scena({last, zasada: true});
    await s.usunWKarcie('m-f-132');
    const glowa = await s.zapisz();
    expect(s.pytania.b).toMatchObject([[{rodzaj: 'usuniety', pomiar: {uid: 'm-f-132', boneAgeYears: 9}}]]);
    expect(glowa.advanced.data.measurements.some(w => w.uid === 'm-f-132')).toBe(false);
    expect(kostny(glowa)).toEqual(zapis(null, zostaje));
    s.pozniej();
    await s.b.savePatient(klon(s.nowa.f), {patientId: s.patientId, dedup: false, baselinePayload: klon(s.nowa.f)});
    expect(s.ile()).toEqual([1]);
    expect(kostny(await s.glowa(s.b))).toEqual(kostny(glowa));
  });

  it('wiek kostny wpisany w tej wizycie zostaje', async () => {
    const dzis = st(9.5, 141, {id: 'b-dzis'});
    const s = await scena({wFormularzu: p => wpiszKontekst(p, dzis, st(9, 132)), zasada: true});
    await s.usunWKarcie('m-f-132');
    expect(kostny(await s.zapisz())).toEqual(zapis(dzis, null));
  });

  it('„Zapisz to, co w formularzu” zostawia pomiar i badanie', async () => {
    const s = await scena({zasada: true});
    await s.usunWKarcie('m-f-132');
    s.odpowiadaj('nadpisz');
    const glowa = await s.zapisz();
    expect(kostny(glowa)).toEqual(s.wyslany);
    expect(badanie(glowa)).toEqual([9, 132, 'historia']);
  });
});

// P-BRAMA-DWA-OKNA: przyjęty pomiar zastępuje ten wiersz, który nazwało okno, i jego badanie idzie z nim.
it('dwa dawne pomiary bez identyfikatora i dnia w jednym miesiącu: badanie idzie za tym, który przyjęto', async () => {
  const s = await scena({last: st(10, 132), zasada: true, v1: p => {
    const [, pierwszy] = p.advanced.data.measurements;
    Object.assign(pierwszy, {uid: undefined, dateISO: undefined});
    p.advanced.data.measurements.push(wiersz(132, 135.4, 28.9, {uid: undefined, boneAgeYears: 10}));
  }});
  s.pozniej();
  await s.popraw(s.a, p => { Object.assign(p.advanced.data.measurements.find(w => w.boneAgeYears === 10), {height: 135.9, boneAgeYears: 10.5}); });
  const glowa = await s.zapisz();
  expect(s.pytania.b).toMatchObject([[{rodzaj: 'zmieniony', wZapisie: {height: 135.4}}]]);
  expect(glowa.advanced.data.measurements.filter(w => w.ageMonths === 132).map(w => [w.height, w.boneAgeYears])).toEqual([[134.9, 9], [135.9, 10.5]]);
  expect(glowa.advanced.boneAgeContext.last).toMatchObject({years: 10.5, atAgeMonths: 132});
});

// P-BRAMA-WIEK-DZIEN: przyjęty pomiar może mieć inny wiek, dzień albo identyfikator niż wiersz formularza. Dawna liczba bez daty
// zostaje przy tych samych pomiarach co po poprawce zrobionej przed otwarciem wizyty.
describe('dawny wiek kostny bez daty a pomiar przyjęty z innego urządzenia', () => {
  const dawna = (lata, m) => st(lata, m, {source: 'legacy'});
  // Dwa pomiary z liczbą 9: badaniem jest pierwszy (126 mies.), drugi (132 mies.) to kopia.
  const dwa = (bezUid, reszta) => p => {
    const [a, b] = p.advanced.data.measurements;
    a.boneAgeYears = b.boneAgeYears = 9; delete b.dateISO;
    if (bezUid) { delete a.uid; delete b.uid; }
    reszta?.(p);
  };
  const odczyt = p => { const w = zasada.badaniaZapisu(p); return {
    badanie: w.badanie && [w.badanie.lata, w.badanie.atAgeMonths, !!w.badanie.przyjete], kopie: w.przepisane.map(x => x.ageMonths)}; };
  // Poprawka w Karcie wiersza rozpoznanego po miesiącu: dawny wiersz nie ma identyfikatora.
  const wMiesiacu = async (s, miesiac, zmiana) => {
    s.pozniej();
    const e = (await s.a.listPatientTimelineEvents(s.patientId)).find(x => x.type === 'measurement' && x.rowRef && x.ageMonths === miesiac);
    await s.a.updateMeasurementRow(s.patientId, e.rowRef, {ageMonths: e.ageMonths, height: e.height, weight: e.weight, ...zmiana});
  };

  it.each([
    ['wiek pierwszego pomiaru', 126, {ageMonths: 124}, {badanie: [9, 124, true], kopie: [132]}],
    ['wiek pierwszego pomiaru na późniejszy niż kopia', 126, {ageMonths: 134}, {badanie: [9, 134, true], kopie: [132]}],
    ['wiek kopii na wcześniejszy niż badanie', 132, {ageMonths: 124}, {badanie: [9, 126, true], kopie: [124]}],
    ['sam dzień pierwszego pomiaru', 126, {dateISO: '2025-06-20'}, {badanie: [9, 126, true], kopie: [132]}],
    ['sam wzrost pierwszego pomiaru', 126, {height: 131.9}, {badanie: [9, 126, true], kopie: [132]}],
    ['ta sama liczba wpisana przy kopii', 132, {boneAgeYears: 9, height: 135.2}, {badanie: [9, 132, false], kopie: []}],
  ])('%s', async (_nazwa, miesiac, zmiana, wynik) => {
    for (const bezUid of [false, true]) {
      const s = await scena({v1: dwa(bezUid), last: dawna(9, 132), zasada: true});
      await wMiesiacu(s, miesiac, zmiana);
      const wzor = odczyt(await s.glowa(s.a)), glowa = await s.zapisz();
      expect(odczyt(glowa), String(bezUid)).toEqual(wzor);
      if (!(zmiana.boneAgeYears)) expect(wzor, String(bezUid)).toEqual(wynik);
      else expect(wzor.badanie, String(bezUid)).toEqual(wynik.badanie);
      await koniec();
    }
  });

  it('pomiar wskazany przez lekarza zostaje badaniem, gdy formularz zapisuje go bez identyfikatora', async () => {
    const s = await scena({v1: dwa(true), last: dawna(9, 132), zasada: true});
    await wMiesiacu(s, 132, {boneAgeYears: 9}); // „To badanie jest z tego pomiaru”: ta sama liczba, więc brama o nic nie pyta
    const wzor = odczyt(await s.glowa(s.a)), glowa = await s.zapisz();
    expect(wzor.badanie).toEqual([9, 132, false]);
    expect(odczyt(glowa)).toEqual(wzor);
  });

  // Przycisk „To badanie jest z tego pomiaru” w formularzu na A: wskazanie zapisuje się bez identyfikatora, jeśli wiersz go nie ma.
  const wskaz = s => { s.pozniej(); return s.popraw(s.a, p => ustaw(p, zasada.potwierdzBadanie(p.advanced.boneAgeContext,
    {years: 9, uid: null, atAgeMonths: 132}, zasada.badaniaZapisu(p).kopie))); };

  it('pomiar wskazany, a potem poprawiony w Karcie, zostaje badaniem', async () => {
    const s = await scena({v1: dwa(true), last: dawna(9, 132), zasada: true});
    await wskaz(s);
    await wMiesiacu(s, 132, {height: 135.7}); // dopiero ta poprawka nadaje identyfikator
    const wzor = odczyt(await s.glowa(s.a)), glowa = await s.zapisz();
    expect(s.ile()).toEqual([1]);
    expect(wzor).toEqual({badanie: [9, 132, false], kopie: []});
    expect(odczyt(glowa)).toEqual(wzor);
    await s.sync(s.b, s.a);
    expect(odczyt(await s.glowa(s.a))).toEqual(wzor);
  });

  // Wiersz bez identyfikatora dostaje go w formularzu B przy poprawce masy, a A wskazał go wcześniej samym miesiącem.
  it.each([[false], [true]])('pomiar wskazany na A i poprawiony w otwartej wizycie B zostaje badaniem (identyfikator od początku: %s)', async zUid => {
    const s = await scena({v1: dwa(!zUid), last: dawna(9, 132), zasada: true, wFormularzu: p => {
      const r = p.advanced.data.measurements.find(x => x.ageMonths === 132), {kopie} = zasada.badaniaZapisu(p), po = {years: 9, uid: r.uid || 'm-nowy', atAgeMonths: 132};
      ustaw(p, zasada.poprawionyPomiar(p.advanced.boneAgeContext, {years: 9, uid: r.uid || null, atAgeMonths: 132}, po, kopie));
      Object.assign(r, {uid: po.uid, weight: 29.2});
    }});
    if (zUid) await wMiesiacu(s, 132, {boneAgeYears: 9}); else await wskaz(s);
    const glowa = await s.zapisz();
    expect(s.ile()).toEqual([]);
    expect(glowa.advanced.data.measurements.find(x => x.ageMonths === 132)).toMatchObject({weight: 29.2, uid: zUid ? 'm-f-132' : 'm-nowy'});
    expect(odczyt(glowa)).toEqual({badanie: [9, 132, false], kopie: []});
  });

  // Ten sam miesiąc nie wystarcza: obok wskazanego pomiaru może stać dawna kopia bez identyfikatora.
  it('wskazanie nie przechodzi na inny pomiar tego miesiąca, gdy wskazany pomiar nie ma już liczby', async () => {
    const s = await scena({v1: dwa(true, p => { p.advanced.data.measurements.push({...klon(p.advanced.data.measurements[1]), height: 135.4, uid: 'm-b'}); }),
      last: dawna(9, 132), zasada: true});
    await s.wKarcie('m-b', {boneAgeYears: 9});
    expect(odczyt(await s.glowa(s.a)).badanie).toEqual([9, 132, false]);
    await s.wKarcie('m-b', {boneAgeYears: null});
    const wzor = odczyt(await s.glowa(s.a)), glowa = await s.zapisz();
    expect(wzor).toEqual({badanie: [9, 126, true], kopie: [132]});
    expect(odczyt(glowa)).toEqual(wzor);
  });

  it('wynik wpisany w starszej wizycie nie zastępuje „ostatniego znanego”, którego nie ma przy żadnym pomiarze', async () => {
    const s = await scena({v1: p => { const [a, b] = p.advanced.data.measurements; a.uid = 'm-visit-dawna'; delete b.boneAgeYears; }, last: st(9, 122), zasada: true});
    await s.wKarcie('m-visit-dawna', {boneAgeYears: 10});
    const wzor = await s.glowa(s.a), glowa = await s.zapisz();
    expect(s.ile()).toEqual([1]);
    expect(glowa.advanced.boneAgeContext).toEqual(wzor.advanced.boneAgeContext);
    expect(glowa.advanced.boneAgeContext.last).toEqual(st(9, 122));
    expect(odczyt(glowa).badanie).toEqual([10, 126, false]);
  });

  it('liczba wpisana na innym urządzeniu przy wcześniejszym pomiarze jest badaniem, a dawna kopią', async () => {
    const s = await scena({v1: dwa(true, p => { delete p.advanced.data.measurements[0].boneAgeYears; }), last: dawna(9, 132), zasada: true});
    await wMiesiacu(s, 126, {boneAgeYears: 9});
    const wzor = odczyt(await s.glowa(s.a)), glowa = await s.zapisz();
    expect(wzor).toEqual({badanie: [9, 126, false], kopie: [132]});
    expect(odczyt(glowa)).toEqual(wzor);
  });

  it('dawny pomiar bez identyfikatora: badanie z datą idzie za jego nowym wiekiem', async () => {
    const s = await scena({v1: dwa(true, p => { delete p.advanced.data.measurements[0].boneAgeYears; }), zasada: true});
    await wMiesiacu(s, 132, {ageMonths: 129});
    const glowa = await s.zapisz();
    expect(s.ile()).toEqual([1]);
    expect(glowa.advanced.boneAgeContext.last).toEqual(st(9, 129));
    expect(odczyt(glowa)).toEqual({badanie: [9, 129, false], kopie: []});
  });

  it('wynik wpisany w poprzedniej wizycie na innym urządzeniu jest „ostatnim znanym”', async () => {
    const s = await scena({v1: dwa(false), last: dawna(9, 132), zasada: true});
    s.pozniej();
    await s.popraw(s.a, p => wpiszKontekst(p, st(10.5, 138), klon(p.advanced.boneAgeContext.last)));
    const glowa = await s.zapisz();
    expect(s.ile()).toEqual([1]);
    expect(glowa.advanced.boneAgeContext.last).toMatchObject({years: 10.5, atAgeMonths: 138, source: 'measured'});
    expect(odczyt(glowa)).toEqual({badanie: [10.5, 138, false], kopie: [132]});
  });
});

// Wizyta 138 mies. ma w polu dawne 9 lat bez daty. A poprawia pomiary w Karcie przed otwarciem nowej wizyty na B (`przed`) albo po nim.
describe('dawny wiek kostny bez daty: te same poprawki przed otwarciem następnej wizyty i po nim dają to samo badanie', () => {
  async function poprawki(wiersze, przed, potem) {
    const s = await dwaUrzadzenia(p => {
      wpiszKontekst(p, st(9, 138, {source: 'legacy'}), null);
      p.advanced.data.measurements = wiersze.map(([m, h, w, lata, bezNumeru]) => ({...wiersz(m, h, w), boneAgeYears: lata, ...(bezNumeru && {uid: undefined})}));
      p.ghTherapyPoints = [];
    });
    for (const win of [s.A.win, s.B.win, s.okno]) loadBrowserScript('vilda_tempo_wzrastania.js', win);
    let minuta = 0;
    const popraw = async lista => {
      for (const [m, zmiana] of lista) {
        zegar(++minuta);
        const e = (await s.a.listPatientTimelineEvents(s.patientId)).find(x => x.type === 'measurement' && x.rowRef && x.ageMonths === m);
        if (zmiana === null) await s.a.deleteMeasurementRow(s.patientId, e.rowRef);
        else await s.a.updateMeasurementRow(s.patientId, e.rowRef, {ageMonths: e.ageMonths, height: e.height, weight: e.weight, ...zmiana});
      }
      await s.sync(s.a, s.b);
    };
    await popraw(przed);
    zegar(++minuta);
    const nowa = await s.otworzNowa(s.b);
    await popraw(potem);
    zegar(++minuta);
    await nowa.zapisz();
    const g = await s.glowa(s.b);
    return {badanie: badanie(g)?.slice(0, 2) ?? null, wiersze: g.advanced.data.measurements.map(r => [r.ageMonths, r.boneAgeYears ?? null])};
  }
  // Ta sama liczba wpisana omyłkowo przy starszym pomiarze jest wskazaniem lekarza. Kończy się z poprawką, a wynik wizyty 138 mies. zostaje.
  const POMYLKA = [128, {boneAgeYears: 9}];
  it.each([
    ['poprawiona na 8,5', 8.5, {boneAgeYears: 8.5}, [[128, 8.5], [138, 9]]],
    ['skasowana', null, {boneAgeYears: null}, [[128, null], [138, 9]]],
  ])('pomyłka przy starszym pomiarze, %s', async (_nazwa, dotad, zmiana, wiersze) => {
    for (const ile of [0, 1, 2]) expect(await poprawki([[128, 131.8, 32.7, dotad]], [POMYLKA, [128, zmiana]].slice(0, ile), [POMYLKA, [128, zmiana]].slice(ile))).toEqual({badanie: [9, 138], wiersze});
  });
  it.each([[true], [false]])('wcześniejszy pomiar z tą samą liczbą, ale przed innym wynikiem, nie odbiera badania pierwszemu (bez identyfikatora: %s)', async bezNumeru => {
    const trzy = [[110, 127.3, 30.9, 8], [120, 129.8, 31.9, 8.5], [128, 131.8, 32.7, 9, bezNumeru]], obie = nowe => [[110, {boneAgeYears: 9}], [128, nowe]];
    for (const ile of [0, 1, 2]) expect((await poprawki(trzy, obie({height: 132.3}).slice(0, ile), obie({height: 132.3}).slice(ile))).badanie).toEqual([9, 128]);
    expect((await poprawki(trzy, obie({ageMonths: 129}), [])).badanie).toEqual([9, 129]);
  });
  it.each([[true], [false]])('usunięty pomiar z tą liczbą: to samo badanie, co po usunięciu przed otwarciem (bez identyfikatora: %s)', async bezNumeru => {
    const trzy = [[110, 127.3, 30.9, 9, bezNumeru], [120, 129.8, 31.9, 8.5], [128, 131.8, 32.7, 9, bezNumeru]];
    for (const m of [110, 128]) {
      const przed = await poprawki(trzy, [[m, null]], []);
      expect(przed.wiersze.map(([miesiac]) => miesiac)).toEqual([110, 120, 128, 138].filter(miesiac => miesiac !== m));
      expect(await poprawki(trzy, [], [[m, null]])).toEqual(przed);
    }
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
