import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { restoreMeasurementAgeDayVaultBaseline } from '../../tools/measurement-age-day-vault-delta.mjs';
import { restoreCardReadPlanVaultBaseline } from '../../tools/odczyt-plan-vault-delta.mjs';
import { restoreMeasurementMergeVaultBaseline } from '../../tools/laczenie-pomiarow-vault-delta.mjs';
import { restoreMatchingCopyVaultBaseline } from '../../tools/zgodna-kopia-vault-delta.mjs';
import { restoreBoneAgeReadVaultBaseline } from '../../tools/wiek-kostny-odczyt-vault-delta.mjs';
import { restoreGhVisitCorrectionVaultBaseline } from '../../tools/gh-korekta-wizyty-vault-delta.mjs';
import { restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';

// P-ZGODNA-KOPIA. Pomiar połączony bez pytania i poprawiony w Historii, gdy w drugiej karcie czeka nowa wizyta.
// Bez identyfikatora w historii zostawały obie wersje: tempo wychodziło z odrzuconej albo znikało.
// Prawdziwy sejf i silnik tempa. Dane wyłącznie fikcyjne.
afterEach(() => { sprzatnij(); vi.restoreAllMocks(); });
const SERIA = [[126, 134, 31, 9], [150, 148, 40, 11.5], [172, 160, 48, 13.5], [198, 167, 56, 15.5]];
const kopia = value => JSON.parse(JSON.stringify(value));
const biezaca = { isCurrent: () => true };
const wizyta = (dzien, patientId) => ({ version: 1, visitId: crypto.randomUUID(), clinicalDateISO: dzien,
  createdAtISO: dzien + 'T10:00:00.000Z', origin: 'explicit', ...(patientId && { patientId }) });

const kartoteka = (pro, dawne) => ({
  name: 'Fikcyjny Tadeusz', user: { firstName: 'Tadeusz', lastName: 'Fikcyjny', sex: 'M', age: 17, ageMonths: 0, height: 168, weight: 57 },
  visit: wizyta('2026-06-17'), advanced: { data: { measurements: pro } }, growthBasic: { data: { measurements: dawne } },
});
const tylkoPro = d => { d.win.VildaGrowthMode = { pro: () => true, free: () => false, pending: () => false }; };

// Nowa wizyta otwarta z ostatniej zapisanej, z własnym pomiarem 210 mies., 169 cm.
async function nowaWizyta(v, id, zmien = () => {}, dzien = '2026-12-17') {
  const zrodlo = (await v.getPatientVisits(id))[0], contentDigest = await v.visitContentDigest(zrodlo.payload);
  const profil = (await v.getPatient(id)).profile, baza = kopia(zrodlo.payload);
  delete baza._visitCorrection;
  const formularz = kopia(baza);
  formularz.visit = wizyta(dzien, id);
  Object.assign(formularz.user, { age: 17, ageMonths: 6, height: 169, weight: 58 });
  delete formularz.user.measurementUid;
  zmien(formularz.advanced.data.measurements);
  return async () => {
    const pytania = [];
    v.setSaveConflictResolver(info => { pytania.push(...info.foreign.map(x => [x.rodzaj, x.pomiar.ageMonths, x.pomiar.height])); return 'scal'; });
    await v.savePatient(formularz, { patientId: id, dedup: false, baselinePayload: baza,
      firstVisit: { patientId: id, visitId: formularz.visit.visitId, ...biezaca },
      zrodloWizyty: { snapshotId: zrodlo.snapshotId, rev: zrodlo.rev, updatedAtISO: zrodlo.updatedAtISO || zrodlo.savedAtISO,
        contentDigest, profileRevisionId: profil?.revisionId } });
    const zapis = (await v.getPatient(id)).snapshots.find(row => row.payload.visit.visitId === formularz.visit.visitId).payload;
    return { pytania, zapis };
  };
}

const wiersze = zapis => zapis.advanced.data.measurements.map(row => [row.ageMonths, row.height, row.weight, row.boneAgeYears]);
const seriaPro = zDniem => SERIA.map(([ageMonths, height, weight, boneAgeYears], k) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, boneAgeYears,
  ...(zDniem && { dateISO: `${2020 + 2 * k}-06-17` }) }));
const seriaDawna = pro => pro.map(({ boneAgeYears, dateISO, ...row }) => row);

// Dwa urządzenia jednego fikcyjnego konta. `starsze` ma sejf sprzed tej warstwy.
async function urzadzenieKonta(starsze) {
  const poprzedni = starsze && restoreMatchingCopyVaultBaseline(
    restoreMeasurementAgeDayVaultBaseline(restoreMeasurementMergeVaultBaseline(restoreCardReadPlanVaultBaseline(restoreBoneAgeReadVaultBaseline(
      restoreGhVisitCorrectionVaultBaseline(restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(readFileSync(new URL('../../vilda_vault.js', import.meta.url), 'utf8'))))))))))));
  const d = await urzadzenie({ krypto: false, zrodla: starsze && { 'vilda_vault.js': win => {
    for (const plik of ['vilda_init.js', 'vilda_sync_epoch.js', 'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js']) loadBrowserScript(plik, win);
    new Function('window', 'globalThis', poprzedni)(win, win);
  } } });
  d.v.lock();
  await profilTegoSamegoKonta(d.win, d.A.haslo, { label: 'Fikcyjna lekarka', iterations: 10000 });
  return d;
}
const przeslij = async (z, na) => na.v.mergeSyncPayload(await z.v.exportSyncPayload());

async function historiaPoPoprawce(poprawka, sprzeczne, zDniem) {
  const d = await urzadzenie({ krypto: false }), v = d.v;
  loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
  const pro = SERIA.map(([ageMonths, height, weight, boneAgeYears], k) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, boneAgeYears,
    ...(zDniem && { dateISO: `${2020 + 2 * k}-06-17` }), ...(sprzeczne && { uid: 'm-pro-' + k }) }));
  const dawne = pro.map(({ boneAgeYears, dateISO, uid, ...row }, k) => ({ ...row, ...(sprzeczne && { uid: 'm-dawny-' + k }) }));
  const { patientId: id, snapshotId } = await v.savePatient(kartoteka(pro, dawne), { dedup: false });
  tylkoPro(d);
  const pytanie = await v.getGrowthReview(id, snapshotId, biezaca);
  expect(pytanie?.items.length || 0).toBe(sprzeczne ? 4 : 0);
  if (pytanie) await v.resolveGrowthHistory(id, pytanie.ref, pytanie.items.map(item =>
    ({ action: item.candidates[0].same ? 'one' : 'keep', target: item.candidates[0].index })), biezaca);

  // Pierwsza karta otwiera nową wizytę, druga poprawia pomiar ze 198. miesiąca.
  const zapisz = await nowaWizyta(v, id);
  const wpis = (await v.listPatientTimelineEvents(id)).find(e => e.type === 'measurement' && e.ageMonths === 198);
  await v.updateMeasurementRow(id, wpis.rowRef, poprawka);

  const { pytania, zapis } = await zapisz();
  const tempo = d.win.VildaTempoWzrastania.policz(d.win.VildaGrowthHistory.tempoMeasurements(zapis),
    { ageMonths: 210, height: 169, weight: 58, uid: 'm-visit-' + zapis.visit.visitId, ...(zDniem && { dateISO: '2027-06-17' }) }, 'M');
  const bezUid = JSON.parse(JSON.stringify(tempo, (klucz, wartosc) => klucz === 'uid' ? undefined : wartosc));
  return { pytania, wiersze: wiersze(zapis), tempo: bezUid };
}

describe('P-ZGODNA-KOPIA: poprawka pomiaru podczas otwartej nowej wizyty', () => {
  it.each([
    ['wzrost 167 → 166 cm', { height: 166 }, [198, 166], 3],
    ['wiek i wzrost', { ageMonths: 199, height: 166 }, [199, 166], 3 * 12 / 11],
  ])('%s: w historii zostaje tylko poprawiona wersja, jak po odpowiedzi „To jeden pomiar”', async (_, poprawka, [wiek, wzrost], cmRok) => {
    const wynik = await historiaPoPoprawce(poprawka, false);
    expect(wynik.pytania).toEqual([['zmieniony', wiek, wzrost]]);
    expect(wynik.wiersze).toEqual([...SERIA.slice(0, 3), [wiek, wzrost, 56, 15.5]]);
    expect(wynik.tempo.cmPerYear).toBeCloseTo(cmRok, 6);
    // Sprzeczne identyfikatory wymuszają odpowiedź lekarza przy tych samych liczbach.
    expect(await historiaPoPoprawce(poprawka, true)).toEqual(wynik);
  });

  it('dzień badania tylko w PRO: tak samo jak po odpowiedzi „Zachowaj tę wersję PRO”', async () => {
    const wynik = await historiaPoPoprawce({ height: 166 }, false, true);
    expect(wynik.pytania).toEqual([['zmieniony', 198, 166]]);
    expect(wynik.wiersze).toEqual([...SERIA.slice(0, 3), [198, 166, 56, 15.5]]);
    expect(await historiaPoPoprawce({ height: 166 }, true, true)).toEqual(wynik);
  });

  // Aktualizacja nie dociera wszędzie naraz. Na starszym urządzeniu lekarz jeszcze odpowiada, a odpowiedź nadaje własne identyfikatory.
  it.each([
    ['bez zmian: bez pytania i bez powieleń', false, undefined, undefined, [], SERIA],
    ['wzrost zmieniony w formularzu, wiek kostny poprawiony na starszym: obie zmiany zostają', true, { height: 166.5 }, { boneAgeYears: 16 },
      [['zmieniony', 198, 166.5]], [...SERIA.slice(0, 3), [198, 166.5, 56, 16]]],
  ])('odpowiedź z urządzenia bez aktualizacji, %s', async (_, zDniem, wFormularzu, naStarszym, pytaniaZapisu, historia) => {
    const nowe = await urzadzenieKonta(false), starsze = await urzadzenieKonta(true), pro = seriaPro(zDniem);
    const { patientId: id, snapshotId } = await nowe.v.savePatient(kartoteka(pro, seriaDawna(pro)), { dedup: false });
    await przeslij(nowe, starsze);
    tylkoPro(nowe); tylkoPro(starsze);
    expect(await nowe.v.getGrowthReview(id, snapshotId, biezaca)).toBeNull();
    const zapisz = await nowaWizyta(nowe.v, id, rows => Object.assign(rows[3], wFormularzu));
    const pytanie = await starsze.v.getGrowthReview(id, snapshotId, biezaca);
    expect(pytanie.items).toHaveLength(4);
    await starsze.v.resolveGrowthHistory(id, pytanie.ref, pytanie.items.map(item =>
      ({ action: item.candidates[0].same ? 'one' : 'keep', target: item.candidates[0].index })), biezaca);
    if (naStarszym) {
      const wpis = (await starsze.v.listPatientTimelineEvents(id)).find(e => e.type === 'measurement' && e.ageMonths === 198);
      await starsze.v.updateMeasurementRow(id, wpis.rowRef, naStarszym);
    }
    await przeslij(starsze, nowe);
    expect((await nowe.v.getPatientVisits(id))[0].payload.advanced.data.measurements.every(row => /^m-review-/.test(row.uid))).toBe(true);
    const { pytania, zapis } = await zapisz();
    expect(pytania).toEqual(pytaniaZapisu);
    expect(wiersze(zapis)).toEqual(historia);
  });

  // P-BRAMA-WIEK-DZIEN na wierszach z identyfikatorem nadanym przy odczycie. Na starszym urządzeniu odpowiedź lekarza
  // nadaje inny identyfikator, a potem zmienia się sam dzień albo wiek. To nadal jeden pomiar.
  it.each([
    ['w drugiej karcie, sam dzień', false, { dateISO: '2026-06-20' }, [198, 167, '2026-06-20']],
    ['w drugiej karcie, dzień i wiek', false, { dateISO: '2026-05-10', ageMonths: 197 }, [197, 167, '2026-05-10']],
    ['na starszym urządzeniu, sam dzień', true, { dateISO: '2026-06-20' }, [198, 167, '2026-06-20']],
    ['na starszym urządzeniu, dzień i wiek', true, { dateISO: '2026-05-10', ageMonths: 197 }, [197, 167, '2026-05-10']],
  ])('dzień lub wiek poprawiony gdzie indziej (%s): jedno pytanie i jeden pomiar', async (_, starszeUrzadzenie, poprawka, [wiek, wzrost, dzien]) => {
    const nowe = await urzadzenieKonta(false), drugie = starszeUrzadzenie ? await urzadzenieKonta(true) : nowe, pro = seriaPro(true);
    const { patientId: id, snapshotId } = await nowe.v.savePatient(kartoteka(pro, seriaDawna(pro)), { dedup: false });
    if (starszeUrzadzenie) await przeslij(nowe, drugie);
    tylkoPro(nowe); tylkoPro(drugie);
    const zapisz = await nowaWizyta(nowe.v, id, rows => { rows[3].weight = 56.5; });
    if (starszeUrzadzenie) {
      const pytanie = await drugie.v.getGrowthReview(id, snapshotId, biezaca);
      await drugie.v.resolveGrowthHistory(id, pytanie.ref, pytanie.items.map(item => ({ action: 'keep', target: item.candidates[0].index })), biezaca);
    }
    const wpis = (await drugie.v.listPatientTimelineEvents(id)).find(e => e.type === 'measurement' && e.ageMonths === 198);
    await drugie.v.updateMeasurementRow(id, wpis.rowRef, poprawka);
    if (starszeUrzadzenie) await przeslij(drugie, nowe);
    const { pytania, zapis } = await zapisz();
    expect(pytania).toEqual([['zmieniony', wiek, wzrost]]);
    // Masa poprawiona w formularzu zostaje, a dzień i wiek są z drugiej karty.
    expect(zapis.advanced.data.measurements.map(row => [row.ageMonths, row.height, row.weight, row.dateISO]))
      .toEqual([...pro.slice(0, 3).map(row => [row.ageMonths, row.height, row.weight, row.dateISO]), [wiek, wzrost, 56.5, dzien]]);
  });

  // Najpóźniejsza wizyta ma tylko tabelę PRO, więc jej wiersze zostają bez identyfikatora. Wizyta z wcześniejszą datą, zapisana po niej,
  // ma obie tabele i dostaje identyfikatory przy odczycie. Brama porównuje formularz właśnie z nią.
  it('zapisana wizyta z nadanymi identyfikatorami nie powiela historii formularza, który ich nie ma', async () => {
    const d = await urzadzenie({ krypto: false }), v = d.v, pro = seriaPro();
    const pozniejsza = kartoteka(pro, []);
    delete pozniejsza.growthBasic;
    const { patientId: id } = await v.savePatient(pozniejsza, { dedup: false });
    await new Promise(resolve => { setTimeout(resolve, 5); });
    await v.savePatient({ ...kartoteka(pro, seriaDawna(pro)), visit: wizyta('2026-03-17', id) }, { patientId: id, dedup: false });
    tylkoPro(d);
    const [zrodlo, wczesniejsza] = await v.getPatientVisits(id);
    expect(zrodlo.payload.advanced.data.measurements.some(row => row.uid)).toBe(false);
    expect(wczesniejsza.payload.advanced.data.measurements.every(row => /^m-para-/.test(row.uid))).toBe(true);
    const { pytania, zapis } = await (await nowaWizyta(v, id))();
    expect(pytania).toEqual([]);
    expect(wiersze(zapis)).toEqual(SERIA);
  });

  it('nowy pomiar o tych samych liczbach nie znika, gdy dawny zmienił miesiąc i zachował identyfikator', async () => {
    const d = await urzadzenie({ krypto: false }), v = d.v, pro = seriaPro();
    const { patientId: id } = await v.savePatient(kartoteka(pro, seriaDawna(pro)), { dedup: false });
    tylkoPro(d);
    const zapisz = await nowaWizyta(v, id);
    await (await nowaWizyta(v, id, rows => {
      Object.assign(rows[3], { ageMonths: 197, ageYears: 197 / 12 });
      rows.push({ ageMonths: 198, ageYears: 16.5, height: 167, weight: 56, uid: 'm-nowy-pomiar' });
    }, '2026-09-20'))();
    const { pytania, zapis } = await zapisz();
    // Od P-BRAMA-WIEK-DZIEN okno pyta też o miesiąc zmieniony gdzie indziej.
    expect(pytania).toEqual([['zmieniony', 197, 167], ['dodany', 198, 167]]);
    expect(zapis.advanced.data.measurements.filter(row => row.uid === 'm-nowy-pomiar')).toHaveLength(1);
    expect(wiersze(zapis)).toEqual([...SERIA.slice(0, 3), [197, 167, 56, 15.5], [198, 167, 56, undefined]]);
  });
});
