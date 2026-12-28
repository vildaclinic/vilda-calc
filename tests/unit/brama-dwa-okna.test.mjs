import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { applyMeasurementTwoWindowsVaultDelta, restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { restoreMeasurementRemovedVaultBaseline } from '../../tools/measurement-removed-vault-delta.mjs';
import { sprzatnij, urzadzenie, wytnijFunkcje, zrodlo } from './sesja-zapisu-uprzaz.mjs';

// P-BRAMA-DWA-OKNA (docs/clinical/ALGORITHMS.md, decyzja właściciela 2026-12-24): ten sam pomiar poprawiono w formularzu
// i w drugim oknie, ale inaczej. Zapis pyta, a „Przyjmij dane z bazy” bierze z bazy tylko wartość zmienioną gdzie indziej.
// Prawdziwy sejf, poprawki tą samą funkcją co „Edytuj” w Karcie pacjenta (updateMeasurementRow). Dane fikcyjne.
afterEach(sprzatnij);
const mode = name => ({ pro: () => name === 'pro', free: () => name === 'free', pending: () => false });
const copy = value => structuredClone(value);
const tidy = value => JSON.parse(JSON.stringify(value));
const UID = 'm-fikcyjny-150', DZIEN = '2025-12-17';
const inny = { ageMonths: 120, ageYears: 10, height: 141, weight: 33 };
const wiersz = (zmiany = {}) => {
  const row = { ageMonths: 150, height: 155, weight: 43, ...zmiany };
  return tidy({ ...row, ageYears: row.ageMonths / 12 });
};
const wizyta = clinicalDateISO => ({ version: 1, visitId: globalThis.crypto.randomUUID(), clinicalDateISO,
  createdAtISO: '2026-09-20T10:00:00.000Z', origin: 'explicit' });
const karta = (measurements, history = measurements) => copy({ name: 'Testowy Jan', visit: wizyta('2026-09-20'),
  user: { firstName: 'Jan', lastName: 'Testowy', sex: 'M', age: 13, ageMonths: 3, height: 160, weight: 48,
    dobISO: '2013-06-17', measuredAtISO: '2026-09-20' },
  advanced: { data: { measurements } }, intake: { pal: '1.6', estKcalPerDay: 2100, history } });
// Formularz zapisuje komentarz razem ze strzałką. Tekst bez strzałki znika przy następnym zapisie.
const strzalka = arrowComment => ({ arrowEnabled: true, arrowComment });
const chwila = () => new Promise(resolve => { setTimeout(resolve, 5); });
const widok = rows => rows.map(({ ageMonths, height, weight, dateISO }) => [ageMonths, height, weight, dateISO ?? null]);
const klucz = row => `${row.ageMonths}|${row.height.toFixed(2)}|${row.weight.toFixed(2)}`;
// Poprawka w drugim oknie, przyciskiem „Edytuj” w Karcie pacjenta.
const popraw = (row, zmiany) => async (v, id) => {
  const { ageMonths, height, weight, dateISO } = { ...row, ...zmiany };
  await v.updateMeasurementRow(id, tidy({ key: klucz(row), uid: row.uid, dateISO: row.dateISO ?? null }), tidy({ ageMonths, height, weight, dateISO }));
};
const wersja = zmien => async (v, id) => {
  const payload = copy((await v.getLatestSnapshot(id)).payload);
  zmien(payload.advanced.data.measurements, payload);
  await v.savePatient(payload, { patientId: id });
};
// Poprawka w formularzu obejmuje kopię w „Szacowanym spożyciu energii”. „Zastosuj dane” nadaje dawnemu pomiarowi identyfikator.
const wpisz = (zmiany, uid) => dane => {
  for (const rows of [dane.advanced.data.measurements, dane.intake.history]) {
    Object.assign(rows[1], zmiany, zmiany.ageMonths && { ageYears: zmiany.ageMonths / 12 }, uid && !rows[1].uid && { uid });
  }
  return dane;
};
async function zapisz({ plan = 'pro', zapis, drugie, formularz = copy, decyzja = 'scal', baza = copy, bezOkna }) {
  const d = await urzadzenie({ krypto: false }), { v } = d;
  d.win.VildaGrowthMode = mode(plan);
  const { patientId } = await v.savePatient(copy(zapis), { dedup: false });
  const wczytane = (await v.getLatestSnapshot(patientId)).payload;
  if (drugie) await drugie(v, patientId);
  // Dwa zapisy z tej samej milisekundy nie mają kolejności.
  await chwila();
  const pytania = [];
  v.setSaveConflictResolver(decyzja === 'bez okna' ? null : async pytanie => {
    pytania.push(pytanie.foreign);
    if (decyzja === 'błąd okna') throw new Error('fikcyjny błąd okna');
    return decyzja === null ? null : [decyzja].flat()[pytania.length - 1] ?? 'scal';
  });
  const payload = formularz(copy(wczytane));
  payload.visit = wizyta('2026-12-20');
  const zapiszPonownie = dane => v.savePatient(copy(dane), { patientId, baselinePayload: baza(wczytane),
    ...(bezOkna && { przyjeteZBazy: { patientId: null, wiersze: [], bezOkna } }) }).catch(error => error);
  const wynik = await zapiszPonownie(payload), zapisane = (await v.getLatestSnapshot(patientId)).payload;
  return { v, patientId, payload, pytania, wynik, zapisane, zapiszPonownie, wiersze: widok(zapisane.advanced.data.measurements),
    spozycie: widok(zapisane.intake.history) };
}

const ZMIANY = [
  ['masa', { weight: 44 }, { weight: 45 }],
  ['wzrost', { height: 156 }, { height: 157 }],
  ['dzień', { dateISO: '2025-12-20' }, { dateISO: '2025-12-22' }],
  ['wiek i dzień', { ageMonths: 149, dateISO: '2025-11-20' }, { ageMonths: 151, dateISO: '2026-01-20' }],
];
const POMIARY = [
  ['pro', 'pomiar z identyfikatorem', { uid: UID, dateISO: DZIEN }],
  ['pro', 'dawny pomiar, formularz nadał mu identyfikator', { dateISO: DZIEN }, 'm-nadany-w-formularzu'],
  ['pro', 'dawny pomiar bez identyfikatora', { dateISO: DZIEN }],
  ['free', 'pomiar z identyfikatorem', { uid: UID, dateISO: DZIEN }],
  ['free', 'dawny pomiar bez identyfikatora', { dateISO: DZIEN }],
];
const przypadki = POMIARY.flatMap(([plan, jaki, pola, nadany]) => ZMIANY.map(([nazwa, tam, tu]) => ({ plan, jaki, pola, nadany, nazwa, tam, tu })));

describe('P-BRAMA-DWA-OKNA • ta sama wartość poprawiona inaczej w dwóch oknach', () => {
  it.each(przypadki)('$plan, $jaki, $nazwa: jedno pytanie, a każdy przycisk zostawia to, co pokazało okno', async ({ plan, pola, nadany, tam, tu }) => {
    const row = wiersz(pola), wBazie = wiersz({ ...pola, ...tam }), wFormularzu = wiersz({ ...pola, ...tu });
    const dane = { plan, zapis: karta([inny, row]), drugie: popraw(row, tam), formularz: wpisz(tu, nadany) };
    const przyjete = await zapisz(dane);
    expect(przyjete.pytania).toEqual([[expect.objectContaining({ gdzie: 'advanced', rodzaj: 'zmieniony' })]]);
    const [{ wBazie: baza, wZapisie, pomiar }] = przyjete.pytania[0];
    expect(widok([baza, wZapisie, pomiar])).toEqual(widok([wBazie, wFormularzu, wBazie]));
    expect(przyjete.wiersze).toEqual(widok([inny, wBazie]));
    // Kopia idzie za przyjętym pomiarem w PRO (P-PARA-POMIARU). Free zostawia ją jak w formularzu, jak dotąd.
    expect(przyjete.spozycie).toEqual(widok([inny, plan === 'pro' ? wBazie : wFormularzu]));
    const wlasne = await zapisz({ ...dane, decyzja: 'nadpisz' });
    expect([wlasne.pytania.length, wlasne.wiersze, wlasne.spozycie]).toEqual([1, widok([inny, wFormularzu]), widok([inny, wFormularzu])]);
    const anulowane = await zapisz({ ...dane, decyzja: 'anuluj' });
    expect(anulowane.wynik).toMatchObject({ vildaSaveAborted: true });
    expect(anulowane.wiersze).toEqual(widok([inny, wBazie]));
  });

  // Z bazy przychodzi sama wartość zmieniona gdzie indziej. Reszta własnych poprawek zostaje.
  it.each([
    ['masa tam, wzrost tutaj', { weight: 44 }, { height: 156 }],
    ['wzrost tam, masa tutaj', { height: 156 }, { weight: 45 }],
    ['masa w obu miejscach, wzrost tutaj', { weight: 44 }, { height: 156, weight: 45 }, { height: 156, weight: 44 }],
    ['masa w obu miejscach, dzień tutaj', { weight: 44 }, { weight: 45, dateISO: '2025-12-22' }, { weight: 44, dateISO: '2025-12-22' }],
    ['wzrost i dzień tam, masa tutaj', { height: 156, dateISO: '2025-12-20' }, { weight: 45 }],
    ['dzień tam, wzrost i masa tutaj', { dateISO: '2025-12-20' }, { height: 156, weight: 45 }],
    ['dzień tam, wiek z poprawionej daty urodzenia tutaj', { dateISO: '2025-12-20' }, { ageMonths: 138 }],
    // Dzień wyznacza wiek: z dniem z bazy przychodzi jego wiek.
    ['dzień w obu miejscach, z nim wiek tutaj', { dateISO: '2025-12-20' }, { ageMonths: 151, dateISO: '2026-01-20' }, { ageMonths: 150, dateISO: '2025-12-20' }],
    ['masa w obu miejscach, wiek kostny i komentarz tutaj', { weight: 44 }, { weight: 45, boneAgeYears: 12.5, ...strzalka('fikcyjny') },
      { weight: 44, boneAgeYears: 12.5, ...strzalka('fikcyjny') }],
  ])('własne poprawki zostają po przyjęciu cudzej (%s)', async (_, tam, tu, zostanie = { ...tam, ...tu }) => {
    const row = wiersz({ uid: UID, dateISO: DZIEN }), razem = { ...row, ...zostanie };
    const { pytania, wiersze, spozycie, zapisane } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, tam), formularz: wpisz(tu) });
    expect(pytania).toHaveLength(1);
    expect(widok([pytania[0][0].wBazie, pytania[0][0].wZapisie, pytania[0][0].pomiar])).toEqual(widok([{ ...row, ...tam }, { ...row, ...tu }, razem]));
    expect([wiersze, spozycie]).toEqual([widok([inny, razem]), widok([inny, razem])]);
    expect(zapisane.advanced.data.measurements[1]).toMatchObject(zostanie);
  });

  it('dzień poprawiony tutaj zostaje, gdy tam zmienił się tylko wiek (poprawiona data urodzenia)', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN }), tam = { ageMonths: 138, ageYears: 11.5 }, tu = { dateISO: '2025-12-22' }, razem = { ...row, ...tam, ...tu };
    const { pytania, wiersze, spozycie } = await zapisz({ zapis: karta([inny, row]), formularz: wpisz(tu),
      drugie: wersja((rows, payload) => { for (const item of [rows[1], payload.intake.history[1]]) Object.assign(item, tam); payload.user.dobISO = '2014-06-17'; }) });
    expect(widok([pytania[0][0].pomiar])).toEqual(widok([razem]));
    expect([wiersze, spozycie]).toEqual([widok([inny, razem]), widok([inny, razem])]);
  });

  it('Free: jeden pomiar po przyjęciu także wtedy, gdy każde okno zmieniło co innego, a wiek jest kluczem', async () => {
    for (const uid of [undefined, UID]) for (const [tam, tu] of [[{ weight: 44 }, { ageMonths: 151 }], [{ height: 156 }, { ageMonths: 151 }],
      [{ dateISO: '2025-12-20' }, { ageMonths: 151 }], [{ ageMonths: 149 }, { weight: 45 }]]) {
      const row = wiersz({ uid, dateISO: DZIEN }), razem = wiersz({ dateISO: DZIEN, ...tam, ...tu });
      const { pytania, wiersze } = await zapisz({ plan: 'free', zapis: karta([inny, row]), drugie: popraw(row, tam), formularz: wpisz(tu) });
      expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.wBazie, item.pomiar])])).toEqual([['zmieniony', ...widok([{ ...row, ...tam }, razem])]]);
      expect(wiersze).toEqual(widok([inny, razem]));
    }
  });

  // Dwa pomiary z jednego miesiąca mają we Free jeden klucz. Rozróżnia je identyfikator, a bez niego wzrost i masa.
  it.each([['z identyfikatorami', ['m-a', 'm-b']], ['bez identyfikatorów', []]])(
    'Free, dwa pomiary z jednego miesiąca %s: jeden poprawiono tam, drugi tutaj', async (_, [a, b]) => {
      const pierwszy = wiersz({ uid: a, height: 151, weight: 39 }), drugi = wiersz({ uid: b });
      const dane = { plan: 'free', zapis: karta([inny, pierwszy, drugi], [inny]) }, masa = (i, weight) => rows => { rows[i].weight = weight; };
      for (const [tam, tu, pytan] of [[masa(1, 40), masa(2, 45), [40, 39]], [masa(2, 44), masa(1, 41), [44, 43]], [masa(2, 44), masa(2, 45), [44, 45]]]) {
        const { v, patientId, pytania, zapisane, wiersze } = await zapisz({ ...dane, drugie: wersja(tam),
          formularz: wczytane => { tu(wczytane.advanced.data.measurements); return wczytane; } });
        expect(pytania.flat().map(item => [item.rodzaj, item.pomiar.weight, item.wZapisie.weight])).toEqual([['zmieniony', ...pytan]]);
        const razem = copy([inny, pierwszy, drugi]);
        tu(razem); tam(razem);
        expect(wiersze).toEqual(widok(razem));
        // Następny zapis już nie pyta o pomiar, którego nikt nie zmienił.
        const dalej = copy(zapisane);
        dalej.user.weight = 49;
        await chwila();
        await v.savePatient(dalej, { patientId, baselinePayload: zapisane });
        expect(pytania).toHaveLength(1);
      }
    });

  it('wiek kostny wpisany tam, masa poprawiona tutaj: okno pokazuje obie wersje, a nie wiersz już połączony', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN });
    const { pytania, zapisane } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { rows[1].boneAgeYears = 11; }), formularz: wpisz({ weight: 45 }) });
    expect(pytania.flat().map(({ wBazie, wZapisie, pomiar }) => [wBazie, wZapisie, pomiar].map(item => [item.weight, item.boneAgeYears ?? null]))).toEqual([
      [[43, 11], [45, null], [45, 11]]]);
    expect(zapisane.advanced.data.measurements[1]).toMatchObject({ weight: 45, boneAgeYears: 11 });
  });

  // Wyniki z „Jednostek lab.” zapisują wizytę, której formularza nie ma na ekranie: nie ma gdzie zapytać.
  it('zapis bez formularza na ekranie niczego nie zapisuje', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN });
    const { pytania, wynik, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, { weight: 44 }), formularz: wpisz({ weight: 45 }), bezOkna: true });
    expect([pytania, wynik.code]).toEqual([[], 'MEASUREMENTS_CHANGED_ELSEWHERE']);
    expect(wiersze).toEqual(widok([inny, { ...row, weight: 44 }]));
  });

  it('dawny pomiar z wiekiem kostnym poprawionym tutaj: masa z bazy, jeden pomiar i jego kopia pod jednym identyfikatorem', async () => {
    const row = wiersz({ dateISO: DZIEN });
    const { pytania, zapisane } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, { weight: 44 }), formularz: wpisz({ boneAgeYears: 12.5 }, 'm-nadany-w-formularzu') });
    expect(pytania.flat().map(item => item.wBazie.weight)).toEqual([44]);
    // Zostaje identyfikator z bazy: ma go już drugie okno.
    const { uid } = pytania[0][0].wBazie;
    expect(uid).toMatch(/^m-(?!nadany)/);
    expect(zapisane.advanced.data.measurements.slice(1)).toEqual([{ ...row, uid, weight: 44, boneAgeYears: 12.5 }]);
    expect(zapisane.intake.history.slice(1)).toEqual([expect.objectContaining({ uid, weight: 44 })]);
  });

  it('przyjęta wartość unieważnia spożycie policzone z wartości, która odpadła', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN }), dane = { zapis: karta([inny, row]), drugie: popraw(row, { weight: 44 }), formularz: wpisz({ weight: 45 }) };
    expect((await zapisz(dane)).zapisane.intake.estKcalPerDay).toBeNull();
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).zapisane.intake.estKcalPerDay).toBe(2100);
  });

  // „Edytuj” w Karcie wymaga dnia, więc poprawka masy pomiaru bez dnia zawsze go dopisuje.
  it.each([['pro', 'm-nadany-w-formularzu'], ['pro'], ['free']])('%s, pomiar bez dnia: poprawka z Karty z dopisanym dniem', async (plan, nadany) => {
    const bezDnia = wiersz(), dane = { plan, zapis: karta([inny, bezDnia]), drugie: popraw(bezDnia, { weight: 44, dateISO: DZIEN }), formularz: wpisz({ weight: 45 }, nadany) };
    const przyjete = await zapisz(dane);
    expect(przyjete.pytania).toHaveLength(1);
    expect(przyjete.pytania[0].map(({ wBazie, wZapisie, pomiar }) => widok([wBazie, wZapisie, pomiar]))).toEqual([
      [[150, 155, 44, DZIEN], [150, 155, 45, null], [150, 155, 44, DZIEN]]]);
    expect(przyjete.wiersze).toEqual(widok([inny, { ...bezDnia, weight: 44, dateISO: DZIEN }]));
    if (plan === 'pro') expect(przyjete.spozycie.map(([wiek, wzrost, masa]) => [wiek, wzrost, masa])).toEqual([[120, 141, 33], [150, 155, 44]]);
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, { ...bezDnia, weight: 45 }]));
  });

  // We Free wiek jest kluczem, więc po takiej samej zmianie wieku pomiaru nie ma pod dawnym kluczem w żadnym oknie.
  it.each([
    ['masa poprawiona inaczej', { uid: UID }, { weight: 44 }, { weight: 45 }],
    ['masa poprawiona tylko tam', { uid: UID }, { weight: 44 }, {}],
    ['dawny pomiar, dzień poprawiony inaczej', {}, { dateISO: '2025-11-21' }, { dateISO: '2025-11-22' }],
  ])('Free, w obu oknach ten sam nowy wiek: %s', async (_, pola, tam, tu) => {
    const wiek = { ageMonths: 149, dateISO: '2025-11-20' }, row = wiersz({ dateISO: DZIEN, ...pola });
    const dane = { plan: 'free', zapis: karta([inny, row]), drugie: popraw(row, { ...wiek, ...tam }), formularz: wpisz({ ...wiek, ...tu }) };
    const { pytania, wiersze } = await zapisz(dane);
    expect(pytania.flat().map(item => widok([item.wBazie, item.wZapisie]))).toEqual([widok([{ ...row, ...wiek, ...tam }, { ...row, ...wiek, ...tu }])]);
    expect(wiersze).toEqual(widok([inny, { ...row, ...wiek, ...tam }]));
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, { ...row, ...wiek, ...tu }]));
  });

  // Komentarz ze strzałką to też wpis lekarza. Zmieniony tylko w drugim oknie przychodzi po przyjęciu, zmieniony tutaj zostaje.
  it.each([
    ['dopisany w drugim oknie', {}, { arrowEnabled: true, arrowComment: 'Tam' }, {}, [true, 'Tam']],
    ['zmieniony tutaj', { arrowEnabled: true, arrowComment: 'Przed' }, { arrowComment: 'Tam' }, { arrowComment: 'Tutaj' }, [true, 'Tutaj']],
  ])('komentarz %s', async (_, przed, tam, tu, wynik) => {
    const row = { ...wiersz({ uid: UID, dateISO: DZIEN }), ...przed }, dane = { zapis: karta([inny, row]), formularz: wpisz({ weight: 45, ...tu }),
      drugie: wersja((rows, payload) => { for (const item of [rows[1], payload.intake.history[1]]) Object.assign(item, { weight: 44, ...tam }); }) };
    const komentarz = zapisane => { const { weight, arrowEnabled, arrowComment } = zapisane.advanced.data.measurements[1]; return [weight, arrowEnabled, arrowComment]; };
    expect(komentarz((await zapisz(dane)).zapisane)).toEqual([44, ...wynik]);
    const [tuWlaczony, tuTekst] = { ...row, ...tu }.arrowEnabled ? [true, { ...row, ...tu }.arrowComment] : [undefined, undefined];
    expect(komentarz((await zapisz({ ...dane, decyzja: 'nadpisz' })).zapisane)).toEqual([45, tuWlaczony, tuTekst]);
  });

  // Dwa dawne pomiary z jednego miesiąca mają wspólny klucz. Tutaj jeden usunięto, więc klucz wskazuje już drugi.
  it.each([
    ['pro', 'wiek', { ageMonths: 152, ageYears: 152 / 12 }, {}],
    ['pro', 'wiek, a drugi pomiar poprawiony tutaj', { ageMonths: 152, ageYears: 152 / 12 }, { weight: 40 }],
    ['free', 'wiek', { ageMonths: 152, ageYears: 152 / 12 }, {}],
    ['free', 'wiek, a drugi pomiar poprawiony tutaj', { ageMonths: 152, ageYears: 152 / 12 }, { weight: 40 }],
  ])('%s, dwa dawne pomiary z jednego miesiąca, jeden usunięty tutaj, a poprawiony tam: %s', async (plan, _, tam, tutaj) => {
    const drugi = wiersz({ height: 151, weight: 39 }), row = wiersz(), poprawiony = { ...row, ...tam, uid: 'm-tam' };
    const { pytania, wiersze } = await zapisz({ plan, zapis: karta([drugi, row], [inny]), drugie: wersja(rows => { rows.splice(0, 2, poprawiony); }),
      formularz: dane => { dane.advanced.data.measurements.splice(0, 2, { ...drugi, ...tutaj }); return dane; } });
    // Drugiego pomiaru w rekordzie już nie ma. Nieruszony tutaj na pewno usunięto (P-BRAMA-USUNIETY).
    const usuniety = !tutaj.weight;
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(usuniety ? ['dodany', 'usuniety'] : ['dodany']);
    expect(wiersze).toEqual(widok(usuniety ? [poprawiony] : [{ ...drugi, ...tutaj }, poprawiony]));
  });

  // Bez identyfikatora i dnia wiersze łączy tylko miesiąc. Z dwoma dniami albo bez wspólnego wymiaru to mogą być dwa pomiary.
  it.each([['inny wzrost i inna masa tam', { height: 151, weight: 39 }, { weight: 45 }], ['inny wzrost i inna masa tutaj', { weight: 44 }, { height: 151, weight: 39 }],
    ['dwa różne dni', { weight: 44, dateISO: DZIEN }, { height: 156, dateISO: '2025-12-29' }]])(
    'dawny pomiar bez dnia, %s: żaden nie znika', async (_, tam, tutaj) => {
      const row = wiersz(), { pytania, wiersze } = await zapisz({ zapis: karta([inny, row], [inny]),
        drugie: wersja(rows => { Object.assign(rows[1], tam, { uid: 'm-tam' }); }), formularz: dane => { Object.assign(dane.advanced.data.measurements[1], tutaj, { uid: 'm-tutaj' }); return dane; } });
      expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
      expect(wiersze.map(String).sort()).toEqual(widok([inny, { ...row, ...tam }, { ...row, ...tutaj }]).map(String).sort());
    });

  // To samo z identyfikatorem nadanym przy odczycie: znaczy tyle, co jego brak, także we Free.
  it.each(['pro', 'free'])('%s, dawny pomiar bez dnia z identyfikatorem nadanym przy odczycie: dwa różne dni i masy, więc zostają oba', async plan => {
    const row = wiersz({ uid: 'm-para-fikcyjny' }), tam = { weight: 41, dateISO: DZIEN }, tu = { weight: 45, dateISO: '2025-12-19' };
    const dane = { plan, zapis: karta([inny, row], [inny]), drugie: wersja(rows => { Object.assign(rows[1], tam); }),
      formularz: wczytane => { Object.assign(wczytane.advanced.data.measurements[1], tu); return wczytane; } };
    const { v, patientId, pytania, wiersze, zapisane } = await zapisz(dane);
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual([['dodany', ...widok([{ ...row, ...tam }])]]);
    expect(wiersze.map(String).sort()).toEqual(widok([inny, { ...row, ...tam }, { ...row, ...tu }]).map(String).sort());
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, { ...row, ...tu }]));
    if (plan === 'free') return;
    // W PRO identyfikator jest kluczem, więc dwa pomiary nie mogą mieć wspólnego. Karta poprawia potem jeden z nich.
    expect(zapisane.advanced.data.measurements.filter(item => item.uid === row.uid)).toHaveLength(1);
    const dopisany = zapisane.advanced.data.measurements.find(item => item.weight === tam.weight);
    await popraw(dopisany, { weight: 42 })(v, patientId);
    const poprawione = widok((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements);
    expect(poprawione.map(String).sort()).toEqual(widok([inny, { ...row, ...tam, weight: 42 }, { ...row, ...tu }]).map(String).sort());
  });

  // Tam poprawiono wiek pomiaru, a w jego dawnym miesiącu dopisano inny. Okno nazywa każdy z nich tym, czym jest.
  it.each([['z identyfikatorem', { uid: 'm-nowy-tam' }], ['bez identyfikatora', {}]])(
    'Free: pomiar przeniesiony tam do innego miesiąca i nowy na jego miejscu, %s: poprawiony i dopisany', async (_, pola) => {
      const row = wiersz({ uid: UID }), tam = { ageMonths: 149, ageYears: 149 / 12 }, nowy = wiersz({ height: 171, weight: 81, ...pola });
      const dane = { plan: 'free', zapis: karta([inny, row], [inny]), drugie: wersja(rows => { Object.assign(rows[1], tam); rows.push(nowy); }) };
      for (const tu of [{}, { weight: 45 }]) {
        const zmiany = { ...dane, formularz: wczytane => { Object.assign(wczytane.advanced.data.measurements[1], tu); return wczytane; } };
        const { pytania, wiersze } = await zapisz(zmiany), razem = { ...row, ...tu, ...tam };
        expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])]).sort()).toEqual([['dodany', ...widok([nowy])], ['zmieniony', ...widok([razem])]]);
        expect(wiersze.map(String).sort()).toEqual(widok([inny, razem, nowy]).map(String).sort());
        expect((await zapisz({ ...zmiany, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, { ...row, ...tu }]));
      }
    });

  // W miesiącu, do którego przeniesiono go tam, formularz ma już dwa inne pomiary.
  it('Free: dawny pomiar z wiekiem poprawionym tam, a masą tutaj, trafia do miesiąca, w którym formularz ma dwa pomiary', async () => {
    const row = wiersz(), tam = { ageMonths: 149, ageYears: 149 / 12 }, tu = { weight: 45 };
    const dwa = [wiersz({ ...tam, uid: 'm-a', height: 131, weight: 29 }), wiersz({ ...tam, uid: 'm-b', height: 171, weight: 81 })];
    const dane = { plan: 'free', zapis: karta([inny, row], [inny]), drugie: wersja(rows => { Object.assign(rows[1], tam); }),
      formularz: wczytane => { const rows = wczytane.advanced.data.measurements; Object.assign(rows[1], tu); rows.push(...dwa); return wczytane; } };
    const { pytania, wiersze } = await zapisz(dane), razem = { ...row, ...tam, ...tu };
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.wBazie, item.pomiar])])).toEqual([['zmieniony', ...widok([{ ...row, ...tam }, razem])]]);
    expect(wiersze.map(String).sort()).toEqual(widok([inny, razem, ...dwa]).map(String).sort());
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze.map(String).sort()).toEqual(widok([inny, { ...row, ...tu }, ...dwa]).map(String).sort());
  });

  // Wątpliwość rozstrzyga lekarz: okno nazywa pomiar z bazy dopisanym, zostają oba, a następny zapis już nie pyta.
  it.each([['wzrost i masa zmienione tutaj', { height: 151, weight: 39 }, { weight: 44 }], ['wzrost i masa zmienione tam', { weight: 45 }, { height: 151, weight: 39 }]])(
    'Free, dawny pomiar, %s: nie wiadomo, czy to ten sam, więc zostają oba', async (_, tu, tam) => {
      const row = wiersz(), dane = { plan: 'free', zapis: karta([inny, row], [inny]), drugie: wersja(rows => { Object.assign(rows[1], tam); }),
        formularz: wczytane => { Object.assign(wczytane.advanced.data.measurements[1], tu); return wczytane; } };
      const { v, patientId, pytania, zapisane, wiersze } = await zapisz(dane);
      expect(pytania.flat().map(item => [item.rodzaj, item.wBazie])).toEqual([['dodany', undefined]]);
      expect(wiersze.map(String).sort()).toEqual(widok([inny, { ...row, ...tu }, { ...row, ...tam }]).map(String).sort());
      const dalej = copy(zapisane);
      dalej.user.weight = 49;
      await chwila();
      await v.savePatient(dalej, { patientId, baselinePayload: zapisane });
      expect([pytania.length, widok((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements)]).toEqual([1, wiersze]);
      expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, { ...row, ...tu }]));
    });

  it('Free: poprawka z drugiego okna nie trafia do innego pomiaru, który stanął tutaj w tym samym miesiącu', async () => {
    const row = wiersz({ uid: UID }), nowy = wiersz({ uid: 'm-nowy', height: 151, weight: 39 }), poprawiony = { ...row, ageMonths: 152, ageYears: 152 / 12 };
    const { pytania, wiersze } = await zapisz({ plan: 'free', zapis: karta([inny, row], [inny]), drugie: wersja(rows => { rows[1] = poprawiony; }),
      formularz: dane => { dane.advanced.data.measurements[1] = nowy; return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze).toEqual(widok([inny, nowy, poprawiony]));
  });

  // Free, wiek jest kluczem: poprawiony tutaj pomiar stanął w miesiącu, w którym formularz ma już inny.
  it.each([['bez identyfikatora', () => ({})], ['z identyfikatorem', uid => ({ uid })], ['z identyfikatorem nadanym przy odczycie', uid => ({ uid: uid.replace('m-', 'm-para-') })]])(
    'Free, pomiar %s: wartość zmieniona tam nie ginie, gdy wiek poprawiono tutaj na zajęty miesiąc', async (_, pola) => {
      const a = wiersz({ ...pola('m-a'), height: 150, weight: 40 }), b = wiersz({ ...pola('m-b'), ageMonths: 152, dateISO: '2026-02-17' });
      for (const [pole, tam] of [['weight', 44], ['height', 156], ['dateISO', '2026-02-20']]) {
        const { pytania, zapisane } = await zapisz({ plan: 'free', zapis: karta([a, b], []), drugie: wersja(rows => { rows[1][pole] = tam; }),
          formularz: dane => { Object.assign(dane.advanced.data.measurements[1], { ageMonths: 150, ageYears: 12.5 }); return dane; } });
        expect(pytania.flat(), pole).toHaveLength(1);
        expect((pytania[0][0].wBazie || pytania[0][0].pomiar)[pole]).toBe(tam);
        expect(zapisane.advanced.data.measurements.map(row => row[pole]), pole).toContain(tam);
        expect(widok(zapisane.advanced.data.measurements)).toContainEqual(widok([a])[0]);
      }
    });

  // Dawny pomiar i miesiąc, z którego i do którego go przeniesiono, zajęty w obu oknach przez inne pomiary.
  it.each([['taki sam jak wczytany', {}], ['poprawiony tutaj', { weight: 45 }]])(
    'Free: wiek poprawiony tam nie ginie, gdy w obu miesiącach są inne pomiary (dawny pomiar %s)', async (_, tu) => {
      const a = wiersz({ height: 141, weight: 33, ageMonths: 152 }), b = wiersz({ height: 149, weight: 39 }), c = wiersz(), nowy = { ageMonths: 151, ageYears: 151 / 12 };
      const poprawiony = { ...c, ...nowy, uid: 'm-tam', dateISO: '2026-01-20' };
      const { pytania, wiersze } = await zapisz({ plan: 'free', zapis: karta([b, c, a], []),
        drugie: wersja(rows => { rows[1] = poprawiony; Object.assign(rows[2], nowy); }),
        formularz: dane => { const rows = dane.advanced.data.measurements; Object.assign(rows[1], tu); Object.assign(rows[2], nowy); return dane; } });
      expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual([['dodany', ...widok([poprawiony])]]);
      expect(wiersze.map(String).sort()).toEqual(widok([b, { ...c, ...tu }, { ...a, ...nowy }, poprawiony]).map(String).sort());
    });

  // „Nowa wizyta” przenosi pomiar ostatniej wizyty do historii. W bazie jest on nadal w danych tamtej wizyty.
  it('PRO: pomiar ostatniej wizyty', async () => {
    const zPomiarem = zmiany => dane => {
      dane.advanced.data.measurements.push({ uid: 'm-visit-' + dane.visit.visitId, ageMonths: 159, ageYears: 13.25, height: 160, weight: 48, dateISO: '2026-09-20', ...zmiany });
      return dane;
    };
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny]), formularz: zPomiarem({ weight: 48.6, height: 160.5, boneAgeYears: 12.5 }), baza: dane => zPomiarem()(copy(dane)),
      drugie: async (v, id) => {
        const { visit } = (await v.getLatestSnapshot(id)).payload;
        await v.updateMeasurementRow(id, { uid: 'm-visit-' + visit.visitId, key: '159|160.00|48.00', dateISO: '2026-09-20', current: true },
          { ageMonths: 159, height: 160, weight: 48.2, dateISO: '2026-09-20' });
      } });
    expect(pytania).toHaveLength(1);
    expect(widok([pytania[0][0].wBazie, pytania[0][0].wZapisie])).toEqual([[159, 160, 48.2, '2026-09-20'], [159, 160.5, 48.6, '2026-09-20']]);
    // Wiek kostny wpisano tylko tutaj, więc okno nie może przypisać go bazie.
    expect([pytania[0][0].wBazie, pytania[0][0].wZapisie, pytania[0][0].pomiar].map(item => item.boneAgeYears ?? null)).toEqual([null, 12.5, 12.5]);
    expect(wiersze).toEqual([...widok([inny]), [159, 160.5, 48.2, '2026-09-20']]);
  });
});

describe('P-BRAMA-DWA-OKNA • bez fałszywych pytań', () => {
  const row = wiersz({ uid: UID, dateISO: DZIEN });
  it.each([
    ['ta sama masa w obu oknach', { weight: 44 }, { weight: 44 }],
    ['ta sama masa, a wzrost poprawiony tylko tutaj', { weight: 44 }, { weight: 44, height: 156 }],
    ['ten sam dzień i wiek w obu oknach', { ageMonths: 149, dateISO: '2025-11-20' }, { ageMonths: 149, dateISO: '2025-11-20' }],
    ['ta sama masa zapisana jako tekst (44,0)', { weight: 44 }, { weight: '44,0' }],
    ['ta sama masa, różnica tylko w zaokrągleniu', { weight: 44 }, { weight: 44.004 }],
    ['w drugim oknie zapisano tę samą wartość (43 a 43,0)', { weight: 43.0 }, { weight: 45 }],
  ])('%s', async (_, tam, tu) => {
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, tam), formularz: wpisz(tu) });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(widok([inny, { ...row, ...tu }]));
  });

  // Każde okno nadaje dawnemu pomiarowi własny identyfikator, a z dniem masa należy do klucza.
  it('dawny pomiar z tą samą nową masą w obu oknach zostaje raz', async () => {
    for (const plan of ['pro', 'free']) for (const pola of [{}, { dateISO: DZIEN }]) {
      const dawny = wiersz(pola);
      const { pytania, wiersze } = await zapisz({ plan, zapis: karta([inny, dawny]), drugie: popraw(dawny, { weight: 44 }), formularz: wpisz({ weight: 44 }, plan === 'pro' && 'm-tutaj') });
      expect(pytania).toEqual([]);
      expect(wiersze).toEqual(widok([inny, { ...dawny, weight: 44 }]));
    }
  });

  it.each([
    ['nikt niczego nie zmienił w bazie', undefined],
    ['w drugim oknie zmieniono inne dane', wersja((_rows, payload) => { payload.lab = { TSH: [1, 2] }; })],
    ['w drugim oknie masa zmieniła tylko zapis', wersja(rows => { rows[1].weight = '43.0'; }), [{ weight: 45 }]],
    ['w drugim oknie zmieniono tylko kopię w „Szacowanym spożyciu energii”', wersja((_rows, payload) => { payload.intake.history[1].weight = 44; })],
  ])('własna poprawka zostaje, gdy %s', async (_, drugie, poprawki = [{ weight: 45 }, { ageMonths: 149, dateISO: '2025-11-20' }]) => {
    for (const tu of poprawki) {
      const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie, formularz: wpisz(tu) });
      expect(pytania).toEqual([]);
      expect(wiersze).toEqual(widok([inny, { ...row, ...tu }]));
    }
  });

  it.each([['bez identyfikatora', () => ({})], ['z identyfikatorem', uid => ({ uid })], ['z identyfikatorem nadanym przy odczycie', uid => ({ uid: uid.replace('m-', 'm-para-') })]])(
    'ten sam wiek wpisany w obu oknach, a w tym miesiącu jest już inny pomiar (%s): żaden nie jest podwójny', async (_, pola) => {
      const a = wiersz({ ...pola('m-a'), height: 150, weight: 40 }), b = wiersz({ ...pola('m-b'), ageMonths: 151 }), nowy = { ageMonths: 150, ageYears: 12.5 };
      for (const plan of ['free', 'pro']) {
        const { pytania, wiersze } = await zapisz({ plan, zapis: karta([a, b], []), drugie: wersja(rows => { Object.assign(rows[1], nowy); }),
          formularz: dane => { Object.assign(dane.advanced.data.measurements[1], nowy); return dane; } });
        expect([plan, pytania]).toEqual([plan, []]);
        expect(wiersze.map(String).sort()).toEqual(widok([a, { ...b, ...nowy }]).map(String).sort());
      }
    });

  it('wiek wszystkich pomiarów policzony na nowo z poprawionej daty urodzenia', async () => {
    const wiek = rows => { for (const item of rows) { item.ageMonths -= 1; item.ageYears = item.ageMonths / 12; } };
    const dane = { zapis: karta([{ ...inny, uid: 'm-inny', dateISO: '2023-06-17' }, row]), formularz: ({ ...payload }) => {
      wiek(payload.advanced.data.measurements); wiek(payload.intake.history); return payload; } };
    expect((await zapisz({ ...dane, drugie: wersja((_rows, payload) => { payload.lab = { TSH: [1, 2] }; }) })).pytania).toEqual([]);
    expect((await zapisz({ ...dane, drugie: wersja(rows => wiek(rows)) })).pytania).toEqual([]);
  });

  it('punkt leczenia GH poprawiony w obu oknach nie jest pomiarem z tej tabeli', async () => {
    const punkt = wiersz({ ghSync: true, ghId: 'gh-fikcyjny', dateISO: DZIEN });
    const { pytania } = await zapisz({ zapis: karta([inny, punkt], [inny]), drugie: wersja(rows => { rows[1].weight = 44; }),
      formularz: dane => { dane.advanced.data.measurements[1].weight = 45; return dane; } });
    expect(pytania).toEqual([]);
  });

  it('dzień dopisany gdzie indziej do pomiaru bez dnia niczego nie zastępuje', async () => {
    const bezDnia = wiersz({ uid: UID });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, bezDnia]), drugie: popraw(bezDnia, { dateISO: DZIEN }), formularz: wpisz({ weight: 45 }) });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(widok([inny, { ...row, weight: 45 }]));
  });

  it('ta sama masa w obu oknach, a w drugim także dopisany dzień: dzień zostaje bez pytania', async () => {
    const bezDnia = wiersz();
    for (const nadany of [undefined, 'm-nadany-w-formularzu']) {
      const { pytania, wiersze } = await zapisz({ zapis: karta([inny, bezDnia]), drugie: popraw(bezDnia, { weight: 44, dateISO: DZIEN }), formularz: wpisz({ weight: 44 }, nadany) });
      expect(pytania).toEqual([]);
      expect(wiersze).toEqual(widok([inny, { ...row, weight: 44 }]));
    }
  });

  it('po anulowaniu ponowny zapis pyta o to samo, a po odpowiedzi następny zapis już nie pyta', async () => {
    for (const [decyzja, masa] of [['scal', 44], ['nadpisz', 45]]) {
      const { v, patientId, payload, pytania, zapiszPonownie } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, { weight: 44 }),
        formularz: wpisz({ weight: 45 }), decyzja: ['anuluj', decyzja] });
      await zapiszPonownie(payload);
      expect(pytania).toHaveLength(2);
      expect(pytania[1]).toEqual(pytania[0]);
      const zapisane = (await v.getLatestSnapshot(patientId)).payload, dalej = copy(zapisane);
      expect(zapisane.advanced.data.measurements[1].weight).toBe(masa);
      dalej.user.weight = 49;
      await chwila();
      await v.savePatient(dalej, { patientId, baselinePayload: zapisane });
      expect(pytania).toHaveLength(2);
      expect(widok((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements)).toEqual(widok([inny, { ...row, weight: masa }]));
    }
  });

  // Bez pewności, że to ten sam pomiar, aplikacja niczego nie zastępuje: oba zostają, jak dotąd.
  it('dwa możliwe dawne pomiary: poprawiony gdzie indziej dochodzi, a żaden nie znika', async () => {
    const dawny = wiersz(), wFormularzu = [wiersz({ uid: 'm-a', weight: 45 }), wiersz({ uid: 'm-b', weight: 46 })];
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, dawny]), drugie: popraw(dawny, { weight: 44 }),
      formularz: dane => { dane.advanced.data.measurements.splice(1, 1, ...wFormularzu); return dane; } });
    expect(pytania.flat().map(item => [item.rodzaj, item.wBazie])).toEqual([['dodany', undefined]]);
    expect(wiersze).toHaveLength(4);
    expect(wiersze).toEqual(expect.arrayContaining(widok([...wFormularzu, wiersz({ weight: 44 })])));
  });

  it('jeden pomiar w formularzu pasuje do dwóch dawnych: poprawiony gdzie indziej dochodzi, bez zgadywania', async () => {
    const dawny = wiersz(), drugi = wiersz({ ageMonths: 149, dateISO: '2025-11-20' }), tutaj = wiersz({ uid: 'm-tutaj', dateISO: '2025-12-29' });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, dawny, drugi]), drugie: popraw(dawny, { weight: 44 }),
      formularz: dane => { dane.advanced.data.measurements.splice(1, 2, copy(tutaj)); return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze).toHaveLength(3);
    expect(wiersze).toEqual(expect.arrayContaining(widok([inny, tutaj, { ...dawny, weight: 44 }])));
  });

  // Wcześniejsza wizyta uzupełniona przed otwarciem formularza jest najnowszym zapisem, ale ma starszą kopię pomiaru.
  it('najnowszy zapis to wcześniejsza wizyta ze starszą kopią, zapisana przed otwarciem formularza', async () => {
    for (const [zapisanaPozniej, pytan] of [[false, 0], [true, 1]]) {
      const d = await urzadzenie({ krypto: false }), { v } = d;
      d.win.VildaGrowthMode = mode('pro');
      const lipiec = karta([inny, row]);
      lipiec.visit = wizyta('2026-07-01');
      Object.assign(lipiec.user, { ageMonths: 0, height: 159, weight: 47, measuredAtISO: '2026-07-01' });
      const { patientId } = await v.savePatient(lipiec, { dedup: false }), [pierwsza] = await v.getPatientVisits(patientId);
      const uzupelnij = async () => { await chwila(); await v.updateSnapshotPayload(patientId, pierwsza.snapshotId, { ...copy(pierwsza.payload), lab: { TSH: [1, 2] } }); await chwila(); };
      await chwila();
      const wrzesien = karta([inny, { ...row, weight: 44 }, { uid: 'm-visit-' + pierwsza.visitId, ageMonths: 156, ageYears: 13, height: 159, weight: 47, dateISO: '2026-07-01' }], [inny, { ...row, weight: 44 }]);
      await v.savePatient(wrzesien, { patientId, baselinePayload: copy(pierwsza.payload) });
      if (!zapisanaPozniej) await uzupelnij();
      const zrodlo = (await v.getPatientVisits(patientId))[0], openedAtISO = new Date().toISOString();
      expect([zrodlo.payload.visit.clinicalDateISO, zrodlo.payload.advanced.data.measurements[1].weight]).toEqual(['2026-09-20', 44]);
      if (zapisanaPozniej) await uzupelnij();
      expect((await v.getLatestSnapshot(patientId)).payload.visit.clinicalDateISO).toBe('2026-07-01');
      const pytania = [];
      v.setSaveConflictResolver(async pytanie => { pytania.push(...pytanie.foreign); return 'nadpisz'; });
      const baza = copy(zrodlo.payload), formularz = wpisz({ weight: 45 })(copy(baza));
      await v.savePatient({ ...formularz, visit: { ...wizyta('2026-12-20'), patientId } }, { patientId, baselinePayload: baza,
        zrodloWizyty: { snapshotId: zrodlo.snapshotId, rev: zrodlo.rev || 0, updatedAtISO: zrodlo.updatedAtISO, contentDigest: await v.visitContentDigest(zrodlo.payload), openedAtISO } });
      expect(pytania.filter(item => item.wBazie)).toHaveLength(pytan);
      expect(widok((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements)[1]).toEqual([150, 155, 45, DZIEN]);
    }
  });

  // Starsza kopia nie dowodzi zmiany także wtedy, gdy nie wiadomo, czy w formularzu jest ten sam pomiar.
  it('Free, wcześniejsza wizyta ze starszą kopią dawnego pomiaru: bez pytania i bez drugiego pomiaru', async () => {
    const d = await urzadzenie({ krypto: false }), { v } = d, dawny = wiersz();
    d.win.VildaGrowthMode = mode('free');
    const lipiec = karta([inny, dawny], [inny]);
    lipiec.visit = wizyta('2026-07-01');
    Object.assign(lipiec.user, { ageMonths: 0, height: 159, weight: 47, measuredAtISO: '2026-07-01' });
    const { patientId } = await v.savePatient(lipiec, { dedup: false }), [pierwsza] = await v.getPatientVisits(patientId);
    await chwila();
    await v.savePatient(karta([inny, { ...dawny, weight: 44 }], [inny]), { patientId, baselinePayload: copy(pierwsza.payload) });
    await chwila();
    await v.updateSnapshotPayload(patientId, pierwsza.snapshotId, { ...copy(pierwsza.payload), lab: { TSH: [1, 2] } });
    await chwila();
    const zrodlo = (await v.getPatientVisits(patientId))[0], openedAtISO = new Date().toISOString(), pytania = [];
    expect([zrodlo.payload.visit.clinicalDateISO, (await v.getLatestSnapshot(patientId)).payload.visit.clinicalDateISO]).toEqual(['2026-09-20', '2026-07-01']);
    v.setSaveConflictResolver(async pytanie => { pytania.push(...pytanie.foreign); return 'scal'; });
    const baza = copy(zrodlo.payload), formularz = copy(baza);
    Object.assign(formularz.advanced.data.measurements[1], { height: 151, weight: 39 });
    await v.savePatient({ ...formularz, visit: { ...wizyta('2026-12-20'), patientId } }, { patientId, baselinePayload: baza,
      zrodloWizyty: { snapshotId: zrodlo.snapshotId, rev: zrodlo.rev || 0, updatedAtISO: zrodlo.updatedAtISO, contentDigest: await v.visitContentDigest(zrodlo.payload), openedAtISO } });
    expect(pytania).toEqual([]);
    expect(widok((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements)).toEqual(widok([inny, { ...dawny, height: 151, weight: 39 }]));
  });

  it('dwa pomiary o jednym identyfikatorze: okno nie wybiera, który poprawiono, i żaden nie znika', async () => {
    const para = [row, wiersz({ uid: UID, ageMonths: 152, height: 156, weight: 44, dateISO: '2026-02-17' })], tam = zmiany => rows => { Object.assign(rows[2], zmiany); };
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, ...para], [inny]), drugie: wersja(tam({ weight: 44.5 })),
      formularz: dane => { dane.advanced.data.measurements[2].weight = 46; return dane; } });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(widok([inny, row, { ...para[1], weight: 46 }]));
  });

  it('Free, w obu oknach ten sam nowy wiek, ale dwa możliwe dawne pomiary: bez zgadywania zostają oba', async () => {
    const zapis = karta([inny, wiersz(), wiersz({ ageMonths: 151 })]), nowy = dateISO => wiersz({ ageMonths: 149, dateISO });
    const { pytania, wiersze } = await zapisz({ plan: 'free', zapis, drugie: wersja(rows => { rows.splice(1, 2, nowy('2025-11-20')); }),
      formularz: dane => { dane.advanced.data.measurements.splice(1, 2, nowy('2025-11-22')); return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze.map(String).sort()).toEqual(widok([inny, nowy('2025-11-22'), nowy('2025-11-20')]).map(String).sort());
  });

  it('w bazie dwa możliwe następniki dawnego pomiaru: oba dochodzą, a poprawka z formularza zostaje', async () => {
    const dawny = wiersz(), wBazie = [wiersz({ uid: 'm-a', weight: 44 }), wiersz({ uid: 'm-b', weight: 46 })];
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, dawny]), drugie: wersja(rows => { rows.splice(1, 1, ...copy(wBazie)); }), formularz: wpisz({ weight: 45 }, 'm-tutaj') });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany', 'dodany']);
    expect(wiersze).toHaveLength(4);
    expect(wiersze).toEqual(expect.arrayContaining(widok([inny, ...wBazie, wiersz({ weight: 45 })])));
  });

  it('dawny pomiar bez dnia usunięty tutaj i inny dopisany z tego samego miesiąca: okno nie miesza dwóch pomiarów', async () => {
    const dawny = wiersz(), nowy = wiersz({ uid: 'm-nowy', height: 153, weight: 41, dateISO: '2025-12-29' }), poprawiony = { ...dawny, weight: 44, dateISO: DZIEN };
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, dawny]), drugie: popraw(dawny, { weight: 44, dateISO: DZIEN }),
      formularz: dane => { for (const rows of [dane.advanced.data.measurements, dane.intake.history]) rows.splice(1, 1, copy(nowy)); return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze).toHaveLength(3);
    expect(wiersze).toEqual(expect.arrayContaining(widok([inny, nowy, poprawiony])));
  });

  it('pomiar usunięty w formularzu, a poprawiony w drugim oknie: jak dotąd bez pytania', async () => {
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, { weight: 44 }),
      formularz: dane => { dane.advanced.data.measurements.splice(1, 1); return dane; } });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(widok([inny]));
  });
});

// Sejf przyjmuje dane z bazy także wtedy, gdy nie mógł zapytać. Wartość wpisana przez lekarza zostaje wtedy jak dotąd.
describe('P-BRAMA-DWA-OKNA • bez odpowiedzi lekarza', () => {
  const row = wiersz({ uid: UID, dateISO: DZIEN });
  it.each([
    ['masa w obu miejscach', { weight: 44 }, { weight: 45 }, { weight: 45 }],
    ['masa w obu miejscach, wzrost tam', { weight: 44, height: 156 }, { weight: 45 }, { weight: 45, height: 156 }],
    ['wzrost tam, masa tutaj', { height: 156 }, { weight: 45 }, { weight: 45, height: 156 }],
    ['dzień z wiekiem w obu miejscach', { ageMonths: 149, dateISO: '2025-11-20' }, { ageMonths: 151, dateISO: '2026-01-20' }, { ageMonths: 151, dateISO: '2026-01-20' }],
    ['dzień w obu miejscach, wiek tylko tam', { ageMonths: 149, dateISO: '2025-11-20' }, { dateISO: '2025-12-22' }, { dateISO: '2025-12-22' }],
    ['tylko tam', { weight: 44 }, {}, { weight: 44 }],
  ])('%s', async (_, tam, tu, zostanie) => {
    for (const decyzja of ['bez okna', 'błąd okna', null]) {
      const { wiersze, spozycie } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, tam), formularz: wpisz(tu), decyzja });
      expect([decyzja, wiersze, spozycie]).toEqual([decyzja, widok([inny, { ...row, ...zostanie }]), widok([inny, { ...row, ...zostanie }])]);
    }
  });

  it('okno nie dostaje wersji, z której otwarto formularz, a strona bez dokumentu nie odpowiada za lekarza', async () => {
    const { pytania } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, { weight: 44 }), formularz: wpisz({ weight: 45 }) });
    expect(Reflect.ownKeys(pytania[0][0]).sort()).toEqual(['gdzie', 'pomiar', 'rodzaj', 'wBazie', 'wZapisie']);
    const pytaj = Function('i', wytnijFunkcje(zrodlo('vilda_auth_ui.js'), 'Gh2') + '\nreturn Gh2')({ document: {} });
    expect(await pytaj({ foreign: [] })).toBeNull();
  });
});

describe('P-BRAMA-DWA-OKNA • treść okna', () => {
  const src = zrodlo('vilda_auth_ui.js');
  const linie = Function(['conflictDay', 'conflictMonths', 'conflictMeasurement', 'conflictDetails', 'conflictLines', 'Gh4', 'Gh1', 'Le', 'GhBa', 'GhL']
    .map(name => wytnijFunkcje(src, name)).join('\n') + '\nvar wiekLataMianownik=n=>n===1?"rok":n%10>1&&n%10<5&&(n%100<12||n%100>14)?"lata":"lat";return conflictLines')();
  const obie = (wBazie, wZapisie, pomiar) => ({ gdzie: 'advanced', rodzaj: 'zmieniony', pomiar, wZapisie, wBazie });
  it('pokazuje bazę, formularz i to, co zostanie po każdym przycisku', () => {
    const row = wiersz({ dateISO: DZIEN });
    expect(linie([obie({ ...row, weight: 44 }, { ...row, height: 156, weight: 45 }, { ...row, height: 156, weight: 44 })])).toEqual([[
      'poprawiony w obu miejscach (wzrastanie, tryb zaawansowany)',
      'W bazie: wiek 12 lat 6 mies., wzrost 155 cm, masa 44 kg, dzień pomiaru 17.12.2025',
      'W formularzu: wiek 12 lat 6 mies., wzrost 156 cm, masa 45 kg, dzień pomiaru 17.12.2025',
      'Po „Przyjmij dane z bazy” zostanie: wiek 12 lat 6 mies., wzrost 156 cm, masa 44 kg, dzień pomiaru 17.12.2025',
      'Po „Zapisz to, co w formularzu” zostanie: wiek 12 lat 6 mies., wzrost 156 cm, masa 45 kg, dzień pomiaru 17.12.2025',
    ].join('\n')]);
  });

  it('więcej niż trzy pomiary z innym wiekiem w obu miejscach: jeden wpis z całym przykładem, a inne zmiany osobno', () => {
    const pary = [100, 110, 120, 130, 140].map(ageMonths => [wiersz({ ageMonths: ageMonths - 1 }), wiersz({ ageMonths: ageMonths + 2 })]);
    const wszystkie = linie([...pary.map(([baza, form]) => obie(baza, form, baza)), obie(wiersz({ weight: 44 }), wiersz({ weight: 45 }), wiersz({ weight: 44 }))]);
    expect(wszystkie).toHaveLength(2);
    expect(wszystkie[0]).toContain('masa 45 kg');
    expect(wszystkie[1].split('\n')).toEqual(['w 5 pomiarach poprawionych w obu miejscach różni się wiek. Przykład:', '(wzrastanie, tryb zaawansowany)',
      'W bazie: wiek 8 lat 3 mies., wzrost 155 cm, masa 43 kg', 'W formularzu: wiek 8 lat 6 mies., wzrost 155 cm, masa 43 kg',
      'Po „Przyjmij dane z bazy” zostanie: wiek 8 lat 3 mies., wzrost 155 cm, masa 43 kg', 'Po „Zapisz to, co w formularzu” zostanie: wiek 8 lat 6 mies., wzrost 155 cm, masa 43 kg']);
    const tylkoTam = pary.slice(0, 4).map(([pomiar, wZapisie]) => ({ gdzie: 'advanced', rodzaj: 'zmieniony', pomiar, wZapisie }));
    expect(linie([...tylkoTam, obie(...pary[4], pary[4][0])])).toEqual([expect.stringContaining('poprawiony w obu miejscach'), expect.stringContaining('w 4 pomiarach poprawiono gdzie indziej wiek. Przykład: wiek 8 lat 3 mies.')]);
  });

  it('nazywa brak dnia i wieku kostnego tylko wtedy, gdy ma je druga wersja', () => {
    const [tekst] = linie([obie(wiersz({ weight: 44 }), wiersz({ weight: 45, dateISO: DZIEN, boneAgeYears: 12.5 }), wiersz({ weight: 44, dateISO: DZIEN, boneAgeYears: 12.5 }))]);
    expect(tekst.split('\n').slice(1, 3)).toEqual([
      'W bazie: wiek 12 lat 6 mies., wzrost 155 cm, masa 44 kg, bez wieku kostnego, bez dnia pomiaru',
      'W formularzu: wiek 12 lat 6 mies., wzrost 155 cm, masa 45 kg, wiek kostny 12,5 l., dzień pomiaru 17.12.2025']);
    expect(linie([obie(wiersz({ weight: 44 }), wiersz({ weight: 45 }), wiersz({ weight: 44 }))])[0]).not.toContain('bez ');
  });

  it('nazywa skasowaną masę i wzrost, a masę zapisaną jako tekst podaje jak liczbę', () => {
    const [bezMasy] = linie([obie(wiersz({ weight: null }), wiersz({ weight: 45 }), wiersz({ weight: null }))]);
    expect(bezMasy.split('\n').slice(1)).toEqual([
      'W bazie: wiek 12 lat 6 mies., wzrost 155 cm, bez masy',
      'W formularzu: wiek 12 lat 6 mies., wzrost 155 cm, masa 45 kg',
      'Po „Przyjmij dane z bazy” zostanie: wiek 12 lat 6 mies., wzrost 155 cm, bez masy',
      'Po „Zapisz to, co w formularzu” zostanie: wiek 12 lat 6 mies., wzrost 155 cm, masa 45 kg']);
    expect(linie([obie(wiersz({ height: 156 }), wiersz({ height: null }), wiersz({ height: 156 }))])[0]).toContain('W formularzu: wiek 12 lat 6 mies., masa 43 kg, bez wzrostu\n');
    expect(linie([obie(wiersz({ weight: '44,0' }), wiersz({ weight: 45 }), wiersz({ weight: '44,0' }))])[0]).toContain('W bazie: wiek 12 lat 6 mies., wzrost 155 cm, masa 44 kg\n');
  });

  it('ramka „Co robią przyciski” mówi o wartości zmienionej gdzie indziej tylko przy takim pomiarze', () => {
    let okno;
    const body = { appendChild: node => { okno = node; }, classList: { add() {}, remove() {} } };
    const e = (tag, pola, dzieci = []) => ({ tag, ...pola, dzieci, focus() {} });
    const ramka = foreign => {
      Function('i', 'e', 'Gr4', 'Gs_przyBlokadzie', 'conflictLines', wytnijFunkcje(src, 'Gh2') + '\nreturn Gh2')(
        { document: { body } }, e, String, () => () => {}, linie)({ foreign });
      const arkusz = okno.dzieci[0].dzieci;
      return [arkusz.find(node => node.class === 'vilda-auth-password-warning').dzieci[1].text, arkusz.find(node => node.tag === 'ul').dzieci[0].style];
    };
    const zdanie = 'Z pomiaru poprawionego w obu miejscach bierze z bazy tylko wartość zmienioną gdzie indziej; reszta zostaje z formularza.';
    const wBazie = wiersz({ weight: 44 }), wZapisie = wiersz({ weight: 45 });
    expect(ramka([obie(wBazie, wZapisie, wBazie)])).toEqual([expect.stringContaining(`poprawione zastępują wersję z formularza. ${zdanie} „Zapisz to`), 'white-space:pre-line']);
    expect(ramka([{ gdzie: 'advanced', rodzaj: 'zmieniony', pomiar: wBazie, wZapisie }])[0]).not.toContain(zdanie);
  });
});

describe('P-BRAMA-DWA-OKNA • warstwa sejfu', () => {
  const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
  const digest = value => createHash('sha256').update(value).digest('hex');
  // Nad tą warstwą leży późniejsza: P-BRAMA-USUNIETY.
  const published = restoreMeasurementRemovedVaultBaseline(read('vilda_vault.js'));
  it('leży pod P-BRAMA-USUNIETY i cofa się do wersji z P-WIEK-KOSTNY-ODCZYT', () => {
    const before = restoreMeasurementTwoWindowsVaultBaseline(published);
    expect(digest(before)).toBe('01ec0471cd2c16c1592ceaaf61071ed6546e5c5caadd85a2566fb77b27531aba');
    expect(applyMeasurementTwoWindowsVaultDelta(before)).toBe(published);
    expect(restoreMeasurementTwoWindowsVaultBaseline(before)).toBe(before);
    expect(() => applyMeasurementTwoWindowsVaultDelta(published)).toThrow('Unexpected two windows vault input');
  });
});
