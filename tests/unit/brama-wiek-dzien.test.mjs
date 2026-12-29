import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyMeasurementAgeDayVaultDelta, restoreMeasurementAgeDayVaultBaseline } from '../../tools/measurement-age-day-vault-delta.mjs';
import { restoreCardReadPlanVaultBaseline } from '../../tools/odczyt-plan-vault-delta.mjs';
import { restoreMeasurementMergeVaultBaseline } from '../../tools/laczenie-pomiarow-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';
import { restoreBoneAgeReadVaultBaseline } from '../../tools/wiek-kostny-odczyt-vault-delta.mjs';
import { restoreGhVisitCorrectionVaultBaseline } from '../../tools/gh-korekta-wizyty-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { restoreMeasurementRemovedVaultBaseline } from '../../tools/measurement-removed-vault-delta.mjs';
import { otworzZrodlo, poprawWizyte } from '../support/popraw-wizyte.mjs';
import { sprzatnij, urzadzenie, wytnijFunkcje, zrodlo } from './sesja-zapisu-uprzaz.mjs';

// P-BRAMA-WIEK-DZIEN (docs/clinical/ALGORITHMS.md, decyzje właściciela 2026-12-22 i 2026-12-23): okno „Ktoś inny zmienił
// ten rekord po wczytaniu danych” pyta także wtedy, gdy w drugim oknie zmieniono tylko wiek albo dzień pomiaru, albo
// wzrost lub masę pomiaru z ostatniej wizyty, i pokazuje dzień.
// Prawdziwy sejf, poprawki tą samą funkcją co „Edytuj” w Karcie pacjenta (updateMeasurementRow). Dane fikcyjne.
afterEach(sprzatnij);
const mode = name => ({ pro: () => name === 'pro', free: () => name === 'free', pending: () => false });
const copy = value => structuredClone(value);
const tidy = value => JSON.parse(JSON.stringify(value));
const chwila = () => new Promise(resolve => { setTimeout(resolve, 5); });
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
async function zapisz({ plan = 'pro', zapis, drugie, formularz = copy, decyzja = 'scal', baza = copy, bezOkna, zrodlo }) {
  const d = await urzadzenie({ krypto: false }), { v } = d;
  d.win.VildaGrowthMode = mode(plan);
  const { patientId } = await v.savePatient(copy(zapis), { dedup: false });
  const wczytane = (await v.getLatestSnapshot(patientId)).payload, zrodloZ = zrodlo ? await otworzZrodlo(v, patientId) : null;
  if (drugie) await drugie(v, patientId);
  // Dwa zapisy z tej samej milisekundy nie mają kolejności.
  await chwila();
  const pytania = [];
  v.setSaveConflictResolver(async pytanie => { pytania.push(pytanie.foreign); return decyzja; });
  const payload = formularz(copy(wczytane));
  payload.visit = wizyta('2026-12-20');
  const wynik = await v.savePatient(payload, { patientId, baselinePayload: baza(wczytane), ...zrodloZ?.(payload),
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
  const zPomiarem = (payload, row) => {
    const { user } = row.payload;
    payload.advanced.data.measurements.push({ uid: 'm-visit-' + row.visitId, ageMonths: user.age * 12 + user.ageMonths,
      ageYears: user.age + user.ageMonths / 12, height: user.height, weight: user.weight, dateISO: user.measuredAtISO });
    return payload;
  };
  async function nowaWizyta({ przed, po, bezChwili, pola, tutaj = () => {} }) {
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
    const zapis = { ...copy(formularz), visit: { ...wizyta('2026-12-20'), patientId } };
    tutaj(zapis.advanced.data.measurements);
    await v.savePatient(zapis, { patientId, baselinePayload: formularz,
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

  // Wymiary wcześniejszej wizyty są porównywane jak dotąd, a jej dzień nie. Gdy to inny pomiar, nie wolno złożyć jego
  // wymiarów z brakiem dnia z formularza: wiersz przechodzi w całości albo wcale.
  it('dawny pomiar dostał przed otwarciem formularza własny identyfikator i inny wiek, a tutaj jeszcze inny: okno pyta, zostają oba', async () => {
    const wiek = months => ({ ageMonths: months, ageYears: months / 12 });
    const { pytania, wiersze } = await nowaWizyta({ pola: { uid: 'm-para-fikcyjny' }, tutaj: rows => Object.assign(rows[1], wiek(163)),
      przed: ({ edytujLipiec }) => edytujLipiec(payload => Object.assign(payload.advanced.data.measurements[1], { uid: 'm-tam-fikcyjny', ...wiek(145) })) });
    expect(pytania.flat().map(({ rodzaj, pomiar }) => [rodzaj, pomiar.ageMonths])).toEqual([['dodany', 145]]);
    for (const months of [145, 163]) expect(wiersze.filter(([ageMonths]) => ageMonths === months)).toHaveLength(1);
  });

  it('inny pomiar z tego miesiąca we wcześniejszej wizycie przechodzi z własnym dniem', async () => {
    const nowy = { height: 164, weight: 55, dateISO: '2026-06-20' };
    const { pytania, wiersze } = await nowaWizyta({ pola: { uid: undefined, dateISO: undefined }, przed: async ({ edytujLipiec }) => {
      await edytujLipiec(payload => { Object.assign(payload.advanced.data.measurements[1], nowy); }); } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['zmieniony']);
    expect(wiersze[1]).toEqual([157, 164, 55, '2026-06-20']);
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
    const { pytania, wiersze } = await zapisz({ zrodlo: true, zapis: karta([inny, row]), drugie: poprawWizyte(rows => { rows.splice(1, 1, nowy); }) });
    // O usunięciu mówi P-BRAMA-USUNIETY: to osobna pozycja, a nie poprawka.
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany', 'usuniety']);
    expect(wiersze).toEqual(widok([inny, nowy]));
  });

  it('pomiar usunięty i inny pomiar z tego samego miesiąca dopisany w drugim oknie nie udają poprawki', async () => {
    const row = wiersz({ uid: UID }), nowy = wiersz({ uid: 'm-nowy', height: 159 });
    const { pytania, wiersze } = await zapisz({ zrodlo: true, zapis: karta([inny, row]), drugie: poprawWizyte(rows => { rows.splice(1, 1, nowy); }) });
    // O usunięciu mówi P-BRAMA-USUNIETY.
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual([['dodany', ...widok([nowy])], ['usuniety', ...widok([row])]]);
    expect(wiersze).toEqual(widok([inny, nowy]));
  });

  it('Free: komentarz wpisany tutaj nie przechodzi na inny pomiar, który tam zajął ten miesiąc', async () => {
    const row = wiersz({ uid: UID }), nowy = wiersz({ uid: 'm-nowy', height: 150, weight: 40 });
    const { zapisane, wiersze } = await zapisz({ plan: 'free', zapis: karta([inny, row]), drugie: wersja(rows => { rows.splice(1, 1, nowy); }),
      formularz: dane => { Object.assign(dane.advanced.data.measurements[1], strzalka('stąd')); return dane; } });
    expect(wiersze).toEqual(widok([inny, nowy]));
    expect(zapisane.advanced.data.measurements[1].arrowComment || '').toBe('');
  });

  // Dawny pomiar dostaje identyfikator dopiero przy poprawce. Gdy wzrost lub masę zmieniono w obu oknach, okno pyta o jeden
  // pomiar, a przyjęcie bierze z bazy tylko wartość zmienioną tam (P-BRAMA-DWA-OKNA, decyzja właściciela 2026-12-24).
  it.each([
    ['bez dnia, wzrost tam, masa tutaj', undefined, {}, { height: 159 }, { weight: 47 }],
    ['bez dnia, masa w obu oknach', undefined, {}, { weight: 46.5 }, { weight: 47 }],
    ['identyfikator nadany przy odczycie, wzrost tam, masa tutaj', 'm-para-fikcyjny', { dateISO: DZIEN }, { height: 159 }, { weight: 47 }],
    ['identyfikator nadany przy odczycie, bez dnia, wzrost w obu oknach', 'm-para-fikcyjny', {}, { height: 159 }, { height: 158.5 }],
  ])('dawny pomiar o wymiarach zmienionych w obu oknach: pytanie i jeden pomiar (%s)', async (_, uid, pola, tam, tutaj) => {
    const row = wiersz({ uid, ...pola }), nowy = { ...row, uid: 'm-gabinet-fikcyjny', ...tam };
    const dane = { zapis: karta([inny, row]), drugie: wersja(rows => { rows.splice(1, 1, nowy); }),
      formularz: wczytane => { Object.assign(wczytane.advanced.data.measurements[1], tutaj); return wczytane; } };
    const { pytania, wiersze } = await zapisz(dane);
    const razem = { ...row, ...tutaj, ...tam };
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.wBazie, item.wZapisie, item.pomiar])])).toEqual([
      ['zmieniony', ...widok([nowy, { ...row, ...tutaj }, razem])]]);
    expect(wiersze).toEqual(widok([inny, razem]));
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
      const { pytania, wiersze } = await zapisz({ plan, zrodlo: plan === 'pro', zapis: karta([inny, row, drugi], [inny]), drugie: poprawWizyte(rows => { rows.splice(1, 2, ...tam); }),
        formularz: dane => { const rows = dane.advanced.data.measurements, i = rows.findIndex(item => item.height === 155);
          if (tutaj === 'usunięty tutaj') rows.splice(i, 1);
          else Object.assign(rows[i], poprawiony, { uid: rows[i].uid });
          return dane; } });
      // Każdy zapisany pomiar jest z bazy albo z formularza, a żadna zmiana z bazy nie znika.
      const znane = widok([inny, row, poprawiony, starszy]).map(String);
      expect(wiersze.map(String).filter(item => !znane.includes(item))).toEqual([]);
      expect(wiersze.map(String)).toEqual(expect.arrayContaining(widok([inny, ...tam]).map(String)));
      if (plan === 'free') {
        // Free: ta sama poprawka w obu oknach ma jeden klucz, więc nie ma o co pytać. O usunięcie Free nie pyta.
        expect(wiersze.map(String)).toContain(String(widok([row])[0]));
        expect(pytania.flat().every(item => item.rodzaj === 'dodany')).toBe(true);
        expect(pytania.flat().length > 0).toBe(!(tutaj === 'poprawiony tak samo' && tam.length === 1));
        continue;
      }
      // Pierwszy pomiar, którego tam już nie ma, usunięto (P-BRAMA-USUNIETY). Poprawiony tam zostaje obok poprawki.
      const usuniete = tam.length === 1 ? widok([row]) : [], [dodane, inne] = [true, false].map(tak => pytania.flat().filter(item => (item.rodzaj === 'dodany') === tak));
      expect(inne.map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual(usuniete.map(item => ['usuniety', item]));
      expect(wiersze.map(String).includes(String(widok([row])[0]))).toBe(!usuniete.length);
      // Ta sama poprawka w obu oknach: nie ma o co pytać i pomiar zostaje raz (P-BRAMA-DWA-OKNA).
      const bezPytania = tutaj === 'poprawiony tak samo' && tam.length === 1;
      expect(dodane.length > 0).toBe(!bezPytania);
      if (bezPytania) expect(wiersze.map(String).filter(item => item === String(widok([poprawiony])[0]))).toHaveLength(1);
    }
  });

  // Tabela Free nie nadaje identyfikatora ręcznie dodanemu wierszowi, a pomiar wczytany zachowuje w niej swój.
  it.each([
    ['wczytany z identyfikatorem', { uid: UID }], ['wczytany z identyfikatorem nadanym przy odczycie', { uid: 'm-para-fikcyjny' }], ['wczytany bez identyfikatora', {}],
  ])('Free: poprawka z drugiego okna nie trafia do innego pomiaru wpisanego tutaj w tym samym miesiącu (%s)', async (_, pola) => {
    const row = wiersz(pola), nowy = wiersz({ height: 160, weight: 50 });
    for (const tam of [{ ageMonths: 150, ageYears: 12.5 }, { ageMonths: 150, ageYears: 12.5, dateISO: '2025-11-20' }]) {
      const poprawiony = { ...row, uid: UID, ...tam };
      const { pytania, wiersze } = await zapisz({ plan: 'free', zapis: karta([inny, row], [inny]), drugie: wersja(rows => { rows[1] = poprawiony; }),
        formularz: dane => { dane.advanced.data.measurements[1] = nowy; return dane; } });
      expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
      expect(wiersze.map(String).sort()).toEqual(widok([inny, poprawiony, nowy]).map(String).sort());
    }
    // Miesiąc bez zmian: jak dotąd zostaje pomiar z formularza, bez cudzej masy i bez cudzego dnia.
    for (const tam of [{ dateISO: '2026-06-20' }, { dateISO: '2026-06-20', weight: 46.5 }]) {
      const { pytania, wiersze, zapisane } = await zapisz({ plan: 'free', zapis: karta([inny, row], [inny]), drugie: wersja(rows => { Object.assign(rows[1], { uid: UID }, tam); }),
        formularz: dane => { dane.advanced.data.measurements[1] = nowy; return dane; } });
      expect([pytania, wiersze]).toEqual([[], widok([inny, nowy])]);
      expect(zapisane.advanced.data.measurements[1].uid).toBeUndefined();
    }
  });

  // Dorosły ma w każdym pomiarze ten sam wzrost, więc sam równy wzrost nie dowodzi, że to ten sam pomiar.
  const dorosly = [[500, 165, 62], [501, 165, 60], [502, 165, 58]];
  const dziecko = [[150, 155, 43], [163, 162, 49], [170, 168, 57]];
  const pomiary = lista => lista.map(([ageMonths, height, weight]) => wiersz({ ageMonths, ageYears: ageMonths / 12, height, weight }));
  // tam = który wiersz poprawiono w drugim oknie, tutaj = nowe miesiące wierszy (null: usunięty)
  it.each(['pro', 'free'].flatMap(plan => [['dziecko', dziecko], ['dorosły', dorosly]].flatMap(([kto, lista]) => [
    [plan, kto, lista, 'usunięty, a następny przejął jego miesiąc', 0, ([a, b, c]) => [null, a, c, b]],
    [plan, kto, lista, 'i następny przesunięte tutaj o jedno miejsce', 1, ([a, b, c]) => [b, c, c + 5, a]],
    [plan, kto, lista, 'zamieniony tutaj miesiącem z następnym', 0, ([a, b, c]) => [b, a, c, null]],
  ])))('%s, %s: poprawka z drugiego okna nie trafia do pomiaru, który tutaj przejął jego miesiąc (%s)', async (plan, _kto, lista, _opis, tam, uklad) => {
    for (const uid of [undefined, 'm-gabinet-fikcyjny']) {
      const rows = pomiary(lista), miesiace = uklad(lista.map(([wiek]) => wiek)), wiek = lista[0][0] - 10;
      const poprawiony = { ...rows[tam], ageMonths: wiek, ageYears: wiek / 12, ...(uid && { uid }) };
      const tutaj = rows.flatMap((row, i) => miesiace[i] === null ? [] : [{ ...row, ageMonths: miesiace[i], ageYears: miesiace[i] / 12 }]);
      const { pytania, wiersze } = await zapisz({ plan, zapis: karta(rows, [inny]), drugie: wersja(list => { list[tam] = poprawiony; }),
        formularz: dane => { dane.advanced.data.measurements = tidy(tutaj); return dane; } });
      expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
      expect(wiersze.map(String).sort()).toEqual(widok([poprawiony, ...tutaj]).map(String).sort());
    }
  });

  it.each(['pro', 'free'])('%s: dorosły, jeden poprawiony pomiar jest rozpoznany mimo równego wzrostu wszystkich', async plan => {
    const rows = pomiary(dorosly), tam = { ageMonths: 490, ageYears: 490 / 12, uid: 'm-gabinet-fikcyjny' };
    for (const tutaj of [{}, { weight: 62.5 }]) {
      const { pytania, wiersze } = await zapisz({ plan, zapis: karta(rows, [inny]), drugie: wersja(list => { Object.assign(list[0], tam); }),
        formularz: dane => { Object.assign(dane.advanced.data.measurements[0], tutaj); return dane; } });
      expect(pytania.flat().map(item => item.rodzaj)).toEqual(['zmieniony']);
      expect(wiersze).toEqual(widok([{ ...rows[0], ...tam, ...tutaj }, rows[1], rows[2]]));
    }
  });

  it.each([['pro', undefined], ['free', undefined], ['free', UID]])(
    '%s: pomiar usunięty tutaj i poprawiony tam nie znika bez pytania, gdy tutaj dopisano inny z tego miesiąca (%s)', async (plan, uid) => {
      const row = wiersz({ uid }), poprawiony = { ...row, uid: UID, ageMonths: 150, ageYears: 12.5 };
      const nowe = [wiersz({ height: 160, weight: 50 }), wiersz({ height: 161, weight: 51 })];
      for (const dopisane of [[], nowe.slice(0, 1), nowe]) {
        const { pytania, wiersze } = await zapisz({ plan, zapis: karta([inny, row], [inny]), drugie: wersja(rows => { rows[1] = poprawiony; }),
          formularz: dane => { dane.advanced.data.measurements.splice(1, 1, ...tidy(dopisane)); return dane; } });
        expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
        expect(wiersze.map(String).sort()).toEqual(widok([inny, poprawiony, ...dopisane]).map(String).sort());
      }
    });

  it('dwa dawne pomiary o tych samych wymiarach poprawione w drugim oknie: aplikacja nie zgaduje, który jest który', async () => {
    const rows = [wiersz({ ageMonths: 150, ageYears: 12.5 }), wiersz()];
    const tam = [{ uid: 'm-a', ageMonths: 145, ageYears: 145 / 12 }, { uid: 'm-b', ageMonths: 152, ageYears: 152 / 12 }];
    const { pytania, wiersze } = await zapisz({ zapis: karta(rows, [inny]), drugie: wersja(list => { list.forEach((row, i) => Object.assign(row, tam[i])); }),
      formularz: dane => { dane.advanced.data.measurements[0].weight = 47; return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany', 'dodany']);
    expect(wiersze).toHaveLength(4);
  });

  // W drugim oknie dawny pomiar bez identyfikatora zastąpiono innym z tego samego miesiąca. Nie da się tego odróżnić od
  // „Edytuj”, które zmienia naraz wzrost i masę, więc nic z niego nie przechodzi na pomiar poprawiony tutaj.
  it.each([['wiek', { ageMonths: 158, ageYears: 158 / 12 }], ['dzień', { dateISO: '2026-06-11' }], ['masa', { weight: 47 }]])(
    'pomiar zastąpiony tam, poprawiony tutaj: zostają oba (%s)', async (_, tutaj) => {
      for (const uid of [undefined, 'm-para-fikcyjny']) {
        const row = wiersz({ uid }), nowy = wiersz({ uid: 'm-nowy-fikcyjny', height: 164, weight: 55 });
        const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row], [inny]), drugie: wersja(rows => { rows[1] = nowy; }),
          formularz: dane => { Object.assign(dane.advanced.data.measurements[1], tutaj); return dane; } });
        expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
        expect(wiersze.map(String).sort()).toEqual(widok([inny, nowy, { ...row, ...tutaj }]).map(String).sort());
      }
    });

  // Dorosły, trzy układy, w których miesiąc usuniętego pomiaru przejmuje drugi: z własnym identyfikatorem, z masą
  // zmienioną tutaj (równy jest już tylko wzrost) i nowy pomiar bez identyfikatora w miejscu wczytanego z „m-para-…”.
  it.each([
    ['drugi ma własny identyfikator', {}, { uid: 'm-drugi-fikcyjny' }, rows => [{ ...rows[1], ageMonths: 500, ageYears: 500 / 12 }]],
    ['drugi ma tutaj zmienioną masę', {}, {}, rows => [{ ...rows[1], ageMonths: 500, ageYears: 500 / 12, weight: 61 }]],
    ['wpisany tutaj zamiast niego', { uid: 'm-para-fikcyjny' }, {}, rows => [wiersz({ ageMonths: 500, ageYears: 500 / 12, height: 165, weight: 70 }), rows[1]]],
  ])('Free, dorosły: poprawka z drugiego okna nie trafia do pomiaru, który przejął jego miesiąc (%s)', async (_, pierwszy, drugi, tutaj) => {
    const rows = pomiary(dorosly).map((row, i) => ({ ...row, ...[pierwszy, drugi][i] }));
    const poprawiony = { ...rows[0], uid: rows[0].uid || 'm-gabinet-fikcyjny', ageMonths: 490, ageYears: 490 / 12 };
    const formularz = tidy([...tutaj(rows), rows[2]]);
    const { pytania, wiersze } = await zapisz({ plan: 'free', zapis: karta(rows, [inny]), drugie: wersja(list => { list[0] = poprawiony; }),
      formularz: dane => { dane.advanced.data.measurements = copy(formularz); return dane; } });
    expect(pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(wiersze.map(String).sort()).toEqual(widok([poprawiony, ...formularz]).map(String).sort());
  });

  // Pomiar bez dnia zastąpiono tam innym, z dniem. Tutaj go nie ruszono, więc nie ma czego stracić: zostaje ten z bazy.
  // Komentarz wpisany tutaj jest już własną pracą, więc wtedy zostają oba.
  it('pomiar bez dnia zastąpiony tam pomiarem z dniem: nietknięty ustępuje, a z komentarzem wpisanym tutaj zostaje', async () => {
    const row = wiersz(), nowy = wiersz({ uid: 'm-nowy-fikcyjny', height: 164, weight: 55, dateISO: '2026-06-20' });
    const dane = { zapis: karta([inny, row], [inny]), drugie: wersja(rows => { rows[1] = nowy; }) };
    const nietkniety = await zapisz(dane);
    expect(nietkniety.pytania.flat().map(item => item.rodzaj)).toEqual(['zmieniony']);
    expect(nietkniety.wiersze).toEqual(widok([inny, nowy]));
    const zKomentarzem = await zapisz({ ...dane, formularz: wczytane => { Object.assign(wczytane.advanced.data.measurements[1], strzalka('stąd')); return wczytane; } });
    expect(zKomentarzem.pytania.flat().map(item => item.rodzaj)).toEqual(['dodany']);
    expect(zKomentarzem.wiersze.map(String).sort()).toEqual(widok([inny, row, nowy]).map(String).sort());
    expect(zKomentarzem.zapisane.advanced.data.measurements.map(item => item.arrowComment || '').sort()).toEqual(['', '', 'stąd']);
  });

  // Wiek kostny należy do swojego pomiaru. Inny pomiar z tego miesiąca przychodzi z rekordu z własnym albo bez żadnego,
  // a wpisany tutaj zatrzymuje pomiar, przy którym stoi. `nowa`: w drugim oknie nowa wizyta, więc jest nowsza.
  it.each([undefined, 'm-para-fikcyjny'].flatMap(uid => [false, true].flatMap(nowa => [undefined, 10].map(tam => [uid, nowa, tam]))))(
    'wiek kostny nie przechodzi na inny pomiar, który tam zajął ten miesiąc (%s, nowa wizyta tam: %s, wiek kostny tam: %s)', async (uid, nowa, tam) => {
      const innyPomiar = wiersz({ uid: 'm-nowy-fikcyjny', height: 164, weight: 55, boneAgeYears: tam });
      const drugie = wersja((rows, payload) => { rows[1] = innyPomiar; if (nowa) payload.visit = wizyta('2026-10-20'); });
      const zKoscia = dane => dane.zapisane.advanced.data.measurements.map(({ height, boneAgeYears }) => [height, boneAgeYears ?? null]);
      const nietkniety = await zapisz({ zapis: karta([inny, wiersz({ uid, boneAgeYears: 11.5 })], [inny]), drugie });
      expect(nietkniety.pytania.flat().map(({ rodzaj, pomiar }) => [rodzaj, pomiar.height, pomiar.boneAgeYears ?? null])).toEqual([['zmieniony', 164, tam ?? null]]);
      expect(zKoscia(nietkniety)).toEqual([[141, null], [164, tam ?? null]]);
      if (!uid) return;
      const wpisany = await zapisz({ zapis: karta([inny, wiersz({ uid })], [inny]), drugie,
        formularz: dane => { dane.advanced.data.measurements[1].boneAgeYears = 11.5; return dane; } });
      expect(wpisany.pytania.flat().map(({ rodzaj, pomiar }) => [rodzaj, pomiar.height, pomiar.boneAgeYears ?? null])).toEqual([['dodany', 164, tam ?? null]]);
      expect(zKoscia(wpisany).sort()).toEqual([[141, null], [158, 11.5], [164, tam ?? null]]);
    });

  it('Free, dorosły: gdy tam zniknęły dwa dawne pomiary, inny z tego miesiąca nie zmienia masy wpisanej tutaj', async () => {
    const rows = pomiary(dorosly).slice(0, 2).map((row, i) => ({ ...row, uid: 'm-para-fikcyjny-' + i }));
    const nowy = { ...rows[0], uid: 'm-nowy-fikcyjny', weight: 80, dateISO: '2026-06-20' };
    const { pytania, zapisane } = await zapisz({ plan: 'free', zapis: karta(rows, [inny]), drugie: wersja(list => { list.splice(0, 2, nowy); }),
      formularz: dane => { dane.advanced.data.measurements[0].weight = 62.5; return dane; } });
    expect([pytania, widok(zapisane.advanced.data.measurements)]).toEqual([[], widok([{ ...rows[0], weight: 62.5 }, rows[1]])]);
  });

  // Zasada, a nie lista przypadków: gdy klucz poprawionego pomiaru się zmienił, brama nie zgłasza go już jako dopisany.
  // Każda wartość zmieniona w drugim oknie musi więc przetrwać „Przyjmij dane z bazy”, także gdy tutaj zmieniono to samo.
  // W PRO sam wiek kostny i sam komentarz nie zmieniają klucza (P-WIEK-KOSTNY-ZAPIS), więc działają jak dotąd.
  const pola = {
    wiek: [{ ageMonths: 150, ageYears: 12.5 }, { ageMonths: 163, ageYears: 163 / 12 }],
    dzień: [{ dateISO: '2026-06-20' }, { dateISO: '2026-06-24' }],
    wzrost: [{ height: 159 }, { height: 157.5 }],
    masa: [{ weight: 47 }, { weight: 45 }],
    'wiek kostny': [{ boneAgeYears: 12 }, { boneAgeYears: 11 }],
    komentarz: [strzalka('tam'), strzalka('tutaj')],
  };
  const ma = zmiany => row => Object.entries(zmiany).every(([pole, wartosc]) => row[pole] === wartosc);
  it.each([['pro', undefined], ['pro', 'm-para-fikcyjny'], ['free', undefined], ['free', UID]]
    .flatMap(([plan, uid]) => Object.keys(pola).slice(0, plan === 'pro' ? 4 : 6).map(tam => [plan, uid, tam])))(
    '%s (%s): zmiana z drugiego okna nie ginie po przyjęciu danych z bazy (tam: %s)', async (plan, uid, tam) => {
      const wTamtym = { ...(plan === 'pro' ? { uid: 'm-tam-fikcyjny' } : pola.wiek[0]), ...pola[tam][0] };
      for (const [tutaj, [, wTym]] of [['nic', [null, {}]], ...Object.entries(pola)]) {
        const { pytania, zapisane } = await zapisz({ plan, zapis: karta([inny, wiersz({ uid, dateISO: DZIEN, boneAgeYears: 10 })], [inny]),
          drugie: wersja(rows => { Object.assign(rows[1], wTamtym); }),
          formularz: dane => { Object.assign(dane.advanced.data.measurements[1], wTym); return dane; } });
        const rows = zapisane.advanced.data.measurements;
        expect([tutaj, rows.some(ma(tidy({ ...wTamtym, uid: undefined })))]).toEqual([tutaj, true]);
        if (!pytania.length) expect([tutaj, rows.length, rows.some(ma(wTym))]).toEqual([tutaj, 2, true]);
      }
    });

  it.each([['pro', undefined], ['pro', 'm-para-fikcyjny'], ['free', undefined]])(
    '%s (%s): wiek kostny usunięty tam nie jest wartością do zachowania, więc zostaje jeden pomiar', async (plan, uid) => {
      const { zapisane } = await zapisz({ plan, zapis: karta([inny, wiersz({ uid, dateISO: DZIEN, boneAgeYears: 10 })], [inny]),
        drugie: wersja(rows => { Object.assign(rows[1], { uid: 'm-tam-fikcyjny', ...pola.wiek[0] }); delete rows[1].boneAgeYears; }),
        formularz: dane => { dane.advanced.data.measurements[1].boneAgeYears = 11; return dane; } });
      expect(zapisane.advanced.data.measurements).toHaveLength(2);
      expect(zapisane.advanced.data.measurements[1]).toMatchObject({ ...pola.wiek[0], boneAgeYears: 11 });
    });

  it.each([['przeniesiony tam razem z drugim', 0], ['przeniesiony tam do miesiąca nowego pomiaru', 1]])(
    'Free: pomiar %s nie ginie, gdy rekord ma w tym miesiącu dwa', async (_, uklad) => {
      for (const uid of [undefined, 'm-para-fikcyjny', UID]) {
        const rows = [wiersz({ ageMonths: 144, ageYears: 12, height: 153, weight: 40, boneAgeYears: 11 }), wiersz({ uid, height: 155, weight: 43, boneAgeYears: 12 })];
        const lipiec = { ageMonths: 145, ageYears: 145 / 12 };
        const tam = uklad ? [rows[0], { ...rows[1], ...lipiec, boneAgeYears: 11.5 }, wiersz({ ...lipiec, height: 161, weight: 52 })]
          : [{ ...rows[0], ...lipiec, dateISO: '2025-07-20' }, { ...rows[1], ...lipiec, dateISO: '2025-07-28' }];
        const { pytania, zapisane } = await zapisz({ plan: 'free', zapis: karta(rows, [inny]), drugie: wersja(list => { list.splice(0, 2, ...copy(tam)); }) });
        expect(pytania.flat().map(({ rodzaj, pomiar }) => [rodzaj, pomiar.height])).toEqual(tam.filter(row => row.ageMonths === 145).map(row => ['dodany', row.height]));
        for (const row of tidy(tam)) expect(zapisane.advanced.data.measurements.some(ma(row))).toBe(true);
        expect(zapisane.advanced.data.measurements).toHaveLength(4);
      }
    });

  // Para „Wzrastanie” i „Spożycie” trzyma się na wspólnym identyfikatorze. Gdy po połączeniu pomiar ma identyfikator
  // z bazy, jego kopia dostaje ten sam. Bez tego następna poprawka nie dochodziłaby do „Spożycia”.
  it.each([
    ['nadany tutaj przy poprawce', undefined, 'm-tutaj-fikcyjny'], ['nadany przy odczycie kopii', 'm-para-fikcyjny', 'm-para-fikcyjny'],
  ])('pomiar i jego kopia w „Spożyciu” mają po połączeniu jeden identyfikator (%s)', async (_, wczytany, tutaj) => {
    const row = wiersz({ uid: wczytany }), tam = { uid: 'm-tam-fikcyjny', dateISO: '2026-06-20' };
    const dane = { zapis: karta([inny, row]), drugie: wersja((rows, payload) => { for (const list of [rows, payload.intake.history]) Object.assign(list[1], tam); }),
      formularz: wczytane => { for (const list of [wczytane.advanced.data.measurements, wczytane.intake.history]) Object.assign(list[1], { uid: tutaj, weight: 47 }); return wczytane; } };
    const { pytania, wynik, zapisane } = await zapisz(dane);
    expect(pytania).toEqual([]);
    for (const rows of [zapisane.advanced.data.measurements, zapisane.intake.history]) expect(rows[1]).toMatchObject({ ...tam, height: 158, weight: 47 });
    expect(wynik.przyjeteZBazy[0].kopia).toMatchObject({ przed: { uid: tutaj }, po: { uid: tam.uid } });
    // Identyfikator zajęty w „Spożyciu” przez inny wiersz zostaje przy nim.
    const zajety = await zapisz({ ...dane, formularz: wczytane => {
      const gotowe = dane.formularz(wczytane); gotowe.intake.history.push(wiersz({ uid: tam.uid, ageMonths: 140, ageYears: 140 / 12, height: 150, weight: 40 })); return gotowe; } });
    expect(zajety.zapisane.intake.history.map(item => item.uid)).toEqual([undefined, tutaj, tam.uid]);
  });

  it('kopia bez identyfikatora zostaje bez niego, a następna poprawka obejmuje obie historie', async () => {
    const row = wiersz(), tam = { uid: 'm-tam-fikcyjny', dateISO: '2026-06-20' };
    const { v, patientId, pytania, zapisane } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { Object.assign(rows[1], tam); }),
      formularz: dane => { for (const list of [dane.advanced.data.measurements, dane.intake.history]) list[1].weight = 47; return dane; } });
    const pomiar = zapisane.advanced.data.measurements[1];
    expect([pytania, pomiar.uid, pomiar.weight, zapisane.intake.history.map(item => item.uid)]).toEqual([[], tam.uid, 47, [undefined, undefined]]);
    await v.updateMeasurementRow(patientId, { key: klucz(pomiar), uid: pomiar.uid, dateISO: pomiar.dateISO, intakeCopy: 'copy' }, { ...wymiary(pomiar), weight: 48 });
    const po = (await v.getLatestSnapshot(patientId)).payload;
    expect([po.advanced.data.measurements, po.intake.history].map(rows => rows[1].weight)).toEqual([48, 48]);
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

  // P-BRAMA-DWA-OKNA (decyzja właściciela 2026-12-24): wzrost z drugiego okna nie ginie bez pytania.
  it('ten sam identyfikator, wzrost tam, masa tutaj: pytanie i jeden pomiar z obiema zmianami', async () => {
    const row = wiersz({ uid: UID });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { rows[1].height = 159; }),
      formularz: dane => { dane.advanced.data.measurements[1].weight = 47; return dane; } });
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.wBazie])])).toEqual([['zmieniony', ...widok([{ ...row, height: 159 }])]]);
    expect(wiersze).toEqual(widok([inny, { ...row, height: 159, weight: 47 }]));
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
  // Nad tą warstwą leżą późniejsze: P-LACZENIE-POMIAROW, P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY,
  // P-BRAMA-DWA-OKNA i P-BRAMA-USUNIETY.
  const vault = restoreMeasurementMergeVaultBaseline(restoreCardReadPlanVaultBaseline(restoreBoneAgeReadVaultBaseline(
    restoreGhVisitCorrectionVaultBaseline(restoreMeasurementTwoWindowsVaultBaseline(restoreMeasurementRemovedVaultBaseline(published))))));
  const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
    source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));
  it('odtwarza poprzedni obraz bajt w bajt i odrzuca zmienione wejście', () => {
    const base = restoreMeasurementAgeDayVaultBaseline(vault);
    expect(digest(published)).toBe(JSON.parse(read('runtime/clinical-workspace-v1/manifest.json')).publicVaultSHA256);
    expect(digest(base)).toBe('1477a8f3d50b6040fbd6299dc8cddcaef5750c5f260a4a1b9507667077783cc4');
    expect(base).not.toContain('P-BRAMA-WIEK-DZIEN');
    expect(base).toContain('P-ZGODNA-KOPIA');
    expect(native(vault)).toBe(native(base));
    expect(native(base).length).toBeGreaterThan(1000);
    expect(applyMeasurementAgeDayVaultDelta(base)).toBe(vault);
    expect(restoreMeasurementAgeDayVaultBaseline(base)).toBe(base);
    expect(vault.split(read('tools/measurement-age-day-vault.fragment.txt'))).toHaveLength(2);
    expect(() => applyMeasurementAgeDayVaultDelta(vault)).toThrow();
    expect(() => restoreMeasurementAgeDayVaultBaseline(vault + '\n')).toThrow();
  });

  it('łańcuch warstw nakłada ją i zdejmuje', () => {
    const base = restoreSessionRestoreVaultBaseline(published);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(restoreSessionRestoreVaultBaseline(restoreMeasurementAgeDayVaultBaseline(vault))).toBe(base);
    expect(applySessionRestoreVaultDelta(base)).toBe(published);
  });
});
