import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// Nowa wizyta czyści masę, wzrost i obwody z poprzedniej wizyty (custom-fixes.js). To czynność aplikacji, nie edycja
// lekarza, więc nie zeruje „Szacowanego spożycia energii”: wcześniejsze pomiary zostają, a rozerwana para z tabelą
// „Wzrastania” nie blokuje zapisu wizyty. Przepływ w przeglądarce:
// tests/e2e/gabinet-wizyta-doroslego-zapis.spec.mjs. Dane wyłącznie fikcyjne.
const source = fs.readFileSync(new URL('../../custom-fixes.js', import.meta.url), 'utf8');
const start = source.lastIndexOf('if(direct&&visit&&statusChoiceCurrent()){',
  source.indexOf('["weight","height","waistCm","hipCm"].forEach'));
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
    'historia spożycia zostaje także bez powiązanych pomiarów: %s', (_name, pairs) => {
      const result = run({ fields: ADULT, pairs });
      expect(result.error).toBeNull();
      expect(result.events.map(event => event[3])).toEqual(Array(6).fill(true));
      expect(result.removed).toEqual([CURRENT_ROW]);
      expect(result.window.__vildaSuspendIntakeUserReset).toBeUndefined();
    });

  // Starszy zapis bez historii spożycia: w tabeli są tylko wiersze utworzone przez aplikację.
  it.each([[false], [true]])('zapis bez historii spożycia (historia wzrastania: %s) zachowuje wiersz poprzedniego pomiaru', advanced => {
    const result = run({ fields: ADULT, pairs: 0, presence: { advanced, intake: false } });
    expect(result.error).toBeNull();
    expect(result.events.map(event => event[3])).toEqual(Array(6).fill(true));
    expect(result.removed).toEqual([CURRENT_ROW]);
    expect(result.window.__vildaSuspendIntakeUserReset).toBeUndefined();
  });

  // P-SPOZYCIE-DOROSLY, „Zachowuj u dorosłych”: wcześniej taka tabela była opróżniana.
  it.each([[false], [true]])('zapis z własną historią spożycia bez par (historia wzrastania: %s) zachowuje wcześniejsze pomiary', advanced => {
    const result = run({ fields: ADULT, pairs: 0, presence: { advanced, intake: true } });
    expect(result.error).toBeNull();
    expect(result.events.map(event => event[3])).toEqual(Array(6).fill(true));
    expect(result.removed).toEqual([CURRENT_ROW]);
    expect(result.window.__vildaSuspendIntakeUserReset).toBeUndefined();
  });

  it('dziecko ma te pola już puste: nie ma zdarzeń i wiersz bieżący zostaje', () => {
    const result = run({ fields: { weight: '', height: '', waistCm: '', hipCm: '' }, pairs: 5 });
    expect(result.events).toEqual([]);
    expect(result.removed).toEqual([]);
  });
});
