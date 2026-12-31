import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';
import { applyFreeAfterProVaultDelta, restoreFreeAfterProVaultBaseline } from '../../tools/free-po-pro-vault-delta.mjs';

// P-FREE-PO-PRO. Sejf na koncie Free przyjmuje zapis do karty zapisanej na PRO, a pomiary, ślady usunięcia i dziennik
// z PRO zostają w karcie. Dane fikcyjne.
afterEach(sprzatnij);
const plan = name => ({ pro: () => name === 'pro', free: () => name === 'free', pending: () => name === 'pending' });
const current = { isCurrent: () => true };
const wizyta = (clinicalDateISO, visitId = globalThis.crypto.randomUUID()) => ({ version: 1, visitId, clinicalDateISO,
  createdAtISO: `${clinicalDateISO}T10:00:00.000Z`, origin: 'explicit' });
const wiersz = (ageMonths, height, weight, uid) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, uid });
const PRO = [wiersz(480, 170, 69, 'm-pro-1'), wiersz(486, 170, 70, 'm-pro-2')];
const usuniete = [{ uid: 'm-usuniety', ageMonths: 470, height: 170, weight: 90, step: 1 }];
const karta = (visit, age, ageMonths, weight, dane = {}) => ({ name: 'Testowa Karta', visit,
  user: { firstName: 'Karta', lastName: 'Testowa', sex: 'F', age, ageMonths, height: 170, weight, dobISO: '1985-06-17', measuredAtISO: visit.clinicalDateISO }, ...dane });
const tabela = measurements => ({ advanced: { data: { measurements } } });
const kopia = value => JSON.parse(JSON.stringify(value));

// Karta z PRO: dwie wizyty, druga po przeglądzie dawnych wpisów, więc z oryginałem w dzienniku.
async function urzadzenieKonta() {
  const d = await urzadzenie({ krypto: false });
  d.v.lock();
  await profilTegoSamegoKonta(d.win, d.A.haslo, { label: 'Fikcyjna lekarka', iterations: 10000 });
  return d;
}
async function zPro() {
  const d = await urzadzenieKonta(), { v } = d, dawna = wizyta('2026-06-17'), ostatnia = wizyta('2026-10-17');
  const { patientId: id, snapshotId: pierwszy } = await v.savePatient(karta(dawna, 41, 0, 71, tabela([PRO[0]])), { dedup: false });
  await new Promise(resolve => { setTimeout(resolve, 5); });
  const { snapshotId: drugi } = await v.savePatient(karta(ostatnia, 41, 4, 72, { ...tabela(kopia(PRO)), removedMeasurements: usuniete,
    growthBasic: { data: { measurements: [wiersz(460, 170, 60, 'm-dawny')] } } }), { patientId: id });
  d.win.VildaGrowthMode = plan('pro');
  const { ref } = await v.getGrowthReview(id, drugi, current);
  await v.resolveGrowthHistory(id, ref, [{ action: 'archive', target: null }], current);
  // Wizyta z PRO bez dawnych wpisów też ma swój dziennik.
  await v.updateSnapshotPayload(id, pierwszy, (await v.getPatient(id)).snapshots.find(row => row.snapshotId === pierwszy).payload, { preserveSavedAt: true });
  d.win.VildaGrowthMode = plan('free');
  const sejf = async () => Object.fromEntries((await v.exportSyncPayload()).patients[0].snapshots.map(row => [row.snapshotId, row]));
  const glowa = async () => (await v.getPatient(id)).snapshots[0];
  await new Promise(resolve => { setTimeout(resolve, 5); });
  return { d, v, id, pierwszy, drugi, dawna, ostatnia, sejf, glowa };
}

describe('Free • karta zapisana na PRO', () => {
  it('kolejne nowe wizyty bez tabeli PRO w formularzu zachowują tę tabelę, a wersje z PRO się nie zmieniają', async () => {
    const { v, id, sejf, pierwszy, drugi, glowa } = await zPro(), przed = await sejf();
    expect(przed[drugi].payload._visitCorrection.growth.originals).toHaveLength(1);
    expect(przed[pierwszy].payload._visitCorrection.growth).toBeTruthy();
    const wolne = [wiersz(496, 170, 72, 'm-free')];
    for (const [dzien, masa] of [['2026-12-17', 73], ['2027-01-17', 74]]) {
      await v.savePatient(karta(wizyta(dzien), 41, 6, masa, { advanced: { motherHeight: 165, data: null },
        growthBasic: { data: { measurements: wolne } } }), { patientId: id, baselinePayload: (await glowa()).payload });
      const { payload } = await glowa();
      expect(payload.user.weight).toBe(masa);
      expect(payload.advanced).toEqual({ motherHeight: 165, data: { measurements: PRO } });
      expect(payload.removedMeasurements).toEqual(usuniete);
      expect(payload.growthBasic.data.measurements).toEqual(wolne);
      await new Promise(resolve => { setTimeout(resolve, 5); });
    }
    const po = await sejf();
    expect(Object.keys(po)).toHaveLength(4);
    for (const klucz of [pierwszy, drugi]) expect(po[klucz]).toEqual(przed[klucz]);
  });

  it('dawna wizyta zapisana ponownie nie dostaje późniejszych pomiarów, a świadomie pusta tabela zostaje pusta', async () => {
    const { v, id, pierwszy, dawna, ostatnia, glowa } = await zPro();
    const loaded = (await v.getPatient(id)).snapshots.find(row => row.snapshotId === pierwszy).payload;
    // Pytanie o pomiary nowszej wizyty zostaje jak dotąd. Lekarz ich tu nie przyjmuje.
    v.setSaveConflictResolver(async () => 'nadpisz');
    await v.savePatient(karta(dawna, 41, 0, 71.5), { patientId: id, baselinePayload: kopia(loaded), skipAdvancedAntiClobber: true });
    expect((await glowa()).payload.advanced.data.measurements).toEqual([PRO[0]]);
    await new Promise(resolve => { setTimeout(resolve, 5); });
    await v.savePatient(karta(wizyta('2026-01-17'), 40, 7, 68), { patientId: id, skipAdvancedAntiClobber: true });
    expect((await glowa()).payload.advanced).toBeUndefined();
    await new Promise(resolve => { setTimeout(resolve, 5); });
    await v.savePatient(karta(ostatnia, 41, 4, 72, tabela([])), { patientId: id });
    expect((await glowa()).payload.advanced.data.measurements).toEqual([]);
  });

  it('formularz bez wieku kostnego i rodziców: z karty wraca tylko tabela, a dawny wiek kostny nie staje się wynikiem nowej wizyty', async () => {
    const d = await urzadzenieKonta(), { v } = d, kosc = (years, atAgeMonths) => ({ years, atAgeMonths });
    const badanie = (current, last) => ({ version: 1, current, last });
    const pola = (kontekst, rows) => ({ advanced: { motherHeight: null, fatherHeight: null, boneAgeYears: kontekst.current?.years ?? null,
      boneAgeContext: kontekst, data: { ...(rows ? { measurements: rows } : {}), boneAgeContext: kontekst } } });
    const { patientId: id } = await v.savePatient(karta(wizyta('2026-10-17'), 41, 4, 72, pola(badanie(kosc(12.5, 496), kosc(11.5, 480)), kopia(PRO))), { dedup: false });
    d.win.VildaGrowthMode = plan('free');
    const { payload } = (await v.getPatient(id)).snapshots[0];
    await v.savePatient(karta(wizyta('2026-12-17'), 41, 6, 73, pola(badanie(null, kosc(12.5, 496)))), { patientId: id, baselinePayload: payload });
    const { snapshotId, payload: nowa } = (await v.getPatient(id)).snapshots[0];
    expect(nowa.advanced.data.measurements).toEqual(PRO);
    expect(nowa.advanced.boneAgeYears).toBeNull();
    expect(nowa.advanced.boneAgeContext).toMatchObject({ current: null, last: { years: 12.5, atAgeMonths: 496 } });
    // Poprawka tej wizyty w miejscu: zostaje to, co lekarz wpisał, a tabela PRO nie ginie.
    const poprawka = { ...kopia(nowa), advanced: { motherHeight: null, testicularVolume: '20', data: {} } };
    await v.updateSnapshotPayload(id, snapshotId, poprawka);
    expect((await v.getPatient(id)).snapshots[0].payload.advanced).toEqual({ motherHeight: null, testicularVolume: '20', data: { measurements: PRO } });
  });

  it('po ponownym zapisie dawnej wizyty nowa wizyta bierze tabelę i ślady z późniejszej, z której ją otwarto', async () => {
    const { v, id, pierwszy, drugi, dawna, glowa } = await zPro(), karty = (await v.getPatient(id)).snapshots;
    const z = klucz => kopia(karty.find(row => row.snapshotId === klucz).payload);
    v.setSaveConflictResolver(async () => 'nadpisz');
    await v.savePatient(karta(dawna, 41, 0, 71.5), { patientId: id, baselinePayload: z(pierwszy), skipAdvancedAntiClobber: true });
    expect((await glowa()).payload.advanced.data.measurements).toEqual([PRO[0]]);
    await new Promise(resolve => { setTimeout(resolve, 5); });
    await v.savePatient(karta(wizyta('2026-12-17'), 41, 6, 73), { patientId: id, baselinePayload: z(drugi) });
    const { payload } = await glowa();
    expect(payload.user.weight).toBe(73);
    expect(payload.advanced.data.measurements).toEqual(PRO);
    expect(payload.removedMeasurements).toEqual(usuniete);
  });

  it('poprawka w miejscu zachowuje dziennik i tabelę PRO, a Free widzi potem także swoje pomiary', async () => {
    const { d, v, id, drugi, sejf } = await zPro(), przed = (await sejf())[drugi];
    const read = async () => (await v.getPatient(id)).snapshots.find(row => row.snapshotId === drugi);
    const otwarta = await read(), wolne = [wiersz(450, 170, 61, 'm-free')];
    const expectedVisit = { ...current, visitId: otwarta.payload.visit.visitId, revision: otwarta.rev, contentDigest: await v.visitContentDigest(otwarta.payload) };
    expect(JSON.stringify(otwarta.payload)).not.toMatch(/originals|m-dawny/);
    const formularz = kopia(otwarta.payload);
    delete formularz.advanced; delete formularz.removedMeasurements;
    Object.assign(formularz.user, { weight: 73 });
    formularz.growthBasic = { data: { measurements: wolne } };
    await v.updateSnapshotPayload(id, drugi, formularz, { expectedVisit });
    const po = (await sejf())[drugi];
    expect(po.payload._visitCorrection.growth).toEqual(przed.payload._visitCorrection.growth);
    expect(po.payload.advanced.data.measurements).toEqual(PRO);
    expect(po.payload.removedMeasurements).toEqual(usuniete);
    expect(po.payload.user).toEqual({ ...przed.payload.user, weight: 73 });
    const teraz = (await read()).payload;
    expect(teraz.growthBasic.data.measurements).toEqual(wolne);
    expect(JSON.stringify(teraz)).not.toMatch(/originals|m-dawny|growthHistoryReviewRequired/);
    // Prawdziwy konflikt: drugie okno ma jeszcze poprzednią wersję tej wizyty.
    await expect(v.updateSnapshotPayload(id, drugi, { ...formularz, bp: { fikcyjne: 1 } }, { expectedVisit })).rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    expect((await sejf())[drugi]).toEqual(po);
    // Po powrocie na PRO pomiar z Free czeka na decyzję lekarza i nie wchodzi sam do tabeli.
    d.win.VildaGrowthMode = plan('pro');
    const active = (await read()).payload;
    expect(active.growthHistoryReviewRequired).toBe(true);
    expect(active.advanced.data.measurements).toEqual(PRO);
    const { ref, items } = await v.getGrowthReview(id, drugi, current);
    expect(items.map(item => item.source.ageMonths)).toEqual([450]);
    await v.resolveGrowthHistory(id, ref, [{ action: 'import', target: null }], current);
    expect((await read()).payload.advanced.data.measurements.map(row => row.ageMonths)).toEqual([480, 486, 450]);
    const dziennik = (await sejf())[drugi].payload._visitCorrection.growth.originals;
    expect(dziennik).toHaveLength(2);
    expect(dziennik[0]).toEqual(przed.payload._visitCorrection.growth.originals[0]);
  });

  it('synchronizacja oddaje na PRO te same zapisy, a starsza kopia ich nie cofa', async () => {
    const { v, id, drugi, sejf } = await zPro(), stara = await v.exportSyncPayload();
    const { payload } = (await v.getPatient(id)).snapshots.find(row => row.snapshotId === drugi);
    await v.updateSnapshotPayload(id, drugi, { ...payload, user: { ...payload.user, weight: 73 } });
    await v.savePatient(karta(wizyta('2026-12-17'), 41, 6, 74), { patientId: id });
    const paczka = await v.exportSyncPayload(), po = await sejf(), drugie = await urzadzenieKonta();
    drugie.win.VildaGrowthMode = plan('pro');
    for (const dane of [stara, paczka, stara, paczka]) await drugie.v.mergeSyncPayload(dane);
    const tam = Object.fromEntries((await drugie.v.exportSyncPayload()).patients.find(row => row.patientId === id).snapshots.map(row => [row.snapshotId, row.payload]));
    expect(tam).toEqual(Object.fromEntries(Object.entries(po).map(([klucz, row]) => [klucz, row.payload])));
    await v.mergeSyncPayload(stara);
    expect(await sejf()).toEqual(po);
  });

  it('korekta pomiaru w Karcie zmienia tylko wskazany pomiar', async () => {
    const { v, id, drugi, sejf } = await zPro(), przed = (await sejf())[drugi];
    const wybrany = (await v.listPatientTimelineEvents(id)).find(row => row.type === 'measurement' && row.rowRef?.uid === 'm-pro-2');
    await v.updateMeasurementRow(id, wybrany.rowRef, { ageMonths: 486, height: 170, weight: 70.5 });
    const po = (await sejf())[drugi].payload;
    expect(po._visitCorrection.growth).toEqual(przed.payload._visitCorrection.growth);
    expect(po.advanced.data.measurements.map(row => [row.uid, row.weight])).toEqual([['m-pro-1', 69], ['m-pro-2', 70.5]]);
    expect(po.user).toEqual(przed.payload.user);
  });

  it('nowa wizyta ze zmienionego w tym czasie źródła i zapis przed ustaleniem planu nadal są odrzucane', async () => {
    const { d, v, id, drugi, sejf, glowa } = await zPro(), zrodlo = await glowa();
    const contentDigest = await v.visitContentDigest(zrodlo.payload), przed = await sejf();
    const visit = { ...wizyta('2026-12-17'), patientId: id };
    const zapisz = digest => v.savePatient(karta(visit, 41, 6, 74), { patientId: id, firstVisit: { ...current, patientId: id, visitId: visit.visitId },
      zrodloWizyty: { patientId: id, snapshotId: drugi, rev: zrodlo.rev, updatedAtISO: zrodlo.updatedAtISO, contentDigest: digest } });
    await expect(zapisz('0'.repeat(64))).rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    d.win.VildaGrowthMode = plan('pending');
    await expect(zapisz(contentDigest)).rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    d.win.VildaGrowthMode = plan('free');
    expect(await sejf()).toEqual(przed);
    await zapisz(contentDigest);
    expect((await glowa()).payload.advanced.data.measurements).toEqual(PRO);
  });
});

describe('P-FREE-PO-PRO • warstwa sejfu', () => {
  const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8'), vault = read('vilda_vault.js');
  it('odtwarza poprzedni obraz, nie zmienia fragmentu natywnego i odrzuca inne wejście', () => {
    const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'), source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));
    const base = restoreFreeAfterProVaultBaseline(vault);
    expect(base).not.toContain('P-FREE-PO-PRO');
    expect(applyFreeAfterProVaultDelta(base)).toBe(vault);
    expect(restoreFreeAfterProVaultBaseline(base)).toBe(base);
    expect(native(vault).length).toBeGreaterThan(1000);
    expect(native(vault)).toBe(native(base));
    expect(() => applyFreeAfterProVaultDelta(vault)).toThrow();
    expect(() => restoreFreeAfterProVaultBaseline(vault + '\n')).toThrow();
  });
});
