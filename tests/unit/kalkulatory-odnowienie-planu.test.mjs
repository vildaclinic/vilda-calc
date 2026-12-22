import fs from 'node:fs';
import { beforeAll, expect, test, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// The plan of the account is confirmed again from time to time. Run the real
// storage adapter, plan module, calculator binding and steroid draft script.
// Stub only the DOM, vault and session, and replace the public key: every
// token below is signed by this file. Playwright covers the shell and results.
const read = name => fs.readFileSync(new URL('../../' + name, import.meta.url), 'utf8');
const fixes = read('custom-fixes.js');
const marker = fixes.indexOf('window.__vildaBindSteroidPatient = observe');
const binding = fixes.slice(fixes.lastIndexOf('(function () {', marker), fixes.indexOf('})()', marker) + 4);
const steroids = read('steroidy.html');
const draftAt = steroids.lastIndexOf('(function () {', steroids.indexOf('function saveSteroidSession'));
const draftScript = steroids.slice(draftAt, steroids.indexOf('</script>', draftAt));

const ACCOUNT = 'FICTIONAL-ACCOUNT', PATIENT = 'FICTIONAL-A', VISIT = 'FICTIONAL-VISIT';
const SLOT = '1'.repeat(64);
let key, planModule, issued = 0;
beforeAll(async () => {
  key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pin = Buffer.from(await crypto.subtle.exportKey('raw', key.publicKey)).toString('base64url');
  planModule = read('vilda_pro_access.js').replace(/const PUBLIC_KEY='[^']+';/, `const PUBLIC_KEY='${pin}';`);
});
async function grant() {
  const claims = { plan: 'pro', slotId: SLOT, exp: Math.floor(Date.now() / 1000) + 3600 + ++issued };
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, new TextEncoder().encode(body));
  return body + '.' + Buffer.from(signature).toString('base64url');
}

function storage() {
  const values = new Map();
  return {
    getItem: name => values.get(name) ?? null,
    setItem: (name, value) => { values.set(name, String(value)); },
    removeItem: name => { values.delete(name); },
    key: index => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}
const event = (type, extra) => Object.assign(new Event(type), extra);
// Let the pending promises of the signature check finish. No timers.
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => { setImmediate(resolve); }); };

// Open the calculator while the plan is being confirmed. open() finishes the
// check and renew() starts another one, held until the next open().
async function panel(tool, { pid = PATIENT, user = ACCOUNT, plan = 'pro', planModuleLoaded = true, prior = null, early = null } = {}) {
  const sessionStorage = storage(), localStorage = storage();
  const state = { user, booted: false, token: 1, check: null, timer: null };
  const tokenKey = 'vilda-pro-token-v1:' + user;
  if (user) sessionStorage.setItem('vilda-vault-session-v2', JSON.stringify({ userId: user }));
  if (pid) sessionStorage.setItem('vildaCurrentPatientId', pid);
  if (user && plan === 'pro') localStorage.setItem(tokenKey, await grant());

  const fields = {}, rows = [], locks = [];
  const field = id => fields[id] ??= Object.assign(new EventTarget(), {
    id, value: '', checked: false, hidden: false, style: {}, options: [], textContent: '',
    querySelector: () => rows[0] || null,
    reset() { for (const name of ['weight', 'height']) field(name).value = ''; },
  });
  const row = () => {
    const cells = { srcDrug: { value: '', dataset: {} }, srcUnit: { value: 'mg' },
      srcDose: { value: '', closest: selector => selector === '.dose-row' ? cells : null } };
    return Object.assign(cells, { querySelector: selector => cells[selector.slice(1)] });
  };
  rows.push(row());
  Object.assign(field('sourceRows'), { querySelectorAll: () => rows, appendChild: added => rows.push(added),
    replaceChildren: (...next) => { rows.splice(0, rows.length, ...next); } });
  fields.calcForm = field('form');
  const document = Object.assign(new EventTarget(), {
    getElementById: id => ['vildaGrowthFree', 'steroidAutoToast'].includes(id) ? null : field(id),
    querySelector: () => field('form'), head: { appendChild() {} },
  });
  const account = () => state.user ? { userId: state.user } : null;
  const window = Object.assign(new EventTarget(), {
    document, sessionStorage, localStorage, crypto, atob, btoa, navigator: {}, frameElement: { hidden: false },
    setTimeout: () => 1, clearTimeout() {}, setInterval() {}, fetch: vi.fn(),
    location: { pathname: '/' + tool + '.html' },
    parent: { VildaShell: { getPatientContextToken: () => state.token } },
    VildaVault: { isUnlocked: () => !!state.user, getCurrentUser: account, onUnlock() {}, onLock: listener => locks.push(listener),
      getEntitlementSlotId: async () => { await state.check?.promise; return SLOT; },
      captureSyncOperationSession: () => 1, assertSyncOperationSession: session => session === 1 },
    VildaSession: { getCurrentUser: account, isLoggedIn: () => !!state.user },
    VildaAuthUI: { isBootReady: () => state.booted, isGuestMode: () => !state.user },
    VildaSyncIntegration: { serverContactAllowed: () => false },
    VildaGrowthHistory: { project: value => value, clean: () => true },
    VildaPubertyAssessmentContext: { readActiveContext: () => null },
    resetHoma() {
      for (const id of ['glucose', 'insulin', 'age', 'sex', 'stage']) field(id).value = '';
      field('groupToggle').checked = false;
    },
    computeHoma: vi.fn(),
  });
  loadBrowserScript('vilda_persistence_adapter.js', window);
  const adapter = window.VildaPersistence;
  const draft = { visit: { ...(pid && { patientId: pid }), visitId: VISIT },
    user: { weight: 46, height: 158, age: 13, sex: 'M' }, _vildaGrowthPlan: plan };
  const write = value => sessionStorage.setItem(adapter.KEYS.MAIN_SESSION, JSON.stringify(value));
  write(draft);
  if (prior) sessionStorage.setItem(adapter.KEYS.STEROID_SESSION, JSON.stringify(prior));
  if (!user) adapter.writeShared(draft.user, { force: true });

  new Function('window', 'document', binding)(window, document);
  if (tool === 'steroidy') {
    const names = ['updateGroupFilters', 'updateAasFields', 'updateRemoveButtons', 'toggleHptaMode'];
    new Function('window', 'document', 'sessionStorage', 'createSourceRow', 'wInp', 'hInp', 'setTimeout', 'clearTimeout', ...names,
      'let lastCalcResult = null, hptaChart = null, currentGroup = null;' + draftScript)(
      window, document, sessionStorage, row, field('weight'), field('height'),
      callback => { state.timer = callback; return 1; }, () => { state.timer = null; }, ...names.map(() => () => {}));
    document.dispatchEvent(event('DOMContentLoaded'));
  }
  const edit = target => {
    const change = event('input');
    Object.defineProperty(change, 'target', { value: target });
    fields.form.dispatchEvent(change);
  };
  const type = (id, value) => { field(id).value = value; edit(field(id)); };
  early?.({ document, type });
  if (state.user && plan === 'pro') state.check = Promise.withResolvers();
  if (planModuleLoaded) new Function('window', planModule)(window);
  const emit = name => document.dispatchEvent(new CustomEvent(name));
  state.booted = true;
  emit('vilda:auth-boot-settled');
  emit('vilda:session-changed');

  return {
    window, adapter, state, fields, rows, locks, draft, sessionStorage, write, emit, type,
    // The page saves a dose after a short delay. Run that callback at once.
    dose(value) { rows[0].srcDose.value = value; edit(rows[0].srcDose); state.timer?.(); },
    focus: () => window.dispatchEvent(event('focus')),
    click: id => field(id).dispatchEvent(event('click')),
    async open() {
      state.check?.resolve();
      state.check = null;
      await window.VildaProAccess.ensureEntitled();
      await settle();
    },
    async renew() {
      state.check = Promise.withResolvers();
      localStorage.setItem(tokenKey, await grant());
      window.dispatchEvent(event('storage', { key: tokenKey }));
      await settle();
      expect(window.VildaGrowthMode.pending()).toBe(true);
    },
    saved: () => adapter.readSteroidSession(),
    review: () => !field('calculationReview').hidden,
    values: () => Object.fromEntries((tool === 'steroidy' ? ['weight', 'height'] : ['age', 'sex']).map(id => [id, field(id).value])),
  };
}
// The calculator already shows the visit, also after an earlier focus.
async function opened(tool, options) {
  const view = await panel(tool, options);
  await view.open();
  view.focus();
  return view;
}
const tools = ['steroidy', 'homa-ir'];
const visit = { steroidy: { weight: '46', height: '158' }, 'homa-ir': { age: '13', sex: 'boy' } };
const empty = { steroidy: { weight: '', height: '' }, 'homa-ir': { age: '', sex: '' } };
const correction = { steroidy: ['weight', '50'], 'homa-ir': ['age', '12'] };
const corrected = tool => ({ ...visit[tool], [correction[tool][0]]: correction[tool][1] });
const prior = { version: 3, owner: JSON.stringify([ACCOUNT, PATIENT, VISIT]), source: visit.steroidy, manual: ['weight'], review: false,
  rows: [{ drugId: 'x', dose: '20', unit: 'mg' }], weight: '40', height: '158', cycleLen: '9' };

test.each(tools)('%s: panel otwarty przed potwierdzeniem planu wypełnia się bez żadnej czynności', async tool => {
  const view = await panel(tool);
  expect(view.window.VildaGrowthMode.pending()).toBe(true);
  expect(view.values()).toEqual(empty[tool]);
  await view.open();
  expect(view.window.VildaGrowthMode.pro()).toBe(true);
  expect(view.values()).toEqual(visit[tool]);
  expect(view.review()).toBe(false);
});

test.each(tools)('%s: konto Free otwarte przed ustaleniem planu też dostaje dane swojej wizyty', async tool => {
  const view = await panel(tool, { plan: 'free' });
  expect(view.window.VildaGrowthMode.free()).toBe(true);
  expect(view.values()).toEqual(visit[tool]);
});

test.each(tools)('%s: samo odnowienie planu zachowuje korektę lekarza', async tool => {
  const view = await opened(tool);
  view.type(...correction[tool]);
  await view.renew();
  await view.open();
  expect(view.window.VildaGrowthMode.pro()).toBe(true);
  expect(view.values()).toEqual(corrected(tool));
  expect(view.review()).toBe(false);
});

test.each(tools)('%s: fokus i przeliczenie w trakcie odnowienia nie czyszczą korekty ani wpisu lekarza', async tool => {
  const view = await opened(tool);
  view.type(...correction[tool]);
  if (tool === 'steroidy') view.dose('23');
  else view.type('glucose', '90');
  await view.renew();
  view.focus();
  view.fields.form.dispatchEvent(event('submit'));
  expect(view.values()).toEqual(corrected(tool));
  await view.open();
  view.focus();
  expect(view.values()).toEqual(corrected(tool));
  expect(view.review()).toBe(false);
  if (tool === 'homa-ir') expect(view.fields.glucose.value).toBe('90');
  else {
    expect(view.rows[0].srcDose.value).toBe('23');
    expect(view.saved()).toMatchObject({ weight: '50', manual: ['weight'], rows: [{ dose: '23' }] });
  }
});

test('Steroidy: potwierdzenie planu w połowie wpisywania „46.5” nie zmienia wpisywanego tekstu', async () => {
  const view = await panel('steroidy');
  // Pole liczbowe przeglądarki pomija w value niedokończoną kropkę, a przypisanie value zastępuje cały wpis.
  let text = '';
  Object.defineProperty(view.fields.weight, 'value', { get: () => text.replace(/\.$/, ''), set: next => { text = String(next); } });
  view.type('weight', '46.');
  await view.open();
  expect(view.values()).toEqual(visit.steroidy);
  view.type('weight', text + '5');
  expect(view.values()).toEqual({ weight: '46.5', height: '158' });
});

test('Steroidy: trzy odnowienia z rzędu nie zmieniają pól, a dawka zmieniona w trakcie trafia do szkicu', async () => {
  const view = await opened('steroidy');
  view.type('weight', '50');
  for (const dose of ['23', '27', '31']) {
    await view.renew();
    view.focus();
    view.dose(dose);
    expect(view.saved()).toMatchObject({ manual: ['weight'], rows: [{ dose }] });
    await view.open();
    expect(view.rows[0].srcDose.value).toBe(dose);
  }
  expect(view.values()).toEqual(corrected('steroidy'));
  expect(view.review()).toBe(false);
});

test('Steroidy bez wybranego pacjenta: odnowienie nie wstawia pustych pól ani zbędnego porównania', async () => {
  const view = await opened('steroidy', { pid: null });
  expect(view.values()).toEqual(visit.steroidy);
  view.type('weight', '50');
  await view.renew();
  view.focus();
  expect(view.values()).toEqual(corrected('steroidy'));
  expect(view.review()).toBe(false);
  await view.open();
  view.focus();
  expect(view.values()).toEqual(corrected('steroidy'));
  expect(view.review()).toBe(false);
});

// Waiting never outlives the owner of the entry.
const zmiany = [
  ['inna wizyta', view => view.write({ ...view.draft, visit: { ...view.draft.visit, visitId: 'FICTIONAL-OTHER' } })],
  ['inny pacjent', view => {
    view.sessionStorage.setItem('vildaCurrentPatientId', 'FICTIONAL-B');
    view.write({ ...view.draft, visit: { patientId: 'FICTIONAL-B', visitId: 'FICTIONAL-B1' }, user: { weight: 11, height: 99 } });
  }],
  ['inny pacjent, szkic wizyty jeszcze poprzedni', view => view.sessionStorage.setItem('vildaCurrentPatientId', 'FICTIONAL-B')],
  ['nowy wybór w powłoce', view => view.state.token++],
  ['wylogowanie', view => view.sessionStorage.removeItem('vilda-vault-session-v2')],
  ['inne konto', view => {
    view.state.user = 'FICTIONAL-OTHER';
    view.sessionStorage.setItem('vilda-vault-session-v2', JSON.stringify({ userId: 'FICTIONAL-OTHER' }));
  }],
  ['blokada sejfu', view => view.locks.forEach(lock => lock())],
];
test.each(zmiany)('Zmiana w trakcie odnowienia (%s) czyści Steroidy i szkic od razu', async (_, change) => {
  const view = await opened('steroidy');
  view.type('weight', '50');
  view.dose('23');
  await view.renew();
  change(view);
  view.emit('vilda:patient-context-changed');
  expect(view.values()).toEqual(empty.steroidy);
  expect(view.rows[0].srcDose.value).toBe('');
  expect(view.saved()).toBeNull();
});

test.each([...zmiany, ['plan Free', view => view.window.VildaProAccess.clearEntitlementToken(ACCOUNT)]])(
  'Zmiana przed pierwszym potwierdzeniem planu (%s) usuwa także szkic, który czekał na dane wizyty', async (_, change) => {
    const view = await panel('steroidy', { prior });
    view.focus();
    expect(view.saved()).toEqual(prior);
    change(view);
    view.emit('vilda:patient-context-changed');
    expect(view.values()).toEqual(empty.steroidy);
    expect(view.rows[0].srcDose.value).toBe('');
    expect(view.saved()).toBeNull();
  });

test.each(tools)('%s: odnowienie zakończone planem Free usuwa dane wizyty PRO', async tool => {
  const view = await opened(tool);
  view.type(...correction[tool]);
  await view.renew();
  if (tool === 'steroidy') {
    view.dose('23');
    expect(view.saved()).toMatchObject({ rows: [{ dose: '23' }] });
  }
  view.window.VildaProAccess.clearEntitlementToken(ACCOUNT);
  view.emit('vilda:growth-mode-changed');
  expect(view.window.VildaGrowthMode.free()).toBe(true);
  expect(view.adapter.isGrowthSessionBlocked()).toBe(true);
  expect(view.values()).toEqual(empty[tool]);
  if (tool === 'steroidy') expect(view.saved()).toBeNull();
});

test('Szkic wizyty z innego planu pozostaje niewidoczny, a własne wpisy w kalkulatorze zostają', async () => {
  const view = await opened('homa-ir');
  view.write({ ...view.draft, _vildaGrowthPlan: 'free' });
  view.focus();
  expect(view.adapter.isGrowthSessionBlocked()).toBe(true);
  expect(view.values()).toEqual(empty['homa-ir']);
  view.type('glucose', '5');
  view.type('age', '9');
  await view.renew();
  view.focus();
  await view.open();
  view.focus();
  expect(view.fields.glucose.value).toBe('5');
  expect(view.values()).toEqual({ age: '9', sex: '' });
  expect(view.review()).toBe(false);
});

test('Wizyta poprawiona w trakcie odnowienia: korekta czeka na porównanie, a pole bez korekty dostaje nową wartość', async () => {
  const view = await opened('steroidy');
  view.type('weight', '50');
  await view.renew();
  view.write({ ...view.draft, user: { weight: 37, height: 147 } });
  view.focus();
  expect(view.values()).toEqual(corrected('steroidy'));
  await view.open();
  expect(view.values()).toEqual({ weight: '50', height: '147' });
  expect(view.review()).toBe(true);
});

test('Porównanie pokazane przed odnowieniem pozostaje i można je rozstrzygnąć w jego trakcie', async () => {
  const view = await opened('steroidy');
  view.type('weight', '50');
  view.write({ ...view.draft, user: { weight: 37, height: 158 } });
  view.focus();
  await view.renew();
  view.focus();
  expect(view.review()).toBe(true);
  view.click('useVisitData');
  expect(view.values()).toEqual({ weight: '37', height: '158' });
  expect(view.review()).toBe(false);
  await view.open();
  view.focus();
  expect(view.values()).toEqual({ weight: '37', height: '158' });
  expect(view.review()).toBe(false);
});

// Entries made before the first confirmation.
test('HOMA-IR: glikemia wpisana przed potwierdzeniem planu zostaje obok danych z wizyty', async () => {
  const view = await panel('homa-ir');
  view.type('glucose', '5');
  await view.open();
  view.focus();
  expect(view.fields.glucose.value).toBe('5');
  expect(view.values()).toEqual(visit['homa-ir']);
  expect(view.review()).toBe(false);
});

test('HOMA-IR: wpis sprzed wczytania modułu planu zostaje, a dane z wizyty przychodzą po potwierdzeniu', async () => {
  const view = await panel('homa-ir', { early({ document, type }) {
    document.dispatchEvent(event('vilda:auth-loaded'));
    type('glucose', '5');
  } });
  await view.open();
  expect(view.fields.glucose.value).toBe('5');
  expect(view.values()).toEqual(visit['homa-ir']);
});

test('HOMA-IR: bez szkicu wizyty potwierdzenie planu nie kasuje wpisu', async () => {
  const view = await panel('homa-ir');
  view.sessionStorage.removeItem(view.adapter.KEYS.MAIN_SESSION);
  view.focus();
  view.type('glucose', '5');
  await view.open();
  view.focus();
  expect(view.fields.glucose.value).toBe('5');
});

test('Steroidy: inna masa wpisana przed potwierdzeniem planu czeka na porównanie z wizytą', async () => {
  const view = await panel('steroidy');
  view.type('weight', '50');
  view.dose('23');
  await view.open();
  view.focus();
  expect(view.values()).toEqual(corrected('steroidy'));
  expect(view.rows[0].srcDose.value).toBe('23');
  expect(view.review()).toBe(true);
  expect(view.fields.calculationSource.textContent).toContain('46 kg, 158 cm');
  expect(view.saved()).toMatchObject({ weight: '50', manual: ['weight'], review: true, rows: [{ dose: '23' }] });
});

test.each([
  ['lekarz wpisał tę samą masę', '46', false],
  ['powłoka przeniosła wcześniejszą masę z innego panelu', '45', true],
])('Steroidy bez zbędnego porównania po potwierdzeniu planu: %s', async (_, weight, mirrored) => {
  const view = await panel('steroidy');
  view.window.__vildaLustroWpis = mirrored;
  view.type('weight', weight);
  view.window.__vildaLustroWpis = false;
  await view.open();
  expect(view.values()).toEqual(visit.steroidy);
  expect(view.review()).toBe(false);
});

test('Steroidy: plan nieustalony po starcie nie pokazuje danych wizyty', async () => {
  const view = await panel('steroidy');
  view.focus();
  view.emit('vilda:patient-loaded');
  expect(view.values()).toEqual(empty.steroidy);
  expect(view.review()).toBe(false);
});

// These two pages load the plan module only for an account.
test.each([true, false])('Gość ma swoje dane w obu kalkulatorach od razu (moduł planu: %s)', async planModuleLoaded => {
  for (const tool of tools) {
    const view = await panel(tool, { pid: null, user: null, plan: 'free', planModuleLoaded });
    view.focus();
    expect(view.window.VildaGrowthMode?.free()).toBe(planModuleLoaded || undefined);
    expect(view.values()).toEqual(visit[tool]);
  }
});

// The saved steroid draft.
test('Szkic Steroidów czeka na potwierdzenie planu bez zmian i wtedy wraca', async () => {
  const view = await panel('steroidy', { prior });
  view.focus();
  expect(view.rows[0].srcDose.value).toBe('');
  expect(view.saved()).toEqual(prior);
  await view.open();
  expect(view.rows[0].srcDose.value).toBe('20');
  expect(view.values()).toEqual({ weight: '40', height: '158' });
  expect(view.review()).toBe(false);
});

test.each([
  ['inna wizyta', [ACCOUNT, PATIENT, 'FICTIONAL-OTHER']],
  ['inna osoba', [ACCOUNT, 'FICTIONAL-B', VISIT]],
  ['inne konto', ['FICTIONAL-OTHER', PATIENT, VISIT]],
])('Szkic Steroidów innego właściciela (%s) nie wraca po potwierdzeniu planu', async (_, owner) => {
  const view = await panel('steroidy', { prior: { ...prior, owner: JSON.stringify(owner) } });
  await view.open();
  view.focus();
  expect(view.values()).toEqual(visit.steroidy);
  expect(view.rows[0].srcDose.value).toBe('');
  expect(view.review()).toBe(false);
});

test('Dawka wpisana przed potwierdzeniem planu nie zmienia szkicu, a potem zastępuje tylko dawkę z niego', async () => {
  const view = await panel('steroidy', { prior });
  view.dose('5');
  expect(view.saved()).toEqual(prior);
  await view.open();
  view.focus();
  expect(view.rows[0].srcDose.value).toBe('5');
  expect(view.fields.cycleLen.value).toBe('9');
  expect(view.values()).toEqual({ weight: '40', height: '158' });
  expect(view.review()).toBe(false);
  expect(view.saved()).toMatchObject({ manual: ['weight'], rows: [{ dose: '5' }], cycleLen: '9' });
});

test('Wybór innego pola przed potwierdzeniem planu zostaje, a dawki ze szkicu wracają', async () => {
  const view = await panel('steroidy', { prior });
  view.type('cycleLen', '4');
  await view.open();
  expect(view.fields.cycleLen.value).toBe('4');
  expect(view.rows[0].srcDose.value).toBe('20');
  expect(view.saved()).toMatchObject({ rows: [{ dose: '20' }], cycleLen: '4' });
});

test('Korekta ze szkicu zastąpiona przed potwierdzeniem wartością zgodną z nową wizytą nie wywołuje porównania', async () => {
  const view = await panel('steroidy', { prior });
  view.write({ ...view.draft, user: { weight: 47, height: 158 } });
  view.type('weight', '47');
  await view.open();
  expect(view.values()).toEqual({ weight: '47', height: '158' });
  expect(view.rows[0].srcDose.value).toBe('20');
  expect(view.review()).toBe(false);
});

test('„Wyczyść” użyte przed potwierdzeniem planu usuwa także szkic, który czekał na dane wizyty', async () => {
  const view = await panel('steroidy', { pid: null, prior: { ...prior, owner: JSON.stringify([ACCOUNT, null, VISIT]) } });
  expect(view.window.vildaClearSteroidCalculation()).toBe(true);
  expect(view.saved()).toBeNull();
  await view.open();
  expect(view.rows[0].srcDose.value).toBe('');
  expect(view.values()).toEqual(visit.steroidy);
});
