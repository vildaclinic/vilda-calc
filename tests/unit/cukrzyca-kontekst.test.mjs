import fs from 'node:fs';
import { webcrypto } from 'node:crypto';
import { expect, test } from 'vitest';
import { nasluchy } from '../support/powloka-harness.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const script = fs.readFileSync(new URL('../../cukrzyca.js', import.meta.url), 'utf8');
const ratio = 'DIABETES_MEAL_RATIOS';
const settings = 'DIABETES_DOSE_SETTINGS';
const oldSettings = 'DIABETES_DOSE_SETTINGS_LEGACY';
const macros = 'DIABETES_MACRO_BT_DRAFT';

function store() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: key => { values.delete(key); }
  };
}

function fixture() {
  const sessionStorage = store(), localStorage = store();
  let active, token = 0;
  async function open(id, visit, account = 'FICTIONAL-ACCOUNT', auth = {}) {
    const main = { addEventListener() {} };
    const doc = nasluchy({ getElementById: () => main });
    const parent = {
      VildaVault: { isUnlocked: () => !!active, getCurrentUser: () => ({userId:active}) },
      VildaShell: { getPatientContextToken: () => token }, ...auth
    };
    const win = nasluchy({
      sessionStorage, localStorage, parent, frameElement: {},
      navigator: {}, crypto: webcrypto, location: {reload() {}}
    });
    active = account;
    if (account) sessionStorage.setItem('vilda-vault-session-v2', JSON.stringify({userId:account}));
    else sessionStorage.removeItem('vilda-vault-session-v2');
    if (id) sessionStorage.setItem('vildaCurrentPatientId', id);
    else sessionStorage.removeItem('vildaCurrentPatientId');
    loadBrowserScript('vilda_persistence_adapter.js', win);
    const adapter = win.VildaPersistence;
    sessionStorage.setItem(adapter.KEYS.MAIN_SESSION, JSON.stringify({
      visit: { patientId: id, visitId: visit }, user: { weight: 31 }
    }));
    new Function('window', 'document', script.slice(0, script.indexOf('function diabLogWarn(')))(win, doc);
    const calc = win.vildaDiabetesPersistence;
    await new Promise(resolve => { calc.onReady(resolve); });
    return {calc, adapter, main, win, doc};
  }
  return {open, lock: () => {active = null;}, change: () => {token++;}};
}

test.each([ratio, settings, oldSettings, macros])('%s rozdziela konto, kartę, wizytę i tryb bez karty', async key => {
  const {open} = fixture();
  const a = await open('FICTIONAL-A', 'FICTIONAL-VISIT');
  const legacy = { name:'FICTIONAL-UNASSIGNED' };
  const entry = { rows:[{sample:1}] };
  expect(a.adapter.writeModuleJSON(key, legacy)).toBe(true);
  expect(a.calc.readJSON(key)).toBeNull();
  expect(a.calc.writeJSON(key, entry)).toBe(true);
  expect(a.calc.readJSON(key)).toEqual(entry);
  const raw = a.adapter.readModuleRaw(key);
  expect(raw).not.toMatch(/FICTIONAL-(ACCOUNT|A|VISIT)/);
  expect(JSON.parse(raw).unassigned).toEqual(legacy);
  const b = await open('FICTIONAL-B', 'FICTIONAL-VISIT');
  expect(b.calc.readJSON(key)).toBeNull();
  expect(b.calc.writeJSON(key, {rows:[]})).toBe(true);
  expect(b.calc.clearAll().ok).toBe(true);
  expect(b.calc.readJSON(key)).toBeNull();
  for (const other of [
    ['FICTIONAL-A', 'ANOTHER-VISIT'],
    ['FICTIONAL-A', 'FICTIONAL-VISIT', 'OTHER-ACCOUNT'],
    [null, null], [null, 'ANONYMOUS-VISIT'], [null, null, null]
  ]) expect((await open(...other)).calc.readJSON(key)).toBeNull();
  expect((await open('FICTIONAL-A', 'FICTIONAL-VISIT')).calc.readJSON(key)).toEqual(entry);
});

test('zatrzymuje stare zapisy po A → B → A i nie pobiera masy z pól bez właściciela', async () => {
  const {open, change, lock} = fixture();
  const {calc, main, adapter, win} = await open('A', '1');
  adapter.writeShared({weight:99});
  expect(calc.weight()).toBe(31);
  expect(calc.writeJSON(ratio, {sample:1})).toBe(true);
  win.frameElement.hidden = true;
  expect(calc.writeJSON(ratio, {sample:2})).toBe(false);
  change();
  expect(calc.removeKey(ratio)).toBe(false);
  expect(main.inert).toBe(true);
  expect(main.hidden).toBe(true);
  const again = await open('A', '1');
  expect(again.calc.readJSON(ratio)).toEqual({sample:1});
  lock();
  expect(again.calc.readJSON(ratio)).toBeNull();
  expect(again.calc.weight()).toBeNull();
  expect(again.calc.writeJSON(ratio, {sample:3})).toBe(false);
});

test('dwie puste Szybkie ścieżki na tym samym koncie nie dzielą danych ani klucza po samym koncie', async () => {
  const {open, change} = fixture();
  const first = await open(null, null);
  const own = {days:{fictional:{}}};
  expect(first.calc.writeJSON(ratio, own)).toBe(true);
  expect(first.calc.readJSON(ratio)).toEqual(own);
  expect(first.adapter.readModuleRaw(ratio)).toBeNull();
  change();
  const second = await open(null, null);
  expect(second.calc.readJSON(ratio)).toBeNull();
  expect(first.calc.writeJSON(ratio, own)).toBe(false);
  expect(second.calc.writeJSON(macros, own)).toBe(true);
  expect(second.calc.clearAll().ok).toBe(true);
  expect(second.calc.readJSON(macros)).toBeNull();
});

test('zwykły tryb edukacyjny bez karty odtwarza tylko własną tabelę po odświeżeniu', async () => {
  const {open} = fixture();
  const guest = await open(null, null, null);
  expect(guest.calc.writeJSON(ratio, {sample:1})).toBe(true);
  expect((await open(null, null, null)).calc.readJSON(ratio)).toEqual({sample:1});
  expect((await open(null, null)).calc.readJSON(ratio)).toBeNull();
  expect((await open('A', '1')).calc.readJSON(ratio)).toBeNull();
});

test('po odświeżeniu nie odczytuje tabeli przed przywróceniem konta', async () => {
  const {open} = fixture();
  const first = await open('A', '1');
  expect(first.calc.writeJSON(ratio, {sample:1})).toBe(true);
  let ready = false, finish;
  const doc = {addEventListener(type, cb) { if (type === 'vilda:auth-boot-settled') finish = cb; }};
  const pending = open('A', '1', 'FICTIONAL-ACCOUNT', {
    VildaAuthUI: {isBootReady: () => ready},
    VildaVault: {isUnlocked: () => ready, getCurrentUser: () => ({userId:'FICTIONAL-ACCOUNT'})},
    document: doc
  });
  await Promise.resolve();
  expect(finish).toBeTypeOf('function');
  ready = true;
  finish();
  expect((await pending).calc.readJSON(ratio)).toEqual({sample:1});
});

test.each([['A', 'konto'], [null, null]])('odświeża masę tylko w tej samej wizycie (%s, %s)', async (id, account) => {
  const {open} = fixture();
  const {calc, win, doc, adapter, main} = await open(id, 'synthetic-1', account);
  const observed = [];
  calc.onWeightChange(() => observed.push(calc.weight()));
  const saved = adapter.readMainSession();
  saved.user.weight = 37;
  expect(adapter.writeMainSession(saved)).toBe(true);
  win.dispatchEvent({type:'storage', key:adapter.KEYS.MAIN_SESSION});
  expect(observed).toEqual([37]);
  saved.patientId = 'FICTIONAL-OTHER';
  expect(adapter.writeMainSession(saved)).toBe(true);
  doc.dispatchEvent({type:'vilda:session-changed'});
  expect(observed).toEqual([37, null]);
  saved.patientId = id;
  saved.visit.visitId = 'synthetic-2';
  expect(adapter.writeMainSession(saved)).toBe(true);
  win.dispatchEvent({type:'pageshow', persisted:true});
  expect(observed).toEqual([37, null]);
  expect(main.hidden).toBe(true);
  expect(calc.current()).toBe(false);
});
