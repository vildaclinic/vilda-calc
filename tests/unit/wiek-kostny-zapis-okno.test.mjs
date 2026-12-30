// P-WIEK-KOSTNY-ZAPIS: czy pytanie „Ktoś inny zmienił ten rekord po wczytaniu danych” nazywa wiek kostny. Prawdziwe Gh1/Gh4 z vilda_auth_ui.js.
import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';
import {funkcjaZ} from '../support/silnik-bmi.mjs';

const src = readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const nazwy = ['wiekLataMianownik', 'Le', 'conflictDay', 'conflictMonths', 'conflictMeasurement', 'conflictList', 'conflictDetails', 'Gh4', 'Gh1', 'GhBa', 'GhL'];
const Gh1 = new Function(nazwy.map(n => funkcjaZ(src, n)).join('\n') + '\nreturn Gh1;')();
const w = (r = {}) => ({ageMonths: 126, height: 131.5, weight: 26.5, ...r});
const zmieniony = (pomiar, wZapisie, gdzie = 'advanced') => Gh1({gdzie, rodzaj: 'zmieniony', pomiar, wZapisie});

it('sam wiek kostny: oba opisy sie roznia i go nazywaja', () => {
  expect(zmieniony(w({boneAgeYears: 9.5}), w())).toBe('poprawiony gdzie indziej: wiek 10 lat 6 mies., wzrost 131.5 cm, masa 26.5 kg, wiek kostny 9,5 l. '
    + '(wzrastanie, tryb zaawansowany) — w formularzu: wiek 10 lat 6 mies., wzrost 131.5 cm, masa 26.5 kg, bez wieku kostnego');
  expect(zmieniony(w({boneAgeYears: null}), w({boneAgeYears: '9,5'}))).toContain('bez wieku kostnego (wzrastanie, tryb zaawansowany) — w formularzu: wiek 10 lat 6 mies., wzrost 131.5 cm, masa 26.5 kg, wiek kostny 9,5 l.');
  expect(zmieniony(w({boneAgeYears: 9.5}), w({boneAgeYears: 9}))).toMatch(/wiek kostny 9,5 l\. .* w formularzu: .*wiek kostny 9 l\.$/);
});
it('dopisany pomiar z wiekiem kostnym: wiek kostny w opisie', () => {
  expect(Gh1({gdzie: 'growthBasic', rodzaj: 'dodany', pomiar: w({boneAgeYears: 9.5})}))
    .toBe('dopisany gdzie indziej: wiek 10 lat 6 mies., wzrost 131.5 cm, masa 26.5 kg, wiek kostny 9,5 l. (wzrastanie, tryb podstawowy)');
});
it('pomiar, ktory w formularzu pokazuje tylko punkt GH z innym wiekiem kostnym: obie wartosci', () => {
  expect(Gh1({gdzie: 'advanced', rodzaj: 'dodany', pomiar: w({boneAgeYears: 9.5}), wPunkcie: {boneAgeYears: 8.4}}))
    .toBe('poprawiony gdzie indziej: wiek 10 lat 6 mies., wzrost 131.5 cm, masa 26.5 kg, wiek kostny 9,5 l. (wzrastanie, tryb zaawansowany)'
      + ' — w formularzu: punkt leczenia GH, wiek kostny 8,4 l.');
});
it('P-GH-KOREKTA-WIZYTY: pomiar poprawiony gdzie indziej, a w formularzu tylko w punkcie GH: obie wartosci', () => {
  expect(Gh1({gdzie: 'advanced', rodzaj: 'dodany', pomiar: w({height: 130, dateISO: '2026-06-17'}), punktWFormularzu: w({dateISO: '2026-06-17'})}))
    .toBe('poprawiony gdzie indziej: wiek 10 lat 6 mies., wzrost 130 cm, masa 26.5 kg, dzień pomiaru 17.06.2026 (wzrastanie, tryb zaawansowany)'
      + ' — w formularzu, w punkcie leczenia GH: wiek 10 lat 6 mies., wzrost 131.5 cm, masa 26.5 kg, dzień pomiaru 17.06.2026');
});
it('kontrola: bez wieku kostnego po obu stronach tekst jest dokladnie jak dotad', () => {
  expect(zmieniony(w({height: 131.9, boneAgeYears: 0}), w())).toBe('poprawiony gdzie indziej: wiek 10 lat 6 mies., wzrost 131.9 cm, masa 26.5 kg '
    + '(wzrastanie, tryb zaawansowany) — w formularzu: wiek 10 lat 6 mies., wzrost 131.5 cm, masa 26.5 kg');
  expect(Gh1({gdzie: 'advanced', rodzaj: 'dodany', pomiar: w()}))
    .toBe('dopisany gdzie indziej: wiek 10 lat 6 mies., wzrost 131.5 cm, masa 26.5 kg (wzrastanie, tryb zaawansowany)');
});
