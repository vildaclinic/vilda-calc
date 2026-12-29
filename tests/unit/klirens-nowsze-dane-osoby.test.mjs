import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// P-KLIRENS-NOWSZE-DANE: prawdziwa funkcja produkcyjna, wycięta z modułu Klirensu.
const source = readFileSync(new URL('../../inline_kalkulator_klirens_07.js', import.meta.url), 'utf8');
const start = source.indexOf('function newerPersonValues(');
const body = source.slice(start, source.indexOf('\nfunction E(e,t)', start));
const newer = (inputs, person, preservedInputs) =>
  ({ ...vm.runInNewContext(`(${body})`)({ inputs, preservedInputs }, person) });

describe('Klirens — nowsze dane osoby ze wspólnego szkicu', () => {
  it('zmienione i świadomie wyczyszczone wartości zastępują starszą kopię', () => {
    expect(newer({ age: '35', ageMonths: '0', sex: 'M', height: '180', weight: '95' },
      { age: '60', ageMonths: '0', sex: 'F', height: '', weight: '70' }))
      .toEqual({ age: '60', ageMonths: '0', sex: 'F', height: '', weight: '70' });
  });

  it('ta sama liczba zachowuje zapis wpisany w Klirensie', () => {
    expect(newer({ age: '35', ageMonths: '', weight: '90,0', height: '180.0' },
      { age: '35', ageMonths: '0', weight: '90', height: '180' }))
      .toEqual({ age: '35', ageMonths: '', weight: '90,0', height: '180.0' });
  });

  it('puste pole nie jest równe zeru', () => {
    expect(newer({ age: '0', ageMonths: '3', weight: '6' }, { age: '', ageMonths: '0', weight: '' }))
      .toEqual({ age: '', ageMonths: '0', weight: '' });
  });

  it('dni życia znikają tylko po zmianie wieku', () => {
    const before = { age: '0', ageMonths: '0', ageDays: '12', weight: '3.4' };
    expect(newer(before, { age: '0', ageMonths: '0', weight: '3.6' })).not.toHaveProperty('ageDays');
    expect(newer(before, { age: '0', ageMonths: '2', weight: '3.6' }).ageDays).toBe('');
  });
});
