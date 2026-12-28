// P-PARA-POMIARU (K13): pomiar zapisany we „Wzrastaniu” i w „Szacowanym spożyciu energii”, z tym samym identyfikatorem
// albo bez niego. Po „Przyjmij dane z bazy” pewna kopia w „Spożyciu” idzie za przyjętym wierszem. Prawdziwy sejf,
// prawdziwa poprawka w Karcie i prawdziwa kontrola pary z formularza (guardFirstVisitGrowth). Dane fikcyjne.
import {afterEach, describe, expect, it} from 'vitest';
import {dwaUrzadzenia, klon, koniec, tryb, wiersz, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';
import {funkcjeFormularza} from '../support/para-pomiaru.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

afterEach(async () => { await koniec(); await sprzatnij(); });
const {growthPairConflict, guardFirstVisitGrowth} = funkcjeFormularza(['growthPairConflict', 'guardFirstVisitGrowth']);
const UID = 'm-f-132', DZIEN = '2025-12-20';
// Kopia w „Spożyciu”: bez wieku kostnego, z polem months kalkulatora.
const kopia = ({ageMonths, ageYears, height, weight, uid, dateISO}, reszta) =>
  ({ageYears, ageMonths, months: ageMonths, weight, height, uid, ...(dateISO ? {dateISO} : {}), ...reszta});
const historie = p => [p.advanced.data.measurements, p.intake.history].map(rows => rows.filter(w => w.uid === UID)
  .map(w => [w.ageMonths, w.height, w.weight, w.dateISO ?? null]));

describe('dwa urządzenia: pierwszy zapis nowej wizyty po poprawce zrobionej gdzie indziej', () => {
  async function scena() {
    const s = await dwaUrzadzenia(p => {
      p.advanced.data.measurements[1].dateISO = DZIEN;
      p.intake = {pal: '1.6', history: p.advanced.data.measurements.map(w => kopia(w)), estKcalPerDay: 1900};
    });
    let minuta = 0;
    const pozniej = () => zegar(++minuta);
    await s.sync(s.a, s.b); pozniej();
    const nowa = await s.otworzNowa(s.a);
    guardFirstVisitGrowth(nowa.f, nowa.opcje.firstVisit); // jak zapis formularza: kontrola pary po scaleniu
    // Poprawka na drugim urządzeniu: obie historie albo (jedna) tylko „Wzrastanie”.
    const poprawka = async (zmiana, jedna) => {
      pozniej();
      await s.popraw(s.b, p => {
        for (const rows of jedna ? [p.advanced.data.measurements] : [p.advanced.data.measurements, p.intake.history]) {
          const w = rows.find(x => x.uid === UID);
          Object.assign(w, zmiana);
          if (zmiana.dateISO === null) delete w.dateISO;
          if (zmiana.ageMonths) { w.ageYears = w.ageMonths / 12; if ('months' in w) w.months = w.ageMonths; }
        }
      });
      await s.sync(s.b, s.a); pozniej();
    };
    return {...s, nowa, poprawka, pozniej};
  }

  it.each([
    ['masa', {weight: 28.6}, [132, 134.9, 28.6, DZIEN]],
    ['wzrost', {height: 134.1}, [132, 134.1, 28, DZIEN]],
    ['wiek i masa', {ageMonths: 120, weight: 28.6}, [120, 134.9, 28.6, DZIEN]],
    ['dzień i masa', {weight: 28.6, dateISO: '2025-12-22'}, [132, 134.9, 28.6, '2025-12-22']],
    ['usunięty dzień i masa', {weight: 28.6, dateISO: null}, [132, 134.9, 28.6, null]],
  ])('%s: jedno pytanie, zapis i ta sama wartość w obu historiach', async (_nazwa, zmiana, oczekiwany) => {
    const s = await scena(), wFormularzu = s.nowa.f.intake.history, przed = klon(wFormularzu);
    await s.poprawka(zmiana);
    await s.nowa.zapisz();
    expect(s.pytania.a.map(p => p.length)).toEqual([1]);
    const glowa = await s.glowa(s.a);
    expect(glowa.visit.visitId).toBe(s.nowa.visitId);
    expect(historie(glowa)).toEqual([[oczekiwany], [oczekiwany]]);
    expect(historie(s.nowa.f)).toEqual([[oczekiwany], [oczekiwany]]);
    expect(growthPairConflict(glowa)).toBe(false);
    const kopie = glowa.intake.history, [w] = kopie.filter(x => x.uid === UID);
    expect(w).toMatchObject({months: oczekiwany[0], ageYears: oczekiwany[0] / 12});
    expect(kopie.map(x => x.ageMonths)).toEqual(kopie.map(x => x.ageMonths).sort((x, y) => x - y));
    // Reszta „Spożycia” i lista, którą trzyma formularz, bez zmian. Dawny wynik kcal/d liczono z poprzedniej wartości.
    expect(kopie.filter(x => x.uid !== UID)).toEqual(przed.filter(x => x.uid !== UID));
    expect(wFormularzu).toEqual(przed);
    expect(glowa.intake).toMatchObject({pal: '1.6', estKcalPerDay: null});

    // Następny zapis tej samej wizyty z tego, co zapisano: bez pytania i bez odmowy.
    s.pozniej();
    await s.popraw(s.a, p => { expect(growthPairConflict(p)).toBe(false); p.user.weight = 30.6; });
    expect(s.pytania.a).toHaveLength(1);
    expect(historie(await s.glowa(s.a))).toEqual([[oczekiwany], [oczekiwany]]);
  });

  it('w bazie poprawiono tylko „Wzrastanie” (para już niezgodna): przyjęta wartość stoi w obu historiach', async () => {
    const s = await scena();
    await s.poprawka({weight: 28.6}, true);
    await s.nowa.zapisz();
    expect(historie(await s.glowa(s.a))).toEqual([[[132, 134.9, 28.6, DZIEN]], [[132, 134.9, 28.6, DZIEN]]]);
  });

  it.each([
    ['masy', {weight: null}, [132, 134.9, null, DZIEN]],
    ['wzrostu', {height: null}, [132, null, 28, DZIEN]],
  ])('po usunięciu %s w bazie niepełny pomiar nie zostaje w „Spożyciu” z dawną wartością', async (_nazwa, zmiana, oczekiwany) => {
    const s = await scena();
    await s.poprawka(zmiana, true);
    await s.nowa.zapisz();
    expect(historie(await s.glowa(s.a))).toEqual([[oczekiwany], []]);
  });

  // P-BRAMA-WIEK-DZIEN (decyzja właściciela 2026-12-23): brama porównuje też wiek i dzień pomiaru.
  it.each([
    ['wiek', {ageMonths: 120}, [120, 134.9, 28, DZIEN]],
    ['dzień', {dateISO: '2025-12-22'}, [132, 134.9, 28, '2025-12-22']],
    ['usunięty dzień', {dateISO: null}, [132, 134.9, 28, null]],
  ])('zmieniony sam %s: jedno pytanie i ta sama wartość w obu historiach', async (_nazwa, zmiana, oczekiwany) => {
    const s = await scena();
    await s.poprawka(zmiana);
    await s.nowa.zapisz();
    expect(s.pytania.a.map(p => p.length)).toEqual([1]);
    const glowa = await s.glowa(s.a);
    expect(historie(glowa)).toEqual([[oczekiwany], [oczekiwany]]);
    expect(growthPairConflict(glowa)).toBe(false);
    // Wynik kcal/d liczy się z wieku i wymiarów, więc sam dzień go nie unieważnia.
    expect(glowa.intake.estKcalPerDay).toBe(zmiana.ageMonths ? null : 1900);
    s.pozniej();
    await s.popraw(s.a, p => { expect(growthPairConflict(p)).toBe(false); p.user.weight = 30.6; });
    expect(s.pytania.a).toHaveLength(1);
    expect(historie(await s.glowa(s.a))).toEqual([[oczekiwany], [oczekiwany]]);
  });

  it('„Zapisz to, co w formularzu” zostawia obie dawne wartości, „Anuluj zapis” niczego nie zmienia', async () => {
    const s = await scena(), dawny = [[132, 134.9, 28, DZIEN]];
    await s.poprawka({weight: 28.6});
    const przed = klon(s.nowa.f), glowa = await s.glowa(s.a);
    s.odpowiadaj('anuluj');
    await expect(s.nowa.zapisz()).rejects.toMatchObject({vildaSaveAborted: true});
    expect([s.nowa.f.advanced, s.nowa.f.intake]).toEqual([przed.advanced, przed.intake]);
    expect(await s.glowa(s.a)).toEqual(glowa);
    s.odpowiadaj('nadpisz');
    await s.nowa.zapisz();
    expect(historie(await s.glowa(s.a))).toEqual([dawny, dawny]);
  });
});

// Karta (Historia) na drugim urządzeniu poprawia pomiar i jego kopię bez identyfikatora (#1398).
describe('dwa urządzenia: pomiar poprawiony w Karcie, kopia bez identyfikatora', () => {
  const cztery = (ageMonths, height, weight) => ({ageMonths, ageYears: ageMonths / 12, weight, height});
  const INNE = [cztery(132, 134.9, 28), cztery(138, 138, 29.5)], DZIS = cztery(141, 139.6, 30.2), PRZED = '2025-06-10';
  async function scena(historia = [cztery(126, 131.5, 26.5), ...INNE]) {
    const s = await dwaUrzadzenia(p => {
      p.advanced.data.measurements[0].dateISO = PRZED;
      p.intake = {pal: '1.6', history: historia, estKcalPerDay: 1900};
    });
    await s.sync(s.a, s.b); zegar(1);
    const nowa = await s.otworzNowa(s.a);
    guardFirstVisitGrowth(nowa.f, nowa.opcje.firstVisit);
    nowa.f.intake.history.push(DZIS); // kalkulator dopisuje pomiar otwartej wizyty
    const wKarcie = async (v, zmiana) => {
      const [e] = (await v.listPatientTimelineEvents(s.patientId)).filter(x => x.type === 'measurement' && x.rowRef?.uid === 'm-f-126');
      await v.updateMeasurementRow(s.patientId, e.rowRef, {ageMonths: 126, height: e.height, weight: e.weight, dateISO: e.dateISO, ...zmiana});
      return e.rowRef.intakeCopy;
    };
    return {...s, nowa, wKarcie};
  }
  const wzrastanie = p => p.advanced.data.measurements.filter(w => w.uid === 'm-f-126').map(w => [w.ageMonths, w.height, w.weight, w.dateISO ?? null]);

  it.each([
    ['masa', {weight: 28.6}, [126, 131.5, 28.6, PRZED], [cztery(126, 131.5, 28.6), ...INNE]],
    ['wzrost', {height: 130.2}, [126, 130.2, 26.5, PRZED], [cztery(126, 130.2, 26.5), ...INNE]],
    ['wiek, wzrost i dzień', {ageMonths: 134, height: 135.6, dateISO: '2026-02-12'}, [134, 135.6, 26.5, '2026-02-12'], [INNE[0], cztery(134, 135.6, 26.5), INNE[1]]],
  ])('%s: po przyjęciu obie historie mają nową wartość, a następny zapis nie pyta', async (_nazwa, zmiana, wiersz126, historia) => {
    const s = await scena(); zegar(2);
    expect(await s.wKarcie(s.b, zmiana)).toBe('copy');
    expect((await s.glowa(s.b)).intake).toEqual({pal: '1.6', history: historia, estKcalPerDay: null});
    await s.sync(s.b, s.a); zegar(3);
    await s.nowa.zapisz();
    expect(s.pytania.a.map(p => p.length)).toEqual([1]);
    const glowa = await s.glowa(s.a);
    expect(glowa.visit.visitId).toBe(s.nowa.visitId);
    expect(wzrastanie(glowa)).toEqual([wiersz126]);
    expect(glowa.intake).toEqual({pal: '1.6', history: [...historia, DZIS], estKcalPerDay: null});
    zegar(4);
    await s.popraw(s.a, p => { p.user.weight = 30.6; });
    expect(s.pytania.a).toHaveLength(1);
    expect((await s.glowa(s.a)).intake.history).toEqual([...historia, DZIS]);
  });

  it('„Zapisz to, co w formularzu” zostawia dawny pomiar i dawną kopię', async () => {
    const s = await scena(), przed = klon(s.nowa.f.intake); zegar(2);
    await s.wKarcie(s.b, {weight: 28.6}); await s.sync(s.b, s.a); zegar(3);
    s.odpowiadaj('nadpisz');
    await s.nowa.zapisz();
    const glowa = await s.glowa(s.a);
    expect([wzrastanie(glowa), glowa.intake]).toEqual([[[126, 131.5, 26.5, PRZED]], przed]);
  });

  it('niepewna kopia: Karta jej nie zmienia, a przyjęcie też nie', async () => {
    const dwa = [cztery(126, 131.5, 26.5), cztery(126, 131.5, 26.5), ...INNE], s = await scena(dwa); zegar(2);
    expect(await s.wKarcie(s.b, {weight: 28.6})).toBe('other');
    await s.sync(s.b, s.a); zegar(3);
    await s.nowa.zapisz();
    const glowa = await s.glowa(s.a);
    expect(wzrastanie(glowa)).toEqual([[126, 131.5, 28.6, PRZED]]);
    expect(glowa.intake).toEqual({pal: '1.6', history: [...dwa, DZIS], estKcalPerDay: 1900});
  });
});

// Zapis bez pierwszej wizyty Gabinetu (samodzielna strona): sejf nie ma tu żadnej kontroli z formularza.
async function zapisZeStarejKopii({plan = 'pro', wiersze, spozycie, zmiana, wBazie = null, wFormularzu = wiersze, pytanie = false, wizyta = {}}) {
  const d = await urzadzenie({krypto: false}), v = d.v, sekcja = plan === 'free' ? 'growthBasic' : 'advanced';
  if (plan) d.win.VildaGrowthMode = tryb(plan);
  const karta = (rows, waga) => ({name: 'Testowa Kostka', user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', dobISO: '2014-12-10',
    age: 11, ageMonths: 6, height: 138, weight: waga, ...wizyta.user}, ...(wizyta.punkty && {ghTherapyPoints: wizyta.punkty}), [sekcja]: {data: {measurements: klon(rows)}}, intake: {history: klon(spozycie), estKcalPerDay: 1900}});
  const {patientId} = await v.savePatient(karta(wiersze, 29.5), {dedup: false});
  const baza = klon((await v.getPatient(patientId)).snapshots[0].payload);
  await new Promise(ok => { setTimeout(ok, 2); });
  await v.savePatient(karta(wBazie || wiersze.map(w => w.uid === UID && !w.ghId ? {...w, ...zmiana} : w), 29.5), {patientId, dedup: false});
  await new Promise(ok => { setTimeout(ok, 2); });
  const pytania = [];
  if (pytanie) v.setSaveConflictResolver(i => { pytania.push(i.foreign); return 'scal'; });
  const wynik = await v.savePatient(karta(wFormularzu, 29.9), {patientId, dedup: false, baselinePayload: baza});
  const {payload} = (await v.getPatient(patientId)).snapshots[0];
  return {pytania, wynik, payload, wzrastanie: payload[sekcja].data.measurements, spozycie: payload.intake.history, kcal: payload.intake.estKcalPerDay};
}
const W = wiersz(132, 134.9, 28, {dateISO: DZIEN}), INNY = wiersz(126, 131.5, 26.5);
const ZMIANA = {weight: 28.6};

describe('strona bez kontroli pary: zapis nie może rozdzielić pary', () => {
  it('bez okna pytania przyjęta masa trafia do obu historii', async () => {
    const {payload, wynik} = await zapisZeStarejKopii({wiersze: [INNY, W], spozycie: [kopia(INNY), kopia(W, {opis: 'fikcyjny'})], zmiana: ZMIANA});
    expect(historie(payload)).toEqual([[[132, 134.9, 28.6, DZIEN]], [[132, 134.9, 28.6, DZIEN]]]);
    expect(payload.intake.history).toEqual([kopia(INNY), {...kopia(W), weight: 28.6, opis: 'fikcyjny'}]);
    expect(wynik.przyjeteZBazy).toEqual([{gdzie: 'advanced', pomiar: {...W, weight: 28.6}, // formularz powtarza zmianę kopii
      kopia: {wiersz: W, przed: kopia(W, {opis: 'fikcyjny'}), po: {...kopia(W), weight: 28.6, opis: 'fikcyjny'}}}]);
    expect(growthPairConflict(payload)).toBe(false);
  });

  it('punkt GH zapisany z tego pomiaru ma ten sam identyfikator i nie jest drugą kopią', async () => {
    const gh = {...W, ghId: 'gh-f', ghSync: true}, lustro = kopia(W, {ghId: 'gh-f', ghSync: true});
    const {payload} = await zapisZeStarejKopii({wiersze: [INNY, W, gh], spozycie: [kopia(INNY), kopia(W), lustro], zmiana: ZMIANA});
    expect(payload.intake.history).toEqual([kopia(INNY), {...kopia(W), weight: 28.6}, lustro]);
  });
});

// Kształt zapisany przez formularz: bez identyfikatora i bez dnia.
const bez = (w, reszta) => { const {uid: _uid, dateISO: _dzien, ...row} = kopia(w); return {...row, ...reszta}; };

describe('kopia bez identyfikatora idzie za przyjętym pomiarem i zachowuje swój kształt', () => {
  it.each([
    ['bez dnia', [kopia(INNY), bez(W)], [kopia(INNY), bez(W, {weight: 28.6})]],
    ['z dniem pomiaru', [bez(W, {dateISO: DZIEN})], [bez(W, {weight: 28.6, dateISO: DZIEN})]],
    ['zaokrąglona (granica 0,05)', [bez(W, {height: 134.86, weight: 28.04})], [bez(W, {weight: 28.6})]],
    ['obok lustra punktu GH z tego pomiaru', [bez(W), kopia(W, {ghId: 'gh-f', ghSync: true})], [bez(W, {weight: 28.6}), kopia(W, {ghId: 'gh-f', ghSync: true})]],
    ['obok równego pomiaru otwartej wizyty', [bez(W), bez(W)], [bez(W), bez(W, {weight: 28.6})], {user: {age: 11, ageMonths: 0, height: 134.9, weight: 28}}],
  ])('%s', async (_nazwa, spozycie, oczekiwane, wizyta) => {
    const wynik = await zapisZeStarejKopii({wiersze: [INNY, W], spozycie, zmiana: ZMIANA, wizyta});
    expect(wynik.wzrastanie.find(w => w.uid === UID).weight).toBe(28.6);
    expect(wynik.spozycie).toEqual(oczekiwane);
    expect(wynik.kcal).toBeNull();
  });

  it('dwa przyjęte pomiary: jeden dostaje dawne wartości drugiego', async () => {
    const wBazie = [{...INNY, ageMonths: 132, ageYears: 11, height: 134.9, weight: 28}, {...W, ageMonths: 135, ageYears: 11.25, height: 136, weight: 29}];
    const {spozycie, wynik} = await zapisZeStarejKopii({wiersze: [INNY, W], spozycie: [bez(INNY), bez(W)], wBazie});
    expect(spozycie).toEqual(wBazie.map(w => bez(w)));
    expect(wynik.przyjeteZBazy.map(p => [p.pomiar.uid, p.kopia.po.ageMonths])).toEqual([[INNY.uid, 132], [UID, 135]]);
  });

  it.each([
    ['ma już wartość z bazy', {spozycie: [bez(W, {weight: 28.6})], zmiana: ZMIANA}],
    ['pomiar w bazie stracił masę', {spozycie: [bez(W)], zmiana: {weight: null}}],
    ['zmienił się sam wiek kostny', {spozycie: [bez(W, {weight: 28.04})], zmiana: {boneAgeYears: 9.5}}],
    ['pomiar w bazie nie ma wieku', {spozycie: [kopia(W)], zmiana: {...ZMIANA, ageMonths: undefined, ageYears: undefined}}],
  ])('zostaje, gdy %s', async (_nazwa, dane) => {
    const wynik = await zapisZeStarejKopii({wiersze: [INNY, W], ...dane});
    expect(wynik.wynik.przyjeteZBazy).toHaveLength(1);
    expect(wynik.wynik.przyjeteZBazy[0]).not.toHaveProperty('kopia');
    expect(wynik.spozycie).toEqual(dane.spozycie);
    expect(wynik.kcal).toBe(1900);
  });
});

describe('„Spożycie” zostaje bez zmian, gdy kopia nie jest pewna', () => {
  it.each([
    ['inna masa kopii', [kopia({...W, weight: 27.5})], {niezgodna: true}],
    ['inny wzrost kopii', [kopia({...W, height: 135})], {niezgodna: true}],
    ['inny wiek kopii', [kopia({...W, ageMonths: 133, ageYears: 133 / 12})], {niezgodna: true}],
    ['inny dzień kopii', [kopia({...W, dateISO: '2025-12-21'})], {niezgodna: true}],
    ['kopia bez dnia', [kopia({...W, dateISO: undefined})], {niezgodna: true}],
    ['bez identyfikatora, różnica 0,06 kg', [bez(W, {weight: 28.06})]],
    ['bez identyfikatora, inny dzień', [bez(W, {dateISO: '2025-12-21'})]],
    ['bez identyfikatora, inna wizyta', [bez(W, {visitId: 'wizyta-b'})]],
    ['dwie równe kopie bez identyfikatora', [bez(W), bez(W)]],
    ['drugi pomiar spożycia w tym miesiącu', [bez(W), bez(W, {weight: 27})]],
    ['równy pomiar we „Wzrastaniu”', [bez(W)], {inne: [{...W, uid: 'm-f-blizniak', dateISO: '2025-12-28'}]}],
    ['punkt GH o tych liczbach bez identyfikatora pomiaru', [bez(W)], {wizyta: {punkty: [{id: 'gh-f', type: 'start', ageYears: 11, ageMonths: 0, height: 134.9, weight: 28}]}}],
    ['własny wiersz otwartej wizyty (cztery liczby)', [bez(W)], {wizyta: {user: {age: 11, ageMonths: 0, height: 134.9, weight: 28}}}],
    ['inny identyfikator', [kopia({...W, uid: 'm-f-inny'})]],
    ['tylko lustro punktu GH', [kopia(W, {ghId: 'gh-f'})]],
    ['dwie kopie z tym identyfikatorem', [kopia(W), kopia(W)]],
    ['kopia z innej wizyty', [kopia(W, {visitId: 'wizyta-b'})], {visitId: 'wizyta-a'}],
    ['kopia z innej wersji', [kopia(W, {snapshotId: 'zapis-b'})], {snapshotId: 'zapis-a'}],
  ])('%s', async (_nazwa, spozycie, {inne = [], wizyta, niezgodna = false, ...pochodzenie} = {}) => {
    const wynik = await zapisZeStarejKopii({wiersze: [INNY, {...W, ...pochodzenie}, ...inne], spozycie, zmiana: ZMIANA, pytanie: true, wizyta});
    expect(wynik.pytania.map(p => p.length)).toEqual([1]);
    expect(wynik.wzrastanie.filter(w => w.uid === UID).map(w => w.weight)).toEqual([28.6]);
    expect(wynik.spozycie).toEqual(klon(spozycie));
    expect(wynik.kcal).toBe(1900);
    expect(growthPairConflict(wynik.payload)).toBe(niezgodna); // niezgodna para nadal zatrzymuje zapis formularza
  });

  // „Przyjmij dane z bazy” nie zmienia bieżących wymiarów wizyty, więc jej własny wiersz w „Spożyciu” też zostaje.
  it.each([
    ['zostaje sam', [bez(W)], [bez(W)], 1900],
    ['zostaje, a kopia z identyfikatorem idzie za pomiarem', [kopia(W), bez(W)], [kopia(W, {weight: 28.6}), bez(W)], null],
  ])('przyjęty wiersz jest pomiarem otwartej wizyty: jej cztery liczby %s', async (_nazwa, spozycie, oczekiwane, kcal) => {
    const wizyta = {user: {age: 11, ageMonths: 0, height: 134.9, weight: 28, measurementUid: UID, measuredAtISO: DZIEN}};
    const wynik = await zapisZeStarejKopii({wiersze: [INNY, W], spozycie, zmiana: ZMIANA, wizyta});
    expect(wynik.payload.user).toMatchObject({height: 134.9, weight: 28});
    expect(wynik.wzrastanie.find(w => w.uid === UID).weight).toBe(28.6);
    expect(wynik.spozycie).toEqual(oczekiwane);
    expect(wynik.kcal).toBe(kcal);
    expect(growthPairConflict(wynik.payload)).toBe(false);
  });

  it('pomiar, który w bazie stał się punktem GH', async () => {
    const wBazie = [INNY, {...W, ...ZMIANA, ghId: 'gh-f'}];
    const {wzrastanie, spozycie} = await zapisZeStarejKopii({wiersze: [INNY, W], spozycie: [bez(W)], wBazie});
    expect(wzrastanie.find(w => w.uid === UID)).toMatchObject({weight: 28.6, ghId: 'gh-f'});
    expect(spozycie).toEqual([bez(W)]);
  });

  it('jeden wiersz pasuje do dwóch poprawionych pomiarów', async () => {
    const blizniak = {...W, uid: 'm-f-blizniak', weight: 28.1}, srodek = bez(W, {weight: 28.05});
    const {wynik, spozycie} = await zapisZeStarejKopii({wiersze: [W, blizniak], spozycie: [srodek], wBazie: [{...W, weight: 27}, {...blizniak, weight: 29}]});
    expect(wynik.przyjeteZBazy).toHaveLength(2);
    expect(spozycie).toEqual([srodek]);
  });

  it('dwa wiersze „Wzrastania” z tym identyfikatorem', async () => {
    const drugi = {...W, height: 135.4};
    const {spozycie} = await zapisZeStarejKopii({wiersze: [W, drugi], spozycie: [kopia(W)], wBazie: [{...W, ...ZMIANA}, {...drugi, ...ZMIANA}]});
    expect(spozycie).toEqual([kopia(W)]);
  });

  // Dwa różne pomiary z jednego miesiąca: dawne, bez identyfikatora, albo z identyfikatorem powtórzonym w zapisie. Lekarz
  // usunął w formularzu pomyłkę 151 cm. Sejf wstawia ją z powrotem w miejsce pomiaru 141 cm (tak było już wcześniej).
  // Kopia 141 cm w „Spożyciu” należy do innego pomiaru niż przyjęty, więc zostaje.
  it.each([
    ['dawne wiersze bez identyfikatora', {uid: undefined}, 0],
    ['identyfikator powtórzony w zapisie', {uid: 'm-f-powtorzony'}, 0],
    ['dawne wiersze bez identyfikatora, w odwrotnej kolejności', {uid: undefined}, 1],
  ])('dwa pomiary o jednej tożsamości, w formularzu został jeden: %s', async (_nazwa, tozsamosc, dobry) => {
    const pomylka = wiersz(120, 151, 33, tozsamosc), wlasciwy = wiersz(120, 141, 33.2, tozsamosc);
    const para = dobry ? [wlasciwy, pomylka] : [pomylka, wlasciwy], reszta = [INNY, W];
    const spozycie = [bez(wlasciwy), bez(INNY)];
    const wynik = await zapisZeStarejKopii({wiersze: [...para, ...reszta], wFormularzu: [wlasciwy, ...reszta], spozycie, zmiana: ZMIANA});
    expect(wynik.wynik.przyjeteZBazy.map(({pomiar}) => pomiar.weight)).toContain(28.6);
    expect(wynik.spozycie).toEqual(klon(spozycie));
    expect(wynik.kcal).toBe(1900);
  });

  it('pusty identyfikator po obu stronach nie łączy pomiarów', async () => {
    const pusty = {...W, uid: ' '};
    const {wzrastanie, spozycie} = await zapisZeStarejKopii({wiersze: [pusty], spozycie: [kopia(pusty)], wBazie: [{...pusty, ...ZMIANA}]});
    expect(wzrastanie.map(w => w.weight)).toContain(28.6);
    expect(spozycie).toEqual([kopia(pusty)]);
  });

  it('równy pomiar bez wspólnego identyfikatora nie idzie za przyjętym', async () => {
    const rowny = kopia({...W, uid: 'm-f-inny'});
    const {spozycie} = await zapisZeStarejKopii({wiersze: [W], spozycie: [rowny, kopia(W)], zmiana: ZMIANA});
    expect(spozycie).toEqual([rowny, {...kopia(W), weight: 28.6}]);
  });

  it('przyjęty sam wiek kostny i pomiar dopisany gdzie indziej nie zmieniają „Spożycia”', async () => {
    const kostny = await zapisZeStarejKopii({wiersze: [INNY, W], spozycie: [kopia(INNY), kopia(W)], zmiana: {boneAgeYears: 9.5}, pytanie: true});
    expect(kostny.pytania.map(p => p.length)).toEqual([1]);
    expect(kostny.wzrastanie.find(w => w.uid === UID).boneAgeYears).toBe(9.5);
    expect(kostny.spozycie).toEqual([kopia(INNY), kopia(W)]);
    await sprzatnij();
    const dopisany = await zapisZeStarejKopii({wiersze: [W], spozycie: [kopia(W)], wBazie: [INNY, W], pytanie: true});
    expect(dopisany.wzrastanie.map(w => w.uid)).toEqual([INNY.uid, UID]);
    expect(dopisany.spozycie).toEqual([kopia(W)]);
  });

  it.each([['Free', 'free'], ['bez planu', null]])('%s: jak dotąd, „Spożycie” bez zmian', async (_nazwa, plan) => {
    for (const spozycieW of [kopia(W), bez(W)]) {
      const {wzrastanie, spozycie, kcal} = await zapisZeStarejKopii({plan, wiersze: [INNY, W], spozycie: [kopia(INNY), spozycieW], zmiana: ZMIANA});
      expect(wzrastanie.map(w => w.weight)).toEqual([26.5, 28.6]);
      expect(spozycie).toEqual([kopia(INNY), spozycieW]);
      expect(kcal).toBe(1900);
    }
  });
});
