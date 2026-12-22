import fs from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

// Właściciel szkicu sesji nie zależy od planu konta. Dane fikcyjne.
const source = fs.readFileSync(new URL('../../vilda_persistence_adapter.js', import.meta.url), 'utf8');
const shell = fs.readFileSync(new URL('../../vilda_shell.js', import.meta.url), 'utf8');
const storage = () => {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key), key: index => [...map.keys()][index] ?? null, get length() { return map.size; } };
};
function harness(plan, owner) {
  const document = Object.assign(new EventTarget(), { readyState: 'complete', getElementById: () => null, querySelectorAll: () => [] });
  const win = Object.assign(new EventTarget(), { document, sessionStorage: storage(), localStorage: storage(),
    location: { href: 'https://example.test/', pathname: '/' }, setTimeout, clearTimeout, console });
  win.window = win.self = win.top = win.globalThis = win;
  win.VildaGrowthMode = { free: () => plan === 'free', pro: () => plan === 'pro', pending: () => plan === 'pending' };
  win.VildaGrowthHistory = { project: value => value, clean: () => true };
  win.sessionStorage.setItem('vildaCurrentPatientId', 'FICTIONAL-A');
  vm.runInContext(source, vm.createContext(win));
  const adapter = win.VildaPersistence;
  win.sessionStorage.setItem(adapter.KEYS.MAIN_SESSION, JSON.stringify({ ...owner, name: 'Fikcyjna Osoba', user: { weight: 40 }, _vildaGrowthPlan: 'free' }));
  win.sessionStorage.setItem(adapter.KEYS.CLCR_SESSION, JSON.stringify({ version: 2, inputs: { Scr: '1' } }));
  return { win, adapter };
}
const mine = { patientId: 'FICTIONAL-A', visit: { patientId: 'FICTIONAL-A', visitId: 'v' } };
const owners = [[mine, true], [{ patientId: 'FICTIONAL-B' }, false], [{ visit: { patientId: 'FICTIONAL-B' } }, false]];

describe('szkic Klirensu a właściciel sesji głównej', () => {
  it.each(['free', 'pending', 'pro'])('plan %s: szkic innej karty nie wraca, szkic bieżącej karty tak', plan => {
    expect(harness(plan, { patientId: 'FICTIONAL-B' }).adapter.readClcrSession()).toBeNull();
    expect(harness(plan, { visit: { patientId: 'FICTIONAL-B' } }).adapter.readClcrSession()).toBeNull();
    expect(harness(plan, mine).adapter.readClcrSession()).toMatchObject({ inputs: { Scr: '1' } });
  });
  it.each(['pending', 'pro'])('plan %s: odczyt właściciela nie ujawnia treści i nie wiąże edytora z planem', plan => {
    const { adapter } = harness(plan, mine);
    expect(adapter.readMainSession({ strict: true, ownerOnly: true })).toEqual({ patientId: 'FICTIONAL-A', visit: { patientId: 'FICTIONAL-A' } });
    expect(adapter.isGrowthSessionBlocked()).toBe(false);
    expect(adapter.readMainSession()).toBeNull();
  });
  it.each(['free', 'pending', 'pro'])('plan %s: Klirens nie potwierdza karty innej niż karta szkicu', plan => {
    for (const [owner, matches] of owners) {
      const { win, adapter } = harness(plan, owner);
      const global = { VildaPersistence: adapter, sessionStorage: win.sessionStorage,
        VildaVault: { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'konto-fikcyjne' }), onLock() {} } };
      loadBrowserScript('clcr_ui_workflow.js', global);
      global.ClcrVisitSave._setPatientId('FICTIONAL-A');
      expect(global.ClcrVisitSave.getPatientSaveState().status).toBe(matches ? 'checking' : 'error');
    }
  });
  it.each(['free', 'pending', 'pro'])('plan %s: Jednostki lab. nie wiążą wyniku z kartą inną niż karta szkicu', plan => {
    for (const [owner, matches] of owners) {
      const { win } = harness(plan, owner);
      win.a = win;
      const ownerMatches = vm.runInContext(`(${funkcjaZ(shell, 'Sm_labOwnerMatches')})`, win);
      expect(ownerMatches({}, 'FICTIONAL-A')).toBe(matches);
    }
  });
  it('uszkodzony szkic nie potwierdza właściciela', () => {
    const { win, adapter } = harness('free', mine);
    win.sessionStorage.setItem(adapter.KEYS.MAIN_SESSION, '{');
    expect(() => adapter.readMainSession({ strict: true, ownerOnly: true })).toThrow();
    expect(adapter.readClcrSession()).toBeNull();
  });
});
