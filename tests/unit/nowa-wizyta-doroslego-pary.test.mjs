import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// Nowa wizyta czyści masę, wzrost i obwody z poprzedniej wizyty (custom-fixes.js). Gdy archiwizacja pomiaru
// powiązała już wiersze „Wzrastania” i „Szacowanego spożycia energii”, czyszczenie nie może zerować tej drugiej
// tabeli: rozerwana para blokuje zapis wizyty. Przepływ w przeglądarce:
// tests/e2e/gabinet-wizyta-doroslego-zapis.spec.mjs. Dane wyłącznie fikcyjne.
const source = fs.readFileSync(new URL('../../custom-fixes.js', import.meta.url), 'utf8');
const start = source.indexOf('if(direct&&visit&&statusChoiceCurrent()){\n  // The archive above');
const end = source.indexOf('// P-WIEK-NOWY-POMIAR: pola nowej wizyty od razu', start);
const code = source.slice(start, end);

function run({ fields, pairs, guard, failOn, presence } = {}) {
  const events = [], removed = [];
  const window = {};
  if (guard !== undefined) window.__vildaSuspendIntakeUserReset = guard;
  if (pairs !== undefined) window.vildaCurrentGrowthHistoryRestore = () => pairs === null ? null : { createdPairs: Array(pairs).fill({}), presence };
  const elements = Object.fromEntries(Object.entries(fields).map(([id, value]) => [id, {
    value,
    dispatchEvent(event) {
      events.push([id, event.type, this.value, window.__vildaSuspendIntakeUserReset === true]);
      if (failOn === id) throw new Error('fikcyjny błąd nasłuchu');
    },
  }]));
  const document = {
    getElementById: id => elements[id] || null,
    querySelector: selector => ({ remove: () => removed.push(selector) }),
  };
  const Event = class { constructor(type, init) { this.type = type; expect(init).toEqual({ bubbles: true }); } };
  let error = null;
  try {
    new Function('window', 'document', 'Event', 'direct', 'visit', 'statusChoiceCurrent', code)(
      window, document, Event, true, {}, () => true);
  } catch (caught) { error = caught; }
  return { events, removed, window, error, values: Object.fromEntries(Object.entries(elements).map(([id, el]) => [id, el.value])) };
}

const ADULT = { weight: '', height: '165', waistCm: '82', hipCm: '95' };
const CURRENT_ROW = '#intakeMeasurements .measure-row-intake[data-locked="true"]';

describe('Nowa wizyta: programowe czyszczenie pomiarów a powiązana historia spożycia', () => {
  it('wycinek pochodzi z produkcyjnej obsługi „Nowej wizyty”', () => {
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
  });

  it('przy powiązanych pomiarach zdarzenia idą z wstrzymanym zerowaniem spożycia, a znika tylko wiersz bieżący', () => {
    const result = run({ fields: ADULT, pairs: 5 });
    expect(result.error).toBeNull();
    expect(result.values).toEqual({ weight: '', height: '', waistCm: '', hipCm: '' });
    expect(result.events).toEqual(['height', 'waistCm', 'hipCm'].flatMap(id => [[id, 'input', '', true], [id, 'change', '', true]]));
    expect(result.removed).toEqual([CURRENT_ROW]);
    expect(result.window.__vildaSuspendIntakeUserReset).toBeUndefined();
  });

  it.each([[true], [false]])('przywraca zastany stan wstrzymania (%s), także gdy nasłuch zgłosi błąd', guard => {
    expect(run({ fields: ADULT, pairs: 1, guard }).window.__vildaSuspendIntakeUserReset).toBe(guard);
    const failed = run({ fields: ADULT, pairs: 1, guard, failOn: 'height' });
    expect(failed.error).toBeInstanceOf(Error);
    expect(failed.window.__vildaSuspendIntakeUserReset).toBe(guard);
  });

  it.each([['brak par', 0], ['brak potwierdzonego wczytania', null], ['strona bez kalkulatora', undefined]])(
    'bez powiązanych pomiarów zostaje dotychczasowe działanie: %s', (_name, pairs) => {
      const result = run({ fields: ADULT, pairs });
      expect(result.events.map(event => event[3])).toEqual(Array(6).fill(false));
      expect(result.removed).toEqual([]);
      expect(result.window).not.toHaveProperty('__vildaSuspendIntakeUserReset');
    });

  // Starszy zapis bez historii spożycia: w tabeli są tylko wiersze utworzone przez aplikację.
  it.each([[false], [true]])('zapis bez historii spożycia (historia wzrastania: %s) zachowuje wiersz poprzedniego pomiaru', advanced => {
    const result = run({ fields: ADULT, pairs: 0, presence: { advanced, intake: false } });
    expect(result.error).toBeNull();
    expect(result.events.map(event => event[3])).toEqual(Array(6).fill(true));
    expect(result.removed).toEqual([CURRENT_ROW]);
    expect(result.window.__vildaSuspendIntakeUserReset).toBeUndefined();
  });

  it.each([[false], [true]])('zapis z własną historią spożycia bez par (historia wzrastania: %s) działa jak dotąd', advanced => {
    const result = run({ fields: ADULT, pairs: 0, presence: { advanced, intake: true } });
    expect(result.events.map(event => event[3])).toEqual(Array(6).fill(false));
    expect(result.removed).toEqual([]);
    expect(result.window).not.toHaveProperty('__vildaSuspendIntakeUserReset');
  });

  it('dziecko ma te pola już puste: nie ma zdarzeń i wiersz bieżący zostaje', () => {
    const result = run({ fields: { weight: '', height: '', waistCm: '', hipCm: '' }, pairs: 5 });
    expect(result.events).toEqual([]);
    expect(result.removed).toEqual([]);
  });
});
