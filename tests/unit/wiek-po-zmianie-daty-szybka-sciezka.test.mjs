import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { szybka } from '../support/szybka-sciezka-sejf.mjs';

// P-WIEK-PO-ZMIANIE-DATY w „Szybkiej ścieżce”: prawdziwy sejf, zapis wizyty i moduł daty urodzenia. Dane fikcyjne.
const UID = 'm-00000001-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOWA = '2014-06-15', DZIEN = '2026-12-21';

async function urzadzenie(dobISO, zmiany = {}) {
  const d = await szybka(), komunikaty = [];
  loadBrowserScript('vilda_dob_age.js', d.win);
  d.win.VildaDymek = { pokaz: tekst => komunikaty.push(tekst) };
  const p = structuredClone(d.draft);
  Object.assign(p.user, { age: 11, ageMonths: 6, height: 140, weight: 40, measuredAtISO: '2025-12-15', ...(dobISO ? { dobISO, age: 10 } : {}) });
  p.advanced.data.measurements = [{ ageMonths: 114, ageYears: 9.5, height: 134, weight: 35, dateISO: '2024-12-15', uid: UID }];
  p.bisphosTherapyPoints = [{ id: 'b1', type: 'start', ageYears: 9, ageMonths: 8, weight: 37, dateISO: '2025-02-20' }];
  Object.assign(p, zmiany);
  p.visit = d.win.VildaVisitContext.create({ patientId: null, clinicalDateISO: '2025-12-15' });
  const { patientId } = await d.vault.savePatient(p, { dedup: false });
  Object.assign(d.draft.user, { dobISO: NOWA, age: 12, ageMonths: 6, height: 146, weight: 46 });
  const wizyta = async dzien => (await d.vault.getPatientVisits(patientId)).find(w => w.clinicalDateISO === dzien)?.payload;
  return { ...d, patientId, komunikaty, wizyta };
}
const skrot = p => [p.advanced.data.measurements.map(m => m.ageMonths), p.bisphosTherapyPoints.map(b => b.ageYears * 12 + b.ageMonths)];
const INFO = 'Wiek przy pomiarach z podanym dniem przeliczono według daty urodzenia 15-06-2014. Liczba pomiarów: 2. Sprawdź wyniki.';

describe('P-WIEK-PO-ZMIANIE-DATY — „Szybka ścieżka”', () => {
  it('kartoteka bez daty: wcześniejsze pomiary dostają wiek z daty zapisywanej w formularzu, z informacją', async () => {
    const d = await urzadzenie(null), dawna = JSON.stringify(await d.wizyta('2025-12-15'));
    expect(await d.save(DZIEN, { choice: { patientId: d.patientId } })).toMatchObject({ status: 'saved', patientId: d.patientId });
    expect(skrot(await d.wizyta(DZIEN))).toEqual([[126], [128]]);
    expect(d.komunikaty).toEqual([INFO]);
    expect(JSON.stringify(await d.wizyta('2025-12-15'))).toBe(dawna);
  });

  it('data zmieniona wcześniej w kartotece: to samo przeliczenie i informacja', async () => {
    const d = await urzadzenie('2015-06-15'), { profile } = await d.vault.getPatient(d.patientId);
    await d.vault.savePatientProfile({ patientId: d.patientId, expectedRevisionId: profile.revisionId,
      data: { ...profile.data, user: { ...profile.data.user, dobISO: NOWA } } });
    expect(await d.save(DZIEN, { choice: { patientId: d.patientId } })).toMatchObject({ status: 'saved' });
    expect(skrot(await d.wizyta(DZIEN))).toEqual([[126], [128]]);
    expect(d.komunikaty[0]).toMatch(/^Wiek przy pomiarach z podanym dniem przeliczono według daty urodzenia 15-06-2014\./);
  });

  it('data z formularza niezgodna z wiekiem zapisanym w kartotece: nadal pyta zamiast zapisać', async () => {
    const d = await urzadzenie(null);
    Object.assign(d.draft.user, { dobISO: '2018-06-15', age: 8 });
    expect(await d.save(DZIEN, { choice: { patientId: d.patientId } })).toMatchObject({ status: 'choose', candidates: [{ conflict: 'wiek' }] });
    expect(await d.wizyta(DZIEN)).toBeUndefined();
  });
});
