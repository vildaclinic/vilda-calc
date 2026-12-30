import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-KLIRENS-DATA-BADANIA: prawdziwe VildaDobAge i VildaVisitContext; dane fikcyjne.
const wizyta = patientId => ({ version: 1, patientId, visitId: '61199b78-dca5-42ef-929f-6186c79a2aa1',
  origin: 'explicit', clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T08:00:00Z' });
const dzis = new Date(2026, 5, 17, 12), jutro = new Date(2026, 5, 18, 12);

function klirens({ patientId = null, user = {}, pola = {}, zmien = () => {} } = {}) {
  const fields = { clcrForm: {}, ...Object.fromEntries(Object.entries({ age: '12', ageMonths: '10', weight: '76', height: '168', ...pola })
    .map(([id, value]) => [id, { value }])) };
  const session = new Map(patientId ? [['vildaCurrentPatientId', patientId]] : []);
  const szkic = { visit: wizyta(patientId), user: { age: 12, ageMonths: 10, weight: 76, height: 168, dobISO: '2013-08-10', measuredAtISO: '2026-06-17', ...user } };
  const win = {
    document: { readyState: 'loading', addEventListener() {}, getElementById: id => fields[id] || null },
    sessionStorage: { getItem: key => session.get(key) ?? null },
    VildaVault: { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikcyjne-konto' }) },
    VildaPanelPacjent: { wlasciciel: () => patientId, nieaktualny: () => false },
    VildaPersistence: { readMainSession: () => szkic },
  };
  loadBrowserScript('vilda_visit_context.js', win);
  loadBrowserScript('vilda_dob_age.js', win);
  win.VildaVisitContext.load({ visit: wizyta(patientId) });
  zmien({ win, szkic, fields });
  return teraz => win.VildaDobAge.readMeasuredAtISO(teraz);
}

describe('Klirens zachowuje dzień pomiaru z niezapisanego wpisu tej samej wizyty', () => {
  it.each([null, 'fikcyjna-karta-a'])('niezmieniony pomiar: data zostaje, także następnego dnia (karta: %s)', patientId => {
    const data = klirens({ patientId });
    expect([data(dzis), data(jutro)]).toEqual(['2026-06-17', '2026-06-17']);
  });
  it('masa poprawiona tego samego dnia: ta sama data; następnego dnia: brak daty', () => {
    const data = klirens({ pola: { weight: '77' } });
    expect([data(dzis), data(jutro)]).toEqual(['2026-06-17', null]);
  });
  it.each([
    ['wiek wpisany w Klirensie', { pola: { age: '13' } }],
    ['brak masy i wzrostu', { user: { weight: null, height: null }, pola: { weight: '', height: '' } }],
    ['wpis bez daty urodzenia', { user: { dobISO: undefined } }],
    ['wpis bez daty badania', { user: { measuredAtISO: undefined } }],
    ['data z przyszłości', { user: { measuredAtISO: '2026-06-19' } }],
    ['inna wizyta we wpisie', { zmien: ({ szkic }) => { szkic.visit.visitId = 'c1e2aea8-7e35-49be-b691-beda603793dc'; } }],
    ['wpis innej karty', { zmien: ({ szkic }) => { szkic.visit.patientId = 'inna-karta'; } }],
    ['zablokowany sejf przy wybranej karcie', { patientId: 'fikcyjna-karta-a', zmien: ({ win }) => { win.VildaVault.isUnlocked = () => false; } }],
    ['nieaktualny panel przy wybranej karcie', { patientId: 'fikcyjna-karta-a', zmien: ({ win }) => { win.VildaPanelPacjent.nieaktualny = () => true; } }],
    ['strona bez formularza Klirensu', { zmien: ({ fields }) => { delete fields.clcrForm; } }],
    ['strona z polem daty urodzenia', { zmien: ({ fields }) => { fields.dobInput = { value: '' }; } }],
  ])('nie przypisuje daty: %s', (_, opcje) => expect(klirens(opcje)(dzis)).toBeNull());
});
