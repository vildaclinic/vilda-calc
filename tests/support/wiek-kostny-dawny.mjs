// Fikcyjna dziewczynka ur. 10.12.2014 z wizytą 17.03.2026 (11 lat 3 mies.) i trzema wcześniejszymi pomiarami. Domyślnie zapis
// starszej wersji: wiek kostny 9 l. bez daty badania, przepisany do każdego wiersza historii.
import { expect } from '@playwright/test';
import { fictionalPatient } from './centile-live-fixture.mjs';
import { HEADER } from './gh-punkty-karta-r3.mjs';

export const PRZEPISANA = 'Wiek kostny 9 l. zapisano tu bez daty badania, dlatego nie wchodzi do prognozy ani do normy tempa.';

export function dawnaPacjentka(imie, { kostny = { 120: 9, 126: 9, 132: 9 }, kontekst = null } = {}) {
  const r = fictionalPatient({ firstName: imie, sex: 'F', age: 11, height: 136.4, weight: 28.8 });
  r.name = r.advanced.name = 'Testowa ' + imie;
  Object.assign(r.user, { lastName: 'Testowa', firstName: imie, ageMonths: 3, dobISO: '2014-12-10', measuredAtISO: '2026-03-17' });
  Object.assign(r.advanced.data, { name: r.name, currentAgeMonths: 135, currentHeight: 136.4, currentWeight: 28.8,
    measurements: [[120, 128, 25], [126, 131.5, 26.5], [132, 134.8, 28]].map(([ageMonths, height, weight]) => ({ ageMonths, height, weight,
      uid: 'm-fikc-' + ageMonths, ...(kostny[ageMonths] ? { boneAgeYears: kostny[ageMonths] } : {}) })) });
  if (kontekst) r.advanced.boneAgeContext = r.advanced.data.boneAgeContext = kontekst;
  else Object.assign(r.advanced, { boneAgeYears: 9 }).data.boneAgeMonths = 108;
  delete r.chartCreator;
  return r;
}

export const zapiszPacjentke = (frame, payload) => frame.evaluate(async data => {
  data.visit = window.VildaVisitContext.create({ clinicalDateISO: data.user.measuredAtISO });
  return (await window.VildaVault.savePatient(data, { dedup: false })).patientId;
}, payload);

/** Okno „Dane i pomiary” otwarte z zakładki „Analiza”. */
export async function oknoDanych(frame) {
  await frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true }).click();
  await frame.locator('[data-growth-open="data"]').click();
  const okno = frame.locator('#vhomeGrowthDialog');
  await expect(okno).toBeVisible();
  return okno;
}
