import fs from 'node:fs';
import vm from 'node:vm';
import { setImmediate as settle } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { authProductionReturnProgram } from '../support/search-return-auth-harness.mjs';

const require = createRequire(import.meta.url);
const { parse } = require('espree');
const auth = fs.readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const searchReturnCode = authProductionReturnProgram(auth);
const chrome = fs.readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
const retainedGuard = (() => {
  const found = [];
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Property' && node.key?.name === 'retainHiddenSearch') found.push(auth.slice(node.value.start, node.value.end));
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  }
  walk(parse(auth, { ecmaVersion: 'latest' }));
  if (found.length !== 1) throw Error(`retainHiddenSearch: ${found.length}`);
  return found[0];
})();
function production(source, name, parentName) {
  const found = [];
  function walk(node, parent) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration') {
      if (node.id.name === name && (!parentName || parentName === parent)) found.push(source.slice(node.start, node.end));
      parent = node.id.name;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(child => walk(child, parent));
      else if (value && typeof value === 'object') walk(value, parent);
    }
  }
  walk(parse(source, { ecmaVersion: 'latest' }), null);
  if (found.length !== 1) throw Error(`${name}: ${found.length}`);
  return found[0];
}
const helpers = auth.slice(auth.indexOf('/* P-PRZYPOMNIENIA-STAN:'), auth.indexOf('async function tn('));
const inlineCode = helpers + ['Br', 'Rr', 'xe', 'remOdswiez'].map(name => production(auth, name)).join('\n');
const badgeCode = chrome.slice(chrome.indexOf('var RemBadgeSequence'), chrome.indexOf('function Nq('));
const deferred = () => { let resolve, reject; const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; }); return { promise, resolve, reject }; };
const groups = title => [{ patientId: 'fictional', patientName: 'Fikcyjny Pacjent', notes: [{ id: 'fictional-note', title, category: 'followup', dueDateISO: '2026-10-28' }] }];

function element(tag = 'div', attributes = {}, children = []) {
  return { tag, id: attributes.id, attributes: { ...attributes }, style: {}, isConnected: true,
    textContent: attributes.text || '', children: [...children],
    get childNodes() { return this.children; },
    appendChild(child) { this.children.push(child); return child; },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return this.attributes[name] ?? null; },
    removeAttribute(name) { delete this.attributes[name]; },
  };
}
const text = node => node.textContent + node.children.map(text).join(' ');
function environment(code = inlineCode) {
  const host = element('div', { id: 'remindersInline' });
  const button = element('button', { 'data-count': '5' }), badge = element('span');
  const classes = new Set(), frames = [], timers = [], lock = [], unlock = [];
  const state = { allowed: true, unlocked: true, userId: 'fictional-account' };
  const vault = { isUnlocked: () => state.unlocked, getCurrentUser: () => ({ userId: state.userId }),
    listPatientNotesDueByDate: vi.fn(async () => groups('TERAZ')),
    onLock: fn => lock.push(fn), onUnlock: fn => unlock.push(fn) };
  const doc = { documentElement: { classList: { contains: key => classes.has(key) } },
    getElementById: id => ({ remindersInline: host, vildaRemindersBtn: button, vildaRemindersBadge: badge })[id],
    querySelector: () => null };
  const win = { document: doc, innerWidth: 1440, VildaVault: vault, requestAnimationFrame: fn => frames.push(fn) };
  win.top = win; win.parent = win;
  const context = vm.createContext({ i: win, r: win, o: doc, jt: () => win.VildaVault,
    Date: class extends Date { constructor(...args) { if (args.length) super(...args); else super(2026, 9, 28, 12, 0, 0); } },
    dl: () => state.allowed && state.unlocked, Fr: () => !!state.hidden,
    Fa: () => '2026-10-28', Jc: () => 0, e: element, ii: '',
    oe: node => { node.children = []; }, Qa9: list => list.map(item => element('row', { text: item.n.title })),
    oi: (kind, label, list) => list.length ? element('section', { text: label }, list) : null,
    Tr: vi.fn(), ul: vi.fn(), Nr: vi.fn(), Dr: vi.fn(), Ot: vi.fn(),
    ni: false, Ir: '2026-10-28', wn: vi.fn(), ze: 0,
    H: () => false, fe: () => '2026-10-28', _t: vi.fn(), ve: vi.fn(), Nq: () => 'wpisów',
    clearTimeout: () => {}, setTimeout: fn => { timers.push(fn); return timers.length; },
  });
  vm.runInContext(code + '\n' + searchReturnCode, context);
  return { context, host, button, badge, vault, state, classes, lock, unlock,
    flush: () => { while (frames.length) frames.shift()(); },
    flushTimers: () => { while (timers.length) timers.shift()(); } };
}

describe('production inline reminder read boundary', () => {
  it('uses one short-lived reader for the global due count and the full patient list, then reads fresh groups on refresh', async () => {
    const e = environment(), today = groups('DZIŚ'), all = groups('PRZYSZŁE'), updated = groups('ZMIENIONE');
    const registration = { current: () => true };
    e.context.HomeRemindersInlineContext = () => registration;
    e.context.remB22Inline = vi.fn();
    const first = { listPatientNotesDueByDate: vi.fn().mockResolvedValueOnce(today).mockResolvedValueOnce(all), dispose: vi.fn() };
    const next = { listPatientNotesDueByDate: vi.fn().mockResolvedValue(updated), dispose: vi.fn() };
    e.vault.createCalendarReader = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(next);
    await e.context.Br(e.host);
    expect(first.listPatientNotesDueByDate.mock.calls).toEqual([[], ['9999-12-31T23:59:59.999Z']]);
    expect(first.dispose).toHaveBeenCalledOnce();
    expect(e.context.remB22Inline).toHaveBeenCalledWith(e.host, today, all);
    await e.context.Br(e.host);
    expect(next.dispose).toHaveBeenCalledOnce();
    expect(e.context.remB22Inline).toHaveBeenLastCalledWith(e.host, updated, updated);
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
  });

  it.each(['account', 'lock-cycle', 'detached', 'superseded', 'different-patient'])('a cancelled second cutoff cannot retry or publish after %s', async boundary => {
    const e = environment(), started = deferred(), pending = deferred();
    let registration = { current: () => true };
    e.context.HomeRemindersInlineContext = () => registration;
    e.context.remB22Inline = vi.fn();
    const scoped = { listPatientNotesDueByDate: vi.fn().mockResolvedValueOnce(groups('DZIŚ'))
      .mockImplementationOnce(() => { started.resolve(); return pending.promise; }), dispose: vi.fn() };
    e.vault.createCalendarReader = vi.fn(() => scoped);
    const read = e.context.Br(e.host);
    await started.promise;
    const { isCurrent } = e.vault.createCalendarReader.mock.calls[0][0];
    expect(isCurrent()).toBe(true);
    if (boundary === 'account') e.state.userId = 'other-fictional-account';
    if (boundary === 'lock-cycle') { e.lock.forEach(fn => fn()); e.unlock.forEach(fn => fn()); }
    if (boundary === 'detached') e.host.isConnected = false;
    if (boundary === 'superseded') e.context.remInvalidateInline(e.host);
    if (boundary === 'different-patient') registration = { current: () => true };
    expect(isCurrent()).toBe(false);
    pending.reject(new DOMException('Fikcyjny szyfrogram', 'OperationError'));
    await read;
    expect(scoped.dispose).toHaveBeenCalledOnce();
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
    expect(e.context.remB22Inline).not.toHaveBeenCalled();
    expect(e.context.Ot).not.toHaveBeenCalled();
  });

  it('does not publish an earlier account-wide read after the same host moves into a patient chart', async () => {
    const e = environment(), waiting = deferred();
    let registration = null;
    e.context.HomeRemindersInlineContext = () => registration;
    e.context.remB22Inline = vi.fn();
    const scoped = { listPatientNotesDueByDate: () => waiting.promise, dispose: vi.fn() };
    e.vault.createCalendarReader = vi.fn(() => scoped);
    const read = e.context.Br(e.host);
    registration = { current: () => true };
    expect(e.vault.createCalendarReader.mock.calls[0][0].isCurrent()).toBe(false);
    waiting.resolve(groups('STARY WIDOK KONTA'));
    await read;
    expect(scoped.dispose).toHaveBeenCalledOnce();
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
    expect(e.context.remB22Inline).not.toHaveBeenCalled();
    expect(e.context.Tr).not.toHaveBeenCalled();
  });

  it.each(['readRemindersInline', 'readHomeRemindersInline'])('preserves %s authority errors without a legacy retry', async phase => {
    const e = environment(), failure = Object.assign(new Error('Fikcyjny brak uprawnień'), { code: 'PATIENT_AUTHORITY_UNAVAILABLE' });
    const scoped = { listPatientNotesDueByDate: vi.fn(), dispose: vi.fn() };
    const registration = { current: () => true };
    e.context.HomeRemindersInlineContext = () => registration;
    e.vault.createCalendarReader = () => scoped;
    if (phase === 'readHomeRemindersInline') scoped.listPatientNotesDueByDate.mockResolvedValueOnce(groups('DZIŚ'));
    scoped.listPatientNotesDueByDate.mockRejectedValueOnce(failure);
    await e.context.Br(e.host);
    expect(scoped.dispose).toHaveBeenCalledOnce();
    expect(e.context.Ot).toHaveBeenCalledWith(phase, failure);
    expect(e.host.getAttribute('data-reminders-state')).toBe('error');
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
  });

  function retainedSearch() {
    const e = environment(), child = element('section', { text: 'Fikcyjny zachowany wynik' });
    e.state.hidden = true; e.host.children.push(child);
    e.host.setAttribute('data-reminders-state', 'ready'); e.host.style.height = '240px';
    Object.assign(e.context, { HomeRemindersContext: null, root: e.host, owner: e.context.remReadOwner(), full: false, state: { tab: 'search' }, searchView: {} });
    vm.runInContext(production(auth, 'alive', 'remB22Create') + '\nvar retainedSearchGuard = ' + retainedGuard, e.context);
    const view = { retainHiddenSearch: vi.fn(() => e.context.retainedSearchGuard()), destroyCare: vi.fn() };
    e.context.remB22Views = new WeakMap([[e.host, view]]);
    return { ...e, view, child };
  }

  it('defers hiding a still-eligible Search in a retained frame without clearing its DOM or scroll container', () => {
    const e = retainedSearch();
    e.context.remInlineHide(e.host);
    expect(e.view.retainHiddenSearch).toHaveBeenCalledOnce();
    expect(e.view.destroyCare).not.toHaveBeenCalled(); expect(e.context.Nr).not.toHaveBeenCalled();
    expect(e.host.childNodes).toEqual([e.child]); expect(e.host.style.height).toBe('240px');
    expect(e.host.getAttribute('data-reminders-state')).toBe('ready');
    expect(e.context.remInlineState(e.host).sequence).toBe(1);
  });

  it.each(['visible', 'ineligible', 'locked', 'reserved', 'not-search', 'no-view', 'full', 'new-owner', 'new-epoch', 'disconnected'])('still clears retained Search after %s', reason => {
    const e = retainedSearch();
    if (reason === 'visible') e.state.hidden = false;
    if (reason === 'ineligible') e.state.allowed = false;
    if (reason === 'locked') e.state.unlocked = false;
    if (reason === 'reserved') e.classes.add('vilda-centile-live-reserved');
    if (reason === 'not-search') e.context.state.tab = 'active';
    if (reason === 'no-view') e.context.searchView = null;
    if (reason === 'full') e.context.full = true;
    if (reason === 'new-owner') e.state.userId = 'fictional-other-account';
    if (reason === 'new-epoch') e.unlock.forEach(callback => callback());
    if (reason === 'disconnected') e.host.isConnected = false;
    e.context.remInlineHide(e.host);
    expect(e.view.destroyCare).toHaveBeenCalledOnce(); expect(e.host.childNodes).toHaveLength(0);
    expect(e.host.style.display).toBe('none'); expect(e.host.getAttribute('data-reminders-state')).toBeNull();
  });

  it('distinguishes failed storage reads from a legitimately empty list and supports recovery', async () => {
    const e = environment();
    e.vault.listPatientNotesDueByDate.mockRejectedValueOnce(Error('FICTIONAL_READ_FAILURE'));
    await e.context.Br(e.host);
    expect(e.host.getAttribute('data-reminders-state')).toBe('error');
    expect(text(e.host)).toContain('Nie udało się wczytać przypomnień');
    expect(text(e.host)).toContain('Spróbuj ponownie');
    expect(text(e.host)).not.toContain('Brak przypomnień na dziś');
    expect(e.context.Tr).not.toHaveBeenCalled();
    expect(e.context.ul).not.toHaveBeenCalled();
    e.vault.listPatientNotesDueByDate.mockResolvedValueOnce([]);
    await e.context.Br(e.host);
    expect(e.host.getAttribute('data-reminders-state')).toBe('ready');
    expect(text(e.host)).toContain('Brak przypomnień na dziś');
    expect(e.context.Tr).toHaveBeenCalledWith(0);
  });

  it.each(['resolve', 'reject'])('a late older %s cannot replace a newer list', async completion => {
    const e = environment(), older = deferred(), newer = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => older.promise).mockImplementationOnce(() => newer.promise);
    const p = e.context.Br(e.host), q = e.context.Br(e.host);
    newer.resolve(groups('NOWSZA')); await q;
    if (completion === 'resolve') older.resolve(groups('STARSZA')); else older.reject(Error('OLD_ERROR'));
    await p;
    expect(text(e.host)).toContain('NOWSZA');
    expect(text(e.host)).not.toContain('STARSZA');
    expect(e.host.getAttribute('data-reminders-state')).toBe('ready');
    expect(e.context.Tr).toHaveBeenCalledTimes(1);
  });

  it('invalidates an old read as soon as a new refresh is queued, before the next animation frame', async () => {
    const e = environment(), older = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => older.promise);
    const p = e.context.Br(e.host);
    e.context.xe(); older.resolve(groups('STARSZA')); await p;
    expect(text(e.host)).not.toContain('STARSZA');
    e.flush(); await settle();
    expect(text(e.host)).toContain('TERAZ');
  });

  it.each(['vilda-centile-live-reserved', 'vilda-centile-live-booting'])('%s suppresses data reads behind the chart', async cls => {
    const e = environment(); e.classes.add(cls);
    e.context.Rr();
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
    expect(e.host.style.display).toBe('none');
    e.classes.delete(cls); e.context.Rr(); await settle();
    expect(e.vault.listPatientNotesDueByDate).toHaveBeenCalledTimes(1);
    expect(text(e.host)).toContain('TERAZ');
  });

  it('a chart taking the slot during a read prevents any late repaint or count update', async () => {
    const e = environment(), pending = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => pending.promise);
    const p = e.context.Br(e.host); e.classes.add('vilda-centile-live-reserved');
    pending.resolve(groups('UKRYTE')); await p;
    expect(e.host.children).toHaveLength(0);
    expect(e.context.Tr).not.toHaveBeenCalled();
  });

  it.each(['user', 'vault', 'lock-cycle', 'removed'])('rejects completion after a changed %s boundary', async change => {
    const e = environment(), pending = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => pending.promise);
    const p = e.context.Br(e.host);
    if (change === 'user') e.state.userId = 'other-fictional-account';
    if (change === 'vault') e.context.i.VildaVault = { ...e.vault };
    if (change === 'lock-cycle') { e.lock.forEach(fn => fn()); e.unlock.forEach(fn => fn()); }
    if (change === 'removed') e.host.isConnected = false;
    pending.resolve(groups('STARE')); await p;
    expect(e.host.children).toHaveLength(0);
    expect(e.context.Tr).not.toHaveBeenCalled();
  });

  it('coalesces the mutation event and action callback into one read and paint', async () => {
    const e = environment(); e.context.xe(); e.context.remOdswiez();
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
    e.flush(); await settle();
    expect(e.vault.listPatientNotesDueByDate).toHaveBeenCalledTimes(1);
    expect(e.context.Tr).toHaveBeenCalledTimes(1);
  });

  it('repeated layout changes keep the ready rows and only measure their height', async () => {
    const e = environment(); await e.context.Br(e.host);
    const first = e.host.children[0]; e.vault.listPatientNotesDueByDate.mockClear();
    for (let n = 0; n < 5; n++) e.context.remInlineLayout();
    e.flush(); await settle();
    expect(e.host.children[0]).toBe(first);
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
    expect(e.context.Dr).toHaveBeenCalledTimes(5);
  });

  it('resizing an initially pending card does not launch another read', async () => {
    const e = environment(), pending = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => pending.promise);
    const p = e.context.Br(e.host);
    e.context.remInlineLayout(); e.context.remInlineLayout(); e.flush();
    expect(e.vault.listPatientNotesDueByDate).toHaveBeenCalledTimes(1);
    pending.resolve(groups('TERAZ')); await p;
  });

  it('immediately clears the already-rendered list on lock, even before the scheduled frame', async () => {
    const e = environment(); await e.context.Br(e.host);
    expect(e.host.children).not.toHaveLength(0);
    e.state.unlocked = false; e.lock.forEach(fn => fn());
    expect(e.host.children).toHaveLength(0);
    expect(e.host.style.display).toBe('none');
  });

  it('does not retain the previous account rows while the new account read is pending', async () => {
    const e = environment(); await e.context.Br(e.host);
    const pending = deferred(); e.state.userId = 'other-fictional-account';
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => pending.promise);
    const p = e.context.Br(e.host);
    expect(e.host.children).toHaveLength(0);
    pending.resolve(groups('NOWE_KONTO')); await p;
    expect(text(e.host)).toContain('NOWE_KONTO');
  });
});

// P-PRZYPOMNIENIA-STAN (owner decision 2026-12-07): the reminders view asks its
// reader to keep the other patients and to name the skipped ones. A partial
// read must not recover the bell, whose strict reader would fail again.
describe('production inline reader for an unreadable patient record', () => {
  const partial = (rows, ids) => Object.defineProperty(rows, 'unreadablePatientIds', { value: Object.freeze(ids) });
  function readers(e, ...results) {
    const made = results.map(rows => ({ listPatientNotesDueByDate: vi.fn().mockResolvedValue(rows), dispose: vi.fn() }));
    e.vault.createCalendarReader = vi.fn(); made.forEach(reader => e.vault.createCalendarReader.mockReturnValueOnce(reader));
    return made;
  }
  it('requests the report and passes the reported rows unchanged to the view', async () => {
    const e = environment(), rows = partial(groups('FIKCYJNE CZYTELNE'), ['fikcyjny-nieczytelny']);
    e.context.remB22Inline = vi.fn();
    const [scoped] = readers(e, rows);
    await e.context.Br(e.host);
    expect(e.vault.createCalendarReader).toHaveBeenCalledOnce();
    const options = e.vault.createCalendarReader.mock.calls[0][0];
    expect(Object.keys(options).sort()).toEqual(['isCurrent', 'reportUnreadablePatients']);
    expect(options.reportUnreadablePatients).toBe(true); expect(options.isCurrent()).toBe(true);
    expect(scoped.dispose).toHaveBeenCalledOnce();
    expect(e.context.remB22Inline).toHaveBeenCalledWith(e.host, rows, undefined);
    expect(e.context.remB22Inline.mock.calls[0][1].unreadablePatientIds).toEqual(['fikcyjny-nieczytelny']);
    expect(e.host.getAttribute('data-reminders-state')).toBe('ready');
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
  });
  it('leaves a failed bell alone after a partial read and recovers it after a complete read', async () => {
    const e = environment(), refresh = vi.fn();
    e.context.i.VildaChrome = { refreshRemindersBtn: refresh };
    e.context.remB22Inline = vi.fn();
    e.button.setAttribute('data-state', 'error');
    readers(e, partial(groups('FIKCYJNE CZĘŚCIOWE'), ['fikcyjny-nieczytelny']), partial(groups('FIKCYJNE PEŁNE'), []), groups('FIKCYJNE DAWNE API'));
    await e.context.Br(e.host);
    expect(refresh).not.toHaveBeenCalled();
    await e.context.Br(e.host);
    expect(refresh).toHaveBeenCalledOnce();
    await e.context.Br(e.host);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});

describe('production fullscreen reminder refresh', () => {
  function modal() {
    const e = environment();
    Object.assign(e.context, { s: element('dialog'), R: element(), a: { onClose: vi.fn() }, et: vi.fn() });
    e.context.Qc0 = vi.fn(() => { e.context.s.isConnected = false; });
    vm.runInContext(production(auth, 'H', 'Mr'), e.context);
    return e;
  }

  it('a failed refresh keeps the dialog open with a retry and recovers', async () => {
    const e = modal(); e.vault.listPatientNotesDueByDate.mockRejectedValueOnce(Error('READ_FAILURE'));
    await e.context.H();
    expect(e.context.Qc0).not.toHaveBeenCalled();
    expect(text(e.context.R)).toContain('Nie udało się wczytać przypomnień');
    await e.context.H(); expect(e.context.et).toHaveBeenCalledTimes(1);
  });

  it.each(['resolve', 'reject'])('a late older %s cannot clear or replace a newer fullscreen list', async completion => {
    const e = modal(), older = deferred(), newer = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => older.promise).mockImplementationOnce(() => newer.promise);
    const p = e.context.H(), q = e.context.H(); newer.resolve(groups('NOWSZA')); await q;
    if (completion === 'resolve') older.resolve([]); else older.reject(Error('OLD_FAILURE'));
    await p;
    expect(e.context.et).toHaveBeenCalledTimes(1);
    expect(e.context.et.mock.calls[0][0][0].notes[0].title).toBe('NOWSZA');
    expect(e.context.Qc0).not.toHaveBeenCalled();
    expect(e.context.R.children).toHaveLength(0);
  });

  it('does not repaint after the modal is closed', async () => {
    const e = modal(), pending = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => pending.promise);
    const p = e.context.H(); e.context.s.isConnected = false; pending.resolve(groups('STARE')); await p;
    expect(e.context.et).not.toHaveBeenCalled();
  });
});

describe('production reminder badge read boundary', () => {
  it.each(['success', 'failure', 'superseded', 'lock'])('disposes the badge reader after %s without a second read', async completion => {
    const e = environment(badgeCode), pending = deferred();
    const scope = { listPatientNotesDueByDate: vi.fn(() => pending.promise), dispose: vi.fn() };
    e.vault.createCalendarReader = vi.fn(() => scope);
    const task = e.context.kt();
    expect(scope.listPatientNotesDueByDate).toHaveBeenCalledTimes(1);
    const { isCurrent } = e.vault.createCalendarReader.mock.calls[0][0];
    expect(isCurrent()).toBe(true);
    // P-PRZYPOMNIENIA-STAN: the bell is a count, so its reader stays strict and
    // an unreadable patient record still shows the bell's read error.
    expect(Object.keys(e.vault.createCalendarReader.mock.calls[0][0])).toEqual(['isCurrent']);
    if (completion === 'superseded') e.context.E();
    if (completion === 'lock') {
      e.state.unlocked = false;
      e.context.RemIdentityChanged();
    }
    if (completion === 'superseded' || completion === 'lock') {
      expect(isCurrent()).toBe(false);
      expect(scope.dispose).toHaveBeenCalledTimes(1);
    }
    if (completion === 'failure') pending.reject(Error('FIKCYJNY_BŁĄD_ODCZYTU'));
    else pending.resolve(groups('TERAZ'));
    await task;
    expect(scope.dispose).toHaveBeenCalledTimes(1);
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
    if (completion === 'success') {
      expect(e.context.ve).toHaveBeenCalledWith(1, 'today');
      expect(e.context.RemPresentation(e.state.userId)).toEqual({ state: 'today', count: 1 });
      expect(e.context.RemPresentation('other-account')).toBeNull();
    } else if (completion === 'lock') {
      expect(e.button.hidden).toBe(true);
      expect(e.context.ve.mock.calls).toEqual([[0, 'empty']]);
      expect(e.context.RemPresentation(e.state.userId)).toBeNull();
    } else {
      expect(e.context.ve).not.toHaveBeenCalled();
      expect(e.button.getAttribute('data-count')).toBe('5');
      if (completion === 'failure') expect(e.button.getAttribute('data-state')).toBe('error');
    }
  });

  it.each(['empty', 'today', 'overdue', 'loading', 'error', 'locked'])('keeps the action tooltip and accessible state after a %s refresh', async state => {
    const e = environment(badgeCode);
    if (state === 'empty') e.vault.listPatientNotesDueByDate.mockResolvedValueOnce([]);
    if (state === 'overdue') e.vault.listPatientNotesDueByDate.mockResolvedValueOnce([{ notes: [{ dueDateISO: '2026-10-27' }] }]);
    if (state === 'loading') e.context.H = () => true;
    if (state === 'error') e.vault.listPatientNotesDueByDate.mockRejectedValueOnce(Error('FICTIONAL_READ_FAILURE'));
    if (state === 'locked') e.state.unlocked = false;
    await e.context.kt();
    expect(e.button.getAttribute('title')).toBe('Otwórz przypomnienia');
    expect(e.button.getAttribute('data-state')).toBe(state === 'locked' ? 'empty' : state);
    expect(e.button.getAttribute('aria-label')).toBeTruthy();
    if (state === 'loading') expect(e.button.getAttribute('aria-label')).toContain('Wczytywanie');
    if (state === 'error') expect(e.button.getAttribute('aria-label')).toContain('Nie udało się');
    if (state === 'today' || state === 'overdue') expect(e.button.getAttribute('aria-label')).toContain('1');
    if (state === 'locked') expect(e.button.hidden).toBe(true);
  });

  it('shows an error marker and retains the last count instead of caching a false zero', async () => {
    const e = environment(badgeCode);
    e.vault.listPatientNotesDueByDate.mockRejectedValueOnce(Error('FICTIONAL_READ_FAILURE'));
    await e.context.kt();
    expect(e.button.getAttribute('data-state')).toBe('error');
    expect(e.button.getAttribute('data-count')).toBe('5');
    expect(e.badge.textContent).toBe('?');
    expect(e.context.ve).not.toHaveBeenCalled();
    await e.context.kt();
    expect(e.button.getAttribute('data-state')).toBe('today');
    expect(e.badge.textContent).toBe('1');
    expect(e.context.ve).toHaveBeenCalledWith(1, 'today');
  });

  it.each(['resolve', 'reject'])('ignores an older %s after a newer zero result', async completion => {
    const e = environment(badgeCode), older = deferred(), newer = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => older.promise).mockImplementationOnce(() => newer.promise);
    const p = e.context.kt(), q = e.context.kt(); newer.resolve([]); await q;
    if (completion === 'resolve') older.resolve(groups('STARE')); else older.reject(Error('OLD_ERROR'));
    await p;
    expect(e.button.getAttribute('data-state')).toBe('empty');
    expect(e.badge.textContent).toBe('');
    expect(e.context.ve).toHaveBeenCalledTimes(1);
  });

  it('invalidates the pending badge read immediately when a newer refresh is scheduled', async () => {
    const e = environment(badgeCode), pending = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => pending.promise);
    const p = e.context.kt(); e.context.E(); pending.resolve([]); await p;
    expect(e.context.ve).not.toHaveBeenCalled();
    e.flushTimers(); await settle();
    expect(e.button.getAttribute('data-count')).toBe('1');
  });

  it('cannot publish a count from the previous account', async () => {
    const e = environment(badgeCode), pending = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => pending.promise);
    const p = e.context.kt(); e.state.userId = 'other-fictional-account'; pending.resolve(groups('STARE')); await p;
    expect(e.context.ve).not.toHaveBeenCalled();
  });
});

describe('production manually requested reminder sheet', () => {
  function sheet() {
    const e = environment();
    Object.assign(e.context, { rl: () => null, Er: () => false, Sr: 'shown', ei: 'closed',
      wn: vi.fn(async () => {}), Mr: vi.fn(), ol: vi.fn(), nakladkaOtwarta: () => false,
      arkuszCzekaWyzej: () => false, lekarzPisze: () => true,
      ponowArkuszPoZamknieciu: vi.fn(), ponowArkuszPoPrzerwie: vi.fn(), remShowReadError: vi.fn() });
    vm.runInContext(production(auth, 'tn'), e.context);
    return e;
  }

  it('automatic sync refresh cannot cancel the explicit bell click while the doctor is typing', async () => {
    const e = sheet(), pending = deferred();
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => pending.promise);
    const forced = e.context.tn({ force: true });
    expect(await e.context.tn()).toBe(false);
    expect(e.vault.listPatientNotesDueByDate).toHaveBeenCalledTimes(1);
    pending.resolve(groups('RĘCZNE')); expect(await forced).toBe(true);
    expect(e.context.Mr).toHaveBeenCalledTimes(1);
    expect(e.context.ponowArkuszPoPrzerwie).not.toHaveBeenCalled();
  });

  it('a newer manual opening supersedes an earlier manual read', async () => {
    const e = sheet(), older = deferred(), manual = deferred();
    e.context.lekarzPisze = () => false;
    e.vault.listPatientNotesDueByDate.mockImplementationOnce(() => older.promise).mockImplementationOnce(() => manual.promise);
    const first = e.context.tn({ force: true }); await settle();
    const second = e.context.tn({ force: true });
    manual.resolve(groups('RĘCZNE')); expect(await second).toBe(true);
    older.resolve(groups('STARSZE RĘCZNE')); expect(await first).toBe(false);
    expect(e.context.Mr).toHaveBeenCalledTimes(1);
    expect(e.context.Mr.mock.calls[0][0][0].notes[0].title).toBe('RĘCZNE');
  });

  it.each([undefined, {}, { force: false }])('an unsolicited call (%j) does not start sync, read data, or schedule an opening', async options => {
    const e = sheet();
    e.context.lekarzPisze = () => false;
    expect(await e.context.tn(options)).toBe(false);
    expect(e.context.wn).not.toHaveBeenCalled();
    expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
    expect(e.context.Mr).not.toHaveBeenCalled();
    expect(e.context.ponowArkuszPoZamknieciu).not.toHaveBeenCalled();
    expect(e.context.ponowArkuszPoPrzerwie).not.toHaveBeenCalled();
  });

  it('a fresh second device needs no daily marker from the first device and the bell still opens repeatedly', async () => {
    const first = sheet(), second = sheet();
    for (const e of [first, second]) {
      e.context.lekarzPisze = () => false;
      expect(await e.context.tn()).toBe(false);
      expect(e.context.wn).not.toHaveBeenCalled();
      expect(e.vault.listPatientNotesDueByDate).not.toHaveBeenCalled();
      expect(await e.context.tn({ force: true })).toBe(true);
      expect(await e.context.tn({ force: true })).toBe(true);
      expect(e.context.Mr).toHaveBeenCalledTimes(2);
    }
  });

  it('a failed manual read releases its priority and permits retry', async () => {
    const e = sheet(); e.vault.listPatientNotesDueByDate.mockRejectedValueOnce(Error('READ_FAILURE'));
    expect(await e.context.tn({ force: true })).toBe(false);
    expect(e.context.remShowReadError).toHaveBeenCalledTimes(1);
    expect(await e.context.tn({ force: true })).toBe(true);
    expect(e.context.Mr).toHaveBeenCalledTimes(1);
  });
});
