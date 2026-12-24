import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { restoreMatchingCopyVaultBaseline } from '../../tools/zgodna-kopia-vault-delta.mjs';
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
async function nowaWizyta(v, id) {
  const zrodlo = (await v.getPatientVisits(id))[0], contentDigest = await v.visitContentDigest(zrodlo.payload);
  const profil = (await v.getPatient(id)).profile, baza = kopia(zrodlo.payload);
  delete baza._visitCorrection;
  const formularz = kopia(baza);
  formularz.visit = wizyta('2026-12-17', id);
  Object.assign(formularz.user, { age: 17, ageMonths: 6, height: 169, weight: 58 });
  delete formularz.user.measurementUid;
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
  return { pytania, wiersze: zapis.advanced.data.measurements.map(row => [row.ageMonths, row.height, row.weight, row.boneAgeYears]), tempo: bezUid };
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
  it('odpowiedź z urządzenia bez aktualizacji nie powiela historii w wizycie otwartej na nowszym', async () => {
    const urzadzenieKonta = async zrodla => {
      const d = await urzadzenie({ krypto: false, zrodla });
      d.v.lock();
      await profilTegoSamegoKonta(d.win, d.A.haslo, { label: 'Fikcyjna lekarka', iterations: 10000 });
      return d;
    };
    const poprzedni = restoreMatchingCopyVaultBaseline(readFileSync(new URL('../../vilda_vault.js', import.meta.url), 'utf8'));
    const nowe = await urzadzenieKonta(), starsze = await urzadzenieKonta({ 'vilda_vault.js': win => {
      for (const plik of ['vilda_init.js', 'vilda_sync_epoch.js', 'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js']) loadBrowserScript(plik, win);
      new Function('window', 'globalThis', poprzedni)(win, win);
    } });
    const pro = SERIA.map(([ageMonths, height, weight, boneAgeYears]) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, boneAgeYears }));
    const { patientId: id, snapshotId } = await nowe.v.savePatient(kartoteka(pro, pro.map(({ boneAgeYears, ...row }) => row)), { dedup: false });
    await starsze.v.mergeSyncPayload(await nowe.v.exportSyncPayload());
    tylkoPro(nowe); tylkoPro(starsze);
    expect(await nowe.v.getGrowthReview(id, snapshotId, biezaca)).toBeNull();
    const zapisz = await nowaWizyta(nowe.v, id);
    const pytanie = await starsze.v.getGrowthReview(id, snapshotId, biezaca);
    expect(pytanie.items).toHaveLength(4);
    await starsze.v.resolveGrowthHistory(id, pytanie.ref, pytanie.items.map(item => ({ action: 'one', target: item.candidates[0].index })), biezaca);
    await nowe.v.mergeSyncPayload(await starsze.v.exportSyncPayload());
    expect((await nowe.v.getPatientVisits(id))[0].payload.advanced.data.measurements.every(row => /^m-review-/.test(row.uid))).toBe(true);
    const { pytania, zapis } = await zapisz();
    expect(pytania).toEqual([]);
    expect(zapis.advanced.data.measurements.map(row => [row.ageMonths, row.height, row.weight, row.boneAgeYears])).toEqual(SERIA);
  });
});
