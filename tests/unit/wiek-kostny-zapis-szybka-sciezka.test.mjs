// P-WIEK-KOSTNY-ZAPIS: „Szybka sciezka” (retainPatientFacts w vilda_home_encounter.js). Ten sam pomiar bez wieku kostnego, np. ze starszego
// pliku pacjenta, nie kasuje wieku kostnego z karty. Prawdziwy sejf. Dane fikcyjne.
import {expect, it} from 'vitest';
import {szybka} from '../support/szybka-sciezka-sejf.mjs';

const W = r => ({ageMonths: 126, ageYears: 10.5, height: 131.5, weight: 26.5, uid: 'm-1', ...r});
const skrot = p => p.advanced.data.measurements.map(w => [w.uid ?? null, w.height, w.boneAgeYears ?? null]);
async function dopnij(wKarcie, wFormularzu, plan = 'pro') {
  const d = await szybka(plan);
  d.draft.advanced.data.measurements = [].concat(wKarcie);
  const {patientId} = await d.save('2026-11-22');
  const przed = JSON.stringify((await d.vault.getPatientVisits(patientId))[0].payload);
  d.draft.advanced.data.measurements = [].concat(wFormularzu);
  d.draft.user.weight = 29.8;
  expect(await d.save('2026-11-23', {choice: {patientId}})).toMatchObject({status: 'saved', patientId});
  const wizyty = await d.vault.getPatientVisits(patientId);
  expect(wizyty.length).toBe(2);
  expect(JSON.stringify(wizyty[1].payload)).toBe(przed); // poprzednia wizyta bez zmian
  expect(wizyty[0].payload.user.weight).toBe(29.8);
  return skrot(wizyty[0].payload);
}

it.each([
  ['PRO, ten sam uid', 'pro', W({boneAgeYears: 9.5}), W(), [['m-1', 131.5, 9.5]]],
  ['PRO, null w formularzu', 'pro', W({boneAgeYears: 9.5}), W({boneAgeYears: null}), [['m-1', 131.5, 9.5]]],
  ['PRO, tekst „9,5” w karcie', 'pro', W({boneAgeYears: '9,5'}), W(), [['m-1', 131.5, 9.5]]],
  ['dawne wiersze bez uid', 'pro', W({uid: undefined, boneAgeYears: 9.5}), W({uid: undefined}), [[null, 131.5, 9.5]]],
  ['bez planu', null, W({uid: undefined, boneAgeYears: 9.5}), W({uid: undefined}), [[null, 131.5, 9.5]]]
])('karta ma wiek kostny, formularz ten sam pomiar bez niego (%s): zostaje', async (_n, plan, karta, form, wynik) => {
  expect(await dopnij(karta, form, plan)).toEqual(wynik);
});

it.each([
  ['wartosc wpisana w formularzu wygrywa, jak dotad', W({boneAgeYears: 9.5}), W({boneAgeYears: 9}), [['m-1', 131.5, 9]]],
  ['formularz ma wiek kostny, karta nie', W(), W({boneAgeYears: 9}), [['m-1', 131.5, 9]]],
  ['0 i 25 w karcie nie sa wiekiem kostnym', [W({boneAgeYears: 0}), W({uid: 'm-2', boneAgeYears: 25})], [W(), W({uid: 'm-2'})], [['m-1', 131.5, null], ['m-2', 131.5, null]]],
  ['inny uid to inny pomiar: oba zostaja', W({boneAgeYears: 9.5}), W({uid: 'm-2'}), [['m-2', 131.5, null], ['m-1', 131.5, 9.5]]]
])('kontrola: %s', async (_n, karta, form, wynik) => {
  expect(await dopnij(karta, form)).toEqual(wynik);
});
