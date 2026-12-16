import fs from 'node:fs';
import vm from 'node:vm';
import { expect, it, vi } from 'vitest';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

it('paints status and all patient actions from one native load snapshot, without recursive refresh', () => {
  const source = fs.readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
  const node = () => { const attrs = new Map(); return { disabled: false,
    setAttribute: (key, value) => attrs.set(key, String(value)), removeAttribute: key => attrs.delete(key),
    hasAttribute: key => attrs.has(key), getAttribute: key => attrs.get(key) ?? null, querySelector: () => null }; };
  const status = node(), toggle = node(), save = node(), shortcut = node(), documents = node(), clear = node(), doc = { querySelector: () => null };
  const clock = { setTimeout: vi.fn(() => 1), clearTimeout: vi.fn() };
  const win = { document: doc, __VILDA_HOME_GABINET_PREVIEW__: true };
  const owner = { doc, win };
  const loading = { state: 'loading', loading: true, save: null, documents: null, clear: null };
  const read = vi.fn().mockReturnValueOnce(loading).mockReturnValue(null);
  const ctx = vm.createContext({ r: clock, o: { getElementById: id => id === 'docproVisitToggleSidebar' ? toggle : null,
    querySelectorAll: selector => selector === '[data-menu-save-status]' ? [status]
    : selector === '[data-menu-clear]' ? [clear] : selector.includes('saveDataBtnSidebar')
      ? [save, ...(selector.includes('[data-header-menu-save]') ? [shortcut] : [])] : [documents] },
    O: false, Ch_saveDocument: doc, Ch_saveContext: () => owner, Ch_bindSaveSource: () => {},
    Ch_saveSource: () => ({ ready: true, api: { getState: () => 'saved' } }),
    Ch_startupView: null, Cm_navigationPresentation: read, Cm_bindClear: () => {}, Cm_clearCurrent: { pending: false },
    Cm_clearVisit: { pending: false }, Cm_clearBlocked: () => false, Cm_clearWait: null,
    Cm_clearContext: () => ({ ...owner, patientId: 'patient-a', closePatient: true }),
    Ch_attr: (button, name, value) => button.setAttribute(name, value),
    // P-WIZYTA-ZMIANA-PACJENTA: pigułka z pacjentem dotyczy tylko nagłówka telefonu; ten test
    // sprawdza pasek boczny bez otwartej karty Gabinetu, więc pigułki nie ma.
    Ch_headerPatient: () => null, Ch_pillLines: () => null, Ch_pillIcons: {}, Cm_refreshMenuPatientMeta: () => {} });
  vm.runInContext(['Ch_refreshSaveState', 'Ch_docproFinish', 'Cm_paintDocproMenu', 'Cm_refreshClear', 'Cm_clearMode', 'Cm_clearWaiting', 'Cm_refreshNavigationActions', 'Cm_paintPreparation']
    .map(name => funkcjaZ(source, name)).join('\n'), ctx);
  vm.runInContext('Cm_refreshClear()', ctx, { timeout: 1000 });
  expect(read).toHaveBeenCalledOnce();
  expect(toggle.hidden).toBe(true);
  expect(status.getAttribute('data-save-state')).toBe('loading');
  for (const control of [save, shortcut, documents, clear]) expect(control.getAttribute('data-menu-load-pending')).toBe('true');
  expect(clear.getAttribute('data-clear-mode')).toBe('blocked');
  expect(clock.setTimeout).toHaveBeenCalledOnce();
  expect(clear.disabled).toBe(true);
  vm.runInContext('Ch_refreshSaveState()', ctx, { timeout: 1000 });
  expect(read).toHaveBeenCalledTimes(2);
  expect(toggle.hidden).toBe(true);
  expect(status.getAttribute('data-save-state')).toBe('saved');
  for (const control of [save, shortcut, documents, clear]) expect(control.getAttribute('data-menu-load-pending')).toBeNull();
  expect(clear.getAttribute('data-clear-mode')).toBe('patient');
  expect(clock.clearTimeout).toHaveBeenCalledWith(1);
  expect(clear.disabled).toBe(false);
});
