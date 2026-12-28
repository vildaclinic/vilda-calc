import {afterEach, describe, expect, it} from 'vitest';
import {badanie, formularz, kontekst, kopia, punkt, wiersz} from '../support/formularz-wzrastania.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

// P-WIEK-KOSTNY-ODCZYT, „Scal pacjentów”: pomiar ostatniej wizyty drugiej karty zostaje w historii jako zwykły wiersz, a wiek
// kostny karty po scaleniu czyta ta sama reguła co w jednej karcie ze wszystkimi pomiarami. Wynik nie zależy od kolejności
// scalania. Prawdziwy sejf i prawdziwy formularz. Dane wyłącznie fikcyjne.
afterEach(sprzatnij);
const dawna = (lata, miesiac) => badanie(lata, miesiac, 'legacy');
const wizytaId = nr => `${nr}1111111-2222-4333-8444-555555555555`, uidWizyty = nr => 'm-visit-' + wizytaId(nr);
const wzrost = miesiac => 100 + miesiac / 4, BEZ_WYMIAROW = {height: null, weight: null};

// Karta: { m: wiek ostatniej wizyty, rows: [[miesiąc, wiek kostny]], pole: wiek kostny w polu wizyty, ctx, skalar, punkty, user }.
function karta({m, rows = [], ctx = null, skalar = null, punkty = [], user = {}, data = {}, intake}, nr) {
  const boneAgeContext = ctx && {boneAgeContext: ctx}, zapisany = skalar ?? (ctx?.current || ctx?.last)?.years;
  return kopia({name: 'Testowa Kostka', user: {firstName: 'Kostka', lastName: 'Testowa', sex: 'F', age: Math.floor(m / 12), ageMonths: m % 12, height: wzrost(m), weight: 29.5, ...user},
    visit: {version: 1, visitId: wizytaId(nr), patientId: null, clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T08:00:00.000Z', origin: 'explicit'},
    advanced: {boneAgeYears: skalar ?? ctx?.current?.years ?? null, ...boneAgeContext, data: {...boneAgeContext, boneAgeMonths: zapisany ? zapisany * 12 : null,
      measurements: rows.map(r => Array.isArray(r) ? wiersz(r[0], r[1] ?? null, {uid: `r${nr}-${r[0]}`}) : r), ...data}},
    ghTherapyPoints: punkty, ...(intake && {intake})});
}
async function sejf(plan = 'pro') {
  const d = await urzadzenie({krypto: false});
  d.win.VildaGrowthMode = {pro: () => plan === 'pro', free: () => plan === 'free', pending: () => false};
  loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
  const T = d.win.VildaTempoWzrastania, glowa = async id => (await d.v.getPatient(id)).snapshots[0].payload;
  const wpis = async (id, miesiac, wysokosc) => (await d.v.listPatientTimelineEvents(id)).find(e => e.type === 'measurement' && e.rowRef && e.ageMonths === miesiac && (!wysokosc || e.height === wysokosc));
  return {
    v: d.v, win: d.win, T, glowa,
    zapisz: async (opis, nr) => (await d.v.savePatient(karta(opis, nr), {dedup: false, forceNew: true})).patientId,
    usun: async (id, miesiac, wysokosc) => d.v.deleteMeasurementRow(id, (await wpis(id, miesiac, wysokosc)).rowRef),
    popraw: async (id, miesiac, zmiany, wysokosc) => { const e = await wpis(id, miesiac, wysokosc); await d.v.updateMeasurementRow(id, e.rowRef, {ageMonths: e.ageMonths, height: e.height, weight: e.weight, ...zmiany}); },
    // Lekarz wskazuje w Karcie pomiar, z którego jest dawna liczba.
    wskaz: async (id, lata, gdy) => {
      const p = kopia(await glowa(id)), r = T.badaniaZapisu(p), cel = r.doWskazania.find(x => x.lata === lata && gdy(x));
      if (!cel) return false;
      p.advanced.boneAgeContext = kopia(T.potwierdzBadanie(p.advanced.boneAgeContext, {years: cel.lata, uid: cel.uid || null, atAgeMonths: cel.atAgeMonths}, r.kopie));
      p.advanced.data.boneAgeContext = kopia(p.advanced.boneAgeContext);
      await d.v.savePatient(p, {patientId: id, dedup: false});
      return true;
    },
    // Następna wizyta bez nowego wieku kostnego, zapisana jak przez „+ Nowy pomiar”.
    nowaWizyta: async (id, miesiac) => {
      const p = kopia(await glowa(id)), {age, ageMonths} = {age: Math.floor(miesiac / 12), ageMonths: miesiac % 12};
      const h = formularz({pola: {age, ageMonths, height: wzrost(miesiac), weight: 31, advBoneAge: ''}, punkty: []}), visitId = `9${miesiac}1111-2222-4333-8444-555555555555`;
      h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-visit-' + visitId;
      h.kosc.load(kopia(p));
      h.win.VildaDataImportExport._ensureCurrentMeasurementInHistory(p);
      h.tabela(...p.advanced.data.measurements);
      Object.assign(p.user, {age, ageMonths, height: wzrost(miesiac), weight: 31, measurementUid: undefined, measuredAtISO: undefined});
      p.visit = {...p.visit, visitId, patientId: id, clinicalDateISO: '2026-11-17'};
      h.kosc.applyToAdvanced(p.advanced, miesiac);
      await d.v.savePatient(p, {patientId: id, dedup: false});
    },
    // Badanie karty na dzień wizyty w wieku `miesiac`: [lata, miesiąc, czy data jest przyjęta], „spór” albo null.
    badanie: async (id, miesiac) => skrot(T.badaniaZapisu(await glowa(id), {ageMonths: miesiac, height: wzrost(miesiac), weight: 29.5})),
  };
}
const skrot = ({badanie: b, niepewne}) => niepewne ? 'spór' : b && [b.lata, b.atAgeMonths, !!b.przyjete];
// Dwie karty scalone w obu kolejnościach.
async function obie(s, a, b) {
  const wynik = [];
  for (const [zrodlo, cel] of [[[a, 1], [b, 2]], [[b, 2], [a, 1]]]) {
    const z = await s.zapisz(...zrodlo), c = await s.zapisz(...cel);
    await s.v.mergePatients(z, c);
    wynik.push(c);
  }
  return wynik;
}
function wFormularzu(p) {
  const {age, ageMonths, height, weight} = p.user, h = formularz({pola: {age, ageMonths, height, weight}, punkty: kopia(p.ghTherapyPoints || [])});
  h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-visit-' + p.visit.visitId;
  h.win.VildaBoneAge.load(kopia(p), {restore: true});
  h.tabela(...p.advanced.data.measurements);
  return h.kosc.study();
}

describe('pomiar ostatniej wizyty drugiej karty', () => {
  it('zostaje w historii: wzrost, masa, wiek kostny, dzień i uwaga, a karta liczy z niego tempo wzrastania', async () => {
    const s = await sejf(), z = await s.zapisz({m: 130, rows: [[118]], ctx: kontekst(badanie(9, 130)), user: {measuredAtISO: '2025-10-17'},
      data: {currentArrowEnabled: true, currentArrowComment: ' początek leczenia '}}, 1), c = await s.zapisz({m: 142, ctx: kontekst()}, 2);
    expect((await s.v.mergePatients(z, c)).rowsAdded).toBe(2);
    const {advanced: {data: {measurements}}} = await s.glowa(c);
    expect(measurements.map(r => r.ageMonths)).toEqual([118, 130]);
    expect(measurements[1]).toEqual({ageYears: 130 / 12, ageMonths: 130, height: 132.5, weight: 29.5, boneAgeYears: 9, arrowEnabled: true, arrowComment: 'początek leczenia',
      dateISO: '2025-10-17', uid: uidWizyty(1)});
    // Odstęp do poprzedniego pomiaru: 12 miesięcy. Bez wiersza tej wizyty najbliższy byłby sprzed 24 miesięcy.
    const doTempa = s.win.VildaGrowthHistory.tempoMeasurements(await s.glowa(c));
    expect(doTempa.map(r => [r.ageMonths, r.height])).toEqual([[118, 129.5], [130, 132.5]]);
    const tempo = s.T.odcinek(s.T.wybierzPare(doTempa, {ageMonths: 142, height: 135.5}).punkt, {ageMonths: 142, height: 135.5});
    expect([tempo.gapM, tempo.cmPerYear]).toEqual([12, 3]);
  });

  // Przypadek z ALGORITHMS.md: bez tego pomiaru tempo liczyłoby się z 24 miesięcy (3 cm/rok) i nie miałoby oceny.
  it('spowolnienie widoczne tylko w ostatnich 12 miesiącach jest ocenione po scaleniu', async () => {
    const s = await sejf(), z = await s.zapisz({m: 130, rows: [[118]], ctx: kontekst(), user: {height: 133.5}}, 1), c = await s.zapisz({m: 142, ctx: kontekst()}, 2);
    await s.v.mergePatients(z, c);
    const historia = s.win.VildaGrowthHistory.tempoMeasurements(await s.glowa(c)), policz = h => s.T.policz(h, {ageMonths: 142, height: 135.5}, 'F', {});
    expect(policz(historia)).toMatchObject({cmPerYear: 2, gapM: 12, slow: true});
    expect(policz(historia.filter(r => r.ageMonths !== 130))).toMatchObject({cmPerYear: 3, gapM: 24, slow: false});
  });

  it.each([
    ['bez wieku kostnego', {m: 130, ctx: kontekst()}, [130, 132.5, 29.5, null]],
    ['z dawną liczbą bez kontekstu', {m: 130, skalar: 9}, [130, 132.5, 29.5, 9]],
    ['tylko z masą', {m: 130, ctx: kontekst(badanie(9, 130)), user: {height: null}}, [130, null, 29.5, 9]],
    ['bez wzrostu, masy i wieku kostnego', {m: 130, ctx: kontekst(null, badanie(9, 120)), user: {height: null, weight: null}}, null],
    ['bez wieku dziecka', {m: 130, ctx: kontekst(badanie(9, 130)), user: {age: null, ageMonths: null}}, null],
  ])('%s', async (_nazwa, zrodlo, wynik) => {
    const s = await sejf(), z = await s.zapisz(zrodlo, 1), c = await s.zapisz({m: 142, ctx: kontekst()}, 2);
    await s.v.mergePatients(z, c);
    expect((await s.glowa(c)).advanced?.data?.measurements?.map(r => [r.ageMonths, r.height, r.weight, r.boneAgeYears ?? null]) ?? []).toEqual(wynik ? [wynik] : []);
  });

  // Tak samo zamyka taką wizytę Gabinet. Pusty wiersz stawałby się bieżącym pomiarem po „Usuń pomiar”.
  it.each([['z datą', badanie(9, 130), [9, 130, false]], ['dawny wynik', dawna(9, 130), [9, 130, true]]])(
    'wizyta bez wzrostu i masy nie zostawia wiersza, a jej wiek kostny (%s) zostaje w karcie', async (_nazwa, current, wynik) => {
      const s = await sejf(), z = await s.zapisz({m: 130, ctx: kontekst(current), user: {height: null, weight: null}}, 1), c = await s.zapisz({m: 142, rows: [[118]], ctx: kontekst()}, 2);
      expect((await s.v.mergePatients(z, c)).rowsAdded).toBe(0);
      expect(await s.badanie(c, 142)).toEqual(wynik);
      await s.v.deleteMeasurementRow(c, (await s.v.listPatientTimelineEvents(c)).find(e => e.type === 'measurement' && e.ageMonths === 142).rowRef);
      const {user} = await s.glowa(c);
      expect([user.age * 12 + user.ageMonths, user.height, user.weight]).toEqual([118, 129.5, 26.5]);
      await expect(s.usun(c, 118)).rejects.toThrow('To jedyny pomiar pacjenta');
    });

  // Duplikat: ten sam pacjent zapisany dwa razy, z tą samą wizytą. Pomiar, który karta docelowa już ma, nie dostaje drugiego wiersza.
  const DZIEN = {measuredAtISO: '2026-06-17'}, W = (lata, inne) => wiersz(130, lata, {uid: 'w', height: wzrost(130), weight: 29.5, ...inne});
  const DATA = kontekst(badanie(9, 130)), DAWNA = kontekst(dawna(9, 130)), UWAGA = {currentArrowEnabled: true, currentArrowComment: 'start'};
  it.each([
    // [nazwa, karta źródłowa, karta docelowa, wiersze po scaleniu, badanie na dzień wizyty karty docelowej]
    ['ta sama wizyta i ten sam wynik', {m: 130, ctx: DATA, user: DZIEN}, {m: 130, ctx: DATA, user: DZIEN}, [], [9, 130, false]],
    ['ta sama wizyta z dawną wartością', {m: 130, skalar: 9}, {m: 130, skalar: 9}, [], [9, 130, true]],
    ['ta sama wizyta, wynik tylko w źródłowej', {m: 130, ctx: DATA}, {m: 130, ctx: kontekst()}, [], [9, 130, false]],
    ['ta sama wizyta, wynik tylko w docelowej', {m: 130, ctx: kontekst()}, {m: 130, ctx: DATA}, [], [9, 130, false]],
    ['ta sama wizyta, kopia tylko w źródłowej', {m: 130, rows: [[118, 9]], ctx: DAWNA}, {m: 130, ctx: kontekst()}, [[118, 9]], [9, 118, true]],
    ['ta sama wizyta, wyniki różne', {m: 130, ctx: DATA}, {m: 130, ctx: kontekst(badanie(10, 130))}, [[130, 9]], 'spór'],
    ['inny dzień tego samego miesiąca', {m: 130, ctx: DATA, user: {measuredAtISO: '2026-06-03'}}, {m: 130, ctx: DATA, user: DZIEN}, [[130, 9]], [9, 130, false]],
    ['inny wzrost', {m: 130, ctx: DATA, user: {height: 133}}, {m: 130, ctx: DATA}, [[130, 9]], [9, 130, false]],
    ['wiersz karty docelowej z tym samym wynikiem', {m: 130, ctx: DATA}, {m: 142, rows: [W(9)], ctx: kontekst()}, [[130, 9]], [9, 130, false]],
    ['wiersz karty docelowej bez wieku kostnego', {m: 130, ctx: DATA}, {m: 142, rows: [W(null)], ctx: kontekst()}, [[130, 9]], [9, 130, false]],
    ['wiersz karty docelowej z innym wynikiem', {m: 130, ctx: DATA}, {m: 142, rows: [W(10)], ctx: kontekst()}, [[130, 10], [130, 9]], 'spór'],
  ])('ten sam pomiar w obu kartach: %s', async (_nazwa, zrodlo, cel, wiersze, wynik) => {
    const s = await sejf(), z = await s.zapisz(zrodlo, 1), c = await s.zapisz(cel, 2);
    await s.v.mergePatients(z, c);
    const p = await s.glowa(c);
    expect(p.advanced.data.measurements.map(r => [r.ageMonths, r.boneAgeYears ?? null])).toEqual(wiersze);
    expect(await s.badanie(c, cel.m)).toEqual(wynik);
    expect(skrot(wFormularzu(p))).toEqual(skrot(s.T.badaniaZapisu(p)));
    expect(await s.badanie(c, cel.m + 3)).toEqual(wynik);
  });

  // Drugi wiersz tego samego miesiąca bez dnia wyłączałby tempo wzrastania.
  it.each([
    ['masy brakuje w wierszu', {m: 130, ctx: DATA}, W(null, {weight: null})],
    ['masy brakuje w wierszu, znany ten sam dzień', {m: 130, ctx: DATA, user: DZIEN}, W(null, {weight: null, dateISO: DZIEN.measuredAtISO})],
    ['masy brakuje w wizycie drugiej karty', {m: 130, ctx: DATA, user: {weight: null}}, W(null)],
    ['wzrostu brakuje w wierszu', {m: 130, ctx: DATA}, W(null, {height: null})],
  ])('ten sam pomiar w obu kartach, %s: jeden pełny wiersz i to samo tempo', async (_nazwa, zrodlo, row) => {
    const s = await sejf(), z = await s.zapisz(zrodlo, 1), c = await s.zapisz({m: 142, rows: [[118], row], ctx: kontekst()}, 2);
    expect((await s.v.mergePatients(z, c)).rowsAdded).toBe(0);
    const p = await s.glowa(c);
    expect(p.advanced.data.measurements.map(r => [r.ageMonths, r.height, r.weight, r.boneAgeYears ?? null])).toEqual([[118, 129.5, 26.5, null], [130, 132.5, 29.5, 9]]);
    const para = s.T.wybierzPare(s.win.VildaGrowthHistory.tempoMeasurements(p), {ageMonths: 142, height: 135.5});
    expect([para.gapM, para.punkt.height]).toEqual([12, 132.5]);
  });

  it('ten sam pomiar w obu kartach: brakującą masę dostaje też wizyta karty docelowej', async () => {
    const s = await sejf(), z = await s.zapisz({m: 130, ctx: DATA}, 1), c = await s.zapisz({m: 130, ctx: kontekst(), user: {weight: null}}, 2);
    await s.v.mergePatients(z, c);
    const p = await s.glowa(c);
    expect([p.user.weight, p.advanced.data.measurements, await s.badanie(c, 130)]).toEqual([29.5, [], [9, 130, false]]);
  });

  it('gdy pasują dwa pomiary, wynik dostaje ten z tym samym dniem', async () => {
    const zDniem = lata => W(lata, {uid: 'd', dateISO: DZIEN.measuredAtISO}), wyniki = p => p.advanced.data.measurements.map(r => [r.uid, r.boneAgeYears ?? null]);
    for (const [cel, wynik] of [
      [{m: 142, rows: [W(null), zDniem(null)], ctx: kontekst()}, [['w', null], ['d', 9]]],
      [{m: 142, rows: [W(null), zDniem(9)], ctx: kontekst()}, [['w', null], ['d', 9]]],
      [{m: 130, rows: [zDniem(null)], ctx: kontekst()}, [['d', 9]]],
    ]) {
      const s = await sejf(), z = await s.zapisz({m: 130, ctx: DATA, user: DZIEN}, 1), c = await s.zapisz(cel, 2);
      await s.v.mergePatients(z, c);
      const p = await s.glowa(c);
      expect([wyniki(p), p.advanced.boneAgeContext.current]).toEqual([wynik, null]);
      await sprzatnij();
    }
  });

  it('wynik i uwaga nie trafiają do dawnego odbicia punktu GH, którego Historia nie czyta', async () => {
    const gh = punkt('h', 130, null, {height: wzrost(130), weight: 29.5}), odbicie = W(null, {uid: undefined, ghSync: true, ghId: 'h'});
    for (const [punkty, dodane] of [[[gh], 1], [[], 0]]) {
      const s = await sejf(), z = await s.zapisz({m: 130, ctx: DATA, data: UWAGA}, 1), c = await s.zapisz({m: 142, rows: [odbicie], ctx: kontekst(), punkty}, 2);
      expect((await s.v.mergePatients(z, c)).rowsAdded).toBe(dodane);
      const pomiary = s.win.VildaGrowthHistory.tempoMeasurements(await s.glowa(c));
      expect(pomiary.map(r => [r.ageMonths, r.height, r.boneAgeYears])).toEqual([[130, 132.5, 9]]);
      await sprzatnij();
    }
  });

  it('ta sama wizyta (ten sam identyfikator) w obu kartach dostaje brakujący wynik, a jej wiersz także uwagę', async () => {
    const s = await sejf(), z = await s.zapisz({m: 130, ctx: DATA, data: UWAGA}, 1);
    const c = await s.zapisz({m: 130, ctx: kontekst()}, 1), d = await s.zapisz({m: 142, rows: [W(null, {uid: uidWizyty(1)})], ctx: kontekst()}, 2);
    await s.v.mergePatients(z, c);
    expect([(await s.glowa(c)).advanced.boneAgeContext.current?.years, (await s.glowa(c)).advanced.data.measurements]).toEqual([9, []]);
    await s.v.mergePatients(c, d);
    expect((await s.glowa(d)).advanced.data.measurements.map(r => [r.boneAgeYears, r.arrowComment])).toEqual([[9, 'start']]);
  });

  it('wynik zapisany w polu wizyty z innym wiekiem dziecka nie znika, w obu kolejnościach', async () => {
    const s = await sejf();
    for (const id of await obie(s, {m: 130, ctx: kontekst(badanie(8.5, 131))}, {m: 130, ctx: DATA})) {
      const {current, last} = (await s.glowa(id)).advanced.boneAgeContext;
      expect([current?.years, last?.years, last?.atAgeMonths]).toEqual([9, 8.5, 131]);
    }
  });

  it('ten sam pomiar w obu kartach: uwaga przy strzałce przechodzi do pomiaru karty docelowej', async () => {
    for (const cel of [{m: 130, ctx: DATA}, {m: 142, rows: [W(9)], ctx: kontekst()}]) {
      const s = await sejf(), z = await s.zapisz({m: 130, ctx: DATA, data: UWAGA}, 1), c = await s.zapisz(cel, 2);
      await s.v.mergePatients(z, c);
      const {measurements: [row], currentArrowEnabled, currentArrowComment} = (await s.glowa(c)).advanced.data;
      expect(row ? [row.arrowEnabled, row.arrowComment] : [currentArrowEnabled, currentArrowComment]).toEqual([true, 'start']);
      await sprzatnij();
    }
  });

  // P-LACZENIE-POMIAROW: dwa takie same dawne pomiary to jeden, z identyfikatorem karty docelowej. Punkt GH drugiej karty idzie za nim.
  it.each([
    ['dawny pomiar z „Sprawdź pomiary” w obu kartach', {rows: [wiersz(120, null, {uid: 'm-review-a'})]}, {rows: [wiersz(120, null, {uid: 'm-review-b'})]}, 120, 'm-review-b', 'm-review-a'],
    ['pomiar ostatniej wizyty, w docelowej wiersz', {rows: [wiersz(130, null, {uid: 'm-x', height: wzrost(130), weight: 29.5})]}, {}, 130, uidWizyty(1), 'm-x'],
    ['pomiar ostatniej wizyty, w docelowej wiersz bez identyfikatora', {rows: [wiersz(130, null, {uid: undefined, height: wzrost(130), weight: 29.5})]}, {}, 130, uidWizyty(1), expect.stringMatching(/^m-para-/)],
    ['pomiar ostatniej wizyty, w docelowej ta sama wizyta', {m: 130}, {}, 130, uidWizyty(1), uidWizyty(2)],
  ])('punkt GH drugiej karty wskazuje pomiar, który został: %s', async (_nazwa, docelowa, zrodlo, miesiac, przed, po) => {
    const s = await sejf(), w = (zrodlo.rows || [{height: wzrost(130), weight: 29.5}])[0];
    const p = punkt('g1', miesiac, 9, {measurementUid: przed, height: w.height, weight: w.weight, dose: 0.03});
    const c = await s.zapisz({m: 142, ...docelowa}, 2), z = await s.zapisz({m: 130, ...zrodlo, punkty: [p]}, 1);
    await s.v.mergePatients(z, c);
    const g = await s.glowa(c);
    expect(g.ghTherapyPoints[0].measurementUid).toEqual(po);
    expect(s.win.VildaGrowthHistory.tempoMeasurements(g).filter(r => r.ageMonths === miesiac)).toHaveLength(docelowa.m === miesiac ? 0 : 1);
    // Badanie jest jedno, a wersja zapisana w drugiej karcie zostaje bez zmian.
    expect(await s.badanie(c, docelowa.m ?? 142)).toEqual([9, miesiac, false]);
    const wersje = (await s.v.getPatient(c)).snapshots.flatMap(x => x.payload.ghTherapyPoints || []).map(x => x.measurementUid);
    expect(wersje).toContain(przed);
  });

  // Karta wpisuje do punktu z wizyty jej dzień, a wiersz docelowej dnia nie ma. Dawny pomiar nadal łączy się potem po treści.
  it.each([['jeden punkt z dniem pomiaru', ['g1']], ['dwa punkty tego pomiaru', ['g1', 'g2']]])('pomiar ostatniej wizyty jest w docelowej wierszem bez identyfikatora: %s, tempo zostaje', async (_nazwa, numery) => {
    const s = await sejf(), dawny = () => wiersz(130, null, {uid: undefined, height: wzrost(130), weight: 29.5}), miesiace = p => s.win.VildaGrowthHistory.tempoMeasurements(p).map(r => r.ageMonths);
    const punkty = numery.map(id => punkt(id, 130, null, {measurementUid: uidWizyty(1), height: wzrost(130), weight: 29.5, dose: 0.03, dateISO: '2025-06-17'}));
    const c = await s.zapisz({m: 142, rows: [dawny()]}, 2), z = await s.zapisz({m: 130, user: {measuredAtISO: '2025-06-17'}, punkty}, 1), trzecia = await s.zapisz({m: 141, rows: [dawny()]}, 3);
    await s.v.mergePatients(z, c);
    expect(miesiace(await s.glowa(c))).toEqual([130]);
    await s.v.mergePatients(trzecia, c);
    expect(miesiace(await s.glowa(c))).toEqual([130, 141]);
  });

  it('kopia pomiaru w „Szacowanym spożyciu energii” drugiej karty też idzie za nim, więc obejmuje ją późniejsza poprawka masy', async () => {
    const s = await sejf(), dawny = uid => wiersz(128, null, {uid, height: 132, weight: 29.5});
    const z = await s.zapisz({m: 134, rows: [dawny('m-review-b')], intake: {estKcalPerDay: 1800, history: [{uid: 'm-review-b', ageMonths: 128, ageYears: 128 / 12, height: 132, weight: 29.5}]}}, 1);
    const c = await s.zapisz({m: 140, rows: [dawny('m-review-a')]}, 2);
    await s.v.mergePatients(z, c);
    await s.popraw(c, 128, {weight: 27.5});
    expect((await s.glowa(c)).intake).toMatchObject({estKcalPerDay: null, history: [{uid: 'm-review-a', weight: 27.5}]});
  });

  it('w Free scalanie zostaje bez zmian', async () => {
    const s = await sejf('free'), z = await s.zapisz({m: 130, ctx: kontekst(badanie(9, 130))}, 1), c = await s.zapisz({m: 142, ctx: kontekst()}, 2);
    expect((await s.v.mergePatients(z, c)).rowsAdded).toBe(0);
    expect((await s.glowa(c)).advanced.data.measurements).toEqual([]);
  });
});

describe('wiek kostny karty po scaleniu', () => {
  // [nazwa, karta, karta, badanie na dzień późniejszej wizyty]
  it.each([
    ['9; 9 i 8,5; 9 (same liczby): inny wynik kończy badanie z pierwszej karty', {m: 132, rows: [[114, 9]], skalar: 9}, {m: 142, rows: [[138, 8.5]], skalar: 9}, [9, 142, true]],
    ['to samo z kopią przed wizytą', {m: 132, rows: [[114, 9], [126, 9]], skalar: 9}, {m: 142, rows: [[134, 8.5], [138, 9]], skalar: 9}, [9, 138, true]],
    ['inny wynik tylko w polu wizyty drugiej karty', {m: 127, rows: [[112, 9]], skalar: 8.5}, {m: 135, skalar: 9}, [9, 135, true]],
    ['inny wynik z datą w polu wizyty drugiej karty', {m: 127, rows: [[112, 9]], ctx: kontekst(badanie(8.5, 127))}, {m: 135, skalar: 9}, [9, 135, true]],
    ['inny wynik drugiej karty wewnątrz ciągu pierwszej', {m: 132, rows: [[122, 8.5]]}, {m: 126, rows: [[112, 9]], skalar: 9}, [9, 126, true]],
    ['ten sam wynik w wierszu karty bez dawnej wartości', {m: 130, rows: [[128, 9]]}, {m: 139, rows: [[132, 9]], skalar: 9}, [9, 128, true]],
    ['badanie z datą bez wiersza i późniejsza dawna wartość', {m: 134, rows: [[132]], ctx: kontekst(null, badanie(9, 132))}, {m: 143, skalar: 9}, [9, 132, false]],
    ['badanie z datą w polu i dawna wartość w wierszu drugiej karty', {m: 130, ctx: kontekst(badanie(9, 130))}, {m: 139, rows: [[132, 9]], skalar: 9}, [9, 130, false]],
    ['„ostatni znany” bez pomiaru, inny wynik wewnątrz jego ciągu', {m: 144, rows: [[116, 10]], skalar: 9}, {m: 125, rows: [[114, 9]], ctx: kontekst(null, dawna(9, 125))}, [9, 144, true]],
    ['różne wyniki z datą z tego samego miesiąca', {m: 126, ctx: kontekst(badanie(9, 126))}, {m: 126, ctx: kontekst(badanie(10, 126))}, 'spór'],
  ])('%s: ten sam wynik w obu kolejnościach, w sejfie i w formularzu', async (_nazwa, a, b, wynik) => {
    const s = await sejf();
    for (const id of await obie(s, a, b)) {
      const p = await s.glowa(id);
      // W dniu wizyty karty docelowej z tego samego miesiąca liczy się jej własny wynik, więc spór widać miesiąc później.
      expect(await s.badanie(id, Math.max(a.m, b.m) + (wynik === 'spór'))).toEqual(wynik);
      expect(skrot(wFormularzu(p))).toEqual(skrot(s.T.badaniaZapisu(p)));
    }
  });

  // Trzy karty: karta docelowa bez wieku kostnego i dwie z wynikami.
  const PUSTA = {m: 138, ctx: kontekst()};
  it.each([
    ['same liczby', {m: 126, skalar: 8.5}, {m: 142, skalar: 9}, [9, 142, true]],
    ['badania z datą', {m: 126, ctx: kontekst(badanie(8.5, 126))}, {m: 142, ctx: kontekst(badanie(9, 142))}, [9, 142, false]],
    ['ta sama liczba', {m: 126, skalar: 9}, {m: 129, skalar: 9}, [9, 126, true]],
  ])('kolejne scalenia nie gubią najnowszego badania: %s', async (_nazwa, b, c, wynik) => {
    const plany = {'c>b b>a': [['c', 'b'], ['b', 'a']], 'b>c c>a': [['b', 'c'], ['c', 'a']], 'c>a b>a': [['c', 'a'], ['b', 'a']], 'b>a c>a': [['b', 'a'], ['c', 'a']]};
    for (const [plan, kroki] of Object.entries(plany)) {
      const s = await sejf(), id = {a: await s.zapisz(PUSTA, 1), b: await s.zapisz(b, 2), c: await s.zapisz(c, 3)};
      for (const [z, cel] of kroki) await s.v.mergePatients(id[z], id[cel]);
      expect([plan, await s.badanie(id.a, 142)]).toEqual([plan, wynik]);
      await sprzatnij();
    }
  });

  it('badanie z usuniętego pomiaru nie wraca po scaleniu', async () => {
    for (const odwrotnie of [false, true]) {
      const s = await sejf(), a = await s.zapisz({m: 128, rows: [[120, 10]], ctx: kontekst(null, dawna(10, 120))}, 1), b = await s.zapisz({m: 126, ctx: kontekst()}, 2);
      await s.usun(a, 120);
      expect(await s.badanie(a, 128)).toBe(null);
      const [z, c] = odwrotnie ? [b, a] : [a, b];
      await s.v.mergePatients(z, c);
      expect(await s.badanie(c, 128)).toBe(null);
      await sprzatnij();
    }
  });

  it('pomiar i jego dawny punkt GH zostają jednym badaniem, gdy przed scaleniem poprawiono wiek pomiaru', async () => {
    for (const [nowyWiek, miesiac] of [[115, 115], [105, 110]]) {
      const s = await sejf(), gh = punkt('g', 110, 8.5, {height: wzrost(110), weight: 26});
      const a = await s.zapisz({m: 131, rows: [[110, 8.5]], ctx: kontekst(dawna(8.5, 131)), punkty: [gh]}, 1), b = await s.zapisz({m: 118, ctx: kontekst()}, 2);
      await s.popraw(a, 110, {ageMonths: nowyWiek});
      const przed = await s.badanie(a, 131);
      expect(przed).toEqual([8.5, miesiac, true]);
      await s.v.mergePatients(a, b);
      expect(await s.badanie(b, 131)).toEqual(przed);
      await sprzatnij();
    }
  });

  // Poprawka pierwszego pomiaru bez identyfikatora zapisuje go wprost jako badanie z przyjętą datą. To nadal nie jest wskazanie.
  it.each([
    ['bez poprawki', null, 132],
    ['dzień', {dateISO: '2025-12-20'}, 132],
    ['wzrost', {height: 133.4}, 132],
    ['wiek i dzień', {ageMonths: 133, dateISO: '2026-01-17'}, 133],
  ])('pierwszy pomiar poprawiony przed scaleniem (%s): badaniem jest wcześniejszy pomiar drugiej karty z tą liczbą', async (_nazwa, zmiana, m) => {
    const s = await sejf(), bezUid = m => wiersz(m, 9, {uid: undefined});
    const jedna = {m: 142, rows: [bezUid(132), bezUid(138)], ctx: kontekst(null, dawna(9, 138))}, druga = {m: 130, rows: [[124, 9]], ctx: kontekst(null, dawna(9, 124))};
    for (const odwrotnie of [false, true]) {
      const c = await s.zapisz(jedna, 2), z = await s.zapisz(druga, 1);
      if (zmiana) await s.popraw(c, 132, zmiana);
      expect(await s.badanie(c, 142)).toEqual([9, m, true]);
      const cel = odwrotnie ? z : c;
      await s.v.mergePatients(odwrotnie ? c : z, cel);
      expect(await s.badanie(cel, 142)).toEqual([9, 124, true]);
      expect(s.T.badaniaZapisu(await s.glowa(cel)).kopie.filter(k => !k.pierwsza).map(k => k.atAgeMonths).sort()).toEqual([m, 138]);
    }
  });

  // Ten sam pacjent zapisany dwa razy, a „Sprawdź pomiary” nadało dawnym pomiarom w każdej karcie inne identyfikatory albo tylko w jednej.
  const NUMERY = [['„Sprawdź pomiary” w obu kartach', 'ab'], ['bez identyfikatorów', ''], ['„Sprawdź pomiary” tylko w pierwszej', 'a'], ['„Sprawdź pomiary” tylko w drugiej', 'b']];
  it.each(NUMERY)('wspólne dawne pomiary (%s): liczba po innym wyniku, który zna tylko druga karta, jest osobnym badaniem', async (_nazwa, numery) => {
    const s = await sejf(), r = (k, m, lata) => wiersz(m, lata, {uid: numery.includes(k) ? `m-review-${k}-${m}` : undefined});
    const a = {m: 139, rows: [r('a', 112, 9), r('a', 138, 9)], ctx: kontekst(dawna(9, 139))};
    const b = {m: 145, rows: [r('b', 112, 9), wiersz(118, 8.5, {uid: undefined}), r('b', 138, 9)], ctx: kontekst(dawna(9, 145))};
    for (const [zrodlo, cel] of [[[a, 1], [b, 2]], [[b, 2], [a, 1]]]) {
      const z = await s.zapisz(...zrodlo), c = await s.zapisz(...cel);
      for (const [id, m] of [[z, zrodlo[0].m], [c, cel[0].m]]) await s.nowaWizyta(id, m + 1); // karta ma już spis kopii
      const wA = zrodlo[1] === 1 ? z : c;
      expect(await s.badanie(wA, 140)).toEqual([9, 112, true]); // sama nie zna wyniku 8,5
      await s.v.mergePatients(z, c);
      const {advanced: {data: {measurements}}} = await s.glowa(c);
      expect(measurements.filter(x => x.boneAgeYears).map(x => [x.ageMonths, x.boneAgeYears])).toEqual([[112, 9], [118, 8.5], [138, 9]]);
      expect(await s.badanie(c, 146)).toEqual([9, 138, true]);
    }
  });

  // Druga karta zna ten pomiar jako kopię. Wskazanie lekarza ma pierwszeństwo także wtedy, gdy zapisano je samym miesiącem,
  // a pomiar dostał identyfikator dopiero później: po „Sprawdź pomiary” albo po scaleniu.
  it.each([...NUMERY.map(x => [...x, false]), ['„Sprawdź pomiary” w pierwszej dopiero po wskazaniu', 'b', true]])('wspólne dawne pomiary (%s): pomiar wskazany przez lekarza w pierwszej karcie zostaje badaniem', async (_nazwa, numery, potem) => {
    const s = await sejf(), uid = (k, m) => numery.includes(k) ? `m-review-${k}-${m}` : undefined, rows = k => [120, 134].map(m => wiersz(m, 9, {uid: uid(k, m)}));
    const a = {m: 142, rows: rows('a'), ctx: kontekst(null, dawna(9, 134))}, b = {m: 138, rows: rows('b'), ctx: kontekst(null, dawna(9, 134))};
    for (const odwrotnie of [false, true]) {
      const idA = await s.zapisz(a, 1), idB = await s.zapisz(b, 2), p = kopia(await s.glowa(idA));
      p.advanced.boneAgeContext = kopia(s.T.potwierdzBadanie(p.advanced.boneAgeContext, {years: 9, uid: uid('a', 134) || null, atAgeMonths: 134}, s.T.badaniaZapisu(p).kopie));
      p.advanced.data.boneAgeContext = kopia(p.advanced.boneAgeContext);
      if (potem) p.advanced.data.measurements.forEach(r => { r.uid = 'm-review-a-' + r.ageMonths; });
      await s.v.savePatient(p, {patientId: idA, dedup: false});
      await s.nowaWizyta(idB, 139); // karta ma już spis kopii
      expect([await s.badanie(idA, 142), await s.badanie(idB, 142)]).toEqual([[9, 134, false], [9, 120, true]]);
      const [z, c] = odwrotnie ? [idA, idB] : [idB, idA];
      await s.v.mergePatients(z, c);
      expect(await s.badanie(c, 142)).toEqual([9, 134, false]);
    }
  });

  // Lekarz zmienił w pierwszej karcie pierwszy pomiar z dawną liczbą, a druga karta ma go jeszcze po staremu.
  it.each(NUMERY.flatMap(([nazwa, numery]) => [
    [nazwa, 'skasowany wynik', numery, (s, id) => s.popraw(id, 110, {boneAgeYears: null}), [8, 106, false]],
    [nazwa, 'usunięty pomiar', numery, (s, id) => s.usun(id, 110), [8, 106, false]],
    [nazwa, 'wynik poprawiony na 9,5', numery, (s, id) => s.popraw(id, 110, {boneAgeYears: 9.5}), [9.5, 110, false]],
  ]))('wspólne dawne pomiary (%s): %s w pierwszej karcie nie wraca z drugiej', async (_nazwa, _co, numery, zmien, wynik) => {
    const karta = k => ({m: 128, rows: [[106, 8], [110, 9], [118, 9]].map(([m, lata]) => wiersz(m, lata, {uid: numery.includes(k) ? `m-review-${k}-${m}` : undefined})), ctx: kontekst(dawna(9, 128))});
    const s = await sejf();
    for (const odwrotnie of [false, true]) {
      const a = await s.zapisz(karta('a'), 1), b = await s.zapisz(karta('b'), 2);
      await zmien(s, a);
      expect([await s.badanie(a, 133), await s.badanie(b, 133)]).toEqual([wynik, [9, 110, true]]);
      const [z, c] = odwrotnie ? [a, b] : [b, a];
      await s.v.mergePatients(z, c);
      expect(await s.badanie(c, 133)).toEqual(wynik);
    }
  });

  it.each([['a', false], ['b', false], ['ab', false], ['a', true], ['ab', true]])('„Sprawdź pomiary” użyte dopiero po zapisaniu spisu (karty: %s): badanie nie ginie, a poprawione nie wraca (poprawka: %s)', async (ktore, poprawka) => {
    const s = await sejf(), karta = {m: 128, rows: [[106, 8], [118, 9]].map(([m, lata]) => wiersz(m, lata, {uid: undefined})), ctx: kontekst(dawna(9, 128))};
    for (const odwrotnie of [false, true]) {
      const id = {a: await s.zapisz(karta, 1), b: await s.zapisz(karta, 2)};
      for (const k of 'ab') {
        await s.nowaWizyta(id[k], 131);
        if (!ktore.includes(k)) continue;
        const p = kopia(await s.glowa(id[k]));
        expect(p.advanced.boneAgeContext.undated[0].first).toEqual([{uid: null, atAgeMonths: 118}]);
        for (const r of p.advanced.data.measurements) r.uid ||= `m-review-${k}-${r.ageMonths}`;
        await s.v.savePatient(p, {patientId: id[k], dedup: false});
      }
      if (poprawka) await s.popraw(id.a, 118, {boneAgeYears: 9.5});
      const [z, c] = odwrotnie ? [id.a, id.b] : [id.b, id.a];
      await s.v.mergePatients(z, c);
      expect(await s.badanie(c, 133)).toEqual(poprawka ? [9.5, 118, false] : [9, 118, true]);
    }
  });

  it.each([['a'], ['ab']])('liczba tylko w punkcie GH pomiaru z poprawionym wiekiem nadal przy nim stoi („Sprawdź pomiary”: %s)', async numery => {
    const uid = (k, m) => numery.includes(k) ? `m-review-${k}-${m}` : undefined;
    const s = await sejf(), karta = k => ({m: 128, ctx: kontekst(dawna(9, 128)), rows: [wiersz(106, 9, {uid: uid(k, 106)}), wiersz(122, null, {uid: uid(k, 122)})],
      punkty: [punkt('g' + k, 122, 9, {height: wzrost(122), weight: 26.5, dose: 0.03, ...(uid(k, 122) && {measurementUid: uid(k, 122)})})]});
    for (const odwrotnie of [false, true]) {
      const a = await s.zapisz(karta('a'), 1), b = await s.zapisz(karta('b'), 2), [z, c] = odwrotnie ? [a, b] : [b, a];
      await s.popraw(a, 122, {ageMonths: 123});
      await s.v.mergePatients(z, c);
      expect(await s.badanie(c, 133)).toEqual([9, 106, true]);
    }
  });

  it.each([['m-review-a-'], [null]])('liczba poprawiona w jednej karcie nie zamienia w kopię osobnego badania drugiej z tego miesiąca (numer: %s)', async numer => {
    const s = await sejf(), uid = m => numer ? numer + m : undefined;
    for (const odwrotnie of [false, true]) {
      const a = await s.zapisz({m: 128, ctx: kontekst(dawna(9, 128)), rows: [wiersz(122, 9, {uid: uid(122), dateISO: '2026-03-02'}), wiersz(126, 9, {uid: uid(126)})]}, 1);
      const b = await s.zapisz({m: 127, rows: [wiersz(122, 9, {uid: 'm-0f0e0d0c-1111-4222-8333-444444444444', height: 131.4, dateISO: '2026-03-20'})]}, 2), [z, c] = odwrotnie ? [a, b] : [b, a];
      await s.popraw(a, 122, {boneAgeYears: 8.5});
      await s.v.mergePatients(z, c);
      expect((await s.badanie(c, 131)).slice(0, 2)).toEqual([9, 122]);
    }
  });

  it.each(['', 'ab'].flatMap(numery => [[numery, 'skasował', {boneAgeYears: null}, [9, 106, true]], [numery, 'poprawił na 9,5', {boneAgeYears: 9.5}, [9.5, 122, false]]]))('lekarz wskazał pomiar, a potem wynik przy nim zmienił: wskazanie nie wraca („Sprawdź pomiary”: %s, %s)', async (numery, _co, zmiana, wynik) => {
    const s = await sejf(), karta = k => ({m: 128, ctx: kontekst(dawna(9, 128)), rows: [106, 122].map(m => wiersz(m, 9, {uid: numery.includes(k) ? `m-review-${k}-${m}` : undefined}))});
    for (const odwrotnie of [false, true]) {
      const a = await s.zapisz(karta('a'), 1), b = await s.zapisz(karta('b'), 2), [z, c] = odwrotnie ? [a, b] : [b, a];
      expect(await s.wskaz(a, 9, x => x.atAgeMonths === 122)).toBe(true);
      await s.popraw(a, 122, zmiana);
      await s.v.mergePatients(z, c);
      expect(await s.badanie(c, 133)).toEqual(wynik);
    }
  });

  it.each(['usunięty', 'unieważniony'].flatMap(co => [[co, false], [co, true]]))('dawny punkt GH %s przed scaleniem: liczba w jego wierszu nadal jest badaniem (odwrotnie: %s)', async (co, odwrotnie) => {
    const s = await sejf(), {T} = s, p = kopia({m: 128, ctx: kontekst(dawna(9, 128)), rows: [106, 122].map(m => wiersz(m, 9, {uid: undefined})), punkty: [punkt('g1', 106, 9, {height: wzrost(106), dose: 0.03})]});
    const a = await s.zapisz(p, 1), zapis = kopia(await s.glowa(a)), przed = kopia(zapis.ghTherapyPoints), {kopie} = T.badaniaZapisu(zapis);
    zapis.ghTherapyPoints = co === 'usunięty' ? [] : przed.map(x => ({...x, invalidatedAtISO: '2026-06-18T08:00:00.000Z'}));
    zapis.advanced.boneAgeContext = kopia(T.zmienionePunkty(zapis.advanced.boneAgeContext, przed, zapis.ghTherapyPoints, kopie));
    zapis.advanced.data.boneAgeContext = kopia(zapis.advanced.boneAgeContext);
    await s.v.savePatient(zapis, {patientId: a, dedup: false});
    expect(await s.badanie(a, 133)).toEqual([9, 106, true]);
    const b = await s.zapisz({m: 130, rows: [wiersz(100, null, {uid: undefined})]}, 2), [z, c] = odwrotnie ? [a, b] : [b, a];
    await s.v.mergePatients(z, c);
    expect(await s.badanie(c, 133)).toEqual([9, 106, true]);
  });

  it.each([[false, 'acb'], [false, 'abc'], [false, 'cab'], [false, 'bca'], [true, 'acb'], [true, 'abc'], [true, 'bca'], [true, 'cba']])('dawna liczba skasowana w jednej z trzech kart nie wraca z żadnej (dwa punkty GH: %s, kolejność: %s)', async (dwa, kolejnosc) => {
    const s = await sejf(), karty = {
      a: {m: 128, ctx: kontekst(dawna(9, 128)), rows: [wiersz(104, 9, {uid: undefined})]},
      b: {m: 131, ctx: kontekst(dawna(9, 131)), rows: [wiersz(104, 9, {uid: undefined})], punkty: [punkt('gb', 104, 9, {height: wzrost(104), dose: 0.03})]},
      c: {m: 135, ctx: kontekst(dawna(9, 135)), rows: [wiersz(104, 9, {uid: 'm-review-c-104'})], punkty: dwa ? [punkt('gc', 104, 9, {height: wzrost(104), dose: 0.03, measurementUid: 'm-review-c-104'})] : []}};
    const id = {};
    for (const [nr, k] of ['a', 'b', 'c'].entries()) id[k] = await s.zapisz(karty[k], nr + 1);
    await s.popraw(id.a, 104, {boneAgeYears: null});
    for (const k of kolejnosc.slice(1)) await s.v.mergePatients(id[k], id[kolejnosc[0]]);
    expect(await s.badanie(id[kolejnosc[0]], 137)).toBeNull();
  });

  it.each(['usunięty', 'poprawiony na 9,5'].flatMap(co => ['abc', 'cba', 'bca'].map(kolejnosc => [co, kolejnosc])))('dwa dawne pomiary jednego miesiąca, jeden %s w karcie z numerami, trzy karty (%s)', async (co, kolejnosc) => {
    const s = await sejf(), id = {};
    for (const [nr, k] of ['a', 'b', 'c'].entries()) {
      const uid = x => k === 'b' ? 'm-review-b-' + x : undefined, m = 128 + nr * 3;
      id[k] = await s.zapisz({m, ctx: kontekst(dawna(9, m)), rows: [wiersz(104, 9, {uid: uid('104')}), wiersz(104, 9, {uid: uid('104x'), height: 126.7}), wiersz(113, 9, {uid: uid('113')})]}, nr + 1);
    }
    await (co === 'usunięty' ? s.usun(id.b, 104, wzrost(104)) : s.popraw(id.b, 104, {boneAgeYears: 9.5}, wzrost(104)));
    for (const k of kolejnosc.slice(1)) {
      await s.v.mergePatients(id[k], id[kolejnosc[0]]);
      expect(await s.badanie(id[kolejnosc[0]], 137)).toEqual(co === 'usunięty' ? [9, 104, true] : 'spór');
    }
  });

  // Karta `a` jest otwarta w formularzu, w drugim oknie zostaje scalona do `b`, potem formularz się zapisuje.
  async function formularzPoScaleniu(s, a, b, zmiana) {
    const baza = kopia(await s.glowa(a)), form = kopia(baza);
    await s.v.mergePatients(a, b);
    form.user.weight += 0.4;
    zmiana?.(form);
    await s.v.savePatient(form, {patientId: b, dedup: false, baselinePayload: baza, dolaczPoScaleniu: a});
  }
  it.each([[undefined, 'm-review-b'], [undefined, 'm-wpisany-b'], [undefined, undefined], ['m-review-a', 'm-review-b']])('wskazanie z formularza otwartego przed scaleniem zostaje (numery %s i %s)', async (ua, ub) => {
    const s = await sejf(), wiersze = u => [wiersz(110, 9, {uid: u && u + '0'}), wiersz(119, 9, {uid: u && u + '9'})];
    const a = await s.zapisz({m: 131, ctx: kontekst(dawna(9, 131)), rows: wiersze(ua)}, 1), b = await s.zapisz({m: 134, ctx: kontekst(dawna(9, 134)), rows: wiersze(ub)}, 2);
    await formularzPoScaleniu(s, a, b, f => {
      const k = s.T.potwierdzBadanie(f.advanced.boneAgeContext, {years: 9, uid: ua ? ua + '9' : null, atAgeMonths: 119}, s.T.badaniaZapisu(f).kopie);
      f.advanced.boneAgeContext = kopia(k);
      f.advanced.data.boneAgeContext = kopia(k);
    });
    expect(await s.badanie(b, 137)).toEqual([9, 119, false]);
  });

  it('formularz otwarty przed scaleniem nie zmienia badania, gdy pomiar dostaje jego numer', async () => {
    const s = await sejf();
    const a = await s.zapisz({m: 135, ctx: kontekst(dawna(9, 135)), rows: [wiersz(110, 9, {uid: 'm-review-a'}), wiersz(113, 9, {uid: 'm-a3'})]}, 1);
    const b = await s.zapisz({m: 129, ctx: kontekst(dawna(9, 129)), rows: [wiersz(110, 9, {uid: 'm-review-b'}), wiersz(113, 9, {uid: 'm-review-b3'})]}, 2);
    await s.popraw(a, 113, {boneAgeYears: 9.5});
    await s.popraw(b, 110, {boneAgeYears: null});
    await formularzPoScaleniu(s, a, b);
    expect(await s.badanie(b, 111)).toEqual([9, 110, true]);
    expect(await s.badanie(b, 137)).toEqual([9.5, 113, false]);
  });

  it('wskazany dawny wiersz nie łączy się z wierszem bieżącej wizyty tej samej karty', async () => {
    const s = await sejf(), wizyta = 'm-visit-21111111-2222-4333-8444-555555555555';
    const b = await s.zapisz({m: 107, ctx: kontekst(dawna(9, 107)), rows: [wiersz(104, 9, {uid: undefined}), wiersz(107, 9, {uid: undefined})]}, 2);
    const a = await s.zapisz({m: 116, ctx: kontekst(), rows: [wiersz(107, 9, {uid: wizyta})]}, 1);
    expect(await s.wskaz(b, 9, x => x.atAgeMonths === 107)).toBe(true);
    await s.v.mergePatients(a, b);
    expect((await s.badanie(b, 137)).slice(0, 2)).toEqual([9, 107]);
  });

  it.each([[undefined, 'm-2'], [undefined, 'm-review-2'], ['m-1', 'm-2']])('wskazanie nie obejmuje drugiego pomiaru tego miesiąca, do którego należy dawny punkt GH (%s i %s)', async (pierwszy, drugi) => {
    const s = await sejf(), wyzszy = {height: wzrost(119) + 0.7, dateISO: '2026-05-17'};
    const id = await s.zapisz({m: 131, ctx: kontekst(dawna(9, 131)), rows: [wiersz(110, 9, {uid: undefined}), wiersz(119, 9, {uid: pierwszy, dateISO: '2026-05-03'}), wiersz(119, 9, {uid: drugi, ...wyzszy})],
      punkty: [punkt('g', 119, 9, {weight: 26.5, dose: 0.03, ...wyzszy})]}, 1);
    expect(await s.wskaz(id, 9, x => x.atAgeMonths === 119 && x.pomiar.height === wzrost(119))).toBe(true);
    expect(s.T.badaniaZapisu(await s.glowa(id)).doWskazania.map(x => x.uid)).toContain(drugi);
    await s.popraw(id, 119, {boneAgeYears: null, dateISO: '2026-05-03'}, wzrost(119));
    expect((await s.badanie(id, 137)).slice(0, 2)).toEqual([9, 110]);
  });

  it.each([['bez wieku kostnego', null], ['z wiekiem kostnym', 9]])('wskazanie działa przy dawnym wierszu z dawnym punktem GH %s', async (_opis, lata) => {
    const s = await sejf();
    const id = await s.zapisz({m: 131, ctx: kontekst(dawna(9, 131)), rows: [wiersz(110, 9, {uid: undefined}), wiersz(119, 9, {uid: undefined})], punkty: [punkt('g', 119, lata, {height: wzrost(119), weight: 26.5, dose: 0.03})]}, 1);
    expect(await s.wskaz(id, 9, x => x.atAgeMonths === 119)).toBe(true);
    expect(await s.badanie(id, 137)).toEqual([9, 119, false]);
  });

  it.each([['abc'], ['cba'], ['bca']])('osobno wpisany pomiar miesiąca, w którym inna karta skasowała wynik, zostaje badaniem (%s)', async kolejnosc => {
    const s = await sejf(), id = {}, uid = (k, m) => `m-review-${k}-${m}`;
    id.a = await s.zapisz({m: 128, ctx: kontekst(), rows: [wiersz(104, 9, {uid: 'm-0f0e0d0c-1111-4222-8333-444444444440', height: wzrost(104) + 0.3}), wiersz(110, 9, {uid: uid('a', 110)})]}, 1);
    id.b = await s.zapisz({m: 131, ctx: kontekst(dawna(9, 131)), rows: [wiersz(104, 9, {uid: uid('b', 104)}), wiersz(110, 9, {uid: uid('b', 110)})]}, 2);
    id.c = await s.zapisz({m: 134, ctx: kontekst(dawna(9, 134)), rows: [wiersz(104, 9, {uid: uid('c', 104)}), wiersz(110, 9, {uid: uid('c', 110)})]}, 3);
    await s.popraw(id.c, 104, {boneAgeYears: null});
    for (const k of kolejnosc.slice(1)) await s.v.mergePatients(id[k], id[kolejnosc[0]]);
    expect(await s.badanie(id[kolejnosc[0]], 137)).toEqual([9, 104, true]);
  });

  it.each([undefined, 'm-review-a-106'].flatMap(uid => [[uid, 'bez zmian', null, [9, 106]], [uid, 'skasowany', {boneAgeYears: null}, uid ? null : [9, 106]], [uid, 'poprawiony na 9,5', {boneAgeYears: 9.5}, 'spór']]))('dawny pomiar (%s) i jego kopia wpisana ponownie w drugiej karcie, wynik w pierwszej %s', async (uid, _co, zmiana, wynik) => {
    const s = await sejf(), wpisany = 'm-0f0e0d0c-1111-4222-8333-444444444444';
    for (const odwrotnie of [false, true]) {
      const a = await s.zapisz({m: 128, ctx: kontekst(dawna(9, 128)), rows: [wiersz(106, 9, {uid})], punkty: [punkt('ga', 106, null, {height: wzrost(106), dose: 0.03, ...(uid && {measurementUid: uid})})]}, 1);
      const b = await s.zapisz({m: 131, ctx: kontekst(dawna(9, 131)), rows: [wiersz(106, 9, {uid: wpisany})]}, 2), [z, c] = odwrotnie ? [a, b] : [b, a];
      if (zmiana) await s.popraw(a, 106, zmiana);
      await s.v.mergePatients(z, c);
      const w = await s.badanie(c, 137), wiersze = (await s.glowa(c)).advanced.data.measurements.filter(r => r.ageMonths === 106);
      expect(Array.isArray(w) ? w.slice(0, 2) : w).toEqual(wynik);
      expect(wiersze.map(r => r.uid)).toContain(wpisany);
      // Poprawka nadaje własny numer pomiarowi bez numeru. Dwa takie numery to dwa pomiary, każdy ze swoją wartością.
      if (_co !== 'poprawiony na 9,5') expect(wiersze).toHaveLength(zmiana && !uid ? 2 : 1);
    }
  });

  it.each([[false], [true]])('dwa takie same pomiary jednego miesiąca: punkt GH idzie do tego, z którym połączył się jego pomiar (odwrotna kolejność: %s)', async odwrotnie => {
    const w = (uid, lata, uwaga) => wiersz(130, lata, {uid, height: 132.5, weight: 28, ...(uwaga && {arrowEnabled: true, arrowComment: 'uwaga'})});
    const s = await sejf(), rows = [w('m-review-a1', null, true), w('m-review-a2', 9, true)], c = await s.zapisz({m: 142, rows: odwrotnie ? rows.reverse() : rows}, 2);
    const z = await s.zapisz({m: 138, rows: [w('m-review-x', 9)], punkty: [punkt('g1', 130, 9.5, {height: 132.5, weight: 28, dose: 0.03, measurementUid: 'm-review-x'})]}, 1);
    await s.v.mergePatients(z, c);
    expect((await s.glowa(c)).ghTherapyPoints[0].measurementUid).toBe('m-review-a2');
    expect(await s.badanie(c, 143)).toEqual([9, 130, false]);
  });

  it('badanie przy pomiarze z poprawionym wiekiem, poza ciągiem swojej liczby, nie wraca pod dawnym wiekiem', async () => {
    const s = await sejf(), a = await s.zapisz({m: 145, rows: [[126, 8.5], [130, 10]], ctx: kontekst(null, dawna(10, 130))}, 1), b = await s.zapisz({m: 136, ctx: kontekst()}, 2);
    await s.popraw(a, 130, {ageMonths: 117});
    expect(await s.badanie(a, 145)).toEqual([8.5, 126, false]);
    await s.v.mergePatients(a, b);
    expect(await s.badanie(b, 145)).toEqual([8.5, 126, false]);
  });

  // Formularz karty docelowej otwarty przed scaleniem nie zna jeszcze pomiarów drugiej karty. Zapis następnej wizyty ich nie gubi.
  it.each([
    ['z datą', badanie(9, 134), 8, [9, 134, false]],
    ['bez daty, ta sama liczba we wcześniejszym wierszu', dawna(9, 134), 9, [9, 126, true]],
  ])('formularz otwarty przed scaleniem i zapisany po nim zachowuje badanie drugiej karty %s', async (_nazwa, current, wczesniej, wynik) => {
    const s = await sejf(), c = await s.zapisz({m: 138, rows: [[120]], ctx: kontekst()}, 1), z = await s.zapisz({m: 134, rows: [[126, wczesniej]], ctx: kontekst(current)}, 2);
    const [row] = await s.v.getPatientVisits(c), otwarta = kopia(row.payload), {profile} = await s.v.getPatient(c), contentDigest = await s.v.visitContentDigest(row.payload);
    await s.v.mergePatients(z, c);
    expect(await s.badanie(c, 138)).toEqual(wynik);
    const p = kopia(otwarta), user = {age: 12, ageMonths: 0, height: wzrost(144), weight: 31}, h = formularz({pola: {...user, advBoneAge: ''}});
    h.kosc.load(kopia(otwarta));
    h.win.VildaDataImportExport._ensureCurrentMeasurementInHistory(p);
    h.tabela(...p.advanced.data.measurements);
    h.kosc.applyToAdvanced(p.advanced, 144);
    Object.assign(p.user, user);
    p.visit = {...karta({m: 144}, 3).visit, clinicalDateISO: '2026-12-17', patientId: c};
    await s.v.savePatient(p, {patientId: c, dedup: false, baselinePayload: otwarta, firstVisit: {patientId: c, visitId: wizytaId(3), isCurrent: () => true},
      zrodloWizyty: {snapshotId: row.snapshotId, rev: row.rev, updatedAtISO: row.updatedAtISO || row.savedAtISO, contentDigest, profileRevisionId: profile?.revisionId}});
    const po = await s.glowa(c);
    expect(po.advanced.data.measurements.map(r => [r.ageMonths, r.boneAgeYears ?? null])).toEqual([[120, null], [126, wczesniej], [134, 9], [138, null]]);
    expect(await s.badanie(c, 144)).toEqual(wynik);
  });

  // Losowe pary kart (stałe ziarno). Wzór: jedna karta ze wszystkimi pomiarami, w której wcześniejsza wizyta jest wierszem,
  // a jej wiek kostny „ostatnim znanym”, czyli to, co zostaje po zwykłej następnej wizycie.
  // Wizyta karty docelowej jest wcześniejsza niż wizyta drugiej karty. Na jej własny dzień liczy się wynik z jej pola.
  it.each([
    ['10@128, a w drugiej karcie 9@118 i 9@130', {m: 128, ctx: kontekst(dawna(10, 128))}, {m: 134, rows: [[118, 9], [130, 9]], skalar: 10}, [10, 128, true]],
    ['9@136 po 8,5@108, a w drugiej karcie 8,5@138', {m: 136, rows: [[108, 8.5]], ctx: kontekst(dawna(9, 136))}, {m: 142, rows: [[138, 8.5]], skalar: 9}, [9, 136, true]],
    ['9@136 z datą, a w drugiej karcie 8,5@138', {m: 136, rows: [[108, 8.5]], ctx: kontekst(badanie(9, 136))}, {m: 142, rows: [[138, 8.5]], skalar: 9}, [9, 136, false]],
  ])('wynik z pola wcześniejszej wizyty karty docelowej zostaje jej badaniem: %s', async (_nazwa, cel, zrodlo, oczekiwane) => {
    const s = await sejf(), c = await s.zapisz(cel, 1), z = await s.zapisz(zrodlo, 2);
    expect(await s.badanie(c, cel.m)).toEqual(oczekiwane);
    await s.v.mergePatients(z, c);
    expect(await s.badanie(c, cel.m)).toEqual(oczekiwane);
    const b = wFormularzu(await s.glowa(c));
    expect([b.doPrognozy.lata, b.doPrognozy.atAgeMonths]).toEqual(oczekiwane.slice(0, 2));
  });

  // Dwie kopie tej samej karty: 8@106, 9@110 i dawne 9 w polu wizyty 128. W jednej lekarz usunął pomiar 110 albo jego wynik.
  it.each([
    ['usunięty pomiar', s => id => s.usun(id, 110)], ['skasowany wynik', s => id => s.popraw(id, 110, {boneAgeYears: null})],
  ])('ten sam pacjent zapisany dwa razy, %s w jednej karcie: kopia z pola wizyty nie staje się badaniem', async (_nazwa, zmiana) => {
    const s = await sejf(), wspolna = {m: 128, rows: [wiersz(106, 8), wiersz(110, 9)], ctx: kontekst(dawna(9, 128))};
    for (const nowaWizyta of [false, true]) for (const odwrotnie of [false, true]) {
      const a = await s.zapisz(wspolna, 1), b = await s.zapisz(wspolna, 2);
      await zmiana(s)(a);
      if (nowaWizyta) await s.nowaWizyta(a, 133);
      const [zrodlo, cel] = odwrotnie ? [b, a] : [a, b];
      await s.v.mergePatients(zrodlo, cel);
      const r = s.T.badaniaZapisu(await s.glowa(cel));
      expect([skrot(r), r.doPrognozy, r.bezCzasu], `${nowaWizyta} ${odwrotnie}`).toEqual([[8, 106, false], null, 9]);
    }
  });

  it('ten sam pomiar, wynik tylko w karcie źródłowej: kopia z pola jej wizyty nie staje się badaniem', async () => {
    const s = await sejf(), z = await s.zapisz({m: 126, rows: [wiersz(110, 9)], skalar: 9}, 1), c = await s.zapisz({m: 130, rows: [wiersz(110)], ctx: kontekst()}, 2);
    await s.v.mergePatients(z, c);
    const r = s.T.badaniaZapisu(await s.glowa(c));
    expect([r.badanie, r.doPrognozy, r.bezCzasu]).toEqual([null, null, 9]);
  });

  // Wizyta bez wzrostu i masy nie ma wiersza, więc jej wynik zna tylko „ostatni znany”. Też oddziela dwa badania z tą samą liczbą.
  it.each([
    ['9@110 | 8,5@122 | 9@134', {m: 138, rows: [[110, 9]], ctx: {...kontekst(), last: badanie(8.5, 122)}}, {m: 144, rows: [[134, 9]], skalar: 9}, 144, [9, 134, true]],
    ['8,5@114 | 9@128 | 8,5@138', {m: 136, rows: [[114, 8.5]], ctx: kontekst()}, {m: 138, ctx: {...kontekst(dawna(8.5, 138)), last: badanie(9, 128)}}, 138, [8.5, 138, true]],
    // Także gdy wcześniejsza taka sama liczba jest znana z datą albo z wizyty bez wymiarów. Niezależna kontrola z 24.12.2026.
    ['9@116 | 10@128 | 9@132', {m: 132, skalar: 9}, {m: 128, user: BEZ_WYMIAROW, ctx: {...kontekst(badanie(10, 128)), last: badanie(9, 116)}}, 134, [9, 132, true]],
    ['9@116 w wierszu | 10@128 | 9@132', {m: 132, skalar: 9}, {m: 128, rows: [[116, 9]], user: BEZ_WYMIAROW, ctx: {...kontekst(badanie(10, 128)), last: badanie(9, 116)}}, 134, [9, 132, true]],
    ['dawne 9@116 | 10@124 | 9@130', {m: 133, rows: [[130, 9]], skalar: 9}, {m: 124, user: BEZ_WYMIAROW, ctx: {...kontekst(badanie(10, 124)), last: dawna(9, 116)}}, 135, [9, 130, true]],
    ['10@110 | 9@122 | 10@132', {m: 132, ctx: {...kontekst(dawna(10, 132)), last: badanie(9, 122)}}, {m: 133, ctx: {...kontekst(dawna(10, 133)), last: badanie(10, 110)}}, 133, [10, 132, true]],
  ])('inny wynik z datą, znany tylko jako „ostatni znany”, przerywa ciąg tej samej liczby: %s', async (_nazwa, a, b, m, oczekiwane) => {
    const s = await sejf();
    for (const c of await obie(s, a, b)) expect(await s.badanie(c, m)).toEqual(oczekiwane);
  });

  // Inny wynik jest z miesiąca ostatniej wizyty jednej z kart, a ta sama liczba stoi też przy wcześniejszym pomiarze.
  it.each([
    ['wcześniejszy dzień', {m: 133, rows: [[122, 9]], skalar: 9, user: {measuredAtISO: '2026-06-28'}}, {m: 133, skalar: 8.5, user: {measuredAtISO: '2026-06-23'}}, 135, [9, 133, true]],
    ['późniejszy dzień', {m: 138, rows: [wiersz(108, 10), wiersz(126, 10, {dateISO: '2025-08-13'})], skalar: 9, user: {measuredAtISO: '2026-08-05'}},
      {m: 126, rows: [wiersz(108, 10)], skalar: 9, user: {measuredAtISO: '2025-08-02'}}, 140, [9, 138, true]],
    ['bez dni', {m: 133, skalar: 9}, {m: 133, rows: [[130, 9]], skalar: 10}, 135, 'spór'],
  ])('inny wynik z miesiąca ostatniej wizyty przerywa ciąg tej samej liczby: %s', async (_nazwa, a, b, m, oczekiwane) => {
    const s = await sejf();
    for (const c of await obie(s, a, b)) expect(await s.badanie(c, m)).toEqual(oczekiwane);
  });

  // 10 z 7.04 i 9 z 26.04 tego samego miesiąca (130 mies.), potem 10 na wizycie 142 mies.: dwa osobne badania „10 lat”.
  it('wyniki jednego miesiąca z zapisanymi dniami: ich kolejność nie zależy od kierunku scalania', async () => {
    const s = await sejf(), a = {m: 130, skalar: 9, user: {measuredAtISO: '2027-04-26'}}, b = {m: 142, skalar: 10, user: {measuredAtISO: '2028-04-20'},
      rows: [wiersz(130, 10, {height: 132, dateISO: '2027-04-07'})]};
    for (const c of await obie(s, a, b)) expect((await s.badanie(c, 142)).slice(0, 2)).toEqual([10, 142]);
  });

  // Ten sam pomiar ma wynik tylko w jednej karcie, więc po scaleniu jego dalsza kopia zostaje bez źródła. Badaniem jest jednak
  // wtedy, gdy oddziela ją inny wynik, a gdy liczba stała już wcześniej, należy do tamtej wizyty. Niezależna kontrola z 24.12.2026.
  it.each([
    ['inny wynik z tego samego miesiąca, wcześniejszego dnia', {m: 126, rows: [wiersz(110, 9)], skalar: 9, user: {measuredAtISO: '2026-06-20'}},
      {m: 130, rows: [wiersz(110), wiersz(126, 8.5, {height: 131, dateISO: '2026-06-05'})], ctx: kontekst()}, 131, [9, 126, true]],
    ['inny wynik z tego samego miesiąca bez dni', {m: 126, rows: [wiersz(110, 9)], skalar: 9}, {m: 130, rows: [wiersz(110), wiersz(126, 8.5, {height: 131})], ctx: kontekst()}, 131, 'spór'],
    ['inny wynik z datą znany tylko jako „ostatni znany”', {m: 126, rows: [wiersz(110, 9)], skalar: 9}, {m: 130, rows: [wiersz(110)], ctx: {...kontekst(), last: badanie(8.5, 118)}}, 130, [9, 126, true]],
    ['ta sama liczba wcześniej, znana tylko jako dawny „ostatni znany”', {m: 132, rows: [wiersz(124, 9)], skalar: 9}, {m: 130, rows: [wiersz(124)], ctx: {...kontekst(), last: dawna(9, 118)}}, 132, [9, 118, true]],
    ['to samo, a między nimi stoi pomiar bez wieku kostnego', {m: 131, rows: [wiersz(124, 9)], skalar: 9}, {m: 130, rows: [wiersz(108, 8.5), wiersz(122), wiersz(124)], ctx: {...kontekst(), last: dawna(9, 122)}}, 131, [9, 122, true]],
  ])('ten sam pomiar, wynik tylko w jednej karcie: %s', async (_nazwa, a, b, m, oczekiwane) => {
    const s = await sejf();
    for (const c of await obie(s, a, b)) expect(await s.badanie(c, m)).toEqual(oczekiwane);
  });

  it.each([['dawny', dawna(9, 112)], ['z datą', badanie(9, 112)]])(
    'pierwszy pomiar bez identyfikatora zostaje kopią, gdy druga karta zna tę liczbę z wcześniejszej wizyty: „ostatni znany” %s', async (_nazwa, last) => {
      const s = await sejf(), a = {m: 133, rows: [wiersz(130, 9, {uid: undefined})], skalar: 9}, b = {m: 132, ctx: {...kontekst(), last}};
      for (const c of await obie(s, a, b)) {
        const r = s.T.badaniaZapisu(await s.glowa(c), {ageMonths: 134, height: wzrost(134), weight: 29.5});
        expect([r.badanie.lata, r.badanie.atAgeMonths, r.doPrognozy]).toEqual([9, 112, null]);
      }
    });

  // 9@130 | 10@132 | 9@133 to trzy badania. Trzecia karta nie ma żadnego wieku kostnego, więc niczego w nich nie zmienia.
  it.each([['wcześniejsza', 126], ['późniejsza', 136]])('trzy karty jednego dziecka: %s wizyta bez wieku kostnego nie odbiera badania', async (_nazwa, m) => {
    const s = await sejf(), a = {m: 130, skalar: 9}, b = {m, ctx: kontekst()}, c = {m: 133, rows: [[132, 10]], skalar: 9};
    for (const kolejnosc of [[c, a, b], [a, c, b], [b, c, a], [c, b, a]]) {
      const id = [];
      for (const [i, x] of kolejnosc.entries()) id.push(await s.zapisz(x, i + 1));
      await s.v.mergePatients(id[0], id[1]);
      await s.v.mergePatients(id[1], id[2]);
      expect(await s.badanie(id[2], 137), JSON.stringify(kolejnosc.map(x => x.m))).toEqual([9, 133, true]);
    }
  });

  it('losowe pary: karta po scaleniu daje to samo badanie co jedna karta ze wszystkimi pomiarami', async () => {
    let ziarno = 20261224;
    const los = n => { ziarno = (ziarno * 1103515245 + 12345) % 2147483648; return Math.floor(ziarno / 2147483648 * n); };
    const s = await sejf(), rozne = [];
    for (let nr = 0; nr < 120; nr += 1) {
      const miesiace = Array.from({length: 16}, (_, i) => 110 + 2 * i).sort(() => los(2) - 0.5);
      const losowa = m => ({m, rows: miesiace.splice(0, los(4)).filter(x => x < m).sort((x, y) => x - y).map(x => [x, [null, 9, 9, 8.5, 10][los(5)]]),
        ctx: [kontekst(), kontekst(dawna([9, 9, 8.5][los(3)], m)), kontekst(badanie([9, 10][los(2)], m))][los(3)]});
      const wczesniejsza = losowa(131 + 2 * los(4)), pozniejsza = losowa(139 + 2 * los(4));
      const jedna = {...pozniejsza, rows: [...wczesniejsza.rows, [wczesniejsza.m, wczesniejsza.ctx.current?.years], ...pozniejsza.rows].sort((x, y) => x[0] - y[0]),
        ctx: kontekst(pozniejsza.ctx.current, wczesniejsza.ctx.current)};
      const wzor = skrot(s.T.badaniaZapisu(karta(jedna, 3)));
      for (const id of await obie(s, wczesniejsza, pozniejsza)) {
        const wynik = await s.badanie(id, pozniejsza.m);
        if (JSON.stringify(wynik) !== JSON.stringify(wzor)) rozne.push({wczesniejsza, pozniejsza, wzor, wynik});
        await s.v.removePatient(id);
      }
    }
    expect(rozne).toEqual([]);
  });
});
