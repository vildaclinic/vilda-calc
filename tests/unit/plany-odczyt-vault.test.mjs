// P-PLANY-ODCZYT: plany opieki, profil, serie wyników i okresy leczenia jednego pacjenta czytają z magazynu
// tylko notatki tego pacjenta (indeks byPatient). Wynik musi być identyczny z pełnym odczytem bazy —
// tryb „cała baza” udaje magazyn, który pomija patientId (jak chroniona przestrzeń V1).
import { afterEach, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const devices = [];
const clone = value => JSON.parse(JSON.stringify(value));
let serial = 0;
const operation = () => 'fikcyjny-odczyt-planow-' + ++serial;
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key), key: index => [...values.keys()][index] ?? null, get length() { return values.size; } };
}
async function device() {
  const win = { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, localStorage: storage(), sessionStorage: storage(),
    setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {},
    document: { hidden: false, addEventListener() {}, removeEventListener() {} } };
  win.window = win; win.self = win; win.top = win; win.__VILDA_HOME_GABINET_PREVIEW__ = true;
  for (const file of ['vilda_crypto.js', 'vilda_vault.js']) loadBrowserScript(file, win);
  const vault = win.VildaVault, memory = vault.createInMemoryAdapter();
  const state = { whole: false, calls: [] };
  const adapter = new Proxy(memory, { get(target, key) {
    const value = Reflect.get(target, key, target);
    if (key === 'listPatientNotesForUser') {
      return (account, patientId) => {
        state.calls.push(patientId === undefined ? null : patientId);
        return value.call(target, account, state.whole ? undefined : patientId);
      };
    }
    return typeof value === 'function' ? value.bind(target) : value;
  } });
  vault.setStorageAdapter(adapter); devices.push(vault);
  await vault.createUser('Fictional#PlansRead!2026', { iterations: 1000, label: 'Fikcyjny sejf odczytu planów', deferServerContact: true });
  return { vault, state, memory };
}
afterEach(() => devices.splice(0).forEach(vault => vault.lock('fictional-plans-read-complete')));

async function seed(d, firstName) {
  const { patientId } = await d.vault.savePatient({ name: 'Fikcyjna ' + firstName, user: { firstName, lastName: 'Fikcyjna',
    sex: 'F', age: 10, dobISO: '2016-11-03', measuredAtISO: '2026-11-03', height: 139, weight: 30.2 } });
  const before = (await d.vault.getPatient(patientId)).profile, data = clone(before.data);
  data.user.lastName = 'Fikcyjna Profilowa';
  await d.vault.savePatientProfile({ patientId, expectedRevisionId: before.revisionId, data });
  await d.vault.savePatientNote({ patientId, title: 'Fikcyjne TSH', body: '', category: 'wynik-badania', clinicalDateISO: '2026-10-01',
    labResult: { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '2,1 mIU/L', valueNum: 2.1, unit: 'mIU/L', norm: '0,27–4,2 mIU/L' } });
  await d.vault.savePatientNote({ patientId, title: 'Fikcyjna terapia', body: '', clinicalDateISO: '2026-09-01',
    medication: { action: 'start', name: 'Fikcyjny lek ' + firstName, dose: 'Przykładowa dawka testowa' } });
  await d.vault.savePatientNote({ patientId, title: 'Fikcyjna notatka', body: 'Fikcyjny opis.', category: 'general', clinicalDateISO: '2026-08-01' });
  const created = await d.vault.mutateCarePlan({ patientId, operationId: operation(), action: 'create',
    title: 'Fikcyjny plan ' + firstName, goal: 'Fikcyjny cel planu.' });
  expect(created.saved).toBe(true);
  const plan = created.plan || await d.vault.getCarePlan(created.planId);
  const step = await d.vault.mutateCarePlan({ planId: plan.id, patientId, baseRev: plan.rev, operationId: operation(), action: 'addStep',
    step: { title: 'Fikcyjne badanie', kind: 'Badanie', state: 'pending', reminderDateISO: '2026-12-20', description: 'Fikcyjny opis kroku.' } });
  expect(step.saved).toBe(true);
  return patientId;
}
async function read(d, patientId) {
  return clone({ plans: await d.vault.listCarePlans({ patientId }), labs: await d.vault.listPatientLabSeries(patientId),
    periods: await d.vault.listPatientTreatmentPeriods(patientId), patient: await d.vault.getPatient(patientId) });
}

describe('P-PLANY-ODCZYT: reads of one patient', () => {
  it('ask the store only for that patient and return exactly what the whole-base read returns', async () => {
    const d = await device(), anna = await seed(d, 'Anna'), bogna = await seed(d, 'Bogna');
    for (const [patientId, firstName] of [[anna, 'Anna'], [bogna, 'Bogna']]) {
      d.state.whole = false; d.state.calls = [];
      const own = await read(d, patientId);
      expect(d.state.calls.length).toBeGreaterThan(0);
      expect(d.state.calls.every(call => call === patientId)).toBe(true);
      d.state.whole = true;
      expect(await read(d, patientId)).toEqual(own);
      expect(own.plans.map(plan => [plan.patientId, plan.title])).toEqual([[patientId, 'Fikcyjny plan ' + firstName]]);
      expect(own.labs.map(series => series.testKey)).toEqual(['tsh']);
      expect(own.labs[0].points).toHaveLength(1);
      expect(own.periods.map(period => period.drug)).toEqual(['Fikcyjny lek ' + firstName]);
      expect(own.patient.profile.data.user.lastName).toBe('Fikcyjna Profilowa');
    }
  });
  it('keep the whole-base read for every plan list and for a patient id that is not text', async () => {
    const d = await device(), anna = await seed(d, 'Anna'); await seed(d, 'Bogna');
    d.state.calls = [];
    expect((await d.vault.listCarePlans()).map(plan => plan.title).sort()).toEqual(['Fikcyjny plan Anna', 'Fikcyjny plan Bogna']);
    expect(await d.vault.listCarePlans({ patientId: 42 })).toEqual([]);
    expect(d.state.calls).toEqual([null, null]);
    expect((await d.vault.listCarePlans({ patientId: anna })).map(plan => plan.title)).toEqual(['Fikcyjny plan Anna']);
  });
  it('do not return a plan whose patient record is gone', async () => {
    const d = await device(), anna = await seed(d, 'Anna');
    expect(await d.vault.listCarePlans({ patientId: anna })).toHaveLength(1);
    // Only the record disappears; the plan note stays behind, as after an interrupted removal.
    await d.memory.removePatientForUser(d.vault.getCurrentUser().userId, anna);
    expect(await d.vault.listCarePlans({ patientId: anna })).toEqual([]);
    d.state.whole = true;
    expect(await d.vault.listCarePlans({ patientId: anna })).toEqual([]);
  });
});
