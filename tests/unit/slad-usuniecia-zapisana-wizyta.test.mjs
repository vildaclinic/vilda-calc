import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

// P-SLAD-USUNIECIA: sejf dopisuje przy zapisie ślady usuniętych pomiarów, a formularz ich nie zwraca. „Zakończ wizytę”
// porównuje zapis z formularzem: sam ślad nie jest zmianą, inaczej wizyta zapisywała się drugi raz. Dane fikcyjne.
// Znacznik zapisu: tests/unit/save-status-main-ui-defaults.test.mjs.
const src = readFileSync(new URL('../../vilda_data_import_export.js', import.meta.url), 'utf8');
const klucz = new Function('r', funkcjaZ(src, 'visitArchiveKey') + '\nreturn visitArchiveKey;')({});
const formularz = () => ({ user: { age: 11, height: 138, weight: 29.5 }, advanced: { data: { measurements: [{ ageMonths: 126, height: 131.5, weight: 26.5 }] } } });
const slad = [{ uid: 'm-fikcyjny', ageMonths: 132, height: 134.9, weight: 28, step: 1 }];

it('sam ślad usunięcia nie jest zmianą zapisanej wizyty', () => {
  expect(klucz({ ...formularz(), removedMeasurements: slad })).toBe(klucz(formularz()));
});
it('usunięty albo zmieniony pomiar nadal jest zmianą', () => {
  const bez = formularz(), inny = formularz();
  bez.advanced.data.measurements = []; inny.advanced.data.measurements[0].weight = 27;
  for (const zmieniony of [bez, inny]) expect(klucz({ ...zmieniony, removedMeasurements: slad })).not.toBe(klucz(formularz()));
});
