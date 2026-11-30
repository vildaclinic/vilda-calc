import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, it } from 'vitest';

const source = readFileSync(new URL('../../gh_igf_therapy.js', import.meta.url), 'utf8');
const catalog = readFileSync(new URL('../../vilda_gh_dawka_dane.js', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../../vilda_gh_dawka.js', import.meta.url), 'utf8');
const readyEvent = 'vilda:visit-gh-calculation-changed';
// Synthetic completed outputs of the existing daily, weekly and twice-daily calculator.
const totals = {
  'Omnitrope 10 mg': {weight: 40, perDayMg: 1.2, perWeekMg: 8.4, mgKgDay: 0.03, mgKgWeek: 0.21},
  'Ngenla 24 mg': {weight: 40, perDayMg: 26.4 / 7, perWeekMg: 26.4, mgKgDay: 0.66 / 7, mgKgWeek: 0.66},
  'Increlex 40 mg': {weight: 20, perDayMg: 1.6, perWeekMg: 11.2, mgKgDay: 0.08, mgKgWeek: 0.56},
};

function harness() {
  const listeners = new Map(), docListeners = new Map(), writes = [];
  const fields = Object.fromEntries(['label', 'dose', 'supply'].map(key => [key, {textContent: '', hidden: false}]));
  const container = {hidden: true, children: Object.values(fields), querySelector: selector => fields[selector.match(/visit-(\w+)/)[1]]};
  const document = {readyState: 'loading', getElementById: id => id === 'ghVisitCalculation' ? container : null,
    addEventListener: (event, callback) => docListeners.set(event, callback)};
  const card = {addEventListener: (event, callback, capture) => listeners.set(event + (capture ? '-before' : '-after'), callback)};
  const state = {owner: 'visit-a', result: null, status: null};
  const window = {document, addEventListener() {}, vildaOnReady() {},
    parent: {VildaShell: {captureHomeVisitWriter() {
      const owner = state.owner;
      return owner && {isCurrent: () => owner === state.owner};
    }}},
    VildaDataImportExport: {
      getVisitGhCalculation: () => state.result, getVisitGhCalculationState: () => state.status,
      setVisitGhCalculation(result) {
        writes.push(result); state.result = result; state.status = result ? 'pending' : null;
        docListeners.get(readyEvent)?.();
      }
    }};
  const context = vm.createContext({window, document});
  for (const script of [catalog, engine, source]) vm.runInContext(script, context);
  const ui = window.VildaGhVisitCalculationUI;
  ui.bind(card);
  function render(drug, displayed, {days, split, supplyText = '', program = 'SNP'} = {}) {
    const summary = {querySelector: selector => selector === '.whr-number' ? {textContent: displayed} :
      split ? {textContent: split} : null};
    ui.update({drug, ...totals[drug]},
      program, summary, days, {textContent: supplyText});
  }
  function gesture(id, renderClinicalResult, {trusted = true, value = '1', type = 'input'} = {}) {
    const event = {isTrusted: trusted, type, target: {id, value, valueAsNumber: value ? Number(value) : NaN}};
    listeners.get(type + '-before')(event);
    renderClinicalResult();
    listeners.get(type + '-after')(event);
  }
  return {state, fields, container, writes, render, gesture, refresh: () => docListeners.get(readyEvent)()};
}

it.each([
  ['Omnitrope 10 mg', '1,2 mg/d', 'dobowy', 'SNP'],
  ['Ngenla 24 mg', '26,4 mg/tydz', 'tygodniowy', 'SNP', '3 wstrzyknięcia po 8,8 mg'],
  ['Increlex 40 mg', '2 × 0,8 mg na dobę', 'naPodanie', 'IGF-1']
])('preserves the displayed dose and schedule for %s after a clinical edit', (drug, displayed, schedule, program, split) => {
  const {writes, gesture, render, fields, state, refresh} = harness();
  gesture('therDrug', () => render(drug, displayed, {program, split, days: 30, supplyText: '2 opakowania'}), {type: 'change'});
  const doseText = split ? displayed + ' · ' + split : displayed;
  const {weight: weightKg, ...effectiveDose} = totals[drug];
  expect(writes).toEqual([{version: 1, drug, schedule, program, doseText, weightKg, ...effectiveDose,
    days: 30, supplyText: '2 opakowania'}]);
  expect(fields.label.textContent).toBe('Do zapisu w tej wizycie');
  expect(fields.dose.textContent).toContain(drug + ' · ' + doseText);
  expect(fields.supply.textContent).toContain('30 dni · 2 opakowania');
  state.status = 'saved';
  render('Omnitrope 10 mg', '1,2 mg/d'); // Hydrating working controls cannot replace the recorded result.
  refresh();
  expect(fields.label.textContent).toBe('Obliczenie zapisane w tej wizycie');
  expect(fields.dose.textContent).toContain(doseText);
  expect(writes).toHaveLength(1);
});

it('ignores hydration, the unchanged result, unrelated controls and a replaced or absent encounter', () => {
  const {writes, state, container, gesture, render} = harness();
  const original = () => render('Omnitrope 10 mg', '1,2 mg/d');
  const changed = () => render('Ngenla 24 mg', '26,4 mg/tydz');
  original();
  gesture('therDrug', original, {type: 'change'});
  gesture('therDrug', changed, {type: 'change', trusted: false});
  gesture('manualControlDate', original);
  gesture('therDailyDoseAbs', () => { changed(); state.owner = 'visit-b'; });
  state.owner = null;
  gesture('therDailyDoseAbs', original);
  expect(writes).toEqual([]);
  expect(container.hidden).toBe(true);
});

it('withdraws a pending result when the doctor clears the dose and skips an incomplete calculation', () => {
  const {writes, gesture, render, container} = harness();
  gesture('therDailyDoseAbs', () => render('Omnitrope 10 mg', '1,2 mg/d'));
  gesture('therDailyDoseAbs', () => render('Omnitrope 10 mg', '0,9 mg/d'), {value: ''});
  expect(writes.at(-1)).toBeNull();
  gesture('therDailyDoseAbs', () => render('Nieznany preparat', ''));
  expect(writes.filter(Boolean)).toHaveLength(1);
  expect(container.hidden).toBe(true);
});
