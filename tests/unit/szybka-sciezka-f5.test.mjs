import { describe, expect, it } from 'vitest';
import { wytnijFunkcje, zrodlo } from './sesja-zapisu-uprzaz.mjs';

// P-SPOZYCIE-F5-WIERSZ (docs/clinical/ALGORITHMS.md): po F5 „Szybka ścieżka” wraca tylko wtedy, gdy odtworzony formularz
// jest tym samym szkicem co w sesji. „Szacowane spożycie” ma wtedy już kopię wcześniejszego pomiaru z „Wzrastania”,
// z jego identyfikatorem i dniem, a sesja mogła jej jeszcze nie mieć. Taka kopia nie jest różnicą.
// Prawdziwa funkcja z vilda_data_import_export.js; dane wyłącznie fikcyjne.
const zrodloDanych = zrodlo('vilda_data_import_export.js');
const fakty = new Function('de', `${wytnijFunkcje(zrodloDanych, 'keptVisitFormFacts')}; return keptVisitFormFacts;`)(structuredClone);
const pomiar = (ageMonths, height, weight, extra) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, ...extra });
const UID = 'm-fikcyjny-120', DZIEN = '2023-06-17';
const biezacy = pomiar(156, 158, 46);
const szkic = (history, measurements = [pomiar(120, 141, 33, { uid: UID, dateISO: DZIEN, boneAgeYears: null })]) => ({
  name: 'Fikcyjny Anonim', user: { sex: 'M', age: 13, ageMonths: 0, height: 158, weight: 46 },
  advanced: { data: { measurements } }, intake: { pal: '1.6', history, estKcalPerDay: null } });
const tenSam = (a, b) => JSON.stringify(fakty(a)) === JSON.stringify(fakty(b));

describe('P-SPOZYCIE-F5-WIERSZ • ten sam szkic „Szybkiej ścieżki” po F5', () => {
  it.each([
    ['identyfikator', { uid: UID }], ['identyfikator i dzień', { uid: UID, dateISO: DZIEN }], ['dzień', { dateISO: DZIEN }], ['same liczby', {}],
  ])('kopia pomiaru z „Wzrastania” w „Spożyciu” nie jest różnicą (%s)', (_, pola) => {
    const po = szkic([pomiar(120, 141, 33, pola), biezacy]);
    expect(tenSam(szkic([biezacy]), po)).toBe(true);
    expect(tenSam(szkic(null), po)).toBe(true);
  });

  it.each([
    ['inna masa', pomiar(120, 141, 34, { uid: UID })],
    ['inny wiek', pomiar(121, 141, 33, { uid: UID })],
    ['inny identyfikator', pomiar(120, 141, 33, { uid: 'm-fikcyjny-inny' })],
    ['inny dzień', pomiar(120, 141, 33, { uid: UID, dateISO: '2023-06-20' })],
    ['dodatkowe pole', pomiar(120, 141, 33, { uid: UID, uwaga: 'fikcyjna' })],
    ['pomiar tylko w „Spożyciu”', pomiar(96, 128, 26, { uid: 'm-fikcyjny-96' })],
  ])('własny wpis w „Spożyciu” nadal odróżnia szkice (%s)', (_, wiersz) => {
    expect(tenSam(szkic([biezacy]), szkic([wiersz, biezacy]))).toBe(false);
  });

  it('kopia ze śladem identyfikatora pomiaru, którego we „Wzrastaniu” już nie ma, jest różnicą', () => {
    expect(tenSam(szkic([biezacy], []), szkic([pomiar(120, 141, 33, { uid: UID }), biezacy], []))).toBe(false);
  });
});
