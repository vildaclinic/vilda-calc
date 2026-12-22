import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { oknoZSilnikiem, zrodlo } from '../support/silnik-bmi.mjs';

// P-GABINET-PODSUMOWANIE (2026-12-22): uwagę „u dzieci młodszych niż 2 lata…” wpisuje pełne przeliczenie
// niemowlęcia. Gabinet pokazuje jej kopię obok Podsumowania, także w pustej wizycie, więc bez kompletu pomiarów
// i po zmianie osoby tekst nie może zostać. Cały prawdziwy vilda_update_prep.js; dane fikcyjne.
function strona() {
  const elementy = new Map(['wflReminderBMI', 'wflReminderCole'].map(id => [id, { id, style: {}, textContent: '' }]));
  const okno = oknoZSilnikiem({
    document: { getElementById: id => elementy.get(id) || null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
    computeWflZScore: () => null,
  });
  vm.runInContext(zrodlo('vilda_update_prep.js'), vm.createContext(okno));
  const uwaga = elementy.get('wflReminderBMI');
  okno.vildaUpdatePrepRenderWflMetrics(null, { age: 1, weight: 9.6, height: 76, sex: 'M' });
  expect(uwaga.textContent.replace(/\s/g, ' ')).toContain('u dzieci młodszych niż 2 lata');
  return { okno, uwaga };
}

describe('uwaga dla dzieci młodszych niż 2 lata nie przechodzi na następny formularz', () => {
  it.each([
    ['niekompletny pomiar, np. pusta wizyta starszego dziecka', okno => okno.vildaUpdatePrepHandleIncompleteAnthro(null, {})],
    ['wartość spoza zakresu', okno => okno.vildaUpdatePrepHandleRangeErrors(null, {})],
    ['„Wyczyść” i wczytanie innej osoby', okno => okno.vildaUpdatePrepZerujPochodneBmi()],
  ])('czyści ją %s', (_nazwa, zdarzenie) => {
    const { okno, uwaga } = strona();
    zdarzenie(okno);
    expect(uwaga.textContent).toBe('');
  });
});
