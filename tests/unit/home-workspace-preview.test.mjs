import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

describe('home workspace isolation boundary', () => {
  it.each([undefined, false, 'true', 1])('does not inspect or change the normal app for flag %s', flag => {
    const window = { __VILDA_HOME_WORKSPACE_PREVIEW__: flag };
    Object.defineProperty(window, 'document', { get() { throw new Error('Normal app document must not be touched'); } });
    loadBrowserScript('vilda_home_workspace.js', window);
    loadBrowserScript('vilda_home_perinatal.js', window);
    loadBrowserScript('vilda_home_growth.js', window);
    loadBrowserScript('vilda_home_growth_views.js', window);
    loadBrowserScript('vilda_home_growth_charts.js', window);
    expect(window.VildaHomeWorkspace).toBeUndefined();
    expect(window.VildaHomePerinatal).toBeUndefined();
    expect(window.VildaHomeGrowth).toBeUndefined();
    expect(window.VildaHomeGrowthViews).toBeUndefined();
    expect(window.VildaHomeGrowthCharts).toBeUndefined();
  });

  it('waits for the actual document and remains harmless outside the main form', () => {
    const listen = vi.fn();
    const document = { readyState: 'loading', addEventListener: listen, getElementById: () => null, querySelector: () => null };
    const window = { __VILDA_HOME_WORKSPACE_PREVIEW__: true, document };
    loadBrowserScript('vilda_home_workspace.js', window);
    expect(listen).toHaveBeenCalledWith('DOMContentLoaded', expect.any(Function), { once: true });
    expect(() => listen.mock.calls[0][1]()).not.toThrow();
    expect(() => window.VildaHomeWorkspace.refresh()).not.toThrow();
  });
});

// P-PRO-HISTORY: gdy PRO wygasło na bezczynnym Starcie, strona wczytuje się od nowa jako zwykły kalkulator.
describe('wygaśnięcie PRO na Starcie bez danych', () => {
  function start() {
    const plik = fs.readFileSync(new URL('../../vilda_home_workspace.js', import.meta.url), 'utf8');
    const kod = plik.slice(plik.indexOf('  let returningToCalculator = false'), plik.indexOf('  function start() {'));
    const before = vi.fn(), reload = vi.fn(), wezel = () => ({ append: vi.fn(), addEventListener: vi.fn(), remove: vi.fn() });
    const w = { __VILDA_HOME_GABINET_PREVIEW__: true, location: { reload }, VildaVault: { isUnlocked: () => true, getCurrentUser: () => null },
      VildaAuthUI: { isBootReady: () => true, isGuestMode: () => false }, VildaProAccess: { hasAccess: () => false, getDisplayState: () => 'free' },
      VildaSaveStatusIndicator: { getCurrentDecision: () => ({ ready: true, state: 'hidden' }) } };
    const accountChanged = new Function('w', 'd', 'started', 'start', 'currentPatientId', 'element', 'byId', kod + '\nreturn accountChanged;')(
      w, { querySelector: () => null }, true, () => {}, () => null, wezel, () => ({ before }));
    return { accountChanged, reload, before };
  }

  it('przeładowuje stronę, ale nie w chwili, gdy lekarz właśnie dotknął pola', () => {
    const dotyk = start();
    dotyk.accountChanged({ type: 'vilda:growth-editor-released', detail: { touched: true } });
    expect(dotyk.reload).not.toHaveBeenCalled();
    expect(dotyk.before).toHaveBeenCalledTimes(1);
    for (const zdarzenie of [{ type: 'vilda:growth-editor-released', detail: { touched: false } }, { type: 'vildaProAccessChanged' }, undefined]) {
      const samo = start();
      samo.accountChanged(zdarzenie);
      expect(samo.reload).toHaveBeenCalledTimes(1);
      expect(samo.before).not.toHaveBeenCalled();
    }
  });
});
