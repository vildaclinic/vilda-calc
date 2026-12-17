import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// P-MENU-CHIP-BEZ-ZMIAN (2026-12-10): the production patient chip refresh runs with
// a small DOM double that records every write. In a browser, classList.add/remove
// rewrite the class attribute even when nothing changes. The chip's class observers
// (shell header, save source in the frame) then run a full menu refresh with a forced
// layout. This happened for every form event of a loaded visit and every 1.5 s while
// a chart stayed open. The tests check that an unchanged chip is not written, and
// that a changed chip gets exactly the earlier writes and final state. Fictional data.
const source = readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
const slice = (from, to) => {
  const start = source.indexOf(from), end = source.indexOf(to, start);
  if (start < 0 || end < 0) throw new Error('Nie znaleziono produkcyjnego fragmentu: ' + from);
  return source.slice(start, end);
};
// The helper exists only with the change; on the base the same test reaches the old
// chip refresh and shows its writes (measured red there).
const reader = slice('var Cm_directory=null;', 'function Cm_refreshMenuPatient()');
const chipRefresh = slice(source.includes('function Cm_chipEmptyIcon(') ? 'function Cm_chipEmptyIcon(' : 'function Cm_patientChipRefresh(', 'function C(){');
const initials = (() => {
  const start = source.indexOf('function J(e){');
  const end = source.indexOf('}', source.indexOf('return a||"?"', start)) + 1;
  if (start < 0 || end <= start) throw new Error('Nie znaleziono produkcyjnego J().');
  return source.slice(start, end);
})();
const ageLabel = slice('function dt(e,t){', 'function R(){');
const emptyIcon = source.match(/var Se=('[^']*')/)?.[1];
if (!emptyIcon) throw new Error('Nie znaleziono produkcyjnej ikony pustego chipu.');

// Serialization as in a browser: a self-closed SVG child is written out in full.
const serialize = (html) => String(html).replace(/<(\w+)([^<>]*?)\/>/g, '<$1$2></$1>');

function element(log, name, classes = []) {
  const set = new Set(classes);
  let text = '', html = '', display = '';
  const children = {};
  return {
    children,
    classList: {
      contains: (token) => set.has(token),
      add: (...tokens) => { log.push(name + ':class'); tokens.forEach((token) => set.add(token)); },
      remove: (...tokens) => { log.push(name + ':class'); tokens.forEach((token) => set.delete(token)); },
      toggle: () => { throw new Error('toggle() nie jest używane przez chip'); },
      values: () => [...set].sort(),
    },
    style: {
      get display() { return display; },
      set display(value) { log.push(name + ':style'); display = String(value); },
    },
    get textContent() { return text; },
    set textContent(value) { log.push(name + ':text'); text = String(value); },
    get innerHTML() { return html; },
    set innerHTML(value) { log.push(name + ':html'); html = serialize(value); },
    querySelector: (selector) => children[selector] || null,
  };
}

function mount({ guest = false } = {}) {
  const log = [];
  const chip = element(log, 'chip', ['vilda-patient-chip', 'vilda-save-state--saved']);
  const label = element(log, 'label'), icon = element(log, 'icon');
  chip.children['.chip-label'] = label;
  chip.children['.chip-icon'] = icon;
  const value = element(log, 'value'), drawer = element(log, 'drawer');
  const stored = [];
  let patient = null;
  const document = {
    getElementById: (id) => ({ vildaPatientChip: chip, vildaPatientValue: value })[id] || null,
    querySelector: (selector) => selector === '[data-vilda-chrome-drawer-patient-value]' ? drawer : null,
    createElement: () => element([], 'scratch'),
  };
  const window = { VildaGuestMode: guest, VildaSession: { getPatient: () => patient } };
  const refresh = new Function('r', 'o', 'Ce', 'Cm_homePatientPresentation', 'Ae', 'Q',
    `var X="",Se=${emptyIcon};${initials}${ageLabel}${reader}${chipRefresh};return function(){Cm_patientChipRefresh();return X};`)(
    window, document, () => 'fikcyjny-pacjent', () => null, () => null, (value) => stored.push(value),
  );
  return {
    log, stored, refresh,
    set: (next) => { patient = next; },
    view: () => ({ classes: chip.classList.values(), initials: icon.textContent, icon: icon.innerHTML,
      value: value.textContent, drawer: drawer.textContent, label: label.style.display }),
  };
}

const zosia = { name: 'Zosia Fikcyjna', age: 7, ageMonths: 3, sex: 'F' };

describe('P-MENU-CHIP-BEZ-ZMIAN: chip pacjenta nie zapisuje DOM bez zmiany', () => {
  it('po ustaleniu planu odświeża nazwę z sesji także w kalkulatorze bez pól pacjenta', () => {
    const chip = mount();
    const doc = Object.assign(new EventTarget(), { getElementById: () => null });
    // Wszystkie próby odczytu przy otwieraniu strony kończą się jeszcze
    // przed potwierdzeniem dostępu do szkicu przez dynamiczny loader.
    const subscribe = new Function('o', 'r', 'C', 'setTimeout',
      `var Z=false;${slice('function It(){if(!Z){', 'var M=null;')}return It;`)(
      doc, {}, chip.refresh, callback => callback(),
    );
    subscribe();
    expect(chip.view().value).toBe('Brak');
    chip.set(zosia);
    doc.dispatchEvent(new Event('vilda:growth-mode-changed'));
    expect(chip.view().value).toBe(zosia.name);
    chip.set(null);
    doc.dispatchEvent(new Event('vilda:growth-mode-changed'));
    expect(chip.view().value).toBe('Brak');
  });

  it('drugi raz z tym samym pacjentem nie zapisuje nic, a stan jest ten sam', () => {
    const chip = mount();
    chip.set(zosia);
    expect(chip.refresh()).toBe('Zosia Fikcyjna|7 l. 3 mies.|♀');
    const first = chip.view();
    expect(first).toEqual({ classes: ['has-patient', 'vilda-patient-chip', 'vilda-save-state--saved'], initials: 'ZF', icon: '',
      value: 'Zosia Fikcyjna', drawer: 'Zosia Fikcyjna · 7 l. 3 mies. · ♀', label: '' });
    chip.log.length = 0;
    for (let index = 0; index < 5; index++) expect(chip.refresh()).toBe('Zosia Fikcyjna|7 l. 3 mies.|♀');
    expect(chip.log).toEqual([]);
    expect(chip.view()).toEqual(first);
    // The session mirror of the chip (Q) still receives every refresh, as before.
    expect(chip.stored).toEqual(Array(6).fill({ hasPatient: true }));
  });

  // Inverse check: a changed chip keeps the earlier class and text writes, in the same
  // order, so its observers still run. Only the unchanged label style is not rewritten
  // (on the base: 'label:style' first, the rest the same).
  it('zmiana pacjenta zapisuje klasy i teksty jak dotąd, w tej samej kolejności', () => {
    const chip = mount();
    chip.set(zosia);
    chip.refresh();
    chip.log.length = 0;
    chip.set({ ...zosia, ageMonths: 4 });
    expect(chip.refresh()).toBe('Zosia Fikcyjna|7 l. 4 mies.|♀');
    expect(chip.log).toEqual(['chip:class', 'chip:class', 'icon:text', 'value:text', 'drawer:text']);
    expect(chip.view().drawer).toBe('Zosia Fikcyjna · 7 l. 4 mies. · ♀');
  });

  it('pusty chip: ikona zapisana raz, kolejne odświeżenia bez zapisu', () => {
    const chip = mount();
    chip.set(zosia);
    chip.refresh();
    chip.set(null);
    chip.log.length = 0;
    expect(chip.refresh()).toBe('');
    expect(chip.log).toEqual(['chip:class', 'chip:class', 'icon:html', 'value:text', 'drawer:text']);
    const empty = chip.view();
    expect(empty.classes).toEqual(['is-empty', 'vilda-patient-chip', 'vilda-save-state--saved']);
    expect(empty.icon).toBe(serialize(emptyIcon.slice(1, -1)));
    expect([empty.value, empty.drawer]).toEqual(['Brak', '—']);
    chip.log.length = 0;
    chip.refresh();
    chip.refresh();
    expect(chip.log).toEqual([]);
    expect(chip.view()).toEqual(empty);
  });

  it('tryb gościa: etykieta ukryta raz, bez ponownego zapisu stylu', () => {
    const chip = mount({ guest: true });
    chip.set(zosia);
    chip.refresh();
    expect(chip.view().label).toBe('none');
    chip.log.length = 0;
    chip.refresh();
    expect(chip.log).toEqual([]);
  });
});

// A real shell cannot use the unbound session label while the vault is opening.
// A late directory result must also be rejected after the same ID is reselected.
it('menu powłoki odrzuca nazwę z formularza i spóźniony odczyt A po A → B → A', async () => {
  let token = 1, refreshed = 0;
  const resolveRead = [];
  const owner = {userId:'konto-testowe', vault:{
    getPatient:() => new Promise(resolve => { resolveRead.push(resolve); }),
    captureSyncOperationSession:() => 'test',
    assertSyncOperationSession:session => expect(session).toBe('test'),
  }};
  const host = {VildaShell:{getPatientContextToken:() => token}, VildaSession:{getPatient:() => zosia}};
  const read = new Function('r','Ce','Cm_homePatientPresentation','Ch_headerPatient','Cm_menuOwner','Cm_sameMenuOwner','C',
    `${reader}return Cm_selectedPatient;`)(host, () => 'a', () => null, () => null, () => owner, x => x === owner, () => refreshed++);
  expect(read('a')).toBeNull();
  await Promise.resolve();
  token = 3;
  expect(read('a')).toBeNull();
  await Promise.resolve();
  expect(resolveRead).toHaveLength(2);
  resolveRead[1]({patientId:'a',header:{name:'Aktualna A',sex:'F'}});
  await new Promise(resolve => { setImmediate(resolve); });
  expect(read('a')?.name).toBe('Aktualna A');
  resolveRead[0]({patientId:'a',header:{name:'Dawna A',sex:'F'}});
  await new Promise(resolve => { setImmediate(resolve); });
  expect(read('a')?.name).toBe('Aktualna A');
  expect(refreshed).toBe(1);
});
