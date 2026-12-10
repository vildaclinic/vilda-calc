import { describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-PLANY-ODCZYT (2026-12-10): widok planow w karcie jednego pacjenta czyta pelny katalog pacjentow
// (vault.listPatients, pelny odczyt bazy) tylko przy pierwszym wczytaniu. Kolejne odswiezenia listy planow,
// np. po zapisie kroku z przypomnieniem, uzywaja go ponownie. Okno "Dodaj plan opieki" otwiera sie od razu,
// a katalog do wyszukiwarki pacjentow odswieza sie w tle. Pelny widok planow (bez patientId) czyta katalog
// przy kazdym odswiezeniu, jak dotad. Dane wylacznie fikcyjne.

const settle = () => new Promise(resolve => { setTimeout(resolve, 0); });

function view(mountOptions) {
  const doc = atrapaDokumentu(), createElement = doc.createElement;
  doc.createElement = tag => {
    const element = createElement(tag), query = element.querySelector.bind(element);
    element.scrollTop = 0; element.scrollIntoView = () => {};
    Object.defineProperty(element, 'parentElement', { get: () => element.parentNode });
    element.dataset = new Proxy({}, { set(target, key, value) { target[key] = value; element.setAttribute('data-' + key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase()), value); return true; } });
    element.querySelector = selector => selector === 'input:not([type=checkbox]):not([type=radio]),textarea,select'
      ? element.querySelectorAll('input,textarea,select').find(input => input.type !== 'checkbox' && input.type !== 'radio') || null
      : query(selector);
    if (tag === 'dialog') { element.showModal = () => { element.open = true; }; element.close = () => { element.open = false; }; }
    if (tag === 'form') element.reportValidity = () => true;
    return element;
  };
  doc.removeEventListener = () => {};
  const host = doc.createElement('div'); doc.body.appendChild(host);
  const patientId = 'fictional-plans-read-patient';
  const plan = { id: 'fictional-plans-read-plan', patientId, title: 'Fikcyjny plan', status: 'active',
    steps: [{ id: 'fictional-plans-read-step', title: 'Fikcyjny krok', kind: 'Badanie', state: 'pending' }], log: [], rev: 1 };
  let directory = [{ patientId, firstName: 'Fikcyjna', lastName: 'Pacjentka' }];
  const vault = {
    isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fictional-plans-read-account' }),
    listCarePlans: vi.fn(async () => [structuredClone(plan)]),
    listPatients: vi.fn(async () => structuredClone(directory)),
  };
  const win = { document: doc, VildaVault: vault, setTimeout, clearTimeout, crypto: globalThis.crypto, matchMedia: () => ({ matches: false }) };
  loadBrowserScript('vilda_care_plans.js', win);
  const options = { vault, full: true };
  if (mountOptions.patient) options.patientId = patientId;
  const controller = win.VildaCarePlans.mount(host, options);
  return { doc, host, vault, controller, patientId, setDirectory: next => { directory = next; } };
}

describe('P-PLANY-ODCZYT: katalog pacjentow w widoku planow jednego pacjenta', () => {
  it('karta pacjenta czyta katalog tylko przy pierwszym wczytaniu, a liste planow przy kazdym odswiezeniu', async () => {
    const d = view({ patient: true }); await settle();
    expect(d.vault.listCarePlans).toHaveBeenCalledTimes(1);
    expect(d.vault.listCarePlans).toHaveBeenLastCalledWith({ patientId: d.patientId });
    expect(d.vault.listPatients).toHaveBeenCalledTimes(1);
    await d.controller.refresh(); await d.controller.refresh(); await settle();
    expect(d.vault.listCarePlans).toHaveBeenCalledTimes(3);
    expect(d.vault.listPatients).toHaveBeenCalledTimes(1);
    expect(d.host.textContent).toContain('Fikcyjny plan');
    d.controller.destroy();
  });

  it('pelny widok planow nadal czyta katalog przy kazdym odswiezeniu', async () => {
    const d = view({ patient: false }); await settle();
    await d.controller.refresh(); await d.controller.refresh(); await settle();
    expect(d.vault.listCarePlans).toHaveBeenCalledTimes(3);
    expect(d.vault.listCarePlans).toHaveBeenLastCalledWith({});
    expect(d.vault.listPatients).toHaveBeenCalledTimes(3);
    d.controller.destroy();
  });

  it('"Dodaj plan" w karcie pacjenta otwiera okno od razu i odswieza katalog w tle', async () => {
    const d = view({ patient: true }); await settle();
    d.setDirectory([{ patientId: d.patientId, firstName: 'Fikcyjna', lastName: 'Pacjentka' },
      { patientId: 'fictional-plans-read-second', firstName: 'Druga', lastName: 'Fikcyjna' }]);
    d.controller.create();
    expect(d.doc.body.querySelector('.vcp-form')).toBeTruthy();
    expect(d.vault.listPatients).toHaveBeenCalledTimes(1);
    await settle();
    expect(d.vault.listPatients).toHaveBeenCalledTimes(2);
    expect(d.doc.body.querySelector('.vcp-form')).toBeTruthy();
    d.controller.destroy();
  });

  it('nieudane odswiezenie katalogu w tle nie zamyka okna', async () => {
    const d = view({ patient: true }); await settle();
    d.vault.listPatients.mockImplementationOnce(async () => { throw new Error('fikcyjny blad odczytu'); });
    d.controller.create(); await settle();
    expect(d.vault.listPatients).toHaveBeenCalledTimes(2);
    expect(d.doc.body.querySelector('.vcp-form')).toBeTruthy();
    d.controller.destroy();
  });
});
