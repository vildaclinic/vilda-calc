// P-PRZYPOMNIENIA-KARTA: okno przypomnień otwarte z Karty pacjenta czyta terminy tylko tego pacjenta.
// listPatientNotesDueForPatient musi zwrócić dokładnie to, co listPatientNotesDueByDate zawężone do tego pacjenta,
// i pytać magazyn tylko o jego notatki oraz jego kartę. Dane wyłącznie fikcyjne.
import { afterEach, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const devices = [];
const clone = value => JSON.parse(JSON.stringify(value));
const FAR = '9999-12-31T23:59:59.999Z';
let serial = 0;
const operation = () => 'fikcyjny-odczyt-przypomnien-' + ++serial;
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key), key: index => [...values.keys()][index] ?? null, get length() { return values.size; } };
}
function day(offset) {
  const date = new Date(); date.setDate(date.getDate() + offset);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
async function device() {
  const win = { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, localStorage: storage(), sessionStorage: storage(),
    setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {},
    document: { hidden: false, addEventListener() {}, removeEventListener() {} } };
  win.window = win; win.self = win; win.top = win; win.__VILDA_HOME_GABINET_PREVIEW__ = true;
  for (const file of ['vilda_crypto.js', 'vilda_vault.js']) loadBrowserScript(file, win);
  const vault = win.VildaVault, memory = vault.createInMemoryAdapter();
  const state = { notes: [], patients: [], snapshots: [] };
  const adapter = new Proxy(memory, { get(target, key) {
    const value = Reflect.get(target, key, target);
    if (typeof value !== 'function') return value;
    return (...args) => {
      if (key === 'listPatientNotesForUser') state.notes.push(args[1] === undefined ? null : args[1]);
      if (key === 'getPatientForUser') state.patients.push(args[1]);
      if (key === 'listPatientsForUser') state.patients.push(null);
      if (key === 'listSnapshotsForUser') state.snapshots.push(args[1]);
      return value.apply(target, args);
    };
  } });
  vault.setStorageAdapter(adapter); devices.push(vault);
  await vault.createUser('Fictional#RemindersCard!2026', { iterations: 1000, label: 'Fikcyjny sejf przypomnień karty', deferServerContact: true });
  return { vault, state, memory, reset() { state.notes = []; state.patients = []; state.snapshots = []; } };
}
afterEach(() => devices.splice(0).forEach(vault => vault.lock('fictional-reminders-card-complete')));

async function seed(d, firstName) {
  const { patientId } = await d.vault.savePatient({ name: 'Fikcyjna ' + firstName, user: { firstName, lastName: 'Fikcyjna',
    sex: 'F', age: 10, dobISO: '2016-11-03', measuredAtISO: '2026-11-03', height: 139, weight: 30.2 } });
  const note = fields => d.vault.savePatientNote({ patientId, body: 'Fikcyjny opis.', ...fields, title: firstName + ' ' + fields.title });
  await note({ title: 'przyszłe', category: 'reminder-task', dueDateISO: day(5) });
  await note({ title: 'zaległe', category: 'reminder-contact', dueDateISO: day(-4) });
  await note({ title: 'dziś', category: 'followup', dueDateISO: day(0) });
  const done = await note({ title: 'wykonane', category: 'reminder-task', dueDateISO: day(2) });
  await d.vault.completePatientNote(done.id);
  const missed = await note({ title: 'nie zgłosił się', category: 'followup', dueDateISO: day(-1) });
  await d.vault.noShowPatientNote(missed.id);
  await note({ title: 'gabinet wczoraj', category: 'clinic', dueDateISO: day(-1) });
  await note({ title: 'gabinet jutro', category: 'clinic', dueDateISO: day(1), dueTime: '10:00', durationMin: 20 });
  await note({ title: 'nieobecność', category: 'absence', dueDateISO: day(3) });
  await note({ title: 'wynik', body: '', category: 'wynik-badania', dueDateISO: day(10) });
  await note({ title: 'bez terminu', category: 'general' });
  await note({ title: 'za rok', category: 'reminder-exam', dueDateISO: day(400) });
  const created = await d.vault.mutateCarePlan({ patientId, operationId: operation(), action: 'create',
    title: 'Fikcyjny plan ' + firstName, goal: 'Fikcyjny cel planu.' });
  expect(created.saved).toBe(true);
  const plan = created.plan || await d.vault.getCarePlan(created.planId);
  const step = await d.vault.mutateCarePlan({ planId: plan.id, patientId, baseRev: plan.rev, operationId: operation(), action: 'addStep',
    step: { title: 'Fikcyjne badanie', kind: 'Badanie', state: 'pending', reminderDateISO: day(6), description: 'Fikcyjny opis kroku.' } });
  expect(step.saved).toBe(true);
  return patientId;
}
async function seedAll(d) {
  const anna = await seed(d, 'Anna'), bogna = await seed(d, 'Bogna');
  await d.vault.savePatientNote({ patientId: d.vault.ACTIVITY_PATIENT_ID, title: 'Fikcyjna aktywność', body: 'x', category: 'reminder-task', dueDateISO: day(2) });
  await d.vault.savePatientNote({ patientId: d.vault.EXTERNAL_PATIENT_ID, externalName: 'Fikcyjna Osoba', title: 'Fikcyjna sprawa spoza bazy',
    body: 'x', category: 'reminder-contact', dueDateISO: day(3) });
  return { anna, bogna };
}
const own = (groups, patientId) => groups.filter(group => group.patientId === patientId && !group.isActivity && !group.isExternal);

describe('P-PRZYPOMNIENIA-KARTA: future reminders of one patient', () => {
  it('return exactly the whole-base groups of that patient for every cutoff', async () => {
    const d = await device(), { anna, bogna } = await seedAll(d);
    for (const [patientId, firstName] of [[anna, 'Anna'], [bogna, 'Bogna']]) {
      for (const cutoff of [FAR, undefined, day(2) + 'T23:59:59.999Z']) {
        const expected = clone(own(await d.vault.listPatientNotesDueByDate(cutoff), patientId));
        d.reset();
        const actual = clone(await d.vault.listPatientNotesDueForPatient(patientId, cutoff));
        expect(actual).toEqual(expected);
        // Only this patient's notes, record and visits are read from the store.
        expect(d.state.notes.length).toBeGreaterThan(0);
        expect(d.state.notes.every(call => call === patientId)).toBe(true);
        expect(d.state.patients.every(call => call === patientId)).toBe(true);
        expect(d.state.snapshots.every(call => call === patientId)).toBe(true);
      }
      const titles = (await d.vault.listPatientNotesDueForPatient(patientId, FAR))[0].notes.map(note => note.title);
      expect(titles).toEqual(expect.arrayContaining([firstName + ' zaległe', firstName + ' dziś', firstName + ' przyszłe', firstName + ' za rok']));
      for (const hidden of ['wykonane', 'nie zgłosił się', 'gabinet wczoraj', 'nieobecność', 'bez terminu']) expect(titles).not.toContain(firstName + ' ' + hidden);
      expect(titles.some(title => title.startsWith(firstName === 'Anna' ? 'Bogna' : 'Anna'))).toBe(false);
    }
  });
  it('keep the whole-base read for activity and outside-base entries and reject a missing patient id', async () => {
    const d = await device();
    await seedAll(d);
    for (const id of [d.vault.ACTIVITY_PATIENT_ID, d.vault.EXTERNAL_PATIENT_ID]) {
      expect(clone(await d.vault.listPatientNotesDueForPatient(id, FAR))).toEqual(clone(await d.vault.listPatientNotesDueByDate(FAR)));
    }
    for (const id of ['', null, undefined, 42]) await expect(d.vault.listPatientNotesDueForPatient(id, FAR)).rejects.toThrow('brak patientId');
  });
  it('skip a patient whose record is gone, as the whole-base read does', async () => {
    const d = await device(), { anna } = await seedAll(d);
    expect(await d.vault.listPatientNotesDueForPatient(anna, FAR)).toHaveLength(1);
    // Only the record disappears; the notes stay behind, as after an interrupted removal.
    await d.memory.removePatientForUser(d.vault.getCurrentUser().userId, anna);
    expect(own(await d.vault.listPatientNotesDueByDate(FAR), anna)).toEqual([]);
    expect(await d.vault.listPatientNotesDueForPatient(anna, FAR)).toEqual([]);
  });
  it('require an unlocked vault', async () => {
    const d = await device(), { anna } = await seedAll(d);
    d.vault.lock('fictional-reminders-card-locked');
    await expect(d.vault.listPatientNotesDueForPatient(anna, FAR)).rejects.toThrow('Zaloguj');
  });
});
