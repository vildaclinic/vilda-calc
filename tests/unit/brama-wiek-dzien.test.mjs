import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyMeasurementAgeDayVaultDelta, restoreMeasurementAgeDayVaultBaseline } from '../../tools/measurement-age-day-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';
import { sprzatnij, urzadzenie, wytnijFunkcje, zrodlo } from './sesja-zapisu-uprzaz.mjs';

// P-BRAMA-WIEK-DZIEN (docs/clinical/ALGORITHMS.md, decyzje właściciela 2026-12-22 i 2026-12-23): okno „Ktoś inny zmienił
// ten rekord po wczytaniu danych” pyta także wtedy, gdy w drugim oknie zmieniono tylko wiek albo dzień pomiaru, albo
// wzrost lub masę pomiaru z ostatniej wizyty, i pokazuje dzień.
// Prawdziwy sejf, poprawki tą samą funkcją co „Edytuj” w Karcie pacjenta (updateMeasurementRow). Dane fikcyjne.
afterEach(sprzatnij);
const mode = name => ({ pro: () => name === 'pro', free: () => name === 'free', pending: () => false });
const copy = value => structuredClone(value);
const tidy = value => JSON.parse(JSON.stringify(value));
const UID = 'm-fikcyjny-157', DZIEN = '2026-06-17';
const inny = { ageMonths: 120, ageYears: 10, height: 141, weight: 33 };
const wiersz = (zmiany = {}) => tidy({ ageMonths: 157, ageYears: 157 / 12, height: 158, weight: 46, ...zmiany });
const wizyta = clinicalDateISO => ({ version: 1, visitId: globalThis.crypto.randomUUID(), clinicalDateISO,
  createdAtISO: '2026-09-20T10:00:00.000Z', origin: 'explicit' });
const karta = (measurements, history = measurements) => copy({ name: 'Testowy Jan', visit: wizyta('2026-09-20'),
  user: { firstName: 'Jan', lastName: 'Testowy', sex: 'M', age: 13, ageMonths: 4, height: 160, weight: 48,
    dobISO: '2013-05-17', measuredAtISO: '2026-09-20' },
  advanced: { data: { measurements } }, intake: { pal: '1.6', estKcalPerDay: 2100, history } });
// Formularz zapisuje komentarz razem ze strzałką. Tekst bez strzałki znika przy następnym zapisie.
const strzalka = arrowComment => ({ arrowEnabled: true, arrowComment });
const klucz = row => `${row.ageMonths}|${row.height.toFixed(2)}|${row.weight.toFixed(2)}`;
const widok = rows => rows.map(({ ageMonths, height, weight, dateISO }) => [ageMonths, height, weight, dateISO ?? null]);

// Pierwsze okno wczytało kartę `zapis` i ma w formularzu `formularz(zapis)`. `drugie(v, id)` to praca w drugim oknie.
async function zapisz({ plan = 'pro', zapis, drugie, formularz = copy, decyzja = 'scal', baza = copy, bezOkna }) {
  const d = await urzadzenie({ krypto: false }), { v } = d;
  d.win.VildaGrowthMode = mode(plan);
  const { patientId } = await v.savePatient(copy(zapis), { dedup: false });
  const wczytane = (await v.getLatestSnapshot(patientId)).payload;
  if (drugie) await drugie(v, patientId);
  const pytania = [];
  v.setSaveConflictResolver(async pytanie => { pytania.push(pytanie.foreign); return decyzja; });
  const payload = formularz(copy(wczytane));
  payload.visit = wizyta('2026-12-20');
  const wynik = await v.savePatient(payload, { patientId, baselinePayload: baza(wczytane),
    ...(bezOkna && { przyjeteZBazy: { patientId: null, wiersze: [], bezOkna } }) }).catch(error => error);
  const zapisane = (await v.getLatestSnapshot(patientId)).payload;
  return { v, patientId, pytania, wynik, zapisane, wiersze: widok(zapisane.advanced.data.measurements),
    spozycie: widok(zapisane.intake.history) };
}
const popraw = (row, zmiany) => async (v, id) => v.updateMeasurementRow(id,
  { key: klucz(row), ...(row.uid ? { uid: row.uid } : {}), dateISO: row.dateISO ?? null }, { ...tidy(wymiary(row)), ...zmiany });
const wymiary = ({ ageMonths, height, weight }) => ({ ageMonths, height, weight });
const wersja = zmien => async (v, id) => {
  const payload = copy((await v.getLatestSnapshot(id)).payload);
  zmien(payload.advanced.data.measurements, payload);
  await v.savePatient(payload, { patientId: id });
};

describe('P-BRAMA-WIEK-DZIEN • poprawka wieku albo dnia w drugim oknie', () => {
  const przypadki = [
    ['sam dzień', { dateISO: DZIEN }, { dateISO: '2026-06-20' }],
    ['dzień i wiek', { dateISO: DZIEN }, { dateISO: '2026-06-10', ageMonths: 156 }],
    ['sam wiek', {}, { ageMonths: 156 }],
  ];
  it.each(['pro', 'free'].flatMap(plan => przypadki.flatMap(([nazwa, pola, zmiany]) => [
    [plan, `${nazwa}, pomiar z identyfikatorem`, { uid: UID, ...pola }, zmiany],
    [plan, `${nazwa}, dawny pomiar bez identyfikatora`, pola, zmiany],
  ])))('%s: jedno pytanie o ten pomiar i jeden pomiar po przyjęciu (%s)', async (plan, _, pola, zmiany) => {
    const row = wiersz(pola), nowy = { ...row, ...zmiany };
    const { pytania, wynik, wiersze } = await zapisz({ plan, zapis: karta([inny, row]), drugie: popraw(row, zmiany) });
    expect(pytania).toEqual([[expect.objectContaining({ gdzie: 'advanced', rodzaj: 'zmieniony' })]]);
    expect(widok([pytania[0][0].pomiar, pytania[0][0].wZapisie])).toEqual(widok([nowy, row]));
    expect(wynik.przyjeteZBazy).toHaveLength(1);
    expect(wiersze).toEqual(widok([inny, nowy]));
  });

  it.each(przypadki)('„Zapisz to, co w formularzu” i „Anuluj zapis” działają jak dotąd (%s)', async (_, pola, zmiany) => {
    for (const uid of [UID, undefined]) {
      const row = wiersz({ uid, ...pola }), zapis = karta([inny, row]), drugie = popraw(row, zmiany);
      const nadpisane = await zapisz({ zapis, drugie, decyzja: 'nadpisz' });
      expect([nadpisane.pytania.length, nadpisane.wiersze, nadpisane.spozycie]).toEqual([1, widok([inny, row]), widok([inny, row])]);
      const anulowane = await zapisz({ zapis, drugie, decyzja: 'anuluj' });
      expect(anulowane.wynik).toMatchObject({ vildaSaveAborted: true });
      expect(anulowane.wiersze).toEqual(widok([inny, { ...row, ...zmiany }]));
    }
  });

  it('usunięty w drugim oknie dzień też jest zmianą', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, { dateISO: null }) });
    expect(widok([pytania[0][0].pomiar])).toEqual(widok([wiersz()]));
    expect(wiersze).toEqual(widok([inny, wiersz()]));
  });

  // Lekarz zmienił w formularzu co innego niż drugie okno. „Przyjmij dane z bazy” bierze tylko to, co zmieniono gdzie
  // indziej, a okno pokazuje dokładnie ten pomiar, który zostanie zapisany.
  it.each([
    ['masa tutaj, dzień tam', { dateISO: DZIEN }, { weight: 47 }, { dateISO: '2026-06-20' }],
    ['masa tutaj, wiek tam', {}, { weight: 47 }, { ageMonths: 156 }],
    ['wiek kostny i komentarz tutaj, dzień tam', { dateISO: DZIEN }, { boneAgeYears: 12.5, ...strzalka('fikcyjny') }, { dateISO: '2026-06-20' }],
    ['dzień tutaj, masa tam', { dateISO: DZIEN }, { dateISO: '2026-06-22' }, { weight: 46.5 }],
    ['wiek z poprawionej daty urodzenia tutaj, dzień tam', { dateISO: DZIEN }, { ageMonths: 145, ageYears: 145 / 12 }, { dateISO: '2026-06-20' }],
    ['wiek tutaj, dzień i masa tam', { dateISO: DZIEN }, { ageMonths: 145, ageYears: 145 / 12 }, { dateISO: '2026-06-20', weight: 46.5 }],
    ['masa tutaj, dzień i wzrost tam', { dateISO: DZIEN }, { weight: 47 }, { dateISO: '2026-06-20', height: 159 }],
    ['wzrost tutaj, wiek i masa tam', {}, { height: 159 }, { ageMonths: 156, weight: 46.5 }],
    ['masa i komentarz tutaj, dzień i wzrost tam', { dateISO: DZIEN }, { weight: 47, ...strzalka('fikcyjny') }, { dateISO: '2026-06-20', height: 159 }],
  ])('własna poprawka zostaje po przyjęciu cudzej (%s)', async (_, pola, wlasne, cudze) => {
    const row = wiersz({ uid: UID, ...pola }), razem = { ...row, ...wlasne, ...cudze };
    const { pytania, wiersze, spozycie, zapisane } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, cudze),
      formularz: dane => { for (const rows of [dane.advanced.data.measurements, dane.intake.history]) Object.assign(rows[1], wlasne); return dane; } });
    expect(widok([pytania[0][0].pomiar, pytania[0][0].wZapisie])).toEqual(widok([razem, { ...row, ...wlasne }]));
    expect([wiersze, spozycie]).toEqual([widok([inny, razem]), widok([inny, razem])]);
    if (wlasne.arrowComment) expect(zapisane.advanced.data.measurements[1]).toMatchObject(wlasne);
  });

  // Wiek i dzień to dwie osobne wartości: poprawka daty urodzenia tam nie cofa dnia poprawionego tutaj.
  it.each(['pro', 'free'])('%s: dzień poprawiony tutaj zostaje, gdy tam zmienił się tylko wiek', async plan => {
    const row = wiersz({ uid: UID, dateISO: DZIEN }), tutaj = { dateISO: '2026-06-22' }, tam = { ageMonths: 145, ageYears: 145 / 12 };
    const { pytania, wiersze } = await zapisz({ plan, zapis: karta([inny, row]),
      drugie: wersja((rows, payload) => { Object.assign(rows[1], tam); Object.assign(payload.intake.history[1], tam); payload.user.dobISO = '2014-05-17'; }),
      formularz: dane => { for (const rows of [dane.advanced.data.measurements, dane.intake.history]) Object.assign(rows[1], tutaj); return dane; } });
    const razem = { ...row, ...tutaj, ...tam };
    expect(widok([pytania[0][0].pomiar, pytania[0][0].wZapisie])).toEqual(widok([razem, { ...row, ...tutaj }]));
    expect(wiersze).toEqual(widok([inny, razem]));
  });

  // Komentarz ze strzałką idzie za tym, kto go zmienił, i zawsze razem ze strzałką.
  it.each([
    ['wpisany tutaj', {}, strzalka('stąd'), {}, strzalka('stąd')],
    ['sama strzałka tutaj', {}, strzalka(''), {}, strzalka('')],
    ['zmieniony tutaj', strzalka('dawny'), strzalka('stąd'), {}, strzalka('stąd')],
    ['usunięty tutaj', strzalka('dawny'), { arrowEnabled: false, arrowComment: '' }, {}, null],
    ['zmieniony tam', strzalka('dawny'), {}, strzalka('stamtąd'), strzalka('stamtąd')],
    ['usunięty tam', strzalka('dawny'), {}, { arrowEnabled: false, arrowComment: '' }, null],
    ['zmieniony w obu oknach', strzalka('dawny'), strzalka('stąd'), strzalka('stamtąd'), strzalka('stąd')],
    ['bez zmiany', strzalka('dawny'), {}, {}, strzalka('dawny')],
  ])('komentarz ze strzałką %s', async (_, dawny, tutaj, tam, wynik) => {
    for (const [wlasne, cudze] of [[{}, { height: 159 }], [{ weight: 47 }, { dateISO: '2026-06-20' }], [{ weight: 47 }, { dateISO: '2026-06-20', height: 159 }]]) {
      const row = wiersz({ uid: UID, dateISO: DZIEN, ...dawny });
      const { pytania, zapisane } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { Object.assign(rows[1], cudze, tam); }),
        formularz: dane => { Object.assign(dane.advanced.data.measurements[1], wlasne, tutaj); return dane; } });
      const zapisany = zapisane.advanced.data.measurements[1];
      expect(pytania.flat().map(item => item.rodzaj)).toEqual(['zmieniony']);
      expect(widok([zapisany])).toEqual(widok([{ ...row, ...wlasne, ...cudze }]));
      expect(zapisany.arrowEnabled ? strzalka(zapisany.arrowComment) : zapisany.arrowComment || null).toEqual(wynik);
    }
  });

  it('ten sam wymiar zmieniony w obu oknach: okno pokazuje wersję z bazy i ją przyjmuje', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN }), cudze = { weight: 46.5, dateISO: '2026-06-20' };
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, cudze),
      formularz: dane => { dane.advanced.data.measurements[1].weight = 47; dane.intake.history[1].weight = 47; return dane; } });
    expect(widok([pytania[0][0].pomiar])).toEqual(widok([{ ...row, ...cudze }]));
    expect(wiersze).toEqual(widok([inny, { ...row, ...cudze }]));
  });

  it('okno dostaje chwilę poprawki, nie chwilę wcześniejszego zapisu wizyty', async () => {
    const d = await urzadzenie({ krypto: false }), { v } = d, row = wiersz({ uid: UID, dateISO: DZIEN });
    d.win.VildaGrowthMode = mode('pro');
    const { patientId } = await v.savePatient(karta([inny, row]), { dedup: false });
    const { payload, savedAtISO } = await v.getLatestSnapshot(patientId);
    await new Promise(resolve => { setTimeout(resolve, 5); });
    await popraw(row, { dateISO: '2026-06-20' })(v, patientId);
    let chwila;
    v.setSaveConflictResolver(async pytanie => { chwila = pytanie.headSavedAtISO; return 'anuluj'; });
    await expect(v.savePatient(copy(payload), { patientId, baselinePayload: payload })).rejects.toMatchObject({ vildaSaveAborted: true });
    expect(chwila).toBe((await v.getLatestSnapshot(patientId)).updatedAtISO);
    expect(chwila > savedAtISO).toBe(true);
  });

  // Kopia idzie za przyjętym pomiarem według P-PARA-POMIARU (K13) i zachowuje swój kształt. Pewna jest także kopia bez
  // identyfikatora, gdy pasuje do niej tylko ten pomiar. `kopia.wiersz` to wiersz, który formularz ma w tabeli.
  it.each([
    ['ze wspólnym identyfikatorem', UID, { uid: UID, dateISO: DZIEN }, [156, 158, 46, '2026-06-10']],
    ['bez identyfikatora, z dniem', undefined, { dateISO: DZIEN }, [156, 158, 46, '2026-06-10']],
    ['zapisana jako cztery liczby', undefined, {}, [156, 158, 46, null]],
    ['zapisana jako cztery liczby, pomiar z identyfikatorem', UID, {}, [156, 158, 46, null]],
  ])('kopia w historii spożycia (%s) idzie za pomiarem, a następny zapis nie pyta', async (_, uid, pola, kopia) => {
    const row = wiersz({ uid, dateISO: DZIEN }), zmiany = { dateISO: '2026-06-10', ageMonths: 156 };
    const { v, patientId, pytania, wynik, zapisane, spozycie } = await zapisz({ zapis: karta([inny, row], [inny, wiersz(pola)]), drugie: popraw(row, zmiany) });
    expect(spozycie).toEqual([...widok([inny]), kopia]);
    expect(wynik.przyjeteZBazy.map(item => [item.kopia.wiersz, widok([item.kopia.przed, item.kopia.po])]))
      .toEqual([[row, [widok([wiersz(pola)])[0], kopia]]]);
    const drugi = copy(zapisane);
    drugi.user.weight = 49;
    await v.savePatient(drugi, { patientId, baselinePayload: zapisane });
    expect(pytania).toHaveLength(1);
    const po = (await v.getLatestSnapshot(patientId)).payload;
    expect([po.user.weight, widok(po.advanced.data.measurements)]).toEqual([49, widok([inny, { ...row, ...zmiany }])]);
  });
});

describe('P-BRAMA-WIEK-DZIEN • pomiar z ostatniej wizyty', () => {
  // „Nowa wizyta” przenosi pomiar poprzedniej wizyty do historii, także w danych porównania formularza.
  const zPomiarem = dane => {
    const { user, visit } = dane;
    dane.advanced.data.measurements.push({ uid: 'm-visit-' + visit.visitId, ageMonths: 160, ageYears: 160 / 12,
      height: user.height, weight: user.weight, dateISO: user.measuredAtISO });
    return dane;
  };
  const ostatni = { ageMonths: 160, height: 160, weight: 48, dateISO: '2026-09-20' };
  const poprawBiezacy = zmiany => async (v, id) => {
    const { visit } = (await v.getLatestSnapshot(id)).payload;
    await v.updateMeasurementRow(id, { uid: 'm-visit-' + visit.visitId, key: klucz(ostatni), dateISO: ostatni.dateISO, current: true },
      { ...ostatni, ...zmiany });
  };
  it.each([['dzień', { dateISO: '2026-09-25' }], ['dzień i wiek', { dateISO: '2026-08-20', ageMonths: 159 }], ['masa', { weight: 48.5 }]])(
    'poprawka tego pomiaru w Karcie po otwarciu nowej wizyty daje pytanie (%s)', async (_, zmiany) => {
      const { pytania, wiersze } = await zapisz({ zapis: karta([inny]), drugie: poprawBiezacy(zmiany),
        formularz: zPomiarem, baza: dane => zPomiarem(copy(dane)) });
      expect(pytania).toHaveLength(1);
      expect(widok([pytania[0][0].pomiar, pytania[0][0].wZapisie])).toEqual(widok([{ ...ostatni, ...zmiany }, ostatni]));
      expect(wiersze).toEqual(widok([inny, { ...ostatni, ...zmiany }]));
    });

  it('masa usunięta w drugim oknie też jest zmianą, a brak masy po obu stronach nie', async () => {
    const wizytaBezMasy = async (v, id) => {
      const { snapshotId, payload } = await v.getLatestSnapshot(id), bez = copy(payload);
      bez.user.weight = null;
      await v.updateSnapshotPayload(id, snapshotId, bez);
    };
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny]), drugie: wizytaBezMasy, formularz: zPomiarem, baza: dane => zPomiarem(copy(dane)) });
    expect(pytania).toHaveLength(1);
    expect(wiersze).toEqual(widok([inny, { ...ostatni, weight: null }]));
    const zapis = karta([inny]);
    zapis.user.weight = null;
    expect((await zapisz({ zapis, formularz: zPomiarem, baza: dane => zPomiarem(copy(dane)),
      drugie: wersja((_rows, payload) => { payload.lab = { TSH: [1, 2] }; }) })).pytania).toEqual([]);
  });

  // Wizyta bez wzrostu i bez masy nie ma pomiaru. Wiersz z samym wiekiem zatrzymałby następny zapis formularza, więc
  // zapis nie pyta i zostawia pomiar z formularza, jak przed tą regułą (granica opisana w ALGORITHMS.md).
  it('wzrost i masa usunięte w drugim oknie: bez pytania i bez pustego pomiaru, także w następnym zapisie', async () => {
    const { pytania, wiersze, v, patientId } = await zapisz({ zapis: karta([inny]), formularz: zPomiarem, baza: dane => zPomiarem(copy(dane)),
      drugie: async (sejf, id) => {
        const { snapshotId, payload } = await sejf.getLatestSnapshot(id), bez = copy(payload);
        Object.assign(bez.user, { height: null, weight: null });
        await sejf.updateSnapshotPayload(id, snapshotId, bez);
      } });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(widok([inny, ostatni]));
    const { snapshotId, payload } = await v.getLatestSnapshot(patientId);
    await v.updateSnapshotPayload(patientId, snapshotId, { ...copy(payload), user: { ...payload.user, weight: 49 } });
    const po = (await v.getLatestSnapshot(patientId)).payload;
    expect([po.user.weight, widok(po.advanced.data.measurements)]).toEqual([49, widok([inny, ostatni])]);
  });

  it('bez poprawki, choć wizytę zmieniono w drugim oknie: brak pytania', async () => {
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny]), formularz: zPomiarem, baza: dane => zPomiarem(copy(dane)),
      drugie: async (v, id) => {
        const { snapshotId, payload } = await v.getLatestSnapshot(id);
        await v.updateSnapshotPayload(id, snapshotId, { ...copy(payload), lab: { TSH: [1, 2] } });
      } });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(widok([inny, ostatni]));
  });
});

// Najnowszym zapisem bywa wcześniejsza wizyta, do której lekarz coś dopisał. Jej kopie pomiarów są wtedy starsze niż te
// w wizycie, z której otwarto formularz. Osoba fikcyjna: wizyty z 1.07 i 20.09.2026, nowa z 20.12.2026.
describe('P-BRAMA-WIEK-DZIEN • najnowszy zapis to wcześniejsza wizyta', () => {
  const chwila = () => new Promise(resolve => { setTimeout(resolve, 5); });
  const zPomiarem = (payload, row) => {
    const { user } = row.payload;
    payload.advanced.data.measurements.push({ uid: 'm-visit-' + row.visitId, ageMonths: user.age * 12 + user.ageMonths,
      ageYears: user.age + user.ageMonths / 12, height: user.height, weight: user.weight, dateISO: user.measuredAtISO });
    return payload;
  };
  async function nowaWizyta({ przed, po, bezChwili, pola }) {
    const d = await urzadzenie({ krypto: false }), { v } = d, row = wiersz({ uid: UID, dateISO: DZIEN, ...pola });
    d.win.VildaGrowthMode = mode('pro');
    const lipiec = karta([inny, row]);
    Object.assign(lipiec, { visit: wizyta('2026-07-01') });
    Object.assign(lipiec.user, { ageMonths: 1, height: 159, weight: 47, measuredAtISO: '2026-07-01' });
    const { patientId } = await v.savePatient(lipiec, { dedup: false });
    const [pierwsza] = await v.getPatientVisits(patientId);
    await chwila();
    const wrzesien = zPomiarem(copy(pierwsza.payload), pierwsza);
    wrzesien.visit = wizyta('2026-09-20');
    Object.assign(wrzesien.user, { ageMonths: 4, height: 160, weight: 48, measuredAtISO: '2026-09-20' });
    await v.savePatient(wrzesien, { patientId, baselinePayload: copy(wrzesien) });
    const edytujLipiec = async zmien => {
      const stara = (await v.getPatientVisits(patientId)).find(item => item.visitId === pierwsza.visitId), payload = copy(stara.payload);
      zmien(payload);
      await v.updateSnapshotPayload(patientId, stara.snapshotId, payload);
    };
    await chwila();
    await przed({ v, patientId, row, edytujLipiec });
    const zrodlo = (await v.getPatientVisits(patientId))[0], formularz = zPomiarem(copy(zrodlo.payload), zrodlo);
    expect(zrodlo.payload.visit.clinicalDateISO).toBe('2026-09-20');
    expect((await v.getLatestSnapshot(patientId)).payload.visit.clinicalDateISO).toBe('2026-07-01');
    await chwila();
    const openedAtISO = new Date().toISOString();
    await chwila();
    if (po) await po({ v, patientId, row, edytujLipiec });
    const pytania = [];
    v.setSaveConflictResolver(async pytanie => { pytania.push(pytanie.foreign); return 'scal'; });
    await v.savePatient({ ...copy(formularz), visit: { ...wizyta('2026-12-20'), patientId } }, { patientId, baselinePayload: formularz,
      zrodloWizyty: { snapshotId: zrodlo.snapshotId, rev: zrodlo.rev || 0, updatedAtISO: zrodlo.updatedAtISO,
        contentDigest: await v.visitContentDigest(zrodlo.payload), ...(bezChwili ? {} : { openedAtISO }) } });
    return { pytania, wiersze: widok((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements), oczekiwane: widok(formularz.advanced.data.measurements) };
  }
  const dzienWKarcie = async ({ v, patientId, row }) => popraw(row, { dateISO: '2026-06-20' })(v, patientId);
  const badanie = ({ edytujLipiec }) => edytujLipiec(payload => { payload.lab = { TSH: [1, 2] }; });

  it('jeden lekarz i jedno okno: poprawiony wcześniej dzień nie wraca i nie ma pytania', async () => {
    const { pytania, wiersze, oczekiwane } = await nowaWizyta({ przed: async praca => { await dzienWKarcie(praca); await badanie(praca); } });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(oczekiwane);
    expect(wiersze[1]).toEqual([157, 158, 46, '2026-06-20']);
  });

  // Identyfikator nadany przy odczycie zgodnej kopii znaczy tyle, co jego brak, po obu stronach porównania.
  it.each([
    ['nadany po obu stronach', { uid: 'm-para-fikcyjny' }, {}, []],
    ['nadany tylko w zapisie', {}, { uid: 'm-para-fikcyjny' }, []],
    ['własny identyfikator zapisu, w formularzu nadany', { uid: 'm-para-fikcyjny' }, { uid: 'm-gabinet-fikcyjny' }, ['zmieniony']],
  ])('wcześniejsza wizyta ze starszym dniem: identyfikator %s', async (_, wczytany, zapisany, rodzaje) => {
    const { pytania } = await nowaWizyta({ pola: { uid: undefined, ...wczytany }, przed: async ({ edytujLipiec }) => {
      await edytujLipiec(payload => { Object.assign(payload.advanced.data.measurements[1], { dateISO: '2026-06-20' }, zapisany); }); } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(rodzaje);
  });

  it('zmiana zapisana po otwarciu formularza nadal daje pytanie', async () => {
    const { pytania, wiersze } = await nowaWizyta({ przed: badanie, po: dzienWKarcie });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['zmieniony']);
    expect(wiersze[1]).toEqual([157, 158, 46, '2026-06-20']);
  });

  it('bez chwili otwarcia aplikacja woli zapytać, niż cofnąć zmianę po cichu', async () => {
    const { pytania } = await nowaWizyta({ przed: badanie, po: dzienWKarcie, bezChwili: true });
    expect(pytania).toHaveLength(1);
  });
});

describe('P-BRAMA-WIEK-DZIEN • bez fałszywych pytań', () => {
  const bezZmian = async (v, id) => wersja((_rows, payload) => { payload.lab = { TSH: [1, 2] }; })(v, id);
  it.each([
    ['nikt niczego nie zmienił', wiersz({ uid: UID, dateISO: DZIEN }), undefined],
    ['w drugim oknie zmieniono tylko inne dane', wiersz({ uid: UID, dateISO: DZIEN }), bezZmian],
    ['wiek różni się tylko zapisem albo zaokrągleniem', wiersz({ uid: UID }), wersja(rows => { rows[1].ageMonths = 157.4; })],
    ['zapisano sam wiek w latach', wiersz({ uid: UID }), wersja(rows => { delete rows[1].ageMonths; })],
    ['punkt leczenia ma inny dzień', wiersz({ ghSync: true, ghId: 'gh-fikcyjny', dateISO: DZIEN }), wersja(rows => { rows[1].dateISO = '2026-06-20'; })],
  ])('%s', async (_, row, drugie) => {
    const { pytania } = await zapisz({ zapis: karta([inny, row], [inny]), drugie });
    expect(pytania).toEqual([]);
  });

  it.each([['dzień', { dateISO: '2026-06-20' }], ['wiek', { ageMonths: 156, ageYears: 13 }], ['oba', { dateISO: '2026-06-10', ageMonths: 156, ageYears: 13 }]])(
    'własna zmiana w formularzu, także wiek policzony na nowo z daty urodzenia, zostaje bez pytania (%s)', async (_, zmiany) => {
      const row = wiersz({ uid: UID, dateISO: DZIEN });
      const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: bezZmian,
        formularz: dane => { for (const rows of [dane.advanced.data.measurements, dane.intake.history]) Object.assign(rows[1], zmiany); return dane; } });
      expect(pytania).toEqual([]);
      expect(wiersze).toEqual(widok([inny, { ...row, ...zmiany }]));
    });

  // Free trzyma jeden pomiar na miesiąc wieku. „Nowy pomiar” zastępuje wpis z tego miesiąca pomiarem poprzedniej wizyty,
  // także w danych porównania formularza. To nie jest zmiana dnia w drugim oknie.
  it('Free: wpis zastąpiony przez „Nowy pomiar” takim samym pomiarem z dniem', async () => {
    for (const row of [wiersz(), wiersz({ uid: 'm-archive-dawny', dateISO: DZIEN })]) {
      const zastap = dane => { dane.advanced.data.measurements[1] = wiersz({ uid: 'm-archive-nowy', dateISO: '2026-06-20' }); return dane; };
      const { pytania, wiersze } = await zapisz({ plan: 'free', zapis: karta([inny, row]), formularz: zastap, baza: dane => zastap(copy(dane)) });
      expect(pytania).toEqual([]);
      expect(wiersze).toEqual(widok([inny, wiersz({ dateISO: '2026-06-20' })]));
    }
  });

  it('ta sama poprawka w obu oknach nie daje pytania', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN }), zmiany = { dateISO: '2026-06-10', ageMonths: 156, ageYears: 13 };
    const { pytania } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, { dateISO: '2026-06-10', ageMonths: 156 }),
      formularz: dane => { for (const rows of [dane.advanced.data.measurements, dane.intake.history]) Object.assign(rows[1], zmiany); return dane; } });
    expect(pytania).toEqual([]);
  });

  it.each(['pro', 'free'])('%s: dzień dopisany do pomiaru bez dnia zostaje w zapisie i w kopii spożycia bez pytania', async plan => {
    for (const uid of [UID, undefined]) {
      const row = wiersz({ uid });
      const { pytania, wynik, wiersze, spozycie } = await zapisz({ plan, zapis: karta([inny, row]), drugie: popraw(row, { dateISO: '2026-06-20' }),
        formularz: dane => { dane.advanced.data.measurements[1].weight = 47; dane.intake.history[1].weight = 47; return dane; } });
      expect(pytania).toEqual([]);
      expect(wynik).toMatchObject({ scalonoZBazy: 0, przyjeteZBazy: [{ gdzie: 'advanced' }] });
      expect(wiersze).toEqual(widok([inny, { ...row, weight: 47, dateISO: '2026-06-20' }]));
      expect(spozycie[1]).toEqual([157, 158, 47, plan === 'pro' && uid ? '2026-06-20' : null]);
    }
  });

  it('pomiar dopisany i pomiar usunięty w drugim oknie nie udają poprawki', async () => {
    const row = wiersz(), nowy = wiersz({ uid: 'm-nowy', ageMonths: 150, ageYears: 12.5, height: 155, weight: 43 });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { rows.splice(1, 1, nowy); }) });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze).toEqual(widok([inny, nowy, row]));
  });

  it('pomiar usunięty i inny pomiar z tego samego miesiąca dopisany w drugim oknie nie udają poprawki', async () => {
    const row = wiersz({ uid: UID }), nowy = wiersz({ uid: 'm-nowy', height: 159 });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { rows.splice(1, 1, nowy); }) });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze).toHaveLength(3);
    expect(wiersze).toEqual(expect.arrayContaining(widok([row, nowy])));
  });

  it('Free: komentarz wpisany tutaj nie przechodzi na inny pomiar, który tam zajął ten miesiąc', async () => {
    const row = wiersz({ uid: UID }), nowy = wiersz({ uid: 'm-nowy', height: 150, weight: 40 });
    const { zapisane, wiersze } = await zapisz({ plan: 'free', zapis: karta([inny, row]), drugie: wersja(rows => { rows.splice(1, 1, nowy); }),
      formularz: dane => { Object.assign(dane.advanced.data.measurements[1], strzalka('stąd')); return dane; } });
    expect(wiersze).toEqual(widok([inny, nowy]));
    expect(zapisane.advanced.data.measurements[1].arrowComment || '').toBe('');
  });

  // Dawny pomiar dostaje identyfikator dopiero przy poprawce. Gdy wzrost lub masę zmieniono w obu oknach, okno nazywa
  // pomiar z bazy dopisanym i zostają oba, jak przed tą regułą. Poprawka z drugiego okna nie znika bez pytania.
  it.each([
    ['bez dnia, wzrost tam, masa tutaj', undefined, {}, { height: 159 }, { weight: 47 }],
    ['bez dnia, masa w obu oknach', undefined, {}, { weight: 46.5 }, { weight: 47 }],
    ['identyfikator nadany przy odczycie, wzrost tam, masa tutaj', 'm-para-fikcyjny', { dateISO: DZIEN }, { height: 159 }, { weight: 47 }],
    ['identyfikator nadany przy odczycie, bez dnia, wzrost w obu oknach', 'm-para-fikcyjny', {}, { height: 159 }, { height: 158.5 }],
  ])('dawny pomiar o wymiarach zmienionych w obu oknach: pytanie i oba pomiary (%s)', async (_, uid, pola, tam, tutaj) => {
    const row = wiersz({ uid, ...pola }), nowy = { ...row, uid: 'm-gabinet-fikcyjny', ...tam };
    const dane = { zapis: karta([inny, row]), drugie: wersja(rows => { rows.splice(1, 1, nowy); }),
      formularz: wczytane => { Object.assign(wczytane.advanced.data.measurements[1], tutaj); return wczytane; } };
    const { pytania, wiersze } = await zapisz(dane);
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual([['dodany', ...widok([nowy])]]);
    expect(wiersze).toHaveLength(3);
    expect(wiersze).toEqual(expect.arrayContaining(widok([inny, nowy, { ...row, ...tutaj }])));
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, { ...row, ...tutaj }]));
    // Ta sama poprawka w obu oknach to nadal jeden pomiar i nie ma o co pytać.
    const zgodne = await zapisz({ ...dane, formularz: wczytane => { Object.assign(wczytane.advanced.data.measurements[1], tam); return wczytane; } });
    expect([zgodne.pytania, zgodne.wiersze]).toEqual([[], widok([inny, nowy])]);
  });

  // Dwa dawne pomiary z jednego miesiąca mają jeden klucz, a we Free mają go zawsze. Gdy jeden z nich usunięto albo
  // poprawiono tutaj, pod kluczem zostaje drugi. Poprawka pierwszego nie może trafić do niego.
  it.each([
    ['pro', 'usunięty tutaj', false], ['free', 'usunięty tutaj', false], ['free', 'usunięty tutaj', true],
    ['pro', 'poprawiony tak samo', false], ['free', 'poprawiony tak samo', false], ['free', 'poprawiony tak samo', true],
  ])('%s: dwa pomiary z jednego miesiąca, drugi %s (z dniami i identyfikatorami: %s)', async (plan, tutaj, opisane) => {
    const row = wiersz(opisane ? { uid: UID, dateISO: DZIEN } : {});
    const drugi = wiersz({ height: 155, weight: 43, ...(opisane && { uid: 'm-drugi-fikcyjny', dateISO: '2026-06-02' }) });
    const poprawiony = { ...drugi, uid: 'm-drugi-fikcyjny', ageMonths: 150, ageYears: 12.5, ...(opisane && { dateISO: '2025-11-20' }) };
    const starszy = { ...row, uid: row.uid || 'm-pierwszy-fikcyjny', ageMonths: 156, ageYears: 13 };
    for (const tam of [[poprawiony], [poprawiony, starszy]]) {
      const { pytania, wiersze } = await zapisz({ plan, zapis: karta([inny, row, drugi], [inny]), drugie: wersja(rows => { rows.splice(1, 2, ...tam); }),
        formularz: dane => { const rows = dane.advanced.data.measurements, i = rows.findIndex(item => item.height === 155);
          if (tutaj === 'usunięty tutaj') rows.splice(i, 1);
          else Object.assign(rows[i], poprawiony, { uid: rows[i].uid });
          return dane; } });
      // Każdy zapisany pomiar jest z bazy albo z formularza, a żadna zmiana z bazy nie znika.
      const znane = widok([inny, row, poprawiony, starszy]).map(String);
      expect(wiersze.map(String).filter(item => !znane.includes(item))).toEqual([]);
      expect(wiersze.map(String)).toEqual(expect.arrayContaining(widok([inny, row, ...tam]).map(String)));
      expect(pytania.flat().every(item => item.rodzaj === 'dodany')).toBe(true);
      // We Free ta sama poprawka w obu oknach ma jeden klucz, więc nie ma o co pytać.
      const bezPytania = tutaj === 'poprawiony tak samo' && plan === 'free' && tam.length === 1;
      expect(pytania.flat().length > 0).toBe(!bezPytania);
    }
  });

  it('Free: poprawka z drugiego okna nie trafia do innego pomiaru wpisanego tutaj w tym samym miesiącu', async () => {
    const row = wiersz({ uid: UID }), nowy = wiersz({ uid: 'm-nowy-fikcyjny', height: 160, weight: 50 });
    const poprawiony = { ...row, ageMonths: 150, ageYears: 12.5 };
    const { pytania, wiersze } = await zapisz({ plan: 'free', zapis: karta([inny, row], [inny]), drugie: wersja(rows => { rows[1] = poprawiony; }),
      formularz: dane => { dane.advanced.data.measurements[1] = nowy; return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze.map(String).sort()).toEqual(widok([inny, poprawiony, nowy]).map(String).sort());
  });

  it('samo nadanie identyfikatora w drugim oknie nie jest zmianą: masa poprawiona tutaj zostaje bez pytania', async () => {
    const row = wiersz();
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { rows[1].uid = 'm-gabinet-fikcyjny'; }),
      formularz: dane => { dane.advanced.data.measurements[1].weight = 47; return dane; } });
    expect([pytania, wiersze]).toEqual([[], widok([inny, { ...row, weight: 47 }])]);
  });

  it('dzień dopisany i wzrost poprawiony tam, masa tutaj: jeden pomiar ze wszystkimi zmianami', async () => {
    const row = wiersz(), tam = { uid: 'm-gabinet-fikcyjny', dateISO: '2026-06-20', height: 159 };
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { Object.assign(rows[1], tam); }),
      formularz: dane => { dane.advanced.data.measurements[1].weight = 47; return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['zmieniony']);
    expect(wiersze).toEqual(widok([inny, { ...row, ...tam, weight: 47 }]));
  });

  // Osobna, następna poprawka (decyzja właściciela 2026-12-23) zmieni ten wynik.
  it('ten sam identyfikator, wzrost tam, masa tutaj: jak dotąd bez pytania i bez drugiego pomiaru', async () => {
    const row = wiersz({ uid: UID });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { rows[1].height = 159; }),
      formularz: dane => { dane.advanced.data.measurements[1].weight = 47; return dane; } });
    expect([pytania, wiersze]).toEqual([[], widok([inny, { ...row, weight: 47 }])]);
  });

  it('punkt leczenia z tego samego miesiąca nie zastępuje usuniętego pomiaru', async () => {
    const row = wiersz(), punkt = wiersz({ ghId: 'gh-fikcyjny', uid: 'm-punkt-fikcyjny', height: 159 });
    const { pytania } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { rows.splice(1, 1, punkt); }) });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
  });

  it('inny pomiar z tego samego miesiąca, obecny w obu kopiach, nie przeszkadza rozpoznać poprawionego', async () => {
    const row = wiersz(), drugi = wiersz({ uid: 'm-drugi', height: 158.6, weight: 46.8 });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row, drugi]),
      drugie: wersja(rows => { Object.assign(rows.find(item => !item.uid && item.ageMonths === 157), { uid: 'm-gabinet-fikcyjny', height: 157 }); }) });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['zmieniony']);
    expect(wiersze).toHaveLength(3);
    expect(wiersze).toEqual(expect.arrayContaining(widok([inny, drugi, { ...row, height: 157 }])));
  });

  it('dwa możliwe pomiary bez identyfikatora: aplikacja nie zgaduje, który poprawiono', async () => {
    const row = wiersz({ dateISO: DZIEN }), blizniak = wiersz({ ageMonths: 155, ageYears: 155 / 12, dateISO: '2026-04-20' });
    const { pytania } = await zapisz({ zapis: karta([blizniak, row]),
      drugie: wersja(rows => { rows.splice(0, 2, wiersz({ uid: 'm-a', dateISO: '2026-06-20' }), wiersz({ uid: 'm-b', dateISO: '2026-06-21' })); }) });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany', 'dodany']);
  });

  // Zapis z identyfikatorem powtórzonym w dwóch pomiarach zostaje bez zmian (decyzja właściciela 2026-12-22). Ich wieku ani
  // dnia nie da się przypisać do jednego z nich, więc o sam wiek i dzień aplikacja nie pyta i żadnego nie zastępuje.
  it('dwa pomiary o jednym identyfikatorze: bez pytania o dzień, oba zostają', async () => {
    const para = [wiersz({ uid: UID, dateISO: DZIEN }), wiersz({ uid: UID, ageMonths: 158, ageYears: 158 / 12, dateISO: '2026-07-20' })];
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, ...para], [inny]), drugie: bezZmian });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(widok([inny, ...para]));
  });

  it('dwa dawne pomiary z jednego miesiąca, bez dnia, w formularzu: poprawiony dochodzi, a żaden nie znika', async () => {
    const row = wiersz(), drugi = wiersz({ height: 158.4 });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: popraw(row, { weight: 46.5 }),
      formularz: dane => { dane.advanced.data.measurements.push(drugi); return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze).toHaveLength(4);
    expect(wiersze).toEqual(expect.arrayContaining(widok([row, drugi, { ...row, weight: 46.5 }])));
  });

  it('wiersze sprzed dorosłości w wizycie dorosłego są chronione tak samo', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN }), zapis = karta([inny, row], []);
    Object.assign(zapis.user, { age: 19, ageMonths: 4, dobISO: '2007-05-17', height: 178, weight: 70 });
    expect((await zapisz({ zapis, drugie: bezZmian })).pytania).toEqual([]);
    const { pytania, wiersze } = await zapisz({ zapis, drugie: wersja(rows => { rows[1].dateISO = '2026-06-20'; }) });
    expect(pytania).toHaveLength(1);
    expect(wiersze).toEqual(widok([inny, { ...row, dateISO: '2026-06-20' }]));
  });

  it('wiek wielu pomiarów naraz to jedno pytanie', async () => {
    const rows = Array.from({ length: 12 }, (_, i) => wiersz({ uid: 'm-' + i, ageMonths: 60 + 6 * i, ageYears: 5 + i / 2, height: 110 + 3 * i, weight: 18 + 2 * i }));
    const { pytania, wiersze } = await zapisz({ zapis: karta(rows),
      drugie: wersja(list => { for (const row of list) { row.ageMonths -= 1; row.ageYears = row.ageMonths / 12; } }) });
    expect(pytania).toHaveLength(1);
    expect(pytania[0]).toHaveLength(12);
    expect(wiersze.map(([months]) => months)).toEqual(rows.map(row => row.ageMonths - 1));
  });
});

// Wyniki z „Jednostek lab.” zapisują szkic wizyty, której formularza nie ma na ekranie (`bezOkna`). Nie ma tam gdzie
// zapytać, a ukryty formularz nie przejąłby przyjętych danych i jego następny zapis cofnąłby je po cichu.
describe('P-BRAMA-WIEK-DZIEN • zapis bez formularza na ekranie', () => {
  const row = wiersz({ uid: UID, dateISO: DZIEN }), bezDnia = wiersz({ uid: UID });
  const dopisany = wiersz({ uid: 'm-nowy', ageMonths: 150, ageYears: 12.5, height: 155, weight: 43 });
  it.each([
    ['zmieniony dzień', row, popraw(row, { dateISO: '2026-06-20' })],
    ['zmieniona masa', row, popraw(row, { weight: 46.5 })],
    ['dopisany pomiar', row, wersja(rows => { rows.push(dopisany); })],
    ['dzień dopisany do pomiaru bez dnia, w formularzu przyjmowany bez pytania', bezDnia, popraw(bezDnia, { dateISO: '2026-06-20' })],
  ])('%s: niczego nie zapisuje, nie otwiera okna i nazywa powód', async (_, pomiar, drugie) => {
    let przed;
    const { pytania, wynik, v, patientId, zapisane } = await zapisz({ zapis: karta([inny, pomiar]), bezOkna: true,
      drugie: async (sejf, id) => { await drugie(sejf, id); przed = await sejf.getLatestSnapshot(id); } });
    expect(pytania).toEqual([]);
    expect(wynik).toMatchObject({ code: 'MEASUREMENTS_CHANGED_ELSEWHERE', vildaSaveAborted: true });
    expect(zapisane).toEqual(przed.payload);
    expect(await v.getLatestSnapshot(patientId)).toMatchObject({ snapshotId: przed.snapshotId, rev: przed.rev });
    expect(await v.getPatientVisits(patientId)).toHaveLength(1);
  });

  it('bez zmiany pomiarów zapisuje jak dotąd, także gdy w drugim oknie zmieniono inne dane', async () => {
    for (const drugie of [undefined, wersja((_rows, payload) => { payload.lab = { TSH: [1, 2] }; })]) {
      const { pytania, wynik, wiersze } = await zapisz({ zapis: karta([inny, row]), bezOkna: true, drugie });
      expect(pytania).toEqual([]);
      expect(wynik.snapshotId).toEqual(expect.any(String));
      expect(wiersze).toEqual(widok([inny, row]));
    }
  });
});

describe('P-BRAMA-WIEK-DZIEN • treść okna', () => {
  const src = zrodlo('vilda_auth_ui.js');
  const linie = Function(['conflictDay', 'conflictMonths', 'conflictMeasurement', 'conflictDetails', 'conflictLines', 'Gh4', 'Gh1', 'Le', 'GhBa', 'GhL']
    .map(name => wytnijFunkcje(src, name)).join('\n') + '\nvar wiekLataMianownik=n=>n===1?"rok":n%10>1&&n%10<5&&(n%100<12||n%100>14)?"lata":"lat";return conflictLines')();
  const zmieniony = (pomiar, wZapisie, gdzie = 'advanced') => ({ gdzie, rodzaj: 'zmieniony', pomiar, wZapisie });
  const TRYB = ' (wzrastanie, tryb zaawansowany)';
  it.each([
    ['sam dzień', zmieniony(wiersz({ dateISO: '2026-06-20' }), wiersz({ dateISO: DZIEN })),
      `poprawiony gdzie indziej: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg, dzień pomiaru 20.06.2026${TRYB} — w formularzu: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg, dzień pomiaru 17.06.2026`],
    ['sam wiek', zmieniony(wiersz({ ageMonths: 156 }), wiersz()),
      `poprawiony gdzie indziej: wiek 13 lat, wzrost 158 cm, masa 46 kg${TRYB} — w formularzu: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg`],
    ['wiek zapisany tylko w latach', zmieniony(wiersz({ ageMonths: undefined, ageYears: 13 }), wiersz()),
      `poprawiony gdzie indziej: wiek 13 lat, wzrost 158 cm, masa 46 kg${TRYB} — w formularzu: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg`],
    ['usunięty dzień', zmieniony(wiersz(), wiersz({ dateISO: DZIEN })),
      `poprawiony gdzie indziej: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg, bez dnia pomiaru${TRYB} — w formularzu: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg, dzień pomiaru 17.06.2026`],
    ['masa, ten sam dzień', zmieniony(wiersz({ weight: 46.5, dateISO: DZIEN }), wiersz({ dateISO: DZIEN }), 'growthBasic'),
      'poprawiony gdzie indziej: wiek 13 lat 1 mies., wzrost 158 cm, masa 46.5 kg, dzień pomiaru 17.06.2026 (wzrastanie, tryb podstawowy) — w formularzu: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg, dzień pomiaru 17.06.2026'],
    ['dopisany pomiar', { gdzie: 'advanced', rodzaj: 'dodany', pomiar: wiersz({ dateISO: DZIEN }) },
      `dopisany gdzie indziej: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg, dzień pomiaru 17.06.2026${TRYB}`],
    ['pomiar bez dnia po obu stronach', { gdzie: 'advanced', rodzaj: 'dodany', pomiar: wiersz() },
      `dopisany gdzie indziej: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg${TRYB}`],
  ])('%s', (_, item, tekst) => expect(linie([item])).toEqual([tekst]));

  it('wstęp nazywa drugie okno, drugie urządzenie i synchronizację (decyzja właściciela 2026-12-23)', () => {
    let okno;
    const body = { appendChild: node => { okno = node; }, classList: { add() {}, remove() {} } };
    const e = (tag, pola, dzieci = []) => ({ tag, ...pola, dzieci, focus() {} });
    const wstep = foreign => {
      Function('i', 'e', 'Gr4', 'Gs_przyBlokadzie', 'conflictLines', wytnijFunkcje(src, 'Gh2') + '\nreturn Gh2')(
        { document: { body } }, e, String, () => () => {}, linie)({ foreign });
      return okno.dzieci[0].dzieci.find(node => node.class === 'vilda-auth-sheet-body').text;
    };
    const item = zmieniony(wiersz({ dateISO: '2026-06-20' }), wiersz({ dateISO: DZIEN }));
    expect(wstep([item])).toBe('Od chwili wczytania danych do formularza w rekordzie tego pacjenta pojawiła się zmiana zapisana gdzie indziej ' +
      '— w innym oknie, na innym urządzeniu albo przez synchronizację. Zapis w obecnej postaci by ją cofnął.');
    expect(wstep([item, item])).toContain('pojawiły się zmiany zapisane gdzie indziej — w innym oknie, na innym urządzeniu albo przez synchronizację.');
  });

  // Zapis może ruszyć z notatki, z okna zmiany pacjenta albo z innego okna nad formularzem: pytanie staje nad nim,
  // a Escape niczego nie zapisuje. Okno, które ruszyło zapis, wie, kiedy zapis czeka na lekarza (vilda:save-question).
  it.each([
    ['nic nie leży nad pytaniem', null, 'pytanie', 'div'],
    ['przeglądarka nie podaje, co jest na wierzchu', null, null, 'div'],
    ['edytor notatki', '.vilda-patient-note-editor-overlay', 'pytanie', 'dialog'],
    ['okno modalne', 'dialog[open]', 'pytanie', 'dialog'],
    ['okno niezapisanych zmian', '.vug-backdrop', 'pytanie', 'dialog'],
    ['inna warstwa nad pytaniem', null, {}, 'dialog'],
  ])('okno nad formularzem: %s', async (_, warstwaNad, wierzch, tag) => {
    const dodane = [], sluchacze = {}, zdarzenia = [], zajete = tag === 'dialog';
    const wyjmij = node => { const i = dodane.indexOf(node); if (i >= 0) dodane.splice(i, 1); };
    const body = { appendChild: node => { node.parentNode = body; dodane.push(node); }, classList: { add() {}, remove() {} }, removeChild: wyjmij };
    const e = (nazwa, pola, dzieci = []) => ({ tag: nazwa, ...pola, dzieci, focus() {}, appendChild(node) { wyjmij(node); this.dzieci.push(node); },
      contains(node) { return this === node || this.dzieci.some(child => child === node || child.contains?.(node)); },
      ...(nazwa === 'dialog' && { showModal: vi.fn(), addEventListener: (typ, f) => { sluchacze[typ] = f; } }) });
    const okno = { innerWidth: 1200, innerHeight: 800, CustomEvent: class { constructor(type, { detail }) { Object.assign(this, { type, detail }); } },
      document: { body, querySelector: css => warstwaNad && css.split(',').includes(warstwaNad) ? {} : null,
        elementFromPoint: (x, y) => { expect([x, y]).toEqual([600, 400]); return wierzch === 'pytanie' ? dodane[0].dzieci[0] : wierzch; },
        dispatchEvent: ({ type, detail }) => zdarzenia.push([type, detail.open, dodane.length]) }, klawisze: [],
      addEventListener: (typ, f, faza) => { expect([typ, faza]).toEqual(['keydown', true]); okno.klawisze.push(f); },
      removeEventListener: (typ, f) => { okno.klawisze = okno.klawisze.filter(item => item !== f); } };
    const odpowiedz = Function('i', 'e', 'Gr4', 'Gs_przyBlokadzie', 'conflictLines', wytnijFunkcje(src, 'Gh2') + '\nreturn Gh2')(
      okno, e, String, () => () => {}, linie)({ foreign: [zmieniony(wiersz({ dateISO: '2026-06-20' }), wiersz({ dateISO: DZIEN }))] });
    expect(dodane.map(node => node.tag)).toEqual([tag]);
    expect(zdarzenia).toEqual([['vilda:save-question', true, 1]]);
    expect(okno.klawisze).toHaveLength(zajete ? 1 : 0);
    const warstwa = zajete ? dodane[0].dzieci[0] : dodane[0], arkusz = warstwa.dzieci[0];
    expect(arkusz.role).toBe('alertdialog');
    if (zajete) {
      expect(dodane[0].showModal).toHaveBeenCalledOnce();
      const klawisz = target => ({ target, stopPropagation: vi.fn(), preventDefault: vi.fn() });
      const wPytaniu = klawisz(arkusz), obok = klawisz({});
      okno.klawisze.forEach(f => { f(wPytaniu); f(obok); });
      expect([wPytaniu.stopPropagation.mock.calls.length, obok.stopPropagation.mock.calls.length]).toEqual([1, 0]);
      const cancel = klawisz();
      sluchacze.cancel(cancel);
      expect(cancel.preventDefault).toHaveBeenCalledOnce();
    } else arkusz.dzieci.at(-1).dzieci.at(-1).onclick();
    expect(await odpowiedz).toBe('anuluj');
    expect([dodane, okno.klawisze]).toEqual([[], []]);
    expect(zdarzenia.slice(1)).toEqual([['vilda:save-question', false, 0]]);
  });

  it('więcej niż trzy pomiary przesunięte o tyle samo miesięcy to jeden wiersz', () => {
    const poprawki = zmiany => Array.from({ length: 12 }, (_, i) => {
      const row = wiersz({ ageMonths: 61 + 6 * i, height: 110 + 3 * i, weight: 18 + 2 * i, dateISO: DZIEN });
      return zmieniony({ ...row, ...zmiany(row) }, row);
    });
    const wiek = poprawki(row => ({ ageMonths: row.ageMonths - 1 })), masa = zmieniony(wiersz({ weight: 46.5 }), wiersz());
    expect(linie([...wiek, masa])).toEqual([
      `poprawiony gdzie indziej: wiek 13 lat 1 mies., wzrost 158 cm, masa 46.5 kg${TRYB} — w formularzu: wiek 13 lat 1 mies., wzrost 158 cm, masa 46 kg`,
      `w 12 pomiarach poprawiono gdzie indziej wiek. Przykład: wiek 5 lat, wzrost 110 cm, masa 18 kg, dzień pomiaru 17.06.2026${TRYB} — w formularzu: wiek 5 lat 1 mies., wzrost 110 cm, masa 18 kg, dzień pomiaru 17.06.2026`,
    ]);
    // Różne przesunięcia i zmienione dni lekarz musi zobaczyć wszystkie.
    expect(linie(poprawki(() => ({ dateISO: '2026-06-20' })))).toHaveLength(12);
    expect(linie(poprawki(row => ({ ageMonths: row.ageMonths - (row.height > 120 ? 1 : 5) })))).toHaveLength(12);
    expect(linie(wiek.slice(0, 3))).toHaveLength(3);
  });
});

describe('P-BRAMA-WIEK-DZIEN • warstwa sejfu', () => {
  const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
  const digest = value => createHash('sha256').update(value).digest('hex');
  const published = read('vilda_vault.js');
  const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
    source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));
  it('odtwarza poprzedni obraz bajt w bajt i odrzuca zmienione wejście', () => {
    const base = restoreMeasurementAgeDayVaultBaseline(published);
    expect(digest(published)).toBe(JSON.parse(read('runtime/clinical-workspace-v1/manifest.json')).publicVaultSHA256);
    expect(digest(base)).toBe('1477a8f3d50b6040fbd6299dc8cddcaef5750c5f260a4a1b9507667077783cc4');
    expect(base).not.toContain('P-BRAMA-WIEK-DZIEN');
    expect(base).toContain('P-ZGODNA-KOPIA');
    expect(native(published)).toBe(native(base));
    expect(native(base).length).toBeGreaterThan(1000);
    expect(applyMeasurementAgeDayVaultDelta(base)).toBe(published);
    expect(restoreMeasurementAgeDayVaultBaseline(base)).toBe(base);
    expect(published.split(read('tools/measurement-age-day-vault.fragment.txt'))).toHaveLength(2);
    expect(() => applyMeasurementAgeDayVaultDelta(published)).toThrow();
    expect(() => restoreMeasurementAgeDayVaultBaseline(published + '\n')).toThrow();
  });

  it('łańcuch warstw zdejmuje ją pierwszą i nakłada ostatnią', () => {
    const base = restoreSessionRestoreVaultBaseline(published);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(restoreSessionRestoreVaultBaseline(restoreMeasurementAgeDayVaultBaseline(published))).toBe(base);
    expect(applySessionRestoreVaultDelta(base)).toBe(published);
  });
});
