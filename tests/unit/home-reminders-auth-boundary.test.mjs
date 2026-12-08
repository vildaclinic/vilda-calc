import { reverseBscAuthHooks } from '../../tools/account-duplicate-dismissals-auth-hooks.mjs';
import { applyGabinetAuthHooks, gabinetAuthLayers } from '../../tools/home-gabinet-auth-hooks.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'espree';
import { describe, expect, it, vi } from 'vitest';
import { applyHomeRemindersHooks, reverseHomeRemindersHooks, verifyHomeRemindersHooks, HOME_REMINDERS_AUTH_BASE_SHA256 } from '../../tools/home-reminders-auth-hooks.mjs';

const source = fs.readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const beforeGabinet = gabinetAuthLayers(source).base;
const baseline = reverseHomeRemindersHooks(beforeGabinet);
const functions = [];
const stack = [[parse(source, { ecmaVersion: 'latest', range: true }), null]];
while (stack.length) {
  const [node, parent] = stack.pop();
  if (!node || typeof node !== 'object') continue;
  let next = parent;
  if (node.type === 'FunctionDeclaration') { functions.push({ name: node.id.name, parent, text: source.slice(...node.range) }); next = node.id.name; }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) stack.push(...value.map(child => [child, next]));
    else if (value && typeof value === 'object') stack.push([value, next]);
  }
}
function production(name, parent) {
  const found = functions.filter(fn => fn.name === name && (!parent || fn.parent === parent));
  if (found.length !== 1) throw Error('Ambiguous production function: ' + name);
  return found[0].text;
}
function environment() {
  const flags = new Set(['vilda-centile-live-reserved', 'vilda-centile-live-booting']);
  const state = { moved: true, marker: 'true', pro: true, unlocked: true, reader: true };
  const host = { id: 'remindersInline', isConnected: true, style: { height: '700px', minHeight: '700px', maxHeight: '700px' },
    getAttribute: () => state.marker, closest: () => state.moved ? {} : null,
    getClientRects: () => [1], getBoundingClientRect: () => ({ top: 500 }) };
  const doc = { documentElement: { classList: { contains: flag => flags.has(flag) } }, getElementById: () => host,
    querySelector: () => ({ offsetHeight: 900, getBoundingClientRect: () => ({ bottom: 900 }) }) };
  host.ownerDocument = doc;
  const vault = { isUnlocked: () => state.unlocked, get listPatientNotesDueByDate() { return state.reader ? () => [] : undefined; } };
  const win = { document: doc, __VILDA_HOME_WORKSPACE_PREVIEW__: true, VildaHomeRemindersPresentation: { decorate() {} }, innerWidth: 390 };
  const context = vm.createContext({ i: win, jt: () => vault, ll: () => state.pro, Lr: () => true, sl: () => false });
  vm.runInContext(['HomeRemindersInlineEnabled', 'HomeRemindersPresentationRequested', 'dl', 'remInlineReserved', 'Dr'].map(name => production(name)).join('\n'), context);
  return { context, win, host, doc, vault, state };
}

describe('optional home reminders native presentation boundary', () => {
  it('reverses to the exact native B1 artifact and replays idempotently without changing writers', () => {
    expect(createHash('sha256').update(reverseBscAuthHooks(baseline)).digest('hex')).toBe(HOME_REMINDERS_AUTH_BASE_SHA256);
    expect(applyHomeRemindersHooks(baseline)).toBe(beforeGabinet);
    expect(applyHomeRemindersHooks(beforeGabinet)).toBe(beforeGabinet);
    expect(applyGabinetAuthHooks(beforeGabinet)).toBe(source);
    expect(verifyHomeRemindersHooks(source).base).toBe(baseline);
    const cwd = fileURLToPath(new URL('../..', import.meta.url));
    expect(execFileSync(process.execPath, ['tools/patient_b1_auth_hooks.mjs', '--check'], { cwd, encoding: 'utf8' })).toContain('clinical builders preserved');
  });
  it('accepts the moved original host only while its registered overview slot owns it', () => {
    const e = environment();
    e.state.moved = false;
    e.win.VildaHomeRemindersRuntime = { ownsOverviewHost: candidate => candidate === e.host };
    expect(e.context.HomeRemindersInlineEnabled(e.host)).toBe(false);
    e.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    expect(e.context.HomeRemindersInlineEnabled(e.host)).toBe(true);
    expect(e.context.HomeRemindersInlineEnabled({ ...e.host })).toBe(false);
    e.win.VildaHomeRemindersRuntime = { ownsOverviewHost: () => false };
    expect(e.context.HomeRemindersInlineEnabled(e.host)).toBe(false);
  });
  it('keeps placement gates unless the exact original host is explicitly moved and the presentation is available', () => {
    const e = environment();
    expect(e.context.dl()).toBe(true); expect(e.context.remInlineReserved()).toBe(false);
    for (const change of [() => { e.state.moved = false; }, () => { e.state.marker = 'false'; },
      () => { e.host.id = 'other'; }, () => { e.host.isConnected = false; },
      () => { e.win.__VILDA_HOME_WORKSPACE_PREVIEW__ = false; }, () => { e.win.VildaHomeRemindersPresentation = null; }]) {
      const original = { ...e.state }; change();
      expect(e.context.dl()).toBe(false); expect(e.context.remInlineReserved()).toBe(true);
      Object.assign(e.state, original); e.host.id = 'remindersInline'; e.host.isConnected = true;
      e.win.__VILDA_HOME_WORKSPACE_PREVIEW__ = true; e.win.VildaHomeRemindersPresentation = { decorate() {} };
    }
  });
  it('keeps the account-wide inline host closed on entry to the standalone Gabinet until the patient host takes over', () => {
    const e = environment();
    e.doc.documentElement.classList.contains = () => false;
    Object.assign(e.context, { Fr: () => false, Lr: () => false, sl: () => true });
    vm.runInContext(production('remInlineAllowed'), e.context);
    e.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    e.win.location = { hash: '#gabinet' };
    e.state.moved = false;
    expect(e.context.remInlineAllowed(e.host)).toBe(false);
    e.state.moved = true;
    expect(e.context.remInlineAllowed(e.host)).toBe(true);
    e.state.moved = false;
    e.win.frameElement = {};
    expect(e.context.remInlineAllowed(e.host)).toBe(true);
    e.win.frameElement = null;
    e.win.location.hash = '';
    expect(e.context.remInlineAllowed(e.host)).toBe(true);
    e.win.location.hash = '#gabinet';
    e.win.__VILDA_HOME_GABINET_PREVIEW__ = false;
    expect(e.context.remInlineAllowed(e.host)).toBe(true);
  });
  it('does not bypass account/PRO/reader requirements and releases only the legacy dimensions for the opted-in host', () => {
    const e = environment();
    for (const key of ['pro', 'unlocked', 'reader']) { e.state[key] = false; expect(e.context.dl()).toBe(false); e.state[key] = true; }
    e.context.Dr(e.host); expect(e.host.style).toEqual({ height: '', minHeight: '', maxHeight: '' });
    e.state.marker = 'false'; e.win.innerWidth = 1440; e.context.Dr(e.host);
    expect(e.host.style).toEqual({ height: '400px', minHeight: '400px', maxHeight: '400px' });
  });
  it('carries an explicit presentation request to the top document and preserves default request options', () => {
    const opened = vi.fn(), opts = { newReminder: true }, ctx = vm.createContext({
      HomeRemindersRequested: true, HomeRemindersContext: null, options: {}, i: { top: { VildaAuthUI: { maybeShowReminders: opened } } },
    });
    vm.runInContext(production('remB22Request') + '\n' + production('HomeRemindersRequest', 'remB22Create'), ctx);
    ctx.HomeRemindersRequest(opts); expect(opened).toHaveBeenLastCalledWith({ force: true, newReminder: true, homePresentation: true, homeContext: null, contextLabel: '', showPatientName: true });
    expect(opts).toEqual({ newReminder: true });
    ctx.HomeRemindersRequested = false; ctx.HomeRemindersRequest(opts);
    expect(opened).toHaveBeenLastCalledWith({ force: true, newReminder: true });
  });
  it('retains a busy native dialog and changes presentation only after an idle dialog can close', () => {
    const previous = { alive: () => true, homePresentation: false, homeContext: null, root: {}, request: vi.fn(), close: vi.fn(), canChangePresentation: () => false };
    const root = { setAttribute: vi.fn(), showModal: vi.fn(), querySelector: () => ({ focus: vi.fn() }) };
    const next = { setGroups: vi.fn(), request: vi.fn(), fit: vi.fn() }, create = vi.fn(() => next);
    const ctx = vm.createContext({ remB22Full: previous, al: vi.fn(), remB22Node: () => root, remB22Create: create,
      zamknijPisaniePodArkuszem: vi.fn(), i: { __VILDA_HOME_WORKSPACE_PREVIEW__: true, VildaHomeRemindersPresentation: { decorate() {} },
        document: { body: { appendChild: vi.fn(), classList: { add: vi.fn() } } } } });
    vm.runInContext(production('HomeRemindersPresentationRequested') + '\n' + production('remB22Open'), ctx);
    expect(ctx.remB22Open([], {})).toBe(previous.root); expect(previous.request).toHaveBeenCalledWith({});
    expect(ctx.remB22Open([], { homePresentation: true })).toBe(previous.root);
    expect(previous.close).not.toHaveBeenCalled(); expect(create).not.toHaveBeenCalled();
    previous.canChangePresentation = () => true;
    expect(ctx.remB22Open([], { homePresentation: true })).toBe(root);
    expect(previous.close).toHaveBeenCalledOnce(); expect(create).toHaveBeenCalledWith(root, true, { homePresentation: true });
    expect(next.setGroups).toHaveBeenCalledWith([]); expect(next.request).toHaveBeenCalledWith({ homePresentation: true });
  });
  it('reuses the complete native detail body with no changed action or writer predicate', () => {
    const start = baseline.indexOf('  function renderDetail() {'), end = baseline.indexOf('  async function selectLinked(', start);
    expect(start).toBeGreaterThan(0); expect(end).toBeGreaterThan(start);
    const original = baseline.slice(start, end).trim().replace('function renderDetail() {', 'function HomeRemindersRenderDetail(detail, row) {')
      .replace('clear(detail); detail.scrollTop = 0; var row = currentRow();', 'clear(detail); detail.scrollTop = 0;')
      .replaceAll('remB22Request(', 'HomeRemindersRequest(')
      .replaceAll('ga(', 'HomeRemindersOpenEditor(')
      .replace("        close(); HomeRemindersOpenEditor({ patientId: note.patientId, note: note, onSaved: function () { HomeRemindersRequest({ noteId: note.id }); } });",
        "        var homeReturn = HomeRemindersContext ? HomeRemindersPosition() : null;\n        close(); HomeRemindersOpenEditor({ patientId: note.patientId, note: note, onSaved: function () { HomeRemindersRequest({ noteId: note.id }); },\n          onCancel: homeReturn ? function () { HomeRemindersRequest({ homePosition: homeReturn }); } : undefined });")
      .replace('if (!row) {', 'if (!row || !HomeRemindersOwnRow(row)) {')
      .replace('if (!saved && !note.completedAtISO', 'if (!HomeRemindersContext && !saved && !note.completedAtISO')
      .replace('if (state.busy) return; more.open = false;', 'if (state.busy || !alive() || !HomeRemindersOwnRow(row)) return; more.open = false;');
    expect(production('HomeRemindersRenderDetail', 'remB22Create')).toBe(original);
  });
  it('produces at most two actual native card nodes, full totals and native formatted labels without a read/write', () => {
    const rows = [
      { n: { id: 'qa-1', title: 'Fikcyjny krok planu', dueDateISO: '2026-11-16', careContext: { planId: 'qa-plan' } } },
      { n: { id: 'qa-2', title: 'Fikcyjny wynik', dueDateISO: '2026-11-18', category: 'wynik-badania' } },
      { n: { id: 'qa-3', title: 'Fikcyjny termin', dueDateISO: '2026-11-19', category: 'followup' } },
    ];
    const nodes = rows.map(row => ({ dataset: { noteId: row.n.id }, classList: { contains: () => false } })), render = vi.fn(), detail = vi.fn();
    let current = true;
    const ctx = vm.createContext({ HomeRemindersPresentation: { render }, HomeRemindersUpdating: false,
      alive: () => current, visible: () => rows, full: false, options: {},
      HomeRemindersReadPhase: 'ready', HomeRemindersHistoryReadPhase: 'ready', root: { classList: { contains: () => false } },
      state: { tab: 'active', rows, busy: false, editing: false, historyLoading: false, historyLimit: 50, savedOutcome: null },
      list: { querySelectorAll: () => nodes, children: nodes }, Fa: () => '2026-11-18',
      detail: { children: [] },
      Jv: () => ({ label: 'Natywna kategoria QA' }), make: () => ({ dataset: {} }), HomeRemindersRenderDetail: detail,
      Ot: (name, error) => { throw error; } });
    vm.runInContext(['remB22Day', 'remB22Date', 'remA7DaysLate', 'remA7Category'].map(name => production(name)).join('\n')
      + '\n' + production('status', 'remB22Create') + '\n' + production('HomeRemindersDateParts', 'remB22Create')
      + '\n' + production('HomeRemindersUpdate', 'remB22Create'), ctx);
    ctx.HomeRemindersUpdate(); const snapshot = render.mock.calls[0][0];
    expect(snapshot.total).toBe(3); expect(snapshot.entries).toHaveLength(2);
    expect(snapshot.entries[0].node).toBe(nodes[0]); expect(snapshot.entries[0]).toMatchObject({ sourceLabel: 'Plan opieki', dateLabel: '16.11.2026', dateParts: { day: '16', month: 'lis' }, statusLabel: '2 dni po terminie' });
    expect(snapshot.entries[1].sourceLabel).toBe('Oczekujący wynik'); expect(detail).not.toHaveBeenCalled();
    ctx.full = true; ctx.state.detached = rows[0]; ctx.state.selected = 'qa-1'; ctx.root.classList.contains = () => true;
    ctx.HomeRemindersUpdate(); expect(render.mock.calls[1][0].entries).toHaveLength(3); expect(detail).toHaveBeenCalledTimes(3);
    expect(render.mock.calls[1][0]).toMatchObject({ inlineFormEditing: true, detachedDetailVisible: true });
    expect(detail.mock.calls[0][1]).toBe(rows[0]);
    ctx.full = false; ctx.root.classList.contains = () => false; ctx.HomeRemindersReadPhase = 'loading'; ctx.HomeRemindersUpdate();
    expect(render.mock.calls[2][0]).toMatchObject({ phase: 'loading', total: null, inlineFormEditing: false, detachedDetailVisible: false });
    const feedback = { classList: { contains: name => name === 'vb22-error' } }, retry = { classList: { contains: name => name === 'vb22-text' } };
    ctx.detail.children = [feedback]; ctx.list.children = [retry];
    ctx.HomeRemindersReadPhase = 'error'; ctx.HomeRemindersUpdate();
    expect(render.mock.calls[3][0]).toMatchObject({ phase: 'error', total: null }); expect(render.mock.calls[3][0].feedbackNodes[0]).toBe(feedback);
    expect(render.mock.calls[3][0].tailNodes[0]).toBe(retry);
    ctx.HomeRemindersReadPhase = 'ready'; ctx.state.savedOutcome = { awaitingRead: true, readError: false }; ctx.HomeRemindersUpdate();
    expect(render.mock.calls[4][0]).toMatchObject({ phase: 'partial', total: null });
    ctx.detail.children = []; ctx.list.children = [feedback, retry];
    ctx.state.savedOutcome = null; ctx.state.tab = 'history'; ctx.HomeRemindersHistoryReadPhase = 'error'; ctx.HomeRemindersUpdate();
    expect(render.mock.calls[5][0]).toMatchObject({ phase: 'error', total: null });
    expect(render.mock.calls[5][0].feedbackNodes[0]).toBe(feedback);
    current = false; ctx.HomeRemindersUpdate(); expect(render).toHaveBeenCalledTimes(6);
  });
  it('publishes a failed native history read after its own error and retry nodes, then recovers', async () => {
    const errorNode = {}, retryNode = {}, list = { children: [], appendChild(node) { this.children.push(node); } };
    const update = vi.fn(), read = vi.fn().mockRejectedValueOnce(Error('FICTIONAL_HISTORY_READ')).mockResolvedValueOnce([]);
    const ctx = vm.createContext({ sequence: 0, searchNavigation: null, careReturn: null, full: true, search: {}, list,
      HomeRemindersHistoryReadPhase: 'loading', HomeRemindersUpdate: update, HomeRemindersContext: null,
      state: { tab: 'active', historyReady: false, historyLoading: false, editing: false, history: [] },
      root: { classList: { remove() {} } }, alive: () => true, vault: { listReminderHistory: read },
      render: vi.fn(), report: () => list.appendChild(errorNode), textButton: () => retryNode, remA7DatedRow: vi.fn() });
    vm.runInContext(production('HomeRemindersOwnNote', 'remB22Create') + '\n' + production('loadHistory', 'remB22Create') + '\n' + production('switchTab', 'remB22Create'), ctx);
    await ctx.switchTab('history');
    expect(ctx.HomeRemindersHistoryReadPhase).toBe('error'); expect(ctx.state.historyReady).toBe(false);
    expect(list.children).toEqual([errorNode, retryNode]); expect(update).toHaveBeenCalledOnce();
    await ctx.switchTab('history');
    expect(read).toHaveBeenCalledTimes(2); expect(ctx.HomeRemindersHistoryReadPhase).toBe('ready'); expect(ctx.state.historyReady).toBe(true);
  });
  // P-PRZYPOMNIENIA-STAN (owner decision 2026-12-07): the production list
  // render keeps the readable rows and names, in one status sentence, the
  // patients whose record the read could not open.
  function controllerMethod(name) {
    const found = [];
    (function walk(node, inside) {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'FunctionDeclaration' && node.id.name === 'remB22Create') inside = true;
      if (inside && node.type === 'Property' && node.key?.name === name) found.push(source.slice(...node.value.range));
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(child => walk(child, inside));
        else if (value && typeof value === 'object') walk(value, inside);
      }
    })(parse(source, { ecmaVersion: 'latest', range: true }), false);
    if (found.length !== 1) throw Error('Ambiguous controller method: ' + name);
    return found[0];
  }
  function fakeNode(tag, cls = '', text = '') {
    const attributes = new Map(), classes = new Set(String(cls || '').split(' ').filter(Boolean));
    return { tagName: tag.toUpperCase(), textContent: text || '', dataset: {}, children: [], nodeType: 1,
      classList: { contains: name => classes.has(name) },
      setAttribute(key, value) { attributes.set(key, String(value)); }, getAttribute: key => attributes.has(key) ? attributes.get(key) : null,
      appendChild(child) { const at = this.children.indexOf(child); if (at >= 0) this.children.splice(at, 1); this.children.push(child); return child; },
      querySelectorAll() { return this.children.filter(child => child.dataset.noteId); } };
  }
  function listView({ rows = [], visibleRows = rows, presentation = null, context = null } = {}) {
    const list = fakeNode('div'), alive = { value: true };
    const ctx = vm.createContext({ alive: () => alive.value, list, full: false, options: {}, HomeRemindersContext: context,
      HomeRemindersPresentation: presentation, HomeRemindersUpdating: false, HomeRemindersReadPhase: 'ready', HomeRemindersHistoryReadPhase: 'ready',
      state: { tab: 'active', filter: 'all', query: '', rows, history: [], selected: null, detached: null, editing: false, busy: false,
        historyLoading: false, historyLimit: 50, savedOutcome: null },
      unreadablePatients: 0, unreadableMessage: null, clearQueryButton: fakeNode('button', 'vb22-text', 'Wyczyść'),
      root: { classList: { contains: () => false } }, detail: { children: [] }, Fa: () => '2026-11-18',
      counts: vi.fn(), visible: () => visibleRows, renderDetail: vi.fn(), mountCare: vi.fn(), mountGlobalSearch: vi.fn(),
      clear: node => { node.children = []; }, make: fakeNode, textButton: text => fakeNode('button', 'vb22-text', text),
      rowNode: row => { const node = fakeNode('div', 'vb22-row', row.n.title); node.dataset.noteId = row.n.id; return node; },
      Jv: () => ({ label: 'Fikcyjna kategoria' }), Ot: (name, error) => { throw error; } });
    vm.runInContext(['remUnreadableText', 'remB22Day', 'remB22Date', 'remA7DaysLate', 'remA7Category'].map(name => production(name)).join('\n')
      + '\n' + ['unreadableNotice', 'render', 'status', 'HomeRemindersDateParts', 'HomeRemindersUpdate'].map(name => production(name, 'remB22Create')).join('\n')
      + '\nvar controller = { setUnreadablePatients: ' + controllerMethod('setUnreadablePatients') + ' };', ctx);
    return { ctx, list, alive, notices: () => list.children.filter(node => node.getAttribute('data-reminders-unreadable') !== null) };
  }
  const readable = [{ n: { id: 'qa-readable', title: 'Fikcyjna czytelna kontrola', dueDateISO: '2026-11-18', category: 'followup' }, g: { patientId: 'fikcyjny-a' } }];

  // A non-breaking space (U+00A0) keeps the number with its noun.
  it.each([[1, 'Nie udało się odczytać przypomnień 1\u00a0pacjenta.'], [2, 'Nie udało się odczytać przypomnień 2\u00a0pacjentów.'],
    [5, 'Nie udało się odczytać przypomnień 5\u00a0pacjentów.'], [22, 'Nie udało się odczytać przypomnień 22\u00a0pacjentów.']])(
    'shows one status sentence above the readable rows for %i skipped patients', (count, sentence) => {
      const view = listView({ rows: readable });
      view.ctx.controller.setUnreadablePatients(count); view.ctx.render();
      const [notice] = view.notices();
      expect(view.notices()).toHaveLength(1);
      expect(notice).toBe(view.list.children[0]);
      expect(notice.tagName).toBe('P'); expect(notice.classList.contains('vb22-error')).toBe(true);
      expect(notice.getAttribute('role')).toBe('status'); expect(notice.getAttribute('data-reminders-unreadable')).toBe(String(count));
      expect(notice.textContent).toBe(sentence); expect(notice.textContent).not.toContain('wczytać przypomnień');
      expect(view.list.children.map(node => node.dataset.noteId).filter(Boolean)).toEqual(['qa-readable']);
      // A repeated render (filter, refresh) reuses the same status node.
      view.ctx.render(); expect(view.notices()).toEqual([notice]);
    });

  it('shows no sentence for a complete read or in history, and replaces only the empty-list text', () => {
    const complete = listView({ rows: readable });
    complete.ctx.controller.setUnreadablePatients(0); complete.ctx.render();
    expect(complete.notices()).toHaveLength(0);
    const history = listView({ rows: readable, visibleRows: [] });
    history.ctx.controller.setUnreadablePatients(3); history.ctx.state.tab = 'history'; history.ctx.render();
    expect(history.notices()).toHaveLength(0);
    expect(history.list.children.map(node => node.textContent)).toEqual(['Brak wykonanych spraw z terminem.']);
    for (const context of [null, { patientId: 'fikcyjny-a' }]) {
      const empty = listView({ context });
      empty.ctx.render();
      expect(empty.list.children.map(node => node.textContent)).toEqual([context
        ? 'Brak przypomnień wybranego pacjenta. Możesz dodać nowe przypomnienie.' : 'Brak przypomnień na dziś. Możesz dodać nowe przypomnienie.']);
      empty.ctx.controller.setUnreadablePatients(1); empty.ctx.render();
      expect(empty.list.children.map(node => node.textContent)).toEqual(['Nie udało się odczytać przypomnień 1\u00a0pacjenta.']);
    }
    // Readable rows outside the current filter keep the existing filter message.
    const filtered = listView({ rows: readable, visibleRows: [] });
    filtered.ctx.controller.setUnreadablePatients(2); filtered.ctx.render();
    expect(filtered.list.children.map(node => node.textContent)).toEqual(['Nie udało się odczytać przypomnień 2\u00a0pacjentów.', 'Brak spraw w tym filtrze.']);
    // A closed view ignores the setter; a non-positive count is no sentence.
    filtered.alive.value = false; filtered.ctx.controller.setUnreadablePatients(4); expect(filtered.ctx.unreadablePatients).toBe(2);
    filtered.alive.value = true; filtered.ctx.controller.setUnreadablePatients(-1); expect(filtered.ctx.unreadablePatients).toBe(0);
  });

  it('hands the sentence to the home presentation with the readable entries in the ready phase', () => {
    const render = vi.fn(), view = listView({ rows: readable, presentation: { render } });
    view.ctx.controller.setUnreadablePatients(1); view.ctx.render();
    const snapshot = render.mock.calls.at(-1)[0], [notice] = view.notices();
    expect(snapshot).toMatchObject({ phase: 'ready', total: 1 });
    expect(snapshot.entries.map(entry => entry.id)).toEqual(['qa-readable']);
    expect(snapshot.tailNodes).toContain(notice); expect(snapshot.feedbackNodes).toContain(notice);
  });

  // Review fix F1: next to the sentence alone, the count is blank as after a
  // failed read; a "0" could read as "nothing due". Readable rows keep their count.
  it('leaves the count blank when the sentence stands alone and counts readable rows otherwise', () => {
    const make = options => { const render = vi.fn(); return { ...listView({ ...options, presentation: { render } }), render }; };
    const snapshot = view => view.render.mock.calls.at(-1)[0];
    for (const context of [null, { patientId: 'fikcyjny-a' }]) {
      const empty = make({ context });
      empty.ctx.controller.setUnreadablePatients(1); empty.ctx.render();
      const [notice] = empty.notices();
      expect(snapshot(empty)).toMatchObject({ phase: 'ready', total: null, entries: [] });
      expect(snapshot(empty).tailNodes).toEqual([notice]);
      // A complete empty read still shows "0".
      empty.ctx.controller.setUnreadablePatients(0); empty.ctx.render();
      expect(snapshot(empty)).toMatchObject({ phase: 'ready', total: 0, entries: [] });
    }
    for (const count of [1, 3]) {
      const withRows = make({ rows: readable });
      withRows.ctx.controller.setUnreadablePatients(count); withRows.ctx.render();
      expect(snapshot(withRows)).toMatchObject({ phase: 'ready', total: 1 });
      expect(snapshot(withRows).entries.map(entry => entry.id)).toEqual(['qa-readable']);
    }
    // Readable rows outside the filter and the history tab keep their count.
    const filtered = make({ rows: readable, visibleRows: [] });
    filtered.ctx.controller.setUnreadablePatients(2); filtered.ctx.render();
    expect(snapshot(filtered)).toMatchObject({ phase: 'ready', total: 0 });
    const history = make({ visibleRows: [] });
    history.ctx.controller.setUnreadablePatients(2); history.ctx.state.tab = 'history'; history.ctx.render();
    expect(snapshot(history)).toMatchObject({ phase: 'ready', total: 0 });
    // A failed read stays blank whatever the count.
    const failed = make({});
    failed.ctx.HomeRemindersReadPhase = 'error'; failed.ctx.render();
    expect(snapshot(failed).total).toBeNull();
  });

  it('disposes presentation and nested-dialog callbacks once without preventing native cleanup', () => {
    const child = vi.fn(), destroy = vi.fn(() => { throw Error('Fikcyjny błąd dekoratora'); }), logged = vi.fn();
    const ctx = vm.createContext({ HomeRemindersPresentation: { destroy }, HomeRemindersMainCleanup: null, HomeRemindersOutcomeCleanup: child, Ot: logged });
    vm.runInContext(production('HomeRemindersClearOutcome', 'remB22Create') + '\n' + production('HomeRemindersDispose', 'remB22Create'), ctx);
    ctx.HomeRemindersDispose(); ctx.HomeRemindersDispose(); expect(child).toHaveBeenCalledOnce(); expect(destroy).toHaveBeenCalledOnce();
    expect(ctx.HomeRemindersPresentation).toBeNull(); expect(ctx.HomeRemindersOutcomeCleanup).toBeNull(); expect(logged).toHaveBeenCalledOnce();
  });
});
