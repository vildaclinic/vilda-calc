import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// Wykonujemy pełną produkcyjną funkcję it(), łącznie z jej listenerem click.
// Podstawione są tylko DOM oraz zależności popovera i dostępne API nawigacji.
const source = readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
const start = source.indexOf('function it(){');
const end = source.indexOf('function te(){', start);
if (start < 0 || end < 0) throw new Error('Nie znaleziono produkcyjnego popovera pacjenta.');
const production = source.slice(start, end);
const menuNavigation = source.slice(source.indexOf('function Cm_menuOwner('), source.indexOf('function Cm_refreshMenuActions('));
const shellNavigation = source.slice(source.indexOf('function Cm_shell('), source.indexOf('function Cm_cancelFocus('));
// Keep the complete production save projection and its lifecycle state. The
// navigation listener calls it when opening the popover, even with no SSI.
const saveStateGlobals = source.slice(source.indexOf('var Ch_saveDocument='), source.indexOf('function Ch_searchIcon('));
const stateMirror = source.slice(source.indexOf('function Ch_saveContext('), source.indexOf('function Ch_refreshMenuPro('));
const transferObservers = source.slice(source.indexOf('var Ch_deliveryOwner='), source.indexOf('function Ch_refreshSync('));
const attributeHelper = source.slice(source.indexOf('function Ch_attr('), source.indexOf('function Ch_sameOwner('));
// The save projection also refreshes Clear availability. Include that real
// projection and its context checks; this navigation fixture has no form.
const clearProjection = source.slice(source.indexOf('function Cm_clearDisplayed('), source.indexOf('function Cm_menuItem('));

function popover(window = {}, initialId = 'fikcyjny-pacjent-A') {
  let patientId = initialId;
  const listeners = new Map();
  const button = { addEventListener: (type, fn) => listeners.set(type, fn), focus: vi.fn() };
  const chip = { setAttribute: vi.fn(), getAttribute: () => null, classList: { contains: () => false } };
  const document = {
    getElementById: (id) => id === 'vildaPatientChip' ? chip : null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const panel = {
    innerHTML: '', hidden: true,
    querySelector: (selector) => selector === '[data-vilda-open-card]' ? button : null,
    classList: { add: vi.fn(), remove: vi.fn() },
  };
  // The visible menu legend now uses the same guarded patient entry as the
  // patient button. Run that actual production path with an unlocked owner.
  window.VildaVault ||= { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fictional-popover-owner' }) };
  window.addEventListener ||= vi.fn();
  window.removeEventListener ||= vi.fn();
  const close = vi.fn(), tip = vi.fn();
  const open = new Function('r', 'o', 'h', 'at', 'rt', 'Ce', 'te', 'le', 'Cm_closeDrawer', 'F',
    `var O=false,Ch_statusAnchor=null,Cm_unavailable='Unavailable';${saveStateGlobals}${transferObservers}${attributeHelper}${clearProjection}${stateMirror}${menuNavigation}${shellNavigation}${production};Ch_refreshSaveState();return it;`)(
    window, document, panel, () => {}, () => '<button data-vilda-open-card>Karta Pacjenta</button>',
    () => patientId, close, () => {}, () => {}, tip,
  );
  open();
  const click = async () => {
    const stopPropagation = vi.fn();
    const listener = listeners.get('click');
    if (!listener) throw new Error('Produkcja nie zamontowała przycisku Karta Pacjenta.');
    listener({ stopPropagation });
    await Promise.resolve();
    expect(stopPropagation).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  };
  return { click, setId: (value) => { patientId = value; }, panel, chip, tip };
}

describe('Karta Pacjenta w chipie — rzeczywisty listener nawigacji', () => {
  it('lokalna powłoka ma pierwszeństwo przed powłoką rodzica i samodzielnym auth UI', async () => {
    const local = vi.fn();
    const parent = vi.fn();
    const auth = vi.fn();
    await popover({
      VildaShell: { navigate: vi.fn(), openPatientCardInStart: local },
      parent: { VildaShell: { navigate: vi.fn(), openPatientCardInStart: parent } },
      VildaAuthUI: { showPatientCard: auth },
    }).click();
    expect(local).toHaveBeenCalledExactlyOnceWith('fikcyjny-pacjent-A');
    expect(parent).not.toHaveBeenCalled();
    expect(auth).not.toHaveBeenCalled();
  });

  it('wewnątrz ramki używa dostępnej powłoki rodzica', async () => {
    const parent = vi.fn();
    const auth = vi.fn();
    await popover({
      parent: { VildaShell: { navigate: vi.fn(), openPatientCardInStart: parent } },
      VildaAuthUI: { showPatientCard: auth },
    }).click();
    expect(parent).toHaveBeenCalledExactlyOnceWith('fikcyjny-pacjent-A');
    expect(auth).not.toHaveBeenCalled();
  });

  it('na samodzielnej stronie przekazuje ID do VildaAuthUI.showPatientCard', async () => {
    const auth = vi.fn();
    const window = { VildaAuthUI: { showPatientCard: auth } };
    window.parent = window;
    await popover(window).click();
    expect(auth).toHaveBeenCalledExactlyOnceWith('fikcyjny-pacjent-A');
  });

  it('niedostępne API powłoki nie zatrzymuje fallbacku auth UI', async () => {
    const auth = vi.fn();
    await popover({
      VildaShell: { openPatientCardInStart: null },
      parent: { VildaShell: {} },
      VildaAuthUI: { showPatientCard: auth },
    }).click();
    expect(auth).toHaveBeenCalledExactlyOnceWith('fikcyjny-pacjent-A');
  });

  it('odmowa dostępu do obcej ramki rodzica nie blokuje lokalnego auth UI', async () => {
    const auth = vi.fn();
    const parent = {};
    Object.defineProperty(parent, 'VildaShell', {
      get() { throw new Error('Blocked cross-origin frame access'); },
    });
    const env = popover({ parent, VildaAuthUI: { showPatientCard: auth } });
    await expect(env.click()).resolves.toBeUndefined();
    expect(auth).toHaveBeenCalledExactlyOnceWith('fikcyjny-pacjent-A');
  });

  it.each(['', null])('brak bieżącego ID (%s) nie otwiera żadnej karty', async (id) => {
    const local = vi.fn();
    const parent = vi.fn();
    const auth = vi.fn();
    await popover({
      VildaShell: { navigate: vi.fn(), openPatientCardInStart: local },
      parent: { VildaShell: { navigate: vi.fn(), openPatientCardInStart: parent } },
      VildaAuthUI: { showPatientCard: auth },
    }, id).click();
    expect(local).not.toHaveBeenCalled();
    expect(parent).not.toHaveBeenCalled();
    expect(auth).not.toHaveBeenCalled();
  });

  it('czyta ID w momencie kliknięcia, także gdy pacjent zmienił się po otwarciu popovera', async () => {
    const auth = vi.fn();
    const env = popover({ VildaAuthUI: { showPatientCard: auth } });
    env.setId('fikcyjny-pacjent-B');
    await env.click();
    expect(auth).toHaveBeenCalledExactlyOnceWith('fikcyjny-pacjent-B');
  });

  it('zablokowany sejf zatrzymuje kartę przed auth UI i wyjaśnia potrzebę logowania', async () => {
    const auth = vi.fn();
    const env = popover({ VildaAuthUI: { showPatientCard: auth }, VildaVault: { isUnlocked: () => false } });
    await env.click();
    expect(auth).not.toHaveBeenCalled();
    expect(env.tip).toHaveBeenCalledOnce();
    expect(env.tip.mock.calls[0][1]).toContain('Zaloguj się');
  });
});

// P-FORMULARZ-BEZ-KARTY: the same production slices (save projection, palette,
// Clear contexts and the popover's card offer) on a Start-like form whose
// kartoteka patient has no open card. Fictional data only.
const palette = source.slice(source.indexOf('var de={'), source.indexOf(',h=null,O=!1;'));
const UNBOUND = Object.freeze({ patientId: 'fikcyjny-pacjent-bez-karty', name: 'Fikcyjny Pacjent Bez Karty' });
const UNBOUND_TITLE = 'Formularz pacjenta Fikcyjny Pacjent Bez Karty bez otwartej karty. Nie można go zapisać — wyczyść formularz albo wybierz pacjenta z listy.';

function element(attributes = {}, children = {}) {
  const values = new Map(Object.entries(attributes));
  return {
    textContent: '', innerHTML: '', hidden: false, isConnected: true, disabled: false,
    getAttribute: name => values.has(name) ? values.get(name) : null,
    setAttribute: (name, value) => { values.set(name, String(value)); },
    removeAttribute: name => { values.delete(name); },
    hasAttribute: name => values.has(name),
    toggleAttribute: (name, on) => { if (on) values.set(name, ''); else values.delete(name); },
    querySelector: selector => children[selector] || null,
    closest: () => null, addEventListener: vi.fn(), focus: vi.fn(),
    classList: { add: vi.fn(), remove: vi.fn(), contains: () => false },
  };
}

function unboundStart({ patientId = null, state = 'new_patient', form = UNBOUND, record = { patientId: UNBOUND.patientId } } = {}) {
  const storage = new Map(patientId ? [['vildaCurrentPatientId', patientId]] : []);
  const menuLabel = element(), headerLabel = element();
  const menuStatus = element({ 'data-menu-save-status': '' }, { '[data-menu-save-label]': menuLabel });
  const headerStatus = element({ 'data-menu-save-status': '', 'data-header-save-status': '' }, { '[data-menu-save-label]': headerLabel, '[data-header-save-icon]': element() });
  const menuClear = element({ 'data-menu-clear': '' });
  const nativeClear = element(); nativeClear.click = vi.fn();
  const workspace = element({ 'data-vhome-screen': 'start' });
  const doc = {
    readyState: 'complete', documentElement: { classList: { contains: () => false } },
    getElementById: id => ({ clearAllDataBtn: nativeClear, calcForm: element() })[id] || null,
    querySelector: selector => selector === '[data-vhome-screen]' ? workspace : null,
    querySelectorAll: selector => selector === '[data-menu-save-status]' ? [menuStatus, headerStatus] : selector === '[data-menu-clear]' ? [menuClear] : [],
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  };
  let token = Object.freeze({ epoch: 1 });
  const deletions = [];
  const vault = {
    isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikcyjny-wlasciciel' }),
    onPatientDeleted: vi.fn(callback => { deletions.push(callback); }),
    getPatient: vi.fn(async () => record),
    captureSyncOperationSession: vi.fn(() => token),
    assertSyncOperationSession: vi.fn(value => { if (value !== token) throw new Error('Fikcyjna zmiana sesji sejfu.'); }),
  };
  const indicator = {
    getState: () => state,
    _buildTitleAttr: value => value === 'new_patient' && indicator.getUnboundForm() ? UNBOUND_TITLE : 'Fikcyjny tytuł stanu ' + value,
    // Like production, the qualifier exists only without the tab's card ID.
    getUnboundForm: vi.fn(() => storage.get('vildaCurrentPatientId') ? null : form),
    getCurrentDecision: () => ({ ready: true, state: state === 'error' ? 'dirty' : state }),
    isReadyForSharedReference: () => true,
  };
  const shell = { navigate: vi.fn(), openPatientCardInStart: vi.fn() };
  const win = {
    document: doc, location: { href: 'http://127.0.0.1/index.html', pathname: '/index.html', hash: '' },
    sessionStorage: { getItem: key => storage.get(key) ?? null },
    VildaVault: vault, VildaSaveStatusIndicator: indicator, VildaUnsavedGuard: { run: vi.fn() },
    VildaClearRecovery: { ready: () => true, open: vi.fn() },
    addEventListener: vi.fn(), removeEventListener: vi.fn(), setTimeout: vi.fn(),
  };
  win.parent = win;
  let inserted = null;
  const panel = {
    innerHTML: '', hidden: true, classList: { add: vi.fn(), remove: vi.fn() }, focus: vi.fn(),
    querySelector: selector => selector === '[data-vilda-open-unbound-card]' ? inserted : null,
    insertAdjacentHTML(position, html) {
      const sub = element(); inserted = element({}, { '.vsp-action-sub': sub }); inserted.sub = sub; inserted.html = html; inserted.position = position;
      const self = inserted; inserted.remove = vi.fn(() => { if (inserted === self) inserted = null; });
    },
  };
  const close = vi.fn(), drawer = vi.fn(), tip = vi.fn();
  const api = new Function('r', 'o', 'h', 'at', 'rt', 'Ce', 'te', 'le', 'Cm_closeDrawer', 'F',
    `var O=false,Ch_statusAnchor=null,Cm_unavailable='Unavailable',Cm_visible=()=>false;${palette};${saveStateGlobals}${transferObservers}${attributeHelper}${clearProjection}${stateMirror}${menuNavigation}${shellNavigation}${production};Ch_refreshSaveState();return {open:it,refresh:Ch_refreshSaveState,context:Cm_clearUnboundContext,clear:Cm_clearMenu,current:Cm_clearCurrent};`)(
    win, doc, panel, () => {}, () => '', () => storage.get('vildaCurrentPatientId') || null, close, () => {}, drawer, tip,
  );
  return { api, win, doc, vault, indicator, storage, shell, panel, nativeClear, menuStatus, menuLabel, headerStatus, headerLabel, menuClear, close, drawer, tip,
    offer: () => inserted, setToken() { token = Object.freeze({ epoch: 2 }); },
    // The chrome's delivery observer also listens; its slice is not loaded in this harness.
    deleted() { deletions.forEach(callback => { try { callback({ patientId: UNBOUND.patientId }); } catch (error) { if (!(error instanceof ReferenceError)) throw error; } }); },
    setForm(value) { form = value; } };
}

describe('P-FORMULARZ-BEZ-KARTY — status, Wyczyść i karta w produkcyjnym chrome', () => {
  it('nazywa stan „Formularz bez karty” / „Bez karty” i odblokowuje „Wyczyść” dla formularza na Start', () => {
    const env = unboundStart();
    expect(env.menuStatus.getAttribute('data-save-state')).toBe('unbound');
    expect(env.menuLabel.textContent).toBe('Formularz bez karty');
    expect(env.menuStatus.getAttribute('title')).toBe(UNBOUND_TITLE);
    expect(env.headerStatus.getAttribute('data-save-state')).toBe('unbound');
    expect(env.headerLabel.textContent).toBe('Bez karty');
    expect(env.headerStatus.getAttribute('aria-label')).toBe(UNBOUND_TITLE);
    expect(env.menuClear.disabled).toBe(false);
    expect(env.menuClear.getAttribute('data-clear-mode')).toBe('unbound');
    expect(env.menuClear.getAttribute('title')).toBe('Wyczyść formularz pacjenta Fikcyjny Pacjent Bez Karty (karta pacjenta nie jest otwarta)');
  });

  it('wpisany nowy pacjent zostaje „Nowy pacjent”, a błąd zapisu nie staje się formularzem bez karty', () => {
    const typed = unboundStart({ form: null });
    expect(typed.menuStatus.getAttribute('data-save-state')).toBe('new');
    expect(typed.menuLabel.textContent).toBe('Nowy pacjent');
    expect(typed.menuClear.disabled).toBe(true);
    expect(typed.menuClear.getAttribute('data-clear-mode')).toBe('blocked');
    expect(typed.api.context()).toBeNull();
    typed.api.clear(typed.menuClear);
    expect(typed.win.VildaClearRecovery.open).not.toHaveBeenCalled();
    expect(typed.nativeClear.click).not.toHaveBeenCalled();
    expect(typed.win.VildaUnsavedGuard.run).not.toHaveBeenCalled();
    // The production chrome applies the qualifier to "new" only, even if a pane reports it.
    const failed = unboundStart({ state: 'error' });
    expect(failed.menuStatus.getAttribute('data-save-state')).toBe('error');
    expect(failed.menuLabel.textContent).toBe('Błąd zapisu');
  });

  it('Cm_clearUnboundContext daje kontekst formularza Start, a z ID karty nic', () => {
    const env = unboundStart();
    expect(env.api.context()).toMatchObject({ win: env.win, doc: env.doc, button: env.nativeClear, unbound: UNBOUND });
    const bound = unboundStart({ patientId: UNBOUND.patientId });
    expect(bound.api.context()).toBeNull();
    // Even a stale qualifier cannot act once the tab has a card ID.
    bound.indicator.getUnboundForm.mockReturnValue(UNBOUND);
    expect(bound.api.context()).toBeNull();
    expect(bound.api.current(null)).toBe(false);
    expect(bound.win.VildaUnsavedGuard.run).not.toHaveBeenCalled();
  });

  it('kliknięcie sprzed wczytania formularza odświeża przycisk bez czyszczenia danych', () => {
    const env = unboundStart({ form: null });
    expect(env.menuClear.getAttribute('data-clear-mode')).toBe('blocked');
    env.setForm(UNBOUND);
    env.api.clear(env.menuClear);
    expect(env.menuClear.getAttribute('data-clear-mode')).toBe('unbound');
    expect(env.win.VildaClearRecovery.open).not.toHaveBeenCalled();
    expect(env.win.VildaUnsavedGuard.run).not.toHaveBeenCalled();
    expect(env.nativeClear.click).not.toHaveBeenCalled();
  });

  it('Wyczyść pyta strażnika i czyści formularz dopiero po odrzuceniu, bez wiązania pacjenta', () => {
    const env = unboundStart();
    env.api.clear(env.menuClear);
    expect(env.win.VildaUnsavedGuard.run).toHaveBeenCalledOnce();
    const options = env.win.VildaUnsavedGuard.run.mock.calls[0][0];
    expect(options).toMatchObject({ reason: 'clear', patientLabel: 'Fikcyjny Pacjent Bez Karty' });
    expect(options.isCurrent()).toBe(true);
    expect(env.menuClear.disabled).toBe(true);
    expect(env.nativeClear.click).not.toHaveBeenCalled();
    options.onProceed();
    expect(env.nativeClear.click).toHaveBeenCalledOnce();
    expect(env.storage.get('vildaCurrentPatientId')).toBeUndefined();
  });

  it('odrzucenie po otwarciu karty w innej ramce nie czyści już tego formularza', () => {
    const env = unboundStart();
    env.api.clear(env.menuClear);
    const options = env.win.VildaUnsavedGuard.run.mock.calls[0][0];
    env.storage.set('vildaCurrentPatientId', UNBOUND.patientId);
    expect(options.isCurrent()).toBe(false);
    options.onProceed();
    expect(env.nativeClear.click).not.toHaveBeenCalled();
  });

  // P-PRO-HISTORY (decyzja właściciela 2026-12-22): dane z innego planu leżą pod ekranem Start.
  // „Wyczyść” z menu jest wtedy jedyną drogą bez wybierania innego pacjenta.
  function planStart(patientId = null) {
    const env = unboundStart({ patientId, form: null, state: 'hidden' });
    let content = 'draft';
    env.win.VildaPersistence = { isGrowthSessionBlocked: () => content !== null };
    env.indicator.getCurrentDecision = () => ({ ready: false, state: 'hidden', scope: {}, ...(content && content !== 'pending' && { planConflict: content }) });
    env.setContent = value => { content = value; env.api.refresh(); };
    env.api.refresh();
    return env;
  }
  const mode = env => env.menuClear.getAttribute('data-clear-mode');

  it.each([null, 'fikcyjny-pacjent-A'])('Wyczyść odrzuca dane z innego planu, także z ID karty (%s)', patientId => {
    const env = planStart(patientId);
    expect(mode(env)).toBe('unbound');
    expect(env.menuClear.disabled).toBe(false);
    expect(env.menuClear.getAttribute('title')).toBe('Odrzuć dane z innego planu lub sprzed zalogowania i wyczyść formularz');
    env.api.clear(env.menuClear);
    let options = env.win.VildaUnsavedGuard.run.mock.lastCall[0];
    expect(options.reason).toBe('clear');
    expect(options.patientLabel).toBeUndefined();
    options.onCancel();
    expect(env.nativeClear.click).not.toHaveBeenCalled();
    expect(mode(env)).toBe('unbound');

    env.api.clear(env.menuClear);
    options = env.win.VildaUnsavedGuard.run.mock.lastCall[0];
    expect(options.isCurrent()).toBe(true);
    options.onProceed();
    expect(env.nativeClear.click).toHaveBeenCalledOnce();
    expect(env.win.VildaClearRecovery.open).not.toHaveBeenCalled();
  });

  it('Wyczyść nie działa, gdy plan jest dopiero potwierdzany albo nie ma czego odrzucić', () => {
    const env = planStart();
    for (const content of ['pending', 'empty', null]) {
      env.setContent(content);
      expect(mode(env), String(content)).toBe('blocked');
    }
    env.api.clear(env.menuClear);
    expect(env.win.VildaUnsavedGuard.run).not.toHaveBeenCalled();
  });

  it.each([
    ['zmianie karty', env => env.storage.set('vildaCurrentPatientId', 'fikcyjny-pacjent-B')],
    ['zdjęciu blokady w innym panelu', env => env.setContent(null)],
  ])('odpowiedź po %s nie czyści formularza', (_opis, zmien) => {
    const env = planStart('fikcyjny-pacjent-A');
    env.api.clear(env.menuClear);
    const options = env.win.VildaUnsavedGuard.run.mock.lastCall[0];
    zmien(env);
    expect(options.isCurrent()).toBe(false);
    options.onProceed();
    expect(env.nativeClear.click).not.toHaveBeenCalled();
  });

  it('„Otwórz kartę pacjenta” pojawia się dopiero po potwierdzeniu rekordu w sejfie i otwiera kartę w Start', async () => {
    const env = unboundStart();
    env.win.VildaShell = env.shell;
    env.api.open();
    expect(env.offer()).toBeNull();
    for (let i = 0; i < 4; i++) await Promise.resolve();
    expect(env.vault.getPatient).toHaveBeenCalledExactlyOnceWith(UNBOUND.patientId);
    expect(env.vault.assertSyncOperationSession).toHaveBeenCalledOnce();
    const offer = env.offer();
    expect(offer.position).toBe('afterbegin');
    expect(offer.html).toContain('Otwórz kartę pacjenta');
    expect(offer.sub.textContent).toBe('Fikcyjny Pacjent Bez Karty · z kartoteki');
    expect(env.storage.get('vildaCurrentPatientId')).toBeUndefined();
    const click = offer.addEventListener.mock.calls.find(([type]) => type === 'click')[1];
    click({ stopPropagation: vi.fn() });
    expect(env.shell.openPatientCardInStart, 'the click checks the record again first').not.toHaveBeenCalled();
    for (let i = 0; i < 12; i++) await Promise.resolve();
    expect(env.vault.getPatient).toHaveBeenCalledTimes(2);
    expect(env.close).toHaveBeenCalledOnce();
    expect(env.shell.openPatientCardInStart).toHaveBeenCalledExactlyOnceWith(UNBOUND.patientId);
  });

  const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  async function shownOffer() {
    const env = unboundStart();
    env.win.VildaShell = env.shell;
    env.api.open();
    await flush();
    const offer = env.offer();
    expect(offer).not.toBeNull();
    return { env, offer, click: offer.addEventListener.mock.calls.find(([type]) => type === 'click')[1] };
  }

  it.each([
    ['the record was deleted after the offer', env => env.vault.getPatient.mockResolvedValue(null)],
    ['the form now holds another patient without a card', env => env.setForm({ patientId: 'fikcyjny-inny-pacjent', name: 'Fikcyjny Inny Pacjent' })],
    ['the vault session changed', env => env.setToken()],
    ['the tab opened a card', env => env.storage.set('vildaCurrentPatientId', 'fikcyjny-inny-pacjent')],
  ])('a click does not open the card when %s; the offer goes', async (name, arrange) => {
    const { env, offer, click } = await shownOffer();
    arrange(env);
    click({ stopPropagation: vi.fn() });
    await flush();
    expect(env.shell.openPatientCardInStart).not.toHaveBeenCalled();
    expect(env.close).not.toHaveBeenCalled();
    expect(offer.remove).toHaveBeenCalled();
    expect(env.offer()).toBeNull();
    expect(env.tip).toHaveBeenCalledOnce();
  });

  it('a deletion while the popover is open withdraws the offer only if the record is gone', async () => {
    const { env, offer } = await shownOffer();
    env.deleted();
    await flush();
    expect(offer.remove, 'another patient was deleted; this record is still there').not.toHaveBeenCalled();
    env.vault.getPatient.mockResolvedValue(null);
    env.deleted();
    await flush();
    expect(offer.remove).toHaveBeenCalled();
    expect(env.offer()).toBeNull();
  });

  it('a passive route keeps "Bez karty" for the form captured on Start (shell presentation)', () => {
    const env = unboundStart();
    env.win.VildaShell = { getSidebarPresentation: () => ({ state: 'new_patient', title: UNBOUND_TITLE, unbound: { name: UNBOUND.name }, save: null, documents: null, clear: null }) };
    env.api.refresh();
    expect(env.menuStatus.getAttribute('data-save-state')).toBe('unbound');
    expect(env.menuLabel.textContent).toBe('Formularz bez karty');
    expect(env.headerLabel.textContent).toBe('Bez karty');
    expect(env.headerStatus.getAttribute('aria-label')).toBe(UNBOUND_TITLE);
    // Control: a captured typed new patient stays "Nowy pacjent".
    env.win.VildaShell = { getSidebarPresentation: () => ({ state: 'new_patient', title: 'Fikcyjny tytuł stanu new_patient', save: null, documents: null, clear: null }) };
    env.api.refresh();
    expect(env.menuStatus.getAttribute('data-save-state')).toBe('new');
    expect(env.menuLabel.textContent).toBe('Nowy pacjent');
  });

  it.each([
    ['brak rekordu w sejfie', env => env.vault.getPatient.mockResolvedValue(null)],
    ['zmiana sesji sejfu w trakcie odczytu', env => env.vault.getPatient.mockImplementation(async () => { env.setToken(); return { patientId: UNBOUND.patientId }; })],
    ['karta otwarta w trakcie odczytu', env => env.vault.getPatient.mockImplementation(async () => { env.storage.set('vildaCurrentPatientId', UNBOUND.patientId); return { patientId: UNBOUND.patientId }; })],
  ])('nie proponuje karty: %s', async (name, arrange) => {
    const env = unboundStart(); arrange(env);
    env.api.open();
    await flush();
    expect(env.vault.getPatient).toHaveBeenCalledOnce();
    expect(env.offer()).toBeNull();
  });
});
