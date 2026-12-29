import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// P-KLIRENS-INNA-OSOBA: prawdziwe funkcje produkcyjne, wycięte z modułu zapisu. Dane fikcyjne.
const source = readFileSync(new URL('../../vilda_data_import_export.js', import.meta.url), 'utf8');
const defaults = source.slice(source.indexOf('const RENAL_DEFAULTS='), source.indexOf('\n', source.indexOf('const RENAL_DEFAULTS=')));
const start = source.indexOf('const renalPersonText=');
const body = source.slice(start, source.indexOf('// Start saves the renal draft without showing it.', start));
const pytania = [];
const { zmieniona, pytaj, badania, wyczysc } = vm.runInNewContext(`${defaults}\n${body}
  ({ zmieniona:renalPersonChanged, pytaj:confirmOtherRenalPerson, badania:hasRenalSpecimen, wyczysc:clearedRenalDraft })`,
{ r: { confirm: tekst => { pytania.push(tekst); return true; } } });

const ADAM = { fullName: 'Fikcyjny Adam', sex: 'M', age: '35', ageMonths: '0' };
const PUSTY = { fullName: 'Fikcyjny Adam', age: '35', ageMonths: '0', ageDays: '', sex: 'M', weight: '95', height: '180', formulaPicker: 'egfr',
  Scr: '', ScrUnit: 'mg/dl', suspectedAKI: false, creatinineState: 'unknown', CA_collectionHours: '24', CA_inputMode: 'concentration' };

describe('Klirens — wyniki poprzedniej osoby przy zapisie na innej stronie', () => {
  it('o osobie świadczy nazwisko, płeć i wiek, a puste pole nie jest zmianą', () => {
    expect(zmieniona(ADAM, { ...ADAM, fullName: ' fikcyjny  adam ', age: 35, ageMonths: 0 }, true)).toBe(false);
    expect(zmieniona(ADAM, { ...ADAM, fullName: 'Fikcyjna Ewa' }, true)).toBe(true);
    expect(zmieniona(ADAM, { ...ADAM, sex: 'F' }, true)).toBe(true);
    expect(zmieniona(ADAM, { ...ADAM, age: 60 }, true)).toBe(true);
    expect(zmieniona(ADAM, { ...ADAM, age: 60 }, false)).toBe(false);
    expect(zmieniona({ ...ADAM, fullName: '' }, ADAM, true)).toBe(false);
    expect(zmieniona(ADAM, { fullName: '', sex: 'M', age: 0, ageMonths: 0 }, true)).toBe(false);
  });

  it('sam wybrany wzór i wartości domyślne nie są badaniem', () => {
    expect(badania({ inputs: PUSTY })).toBe(false);
    expect(badania({ inputs: { ...PUSTY, Scr: '1' } })).toBe(true);
    expect(badania({ inputs: PUSTY, preservedInputs: { ACR_reported: '<0,5' } })).toBe(true);
  });

  it('czyszczenie zostawia osobę, wzór i jednostki; reszta pól wraca do wartości domyślnych', () => {
    const po = wyczysc({ version: 2, selectedFormula: 'egfr', summary: { clcr: [{ text: 'G1' }] },
      inputs: { ...PUSTY, Scr: '1', suspectedAKI: true, creatinineState: 'stable', ScrAssay: 'not_idms', ageDays: '3' }, preservedInputs: { S_Na: '140' } });
    expect(po).toEqual({ version: 2, selectedFormula: 'egfr', summary: { clcr: [], elec: [], stone: [], ktv: [] },
      inputs: { fullName: 'Fikcyjny Adam', age: '35', ageMonths: '0', sex: 'M', weight: '95', height: '180', formulaPicker: 'egfr',
        ScrUnit: 'mg/dl', CA_inputMode: 'concentration' }, preservedInputs: {} });
  });

  it('pytanie podaje obie osoby', () => {
    expect(pytaj(ADAM, { fullName: 'Zmyślona Ewa', sex: 'F', age: 2, ageMonths: 5 })).toBe(true);
    expect(pytania).toEqual(['Zmieniono dane osoby. W „Klirensie” są wyniki badań wpisane wcześniej.\n\n'
      + 'Wcześniej: Fikcyjny Adam, mężczyzna, 35 l.\nTeraz: Zmyślona Ewa, kobieta, 2 l. 5 mies.\n\n'
      + 'Czy wyczyścić te wyniki?\nOK – to inna osoba, wyczyść.\nAnuluj – to ta sama osoba, zostaw.']);
  });
});
