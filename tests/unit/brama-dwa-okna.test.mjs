import { afterEach, describe, expect, it } from 'vitest';
import { freeJakNaAudyt, SEJF_Z_AUDYT } from '../support/free-jak-audyt.mjs';
import { sprzatnij, urzadzenie, wytnijFunkcje, zrodlo } from './sesja-zapisu-uprzaz.mjs';

// P-BRAMA-DWA-OKNA (docs/clinical/ALGORITHMS.md, decyzja właściciela 2026-12-24): ten sam pomiar poprawiono w formularzu
// i w drugim oknie, ale inaczej. Zapis pyta, a „Przyjmij dane z bazy” bierze z bazy tylko wartość zmienioną gdzie indziej.
// Tylko PRO: Free działa jak przed tą regułą (decyzja właściciela 2026-12-28, blok „Free bez zmian” niżej).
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
// „Edytuj wizytę” w drugim oknie: ten sam zapis poprawiony w miejscu, z kontrolą wersji.
const poprawWizyte = zmien => async (v, patientId) => {
  const [row] = await v.getPatientVisits(patientId), payload = copy(row.payload);
  delete payload._visitCorrection;
  zmien(payload.advanced.data.measurements, payload);
  await v.updateSnapshotPayload(patientId, row.snapshotId, payload, { expectedVisit: { patientId, snapshotId: row.snapshotId,
    visitId: row.visitId, revision: row.rev, contentDigest: await v.visitContentDigest(row.payload), isCurrent: () => true } });
};
// Poprawka w formularzu obejmuje kopię w „Szacowanym spożyciu energii”. „Zastosuj dane” nadaje dawnemu pomiarowi identyfikator.
const wpisz = (zmiany, uid) => dane => {
  for (const rows of [dane.advanced.data.measurements, dane.intake.history]) {
    Object.assign(rows[1], zmiany, zmiany.ageMonths && { ageYears: zmiany.ageMonths / 12 }, uid && !rows[1].uid && { uid });
  }
  return dane;
};
async function zapisz({ plan = 'pro', zapis, drugie, formularz = copy, decyzja = 'scal', baza = copy, bezOkna, sejf }) {
  const d = await urzadzenie({ krypto: false, ...sejf }), { v } = d;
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

// Pierwszy zapis nowej wizyty podaje też wersję, z której otwarto formularz.
async function zapiszZeZrodlem(zapis, drugie, formularz) {
  const { v, win } = await urzadzenie({ krypto: false }), pytania = [];
  win.VildaGrowthMode = mode('pro');
  const { patientId } = await v.savePatient(zapis, { dedup: false }), [zrodlo] = await v.getPatientVisits(patientId), openedAtISO = new Date().toISOString();
  await chwila();
  await drugie(v, patientId);
  await chwila();
  v.setSaveConflictResolver(async pytanie => { pytania.push(pytanie.foreign); return 'scal'; });
  await v.savePatient({ ...formularz(copy(zrodlo.payload)), visit: { ...wizyta('2026-12-20'), patientId } }, { patientId, baselinePayload: copy(zrodlo.payload),
    zrodloWizyty: { snapshotId: zrodlo.snapshotId, rev: zrodlo.rev || 0, updatedAtISO: zrodlo.updatedAtISO, contentDigest: await v.visitContentDigest(zrodlo.payload), openedAtISO } });
  return { pytania, wiersze: (await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements };
}

const ZMIANY = [
  ['masa', { weight: 44 }, { weight: 45 }],
  ['wzrost', { height: 156 }, { height: 157 }],
  ['dzień', { dateISO: '2025-12-20' }, { dateISO: '2025-12-22' }],
  ['wiek i dzień', { ageMonths: 149, dateISO: '2025-11-20' }, { ageMonths: 151, dateISO: '2026-01-20' }],
];
const POMIARY = [
  ['pomiar z identyfikatorem', { uid: UID, dateISO: DZIEN }],
  ['dawny pomiar, formularz nadał mu identyfikator', { dateISO: DZIEN }, 'm-earlier-nadany-w-formularzu'],
  ['dawny pomiar bez identyfikatora', { dateISO: DZIEN }],
];
const przypadki = POMIARY.flatMap(([jaki, pola, nadany]) => ZMIANY.map(([nazwa, tam, tu]) => ({ jaki, pola, nadany, nazwa, tam, tu })));

describe('P-BRAMA-DWA-OKNA • ta sama wartość poprawiona inaczej w dwóch oknach', () => {
  it.each(przypadki)('$jaki, $nazwa: jedno pytanie, a każdy przycisk zostawia to, co pokazało okno', async ({ pola, nadany, tam, tu }) => {
    const row = wiersz(pola), wBazie = wiersz({ ...pola, ...tam }), wFormularzu = wiersz({ ...pola, ...tu });
    const dane = { zapis: karta([inny, row]), drugie: popraw(row, tam), formularz: wpisz(tu, nadany) };
    const przyjete = await zapisz(dane);
    expect(przyjete.pytania).toEqual([[expect.objectContaining({ gdzie: 'advanced', rodzaj: 'zmieniony' })]]);
    const [{ wBazie: baza, wZapisie, pomiar }] = przyjete.pytania[0];
    expect(widok([baza, wZapisie, pomiar])).toEqual(widok([wBazie, wFormularzu, wBazie]));
    expect(przyjete.wiersze).toEqual(widok([inny, wBazie]));
    // Kopia idzie za przyjętym pomiarem (P-PARA-POMIARU).
    expect(przyjete.spozycie).toEqual(widok([inny, wBazie]));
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
    const { pytania, zapisane } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, { weight: 44 }), formularz: wpisz({ boneAgeYears: 12.5 }, 'm-earlier-nadany-w-formularzu') });
    expect(pytania.flat().map(item => item.wBazie.weight)).toEqual([44]);
    // Zostaje identyfikator z bazy: ma go już drugie okno.
    const { uid } = pytania[0][0].wBazie;
    expect(uid).toMatch(/^m-(?!earlier-nadany)/);
    expect(zapisane.advanced.data.measurements.slice(1)).toEqual([{ ...row, uid, weight: 44, boneAgeYears: 12.5 }]);
    expect(zapisane.intake.history.slice(1)).toEqual([expect.objectContaining({ uid, weight: 44 })]);
  });

  it('przyjęta wartość unieważnia spożycie policzone z wartości, która odpadła', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN }), dane = { zapis: karta([inny, row]), drugie: popraw(row, { weight: 44 }), formularz: wpisz({ weight: 45 }) };
    expect((await zapisz(dane)).zapisane.intake.estKcalPerDay).toBeNull();
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).zapisane.intake.estKcalPerDay).toBe(2100);
  });

  // „Edytuj” w Karcie wymaga dnia, więc poprawka masy pomiaru bez dnia zawsze go dopisuje.
  it.each([['m-earlier-nadany-w-formularzu'], [undefined]])('pomiar bez dnia: poprawka z Karty z dopisanym dniem (identyfikator nadany w formularzu: %s)', async nadany => {
    const bezDnia = wiersz(), dane = { zapis: karta([inny, bezDnia]), drugie: popraw(bezDnia, { weight: 44, dateISO: DZIEN }), formularz: wpisz({ weight: 45 }, nadany) };
    const przyjete = await zapisz(dane);
    expect(przyjete.pytania).toHaveLength(1);
    expect(przyjete.pytania[0].map(({ wBazie, wZapisie, pomiar }) => widok([wBazie, wZapisie, pomiar]))).toEqual([
      [[150, 155, 44, DZIEN], [150, 155, 45, null], [150, 155, 44, DZIEN]]]);
    expect(przyjete.wiersze).toEqual(widok([inny, { ...bezDnia, weight: 44, dateISO: DZIEN }]));
    expect(przyjete.spozycie.map(([wiek, wzrost, masa]) => [wiek, wzrost, masa])).toEqual([[120, 141, 33], [150, 155, 44]]);
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, { ...bezDnia, weight: 45 }]));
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
    ['wiek', { ageMonths: 152, ageYears: 152 / 12 }, {}],
    ['wiek, a drugi pomiar poprawiony tutaj', { ageMonths: 152, ageYears: 152 / 12 }, { weight: 40 }],
  ])('dwa dawne pomiary z jednego miesiąca, jeden usunięty tutaj, a poprawiony tam: %s', async (_, tam, tutaj) => {
    const drugi = wiersz({ height: 151, weight: 39 }), row = wiersz(), poprawiony = { ...row, ...tam, uid: 'm-earlier-tam' };
    const { pytania, wiersze } = await zapisz({ zapis: karta([drugi, row], [inny]), drugie: wersja(rows => { rows.splice(0, 2, poprawiony); }),
      formularz: dane => { dane.advanced.data.measurements.splice(0, 2, { ...drugi, ...tutaj }); return dane; } });
    // Drugiego pomiaru w rekordzie już nie ma, ale o to okno nie pyta: zostaje z formularza.
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze).toEqual(widok([{ ...drugi, ...tutaj }, poprawiony]));
  });

  // Bez identyfikatora i dnia wiersze łączy tylko miesiąc. Z dwoma dniami albo bez wspólnego wymiaru to mogą być dwa pomiary.
  it.each([['inny wzrost i inna masa tam', { height: 151, weight: 39 }, { weight: 45 }], ['inny wzrost i inna masa tutaj', { weight: 44 }, { height: 151, weight: 39 }],
    ['dwa różne dni', { weight: 44, dateISO: DZIEN }, { height: 156, dateISO: '2025-12-29' }]])(
    'dawny pomiar bez dnia, %s: żaden nie znika', async (_, tam, tutaj) => {
      const row = wiersz(), { pytania, wiersze } = await zapisz({ zapis: karta([inny, row], [inny]),
        drugie: wersja(rows => { Object.assign(rows[1], tam, { uid: 'm-earlier-tam' }); }), formularz: dane => { Object.assign(dane.advanced.data.measurements[1], tutaj, { uid: 'm-earlier-tutaj' }); return dane; } });
      expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
      expect(wiersze.map(String).sort()).toEqual(widok([inny, { ...row, ...tam }, { ...row, ...tutaj }]).map(String).sort());
    });

  // Oba bez identyfikatora, bez dnia albo z tym samym dniem, mają jeden klucz. Formularz nie znał pomiaru z bazy, więc jego wiersz to inny pomiar.
  it.each([
    ['dopisany w formularzu', [inny], rows => { rows.push(wiersz({ height: 154, weight: 42 })); }],
    ['dopisany w formularzu z tym samym dniem', [inny], rows => { rows.push(wiersz({ height: 154, weight: 42, dateISO: DZIEN })); }, { dateISO: DZIEN }],
    ['przesunięty w formularzu z innego miesiąca', [inny, wiersz({ ageMonths: 149, height: 154, weight: 42 })], rows => { Object.assign(rows[1], { ageMonths: 150, ageYears: 12.5 }); }],
  ])('dwa różne dawne pomiary z jednego miesiąca, jeden %s, a drugi dopisany tam: pytanie i oba zostają', async (_, wczytane, tutaj, dzien = {}) => {
    const row = wiersz(dzien), moj = wiersz({ height: 154, weight: 42, ...dzien }), bez = rows => rows.map(String).sort();
    const dane = { zapis: karta(wczytane, [inny]), formularz: item => { tutaj(item.advanced.data.measurements); return item; } };
    for (const dopisz of [poprawWizyte, wersja]) for (const decyzja of ['scal', 'nadpisz', 'bez okna']) {
      const { pytania, wiersze, zapisane, v, patientId } = await zapisz({ ...dane, decyzja, drugie: dopisz(rows => { rows.push(row); }) });
      if (decyzja !== 'bez okna') expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual([['dodany', ...widok([row])]]);
      const zostaje = [inny, moj, ...(decyzja === 'nadpisz' ? [] : [row])];
      expect(bez(wiersze)).toEqual(bez(widok(zostaje)));
      // Następny zapis nie wraca do tej sprawy.
      const ile = pytania.length; await chwila();
      await v.savePatient({ ...copy(zapisane), lab: { TSH: [1, 2] } }, { patientId, baselinePayload: zapisane });
      expect(pytania).toHaveLength(ile);
    }
    // Te same wartości wpisane w obu oknach to jeden pomiar.
    const zgodne = await zapisz({ ...dane, drugie: poprawWizyte(rows => { rows.splice(1, 1, moj); }) });
    expect([zgodne.pytania, zgodne.wiersze]).toEqual([[], widok([inny, moj])]);
  });

  // To samo z identyfikatorem nadanym przy odczycie: znaczy tyle, co jego brak.
  it('dawny pomiar bez dnia z identyfikatorem nadanym przy odczycie: dwa różne dni i masy, więc zostają oba', async () => {
    const row = wiersz({ uid: 'm-para-fikcyjny' }), tam = { weight: 41, dateISO: DZIEN }, tu = { weight: 45, dateISO: '2025-12-19' };
    const dane = { zapis: karta([inny, row], [inny]), drugie: wersja(rows => { Object.assign(rows[1], tam); }),
      formularz: wczytane => { Object.assign(wczytane.advanced.data.measurements[1], tu); return wczytane; } };
    const { v, patientId, pytania, wiersze, zapisane } = await zapisz(dane);
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual([['dodany', ...widok([{ ...row, ...tam }])]]);
    expect(wiersze.map(String).sort()).toEqual(widok([inny, { ...row, ...tam }, { ...row, ...tu }]).map(String).sort());
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, { ...row, ...tu }]));
    // Identyfikator jest kluczem, więc dwa pomiary nie mogą mieć wspólnego. Karta poprawia potem jeden z nich.
    expect(zapisane.advanced.data.measurements.filter(item => item.uid === row.uid)).toHaveLength(1);
    const dopisany = zapisane.advanced.data.measurements.find(item => item.weight === tam.weight);
    await popraw(dopisany, { weight: 42 })(v, patientId);
    const poprawione = widok((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements);
    expect(poprawione.map(String).sort()).toEqual(widok([inny, { ...row, ...tam, weight: 42 }, { ...row, ...tu }]).map(String).sort());
  });

  // „Nowa wizyta” przenosi pomiar ostatniej wizyty do historii. W bazie jest on nadal w danych tamtej wizyty.
  it('pomiar ostatniej wizyty', async () => {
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
    for (const pola of [{}, { dateISO: DZIEN }]) {
      const dawny = wiersz(pola);
      const { pytania, wiersze } = await zapisz({ zapis: karta([inny, dawny]), drugie: popraw(dawny, { weight: 44 }), formularz: wpisz({ weight: 44 }, 'm-earlier-tutaj') });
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
      const { pytania, wiersze } = await zapisz({ zapis: karta([a, b], []), drugie: wersja(rows => { Object.assign(rows[1], nowy); }),
        formularz: dane => { Object.assign(dane.advanced.data.measurements[1], nowy); return dane; } });
      expect(pytania).toEqual([]);
      expect(wiersze.map(String).sort()).toEqual(widok([a, { ...b, ...nowy }]).map(String).sort());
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
    for (const nadany of [undefined, 'm-earlier-nadany-w-formularzu']) {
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
    const dawny = wiersz(), drugi = wiersz({ ageMonths: 149, dateISO: '2025-11-20' }), tutaj = wiersz({ uid: 'm-earlier-tutaj', dateISO: '2025-12-29' });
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

  it('dwa pomiary o jednym identyfikatorze: okno nie wybiera, który poprawiono, i żaden nie znika', async () => {
    const para = [row, wiersz({ uid: UID, ageMonths: 152, height: 156, weight: 44, dateISO: '2026-02-17' })], tam = zmiany => rows => { Object.assign(rows[2], zmiany); };
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, ...para], [inny]), drugie: wersja(tam({ weight: 44.5 })),
      formularz: dane => { dane.advanced.data.measurements[2].weight = 46; return dane; } });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(widok([inny, row, { ...para[1], weight: 46 }]));
  });

  it('w bazie dwa możliwe następniki dawnego pomiaru: oba dochodzą, a poprawka z formularza zostaje', async () => {
    const dawny = wiersz(), wBazie = [wiersz({ uid: 'm-a', weight: 44 }), wiersz({ uid: 'm-b', weight: 46 })];
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, dawny]), drugie: wersja(rows => { rows.splice(1, 1, ...copy(wBazie)); }), formularz: wpisz({ weight: 45 }, 'm-earlier-tutaj') });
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

// Decyzja właściciela 2026-12-24 (C3), tylko PRO: wiek kostny poprawiony inaczej w obu oknach jest pytany jak wzrost i masa.
describe('P-BRAMA-DWA-OKNA • wiek kostny poprawiony inaczej w dwóch oknach', () => {
  const lata = rows => rows.map(item => [item.height, item.weight, item.boneAgeYears ?? null]);
  const tam = zmiany => wersja(rows => { Object.assign(rows[1], zmiany); });
  const bylo = pola => wiersz({ ...pola, boneAgeYears: 9 });
  it.each(POMIARY)('%s: jedno pytanie, a każdy przycisk zostawia to, co pokazało okno', async (_, pola, nadany) => {
    const dane = { zapis: karta([inny, bylo(pola)]), drugie: poprawWizyte(rows => { rows[1].boneAgeYears = 9.5; }), formularz: wpisz({ boneAgeYears: 10 }, nadany) };
    for (const [decyzja, zostaje] of [['scal', 9.5], ['nadpisz', 10], ['anuluj', 9.5], ['bez okna', 10], ['błąd okna', 10], [null, 10]]) {
      const { pytania, wynik, zapisane } = await zapisz({ ...dane, decyzja });
      expect([decyzja, lata(zapisane.advanced.data.measurements)]).toEqual([decyzja, [[141, 33, null], [155, 43, zostaje]]]);
      expect(wynik.vildaSaveAborted ?? false).toBe(decyzja === 'anuluj');
      if (decyzja !== 'bez okna') expect(pytania.map(items => items.map(item => [item.rodzaj, ...lata([item.wBazie, item.wZapisie, item.pomiar])])))
        .toEqual([[['zmieniony', [155, 43, 9.5], [155, 43, 10], [155, 43, 9.5]]]]);
    }
  });

  const Z = { uid: UID, dateISO: DZIEN };
  it.each([
    ['wpisany w obu, wcześniej brak', undefined, { boneAgeYears: 9.5 }, { boneAgeYears: 10 }, [155, 43, 9.5], [155, 43, 10]],
    ['usunięty tam, zmieniony tutaj', 9, { boneAgeYears: null }, { boneAgeYears: 10 }, [155, 43, null], [155, 43, 10]],
    ['zmieniony tam, usunięty tutaj', 9, { boneAgeYears: 9.5 }, { boneAgeYears: null }, [155, 43, 9.5], [155, 43, null]],
    ['masa zmieniona tylko tutaj zostaje', 9, { boneAgeYears: 9.5 }, { boneAgeYears: 10, weight: 45 }, [155, 45, 9.5], [155, 45, 10]],
    ['wzrost zmieniony tylko tam przychodzi razem z nim', 9, { boneAgeYears: 9.5, height: 156 }, { boneAgeYears: 10 }, [156, 43, 9.5], [155, 43, 10], [156, 43, 10]],
    ['masa i wiek kostny w obu', 9, { boneAgeYears: 9.5, weight: 44 }, { boneAgeYears: 10, weight: 45 }, [155, 44, 9.5], [155, 45, 10]],
  ])('%s', async (_, przed, zmianyTam, tutaj, scal, nadpisz, bezOdpowiedzi = nadpisz) => {
    const dane = { zapis: karta([inny, wiersz({ ...Z, boneAgeYears: przed })]), drugie: poprawWizyte(rows => { Object.assign(rows[1], zmianyTam); }), formularz: wpisz(tutaj) };
    for (const [decyzja, zostaje] of [['scal', scal], ['nadpisz', nadpisz], ['bez okna', bezOdpowiedzi]]) {
      const { pytania, zapisane } = await zapisz({ ...dane, decyzja });
      expect([decyzja, lata(zapisane.advanced.data.measurements)[1]]).toEqual([decyzja, zostaje]);
      if (decyzja !== 'bez okna') expect(pytania.map(items => items.length)).toEqual([1]);
    }
  });

  it.each([
    ['ta sama wartość w obu oknach', { boneAgeYears: 10 }, { boneAgeYears: 10 }, 10],
    ['ta sama wartość, inny zapis', { boneAgeYears: '10,0' }, { boneAgeYears: 10 }, 10],
    ['zmieniony tylko tutaj', { weight: 43 }, { boneAgeYears: 10 }, 10],
    ['usunięty w obu', { boneAgeYears: null }, { boneAgeYears: null }, null],
  ])('bez pytania: %s', async (_, zmianyTam, tutaj, zostaje) => {
    const { pytania, zapisane } = await zapisz({ zapis: karta([inny, bylo(Z)]), drugie: poprawWizyte(rows => { Object.assign(rows[1], zmianyTam); }), formularz: wpisz(tutaj) });
    expect(pytania).toEqual([]);
    expect(lata(zapisane.advanced.data.measurements)[1]).toEqual([155, 43, zostaje]);
  });

  // Inna wizyta bez wieku kostnego nie dowodzi, że ktoś go usunął.
  it('nowa wizyta zapisana gdzie indziej: różna wartość daje pytanie, sam brak nie', async () => {
    for (const [wartosc, pytan, zostaje] of [[9.5, 1, 9.5], [null, 0, 10]]) {
      const nowsza = wersja((rows, payload) => { rows[1].boneAgeYears = wartosc; payload.visit = wizyta('2026-10-20'); });
      const d = await zapiszZeZrodlem(karta([inny, bylo(Z)]), nowsza, wpisz({ boneAgeYears: 10 }));
      expect([d.pytania.length, lata(d.wiersze)[1]]).toEqual([pytan, [155, 43, zostaje]]);
    }
  });

  // Zapis spoza wizyty Gabinetu nie podaje wersji, z której otwarto formularz. Pyta tak samo jak o masę.
  it('nowa wizyta zapisana gdzie indziej, zapis bez podanego źródła formularza', async () => {
    for (const [wartosc, pytan, zostaje] of [[9.5, 1, 9.5], [null, 0, 10]]) {
      const { pytania, zapisane } = await zapisz({ zapis: karta([inny, bylo(Z)]), formularz: wpisz({ boneAgeYears: 10 }),
        drugie: wersja((rows, payload) => { rows[1].boneAgeYears = wartosc; payload.visit = wizyta('2026-10-20'); }) });
      expect([pytania.length, lata(zapisane.advanced.data.measurements)[1]]).toEqual([pytan, [155, 43, zostaje]]);
    }
  });

  // „Edytuj” w Karcie wymaga dnia, więc poprawka samego wieku kostnego dopisuje go do dawnego pomiaru.
  it('dawny pomiar bez dnia, „Edytuj” dopisało dzień i wiek kostny: bez odpowiedzi zostaje jeden pomiar z wartością lekarza', async () => {
    const dawny = bylo({}), dane = { zapis: karta([inny, dawny]), formularz: wpisz({ boneAgeYears: 10 }), drugie: async (v, id) => v.updateMeasurementRow(id,
      tidy({ key: klucz(dawny), dateISO: null }), tidy({ ageMonths: 150, height: 155, weight: 43, dateISO: DZIEN, boneAgeYears: 9.5 })) };
    for (const [decyzja, dzien, zostaje] of [['bez okna', DZIEN, 10], ['błąd okna', DZIEN, 10], [null, DZIEN, 10], ['scal', DZIEN, 9.5], ['nadpisz', null, 10]]) {
      const { wiersze, zapisane } = await zapisz({ ...dane, decyzja });
      expect([decyzja, wiersze, zapisane.advanced.data.measurements[1].boneAgeYears]).toEqual([decyzja, widok([inny, { ...dawny, dateISO: dzien ?? undefined }]), zostaje]);
    }
  });

  it('dawny pomiar zastąpiony w bazie innym z tego samego miesiąca: oba zostają, jak dotąd', async () => {
    const dawny = wiersz({ height: 127, weight: 24, boneAgeYears: 9 }), nowy = { ...dawny, uid: 'm-inny-tam', weight: 25.7, boneAgeYears: 8, dateISO: '2025-12-20' };
    const { pytania, zapisane } = await zapisz({ zapis: karta([inny, dawny], [inny]), drugie: wersja(rows => { rows.splice(1, 1, copy(nowy)); }),
      formularz: dane => { dane.advanced.data.measurements[1].boneAgeYears = 10; return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(lata(zapisane.advanced.data.measurements).map(String).sort()).toEqual(['127,24,10', '127,25.7,8', '141,33,'].sort());
  });

  it('zapis bez formularza na ekranie niczego nie zapisuje', async () => {
    const { wynik, zapisane } = await zapisz({ zapis: karta([inny, bylo(Z)]), drugie: tam({ boneAgeYears: 9.5 }), formularz: wpisz({ boneAgeYears: 10 }), bezOkna: true });
    expect(wynik).toMatchObject({ code: 'MEASUREMENTS_CHANGED_ELSEWHERE' });
    expect(zapisane.advanced.data.measurements[1].boneAgeYears).toBe(9.5);
  });

  it('po anulowaniu pyta o to samo, a po odpowiedzi następny zapis już nie pyta', async () => {
    for (const [decyzja, zostaje] of [['scal', 9.5], ['nadpisz', 10]]) {
      const { v, patientId, payload, pytania, zapiszPonownie } = await zapisz({ zapis: karta([inny, bylo(Z)]), drugie: tam({ boneAgeYears: 9.5 }),
        formularz: wpisz({ boneAgeYears: 10 }), decyzja: ['anuluj', decyzja] });
      await zapiszPonownie(payload);
      expect(pytania).toHaveLength(2);
      expect(pytania[1]).toEqual(pytania[0]);
      const zapisane = (await v.getLatestSnapshot(patientId)).payload, dalej = copy(zapisane);
      dalej.user.weight = 49;
      await chwila();
      await v.savePatient(dalej, { patientId, baselinePayload: zapisane });
      expect(pytania).toHaveLength(2);
      expect(lata((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements)[1]).toEqual([155, 43, zostaje]);
    }
  });

  it('Free bez zmian: zostaje wartość z formularza bez pytania', async () => {
    const dane = { zapis: karta([inny, bylo(Z)]), drugie: tam({ boneAgeYears: 9.5 }), formularz: wpisz({ boneAgeYears: 10 }) };
    const { pytania, zapisane } = await zapisz({ ...dane, plan: 'free' });
    expect([pytania, zapisane.advanced.data.measurements[1].boneAgeYears]).toEqual([[], 10]);
    await freeJakNaAudyt(zapisz, dane);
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

// Dzień dopisany gdzie indziej niczego nie zastępuje, ale przy wieku zmienionym tutaj może mu przeczyć: 12 lat 0 mies. i dzień,
// z którego wynika 12 lat 6 mies. Decyduje lekarz. Na sejfie z audyt okno pytało tylko o pomiar z identyfikatorem.
describe('P-BRAMA-DWA-OKNA • wiek poprawiony tutaj, a gdzie indziej dopisany sam dzień', () => {
  const [bez, zDniem, dopisany] = [[144, 155, 43, null], [144, 155, 43, DZIEN], [150, 155, 43, DZIEN]];
  it.each([
    ['z identyfikatorem', { uid: UID }, undefined, zDniem, { scal: [zDniem], nadpisz: [bez], anuluj: [dopisany], 'bez okna': [zDniem] }],
    // Bez wspólnego identyfikatora i bez odpowiedzi lekarza zostają oba.
    ['bez identyfikatora', {}, undefined, zDniem, { scal: [zDniem], nadpisz: [bez], anuluj: [dopisany], 'bez okna': [bez, dopisany] }],
    ['z identyfikatorem nadanym w formularzu', {}, 'm-earlier-tutaj', zDniem, { scal: [zDniem], nadpisz: [bez], anuluj: [dopisany], 'bez okna': [bez, dopisany] }],
  ])('pomiar %s: okno pyta i każda odpowiedź działa', async (_, pola, nadany, przyjete, wyniki) => {
    const row = wiersz(pola), dane = { zapis: karta([inny, row], [inny]), drugie: popraw(row, { dateISO: DZIEN }),
      formularz: item => { Object.assign(item.advanced.data.measurements[1], { ageMonths: 144, ageYears: 12 }, nadany && { uid: nadany }); return item; } };
    for (const [decyzja, zostaje] of Object.entries(wyniki)) {
      const { pytania, wynik, wiersze } = await zapisz({ ...dane, decyzja });
      expect([decyzja, wiersze]).toEqual([decyzja, [...widok([inny]), ...zostaje]]);
      expect(wynik.vildaSaveAborted ?? false).toBe(decyzja === 'anuluj');
      if (decyzja !== 'bez okna') {
        expect(pytania.flat().map(item => widok([item.wBazie, item.wZapisie, item.pomiar]))).toEqual([[dopisany, bez, przyjete]]);
      }
      // Sejf z audyt: z identyfikatorem to samo, bez niego dzień z bazy ginął bez pytania.
      if (nadany) continue;
      const audyt = await zapisz({ ...dane, decyzja, sejf: { zrodla: SEJF_Z_AUDYT } });
      if (pola.uid) expect([audyt.pytania.length, audyt.wiersze]).toEqual([pytania.length, wiersze]);
      else expect([audyt.pytania, audyt.wiersze]).toEqual([[], [...widok([inny]), bez]]);
    }
  });
});

// Dawny pomiar bez identyfikatora poprawiono tutaj, a w bazie jest zamiast niego inny z tego samego miesiąca, o równym wzroście albo
// masie. Wygląda to tak samo jak poprawka tego pomiaru, więc bez odpowiedzi lekarza zostają oba i nigdy jeden z wartościami obu.
describe('P-BRAMA-DWA-OKNA • dawny pomiar bez identyfikatora i inny z tego samego miesiąca', () => {
  const dawny = wiersz({ height: 127, weight: 24 }), sort = rows => rows.map(String).sort();
  const uklad = (tam, tu, nadany, pola = {}) => ({ zapis: karta([inny, { ...dawny, ...pola }], [inny]),
    drugie: wersja(rows => { rows.splice(1, 1, { ...dawny, ...pola, ...tam }); }),
    formularz: item => { Object.assign(item.advanced.data.measurements[1], tu, nadany && { uid: nadany }); return item; } });
  const UKLADY = [
    ['masa tutaj, równy wzrost tam', { weight: 25.7 }, { weight: 24.3 }],
    ['wzrost tutaj, równy wzrost tam', { weight: 25.7 }, { height: 127.3 }],
    ['wzrost tutaj, równa masa tam', { height: 129 }, { height: 127.3 }],
    ['masa tutaj, równa masa tam', { height: 129 }, { weight: 24.3 }],
  ];
  // Identyfikator z formularza i dzień tylko przy pierwszym układzie: przy pozostałych idą tą samą ścieżką.
  const PELNE = UKLADY.flatMap(([opis, tam, tu], i) => [[undefined, {}], ['m-earlier-tutaj', {}], [undefined, { dateISO: DZIEN }]].slice(0, i ? 1 : 3).map(([nadany, pola]) =>
    [`${opis}${nadany ? ', identyfikator nadany w formularzu' : ''}${pola.dateISO ? ', z dniem' : ''}`, tam, tu, nadany, pola]));

  it.each(PELNE)('bez odpowiedzi okna zostają oba, jak na audyt: %s', async (_, tam, tu, nadany, pola) => {
    const oba = sort(widok([inny, { ...dawny, ...pola, ...tu }, { ...dawny, ...pola, ...tam }]));
    for (const uid of ['m-inny-tam', undefined]) for (const decyzja of ['bez okna', 'błąd okna', null]) {
      const dane = { ...uklad({ ...tam, uid }, tu, nadany, pola), decyzja };
      const { v, patientId, pytania, zapisane, wiersze } = await zapisz(dane);
      expect([uid, decyzja, sort(wiersze)]).toEqual([uid, decyzja, oba]);
      // Następny zapis nie wraca do tej sprawy.
      const ile = pytania.length; await chwila();
      await v.savePatient({ ...copy(zapisane), lab: { TSH: [1, 2] } }, { patientId, baselinePayload: zapisane });
      expect([pytania.length, sort(widok((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements))]).toEqual([ile, oba]);
      if (uid) expect(sort((await zapisz({ ...dane, sejf: { zrodla: SEJF_Z_AUDYT } })).wiersze)).toEqual(oba);
    }
  });

  // Identyfikator wizyty należy do jej własnego pomiaru. Poprawka nigdy nie nadaje go dawnemu wierszowi, więc to dwa pomiary, chyba że dawny
  // ma dzień tej wizyty (brama-styk-punkt-gh).
  it.each(PELNE)('pomiar innej wizyty: okno nazywa go dopisanym, a po przyjęciu zostają oba: %s', async (_, tam, tu, nadany, pola) => {
    const zBazy = { ...tam, uid: 'm-visit-' + globalThis.crypto.randomUUID(), dateISO: '2025-12-29' }, moj = { ...dawny, ...pola, ...tu };
    for (const decyzja of ['scal', 'nadpisz', 'bez okna']) {
      const { pytania, wiersze } = await zapisz({ ...uklad(zBazy, tu, nadany, pola), decyzja });
      if (decyzja !== 'bez okna') expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual([['dodany', ...widok([{ ...dawny, ...zBazy }])]]);
      expect([decyzja, sort(wiersze)]).toEqual([decyzja, sort(widok([inny, moj, ...(decyzja === 'nadpisz' ? [] : [{ ...dawny, ...zBazy }])]))]);
    }
  });

  // Granica: innego pomiaru z własnym identyfikatorem sejf nie odróżni od zwykłej poprawki, a ta ma zostawić jeden pomiar.
  it('po „Przyjmij dane z bazy” zwykła poprawka zostawia jeden pomiar', async () => {
    for (const [, tam, tu] of UKLADY) {
      const { pytania, wiersze } = await zapisz({ ...uklad({}, tu), drugie: popraw(dawny, { ...tam, dateISO: DZIEN }) });
      expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.wZapisie])])).toEqual([['zmieniony', ...widok([{ ...dawny, ...tu }])]]);
      expect(wiersze).toEqual(widok([inny, { ...dawny, ...tu, ...tam, dateISO: DZIEN }]));
    }
  });

  it('ten sam pomiar bez odpowiedzi nie jest podwójny, gdy w bazie różni się tylko wiekiem kostnym', async () => {
    const { wiersze, zapisane } = await zapisz({ ...uklad({ boneAgeYears: 11 }, { weight: 24.3 }), decyzja: 'bez okna' });
    expect(wiersze).toEqual(widok([inny, { ...dawny, weight: 24.3 }]));
    expect(zapisane.advanced.data.measurements[1].boneAgeYears).toBe(11);
  });
});

// Decyzja właściciela 2026-12-28: na koncie Free nie ma tej ochrony. Każdy układ działa jak przed tą regułą, z tymi samymi pytaniami i zapisem.
describe('P-BRAMA-DWA-OKNA • Free bez zmian', () => {
  const Z = { uid: UID, dateISO: DZIEN }, wiek = { ageMonths: 149, dateISO: '2025-11-20' }, nowyWiek = { ageMonths: 149, ageYears: 149 / 12 };
  const wTabeli = (i, zmiany) => dane => { Object.assign(dane.advanced.data.measurements[i], zmiany); return dane; };
  const uklad = (pola, tam, tu) => ({ zapis: karta([inny, wiersz(pola)]), drugie: popraw(wiersz(pola), tam), formularz: wpisz(tu) });
  const para = ([a, b]) => karta([inny, wiersz({ uid: a, height: 151, weight: 39 }), wiersz({ uid: b })], [inny]);
  const masa = (i, weight) => wersja(rows => { rows[i].weight = weight; });
  it.each([
    ...[['z identyfikatorem', Z], ['dawny', { dateISO: DZIEN }]].flatMap(([jaki, pola]) => [...ZMIANY, ['każde okno zmieniło co innego', { height: 156 }, { ageMonths: 151 }],
      ['ta sama masa w obu oknach', { weight: 44 }, { weight: 44 }]].map(([nazwa, tam, tu]) => [`${nazwa}, pomiar ${jaki}`, uklad(pola, tam, tu)])),
    ['pomiar bez dnia: poprawka z dopisanym dniem', uklad({}, { weight: 44, dateISO: DZIEN }, { weight: 45 })],
    ['w obu oknach ten sam nowy wiek i inna masa', uklad(Z, { ...wiek, weight: 44 }, { ...wiek, weight: 45 })],
    ['w obu oknach ten sam nowy wiek, dzień poprawiony inaczej', uklad({ dateISO: DZIEN }, wiek, { ...wiek, dateISO: '2025-11-22' })],
    ...[['m-a', 'm-b'], []].flatMap(uid => [[1, 2], [2, 1], [2, 2]].map(([tam, tu]) => [`dwa pomiary z jednego miesiąca (${uid.length ? 'z identyfikatorami' : 'bez nich'}), tam ${tam}, tutaj ${tu}`,
      { zapis: para(uid), drugie: masa(tam, 40.5), formularz: wTabeli(tu, { weight: 45 }) }])),
    ['pomiar przeniesiony tam do innego miesiąca i nowy na jego miejscu', { zapis: karta([inny, wiersz({ uid: UID })], [inny]),
      drugie: wersja(rows => { Object.assign(rows[1], nowyWiek); rows.push(wiersz({ uid: 'm-nowy-tam', height: 171, weight: 81 })); }), formularz: wTabeli(1, { weight: 45 }) }],
    ['wiek poprawiony tutaj na zajęty miesiąc, masa zmieniona tam', { zapis: karta([wiersz({ height: 150, weight: 40 }), wiersz({ ageMonths: 152 })], []), drugie: masa(1, 44),
      formularz: wTabeli(1, { ageMonths: 150, ageYears: 12.5 }) }],
    ['wzrost i masa zmienione tutaj, masa tam', { zapis: karta([inny, wiersz()], [inny]), drugie: masa(1, 44), formularz: wTabeli(1, { height: 151, weight: 39 }) }],
    ['masa tam zapisana jako tekst', { zapis: karta([inny, wiersz(Z)]), drugie: masa(1, '43.0'), formularz: wpisz({ weight: 45 }) }],
    ['zapis bez formularza na ekranie', { ...uklad(Z, { weight: 44 }, { weight: 45 }), bezOkna: true }],
  ])('%s', async (_, dane) => {
    await freeJakNaAudyt(zapisz, dane);
  });
});

describe('P-BRAMA-DWA-OKNA • treść okna', () => {
  const src = zrodlo('vilda_auth_ui.js');
  const linie = Function(['conflictDay', 'conflictMonths', 'conflictMeasurement', 'conflictList', 'conflictDetails', 'conflictLines', 'Gh4', 'Gh1', 'Le', 'GhBa', 'GhL']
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
      Function('i', 'e', 'Gr4', 'Gs_pytanieZapisu', 'conflictLines', wytnijFunkcje(src, 'conflictList') + wytnijFunkcje(src, 'Gh2') + '\nreturn Gh2')(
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

// P-POMIAR-NOWY-W-MIESIACU: dawny pomiar bez identyfikatora usunięto w jednym oknie i wpisano tam nowy z tego samego miesiąca,
// a w drugim poprawiono dawny. Równy miesiąc i wzrost nie dowodzą, że to jeden pomiar, więc zostają oba.
describe('P-POMIAR-NOWY-W-MIESIACU • usunięty dawny pomiar i nowy z tego samego miesiąca', () => {
  const OSOBY = [['dziecko', 150, 155, 43, 38, 157], ['dorosły', 474, 170, 61.5, 55, 172]];
  const nowyWiersz = (row, weight, uid = 'm-nowy') => tidy({ ...row, weight, uid });
  const zastap = nowy => dane => {
    dane.advanced.data.measurements.splice(1, 1, copy(nowy));
    dane.intake.history.splice(1, 1, copy(nowy));
    return dane;
  };
  const uklady = OSOBY.flatMap(([kto, ageMonths, height, weight, inna, wyzszy]) => [
    ['dopisany dzień badania', { dateISO: DZIEN }], ['poprawiony wzrost', { height: wyzszy }], ['poprawiona masa', { weight: weight + 1 }],
  ].map(([co, tam]) => [`${kto}, ${co}`, wiersz({ ageMonths, height, weight }), tam, inna]));

  it.each(uklady)('dawny poprawiony w drugim oknie (%s): okno nazywa go dodanym, a po przyjęciu zostają oba', async (_, dawny, tam, inna) => {
    const nowy = nowyWiersz(dawny, inna), wBazie = { ...dawny, ...tam };
    const dane = { zapis: karta([inny, dawny]), drugie: wersja((rows, payload) => {
      Object.assign(rows[1], tam);
      Object.assign(payload.intake.history[1], tam);
    }), formularz: zastap(nowy) };
    const posortowane = rows => widok(rows).map(row => JSON.stringify(row)).sort();
    const { pytania, zapisane, spozycie } = await zapisz(dane);
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual([['dodany', ...widok([wBazie])]]);
    const lista = zapisane.advanced.data.measurements;
    expect(posortowane(lista)).toEqual(posortowane([inny, nowy, wBazie]));
    expect(lista.find(row => row.weight === inna)).toMatchObject({ uid: 'm-nowy' });
    // W „Szacowanym spożyciu” nowy pomiar ma swoje wartości, bez dnia, wzrostu ani masy dawnego.
    expect(spozycie).toEqual(widok([inny, nowy]));
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, nowy]));
    expect((await zapisz({ ...dane, decyzja: 'bez okna' })).wiersze.map(row => JSON.stringify(row)).sort()).toEqual(posortowane([inny, nowy, wBazie]));
    const anulowany = await zapisz({ ...dane, decyzja: 'anuluj' });
    expect(anulowany.wiersze).toEqual(widok([inny, wBazie]));
  });

  it.each(OSOBY)('odwrotnie, %s: tam usunięty i wpisany nowy, tutaj poprawiony dawny – zostają oba', async (_, ageMonths, height, weight, inna, wyzszy) => {
    const dawny = wiersz({ ageMonths, height, weight }), nowy = nowyWiersz(dawny, inna);
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, dawny]), drugie: wersja((rows, payload) => { zastap(nowy)(payload); }),
      formularz: wpisz({ height: wyzszy }, 'm-earlier-tutaj') });
    expect(pytania.flat().filter(item => item.rodzaj === 'zmieniony')).toEqual([]);
    for (const row of widok([nowy, { ...dawny, height: wyzszy }])) expect(wiersze).toContainEqual(row);
  });

  // Pomiar z identyfikatorem, także nadanym przy odczycie, rozpoznaje identyfikator: usunięty tutaj nie wraca i nie miesza się z nowym.
  it.each([[UID], ['m-para-dawny']])('dawny z identyfikatorem %s: bez zmian – zostaje sam nowy, bez pytania', async uid => {
    const dawny = wiersz({ uid }), nowy = nowyWiersz(dawny, 38);
    const { pytania, wiersze, spozycie } = await zapisz({ zapis: karta([inny, dawny]), formularz: zastap(nowy),
      drugie: wersja((rows, payload) => { rows[1].height = 157; payload.intake.history[1].height = 157; }) });
    expect([pytania, wiersze, spozycie]).toEqual([[], widok([inny, nowy]), widok([inny, nowy])]);
  });

  it('„Edytuj” w Karcie nadaje dawnemu pomiarowi identyfikator poprawionego pomiaru', async () => {
    const dawny = wiersz({ dateISO: DZIEN });
    let poKarcie;
    await zapisz({ zapis: karta([inny, dawny]), drugie: async (v, id) => {
      await popraw(dawny, { weight: 44 })(v, id);
      poKarcie = (await v.getLatestSnapshot(id)).payload;
    } });
    const [{ uid }] = poKarcie.advanced.data.measurements.filter(row => row.weight === 44);
    expect(uid).toMatch(/^m-earlier-/);
  });
});
