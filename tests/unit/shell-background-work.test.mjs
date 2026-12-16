import { describe, expect, it, vi } from 'vitest';
import { powloka } from '../support/powloka-harness.mjs';

function frameFor(p, route) {
  return p.ramki.get(p.shell.routes[route].src.split('?')[0]);
}
function open(p, route, refresh) {
  p.shell.navigate(route);
  const frame = frameFor(p, route);
  if (refresh) frame.contentWindow.__vildaSyncRefresh = refresh;
  p.load(route);
  return frame;
}
function idleShell(initialRoute = 'docpro') {
  const callbacks = new Map(); let id = 0;
  const p = powloka(null, win => {
    win.history.replaceState(null, '', `#/${initialRoute}`);
    win.requestIdleCallback = vi.fn(fn => { callbacks.set(++id, fn); return id; });
    win.cancelIdleCallback = vi.fn(key => callbacks.delete(key));
  });
  return { ...p, callbacks, idle(didTimeout = false) {
    const [key, fn] = callbacks.entries().next().value || [];
    if (fn) { callbacks.delete(key); fn({ didTimeout, timeRemaining: () => didTimeout ? 0 : 30 }); }
  } };
}

function firstCalendar() {
  const p = idleShell('start');
  let time = 0;
  p.win.performance = { now: () => time };
  p.load('start');
  const pane = open(p, 'terminarz'), next = { disabled: true, getClientRects: () => [1] };
  const title = { textContent: '', getClientRects: () => [1] };
  pane.contentDocument.querySelector = selector => ({ '#terminarzRoot #tzNext': next, '#terminarzRoot .tz-title': title })[selector] || null;
  const auth = pane.contentWindow.VildaAuthUI, vault = pane.contentWindow.VildaVault;
  auth.isBootReady = () => false;
  return { ...p, next, title, auth, vault, advance(ms) { time += ms; p.tick(ms); } };
}

describe('production shell refreshes only the current calendar generation', () => {
  it('delivers once to a ready calendar and leaves real sync events to the calendar', () => {
    const p = powloka(); p.load('docpro');
    const refresh = vi.fn(); open(p, 'terminarz', refresh);
    expect(refresh).toHaveBeenCalledTimes(1);
    p.tick(4500);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('abandons delayed checks after leaving and delivers once on re-entry', () => {
    const p = powloka(); p.load('docpro');
    const calendar = open(p, 'terminarz');
    p.shell.navigate('start'); p.load('start');
    const refresh = vi.fn(); calendar.contentWindow.__vildaSyncRefresh = refresh;
    p.tick(4500);
    expect(refresh).not.toHaveBeenCalled();
    p.shell.navigate('terminarz');
    expect(refresh).toHaveBeenCalledTimes(1);
    p.tick(4500);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('waits for the active frame load rather than spending fallback slots before bootstrap', () => {
    const p = powloka(); p.load('docpro');
    p.shell.navigate('terminarz');
    p.tick(4500);
    const calendar = frameFor(p, 'terminarz'), refresh = vi.fn();
    calendar.contentWindow.__vildaSyncRefresh = refresh;
    expect(refresh).not.toHaveBeenCalled();
    p.load('terminarz');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('delivers a late API only once and cancels the remaining fallback', () => {
    const p = powloka(); p.load('docpro');
    const calendar = open(p, 'terminarz'), refresh = vi.fn();
    p.tick(1199);
    calendar.contentWindow.__vildaSyncRefresh = refresh;
    p.tick(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    p.tick(4500);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not invoke an API from a document which is being reloaded', () => {
    const p = powloka(); p.load('docpro');
    const calendar = open(p, 'terminarz');
    p.shell.reload('terminarz');
    const refresh = vi.fn(); calendar.contentWindow.__vildaSyncRefresh = refresh;
    p.tick(1300);
    expect(refresh).not.toHaveBeenCalled();
    p.load('terminarz'); // Spóźnione zdarzenie starego dokumentu.
    expect(refresh).not.toHaveBeenCalled();
    p.replaceDocument('terminarz');
    p.load('terminarz');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('keeps the host sync request but does not invent refresh hooks for other pages', () => {
    const p = powloka(); p.load('docpro');
    p.win.VildaSyncIntegration = { pullNow: vi.fn() };
    const refresh = vi.fn(); frameFor(p, 'docpro').contentWindow.__vildaSyncRefresh = refresh;
    p.shell.navigate('docpro'); p.tick(4500);
    expect(p.win.VildaSyncIntegration.pullNow).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('production shell postpones speculative panes to cancellable idle slots', () => {
  it('lets the first calendar restore its session and render an enabled toolbar before warming clearance', () => {
    const p = firstCalendar();
    p.advance(200); p.idle(true);
    expect(frameFor(p, 'klirens')).toBeUndefined();
    p.auth.isBootReady = () => true;
    p.advance(200); p.idle(true);
    expect(frameFor(p, 'klirens')).toBeUndefined();
    p.next.disabled = false;
    p.advance(200); p.idle(true);
    expect(frameFor(p, 'klirens')).toBeUndefined();
    p.title.textContent = 'Grudzień 2026';
    p.title.getClientRects = () => [];
    p.advance(200); p.idle(true);
    expect(frameFor(p, 'klirens')).toBeUndefined();
    p.title.getClientRects = () => [1];
    p.advance(200);
    expect(p.callbacks.size).toBe(1);
    // Even an expired idle callback must recheck the session before starting the iframe.
    p.vault.isUnlocked = () => false; p.idle(true);
    expect(frameFor(p, 'klirens')).toBeUndefined();
    p.vault.isUnlocked = () => true; p.advance(200);
    expect(frameFor(p, 'klirens')).toBeUndefined();
    p.idle();
    expect(frameFor(p, 'klirens')).toBeTruthy();
  });

  it('releases the idle slot for a permanently locked calendar', () => {
    const p = firstCalendar();
    p.vault.isUnlocked = () => false;
    p.advance(5800); p.advance(199); p.idle(true);
    expect(frameFor(p, 'klirens')).toBeUndefined();
    p.advance(1); p.idle(true);
    expect(frameFor(p, 'klirens')).toBeTruthy();
  });

  it('cancels the calendar wait on leaving and opens an explicitly requested tool immediately', () => {
    const p = firstCalendar();
    p.shell.navigate('start');
    p.advance(6500); p.idle(true);
    expect(frameFor(p, 'klirens')).toBeUndefined();
    p.shell.navigate('terminarz');
    p.shell.navigate('klirens');
    expect(frameFor(p, 'klirens').hidden).toBe(false);
    expect(p.shell.getCurrentRoute()).toBe('klirens');
  });

  it('loads only Start at launch and reuses the calendar and converter after first opening', () => {
    const p = idleShell('start');
    p.load('start');
    expect(p.callbacks.size).toBe(0);
    expect([...p.ramki.keys()]).toEqual(['index.html']);

    const calendar = open(p, 'terminarz');
    p.shell.navigate('start');
    expect(p.callbacks.size).toBe(0);
    expect(frameFor(p, 'lab')).toBeUndefined();
    const converter = open(p, 'lab');

    p.shell.navigate('terminarz');
    expect(frameFor(p, 'terminarz')).toBe(calendar);
    p.shell.navigate('lab');
    expect(frameFor(p, 'lab')).toBe(converter);
  });

  function idleLauncher(p = idleShell('start')) {
    const start = frameFor(p, 'start');
    const doc = start.contentDocument;
    start.contentWindow.VildaAuthUI.isBootReady = () => true;
    const office = { disabled: false, getClientRects: () => [1] };
    doc.querySelector = selector => selector === '#vhomeGabinetStart .vhome-gabinet-start'
      ? { shadowRoot: { querySelector: value => value === '[data-entry="office"]' ? office : null } } : null;
    return { ...p, start, startDoc: doc, office };
  }

  it('prepares only Lab after a ready launcher has been quiet, without taking focus or changing history', () => {
    const p = idleLauncher();
    p.tick(4000);
    expect(frameFor(p, 'lab')).toBeUndefined();
    p.load('start');
    p.tick(2499);
    expect(p.callbacks.size).toBe(0);
    p.tick(1);
    expect(p.win.requestIdleCallback.mock.calls.at(-1)).toHaveLength(1);
    p.idle(true);
    expect(frameFor(p, 'lab')).toBeUndefined();
    p.tick(200);
    p.idle();
    const converter = frameFor(p, 'lab');
    expect(converter.hidden).toBe(true);
    expect(p.shell.getCurrentRoute()).toBe('start');
    expect(p.win.location.hash).toBe('#/start');
    expect([...p.ramki.keys()]).toEqual(['index.html', 'przelicznik-jednostek.html']);
    p.load('lab'); p.tick(4000);
    expect(p.callbacks.size).toBe(0);
    p.shell.navigate('lab');
    expect(frameFor(p, 'lab')).toBe(converter);
    expect(converter.hidden).toBe(false);
  });

  function loadedLabAtStart() {
    const p = idleLauncher();
    p.start.contentWindow.VildaProAccess = { hasAccess: () => true };
    p.load('start'); p.tick(2500); p.idle();
    expect(frameFor(p, 'lab')?.hidden).toBe(true);
    return p;
  }

  it('starts DocPro only after Lab finishes and a separate quiet slot, then reuses it', () => {
    const p = loadedLabAtStart();
    p.tick(10000); p.idle();
    expect(frameFor(p, 'docpro')).toBeUndefined();
    p.load('lab'); p.tick(4499); p.idle();
    expect(frameFor(p, 'docpro')).toBeUndefined();
    p.tick(1); p.idle();
    const docpro = frameFor(p, 'docpro');
    expect(docpro?.hidden).toBe(true);
    expect(p.shell.getCurrentRoute()).toBe('start');
    p.shell.navigate('docpro');
    expect(frameFor(p, 'docpro')).toBe(docpro);
    expect(docpro.hidden).toBe(false);
  });

  it('typing postpones DocPro and a focused field prevents it from starting', () => {
    const p = loadedLabAtStart();
    p.load('lab'); p.tick(4300);
    p.startDoc.activeElement = { closest: () => true };
    p.startDoc.dispatchEvent({ type: 'input' });
    p.tick(4500); p.idle();
    expect(frameFor(p, 'docpro')).toBeUndefined();
    p.startDoc.activeElement = null;
    p.startDoc.dispatchEvent({ type: 'focusout' });
    p.tick(4500); p.idle();
    expect(frameFor(p, 'docpro')?.hidden).toBe(true);
  });

  it.each(['lock', 'plan', 'patient', 'offline', 'departure'])(
    'drops a queued DocPro prewarm when conditions change: %s', condition => {
      const p = loadedLabAtStart();
      p.load('lab'); p.tick(4500);
      const old = [...p.callbacks.values()][0];
      expect(old).toBeTypeOf('function');
      if (condition === 'lock') p.start.contentWindow.VildaVault.isUnlocked = () => false;
      if (condition === 'plan') p.start.contentWindow.VildaProAccess.hasAccess = () => false;
      if (condition === 'patient') p.win.sessionStorage.getItem = key => key === 'vildaCurrentPatientId' ? 'fictional' : null;
      if (condition === 'offline') p.win.navigator.onLine = false;
      if (condition === 'departure') p.shell.navigate('lab');
      old({ timeRemaining: () => 30 });
      expect(frameFor(p, 'docpro')).toBeUndefined();
    },
  );

  it('waits again after input and never starts Lab while an editor is focused', () => {
    const p = idleLauncher();
    p.load('start'); p.tick(2500);
    const old = [...p.callbacks.values()][0];
    p.startDoc.activeElement = { closest: () => true };
    p.startDoc.dispatchEvent({ type: 'input' });
    old({ timeRemaining: () => 30 });
    p.tick(2500); p.idle();
    expect(frameFor(p, 'lab')).toBeUndefined();
    p.startDoc.activeElement = null;
    p.startDoc.dispatchEvent({ type: 'focusout' });
    p.tick(2499); p.idle();
    expect(frameFor(p, 'lab')).toBeUndefined();
    p.tick(1); p.idle();
    expect(frameFor(p, 'lab')).toBeTruthy();
  });

  it('uses the quiet window on Safari without forcing a frame during a focused edit', () => {
    const p = idleLauncher(powloka(null, win => win.history.replaceState(null, '', '#/start')));
    p.load('start');
    p.startDoc.activeElement = { closest: () => true };
    p.tick(3000);
    expect(frameFor(p, 'lab')).toBeUndefined();
    p.startDoc.activeElement = null;
    p.startDoc.dispatchEvent({ type: 'focusout' });
    p.tick(2499);
    expect(frameFor(p, 'lab')).toBeUndefined();
    p.tick(1);
    expect(frameFor(p, 'lab')?.hidden).toBe(true);
  });

  it.each(['locked', 'patient', 'drawer', 'dialog', 'save-data', 'offline', 'hidden', 'update', 'departure'])(
    'does not warm Lab when Start cannot be left idle: %s',
    condition => {
      const p = idleLauncher();
      p.load('start'); p.tick(2500);
      const old = [...p.callbacks.values()][0];
      if (condition === 'locked') p.start.contentWindow.VildaVault.isUnlocked = () => false;
      if (condition === 'patient') p.win.sessionStorage.getItem = key => key === 'vildaCurrentPatientId' ? 'fictional' : null;
      if (condition === 'drawer') p.doc.body.classList.add('chrome-drawer-open');
      if (condition === 'dialog') p.doc.querySelector = selector => selector === 'dialog[open]' ? {} : null;
      if (condition === 'save-data') p.win.navigator.connection = { saveData: true };
      if (condition === 'offline') p.win.navigator.onLine = false;
      if (condition === 'hidden') p.doc.hidden = true;
      if (condition === 'update') { p.win.location.reload = vi.fn(); p.shell.reloadForAppUpdate('fictional'); }
      if (condition === 'departure') p.shell.navigate('docpro');
      old({ timeRemaining: () => 30 });
      expect(frameFor(p, 'lab')).toBeUndefined();
    },
  );

  it('does not preload before the active frame is ready, then starts one pane per load', () => {
    const p = idleShell();
    expect(p.callbacks.size).toBe(0);
    p.load('docpro');
    expect(p.callbacks.size).toBe(1);
    expect(frameFor(p, 'start')).toBeUndefined();
    p.idle();
    expect(frameFor(p, 'start')).toBeTruthy();
    expect(frameFor(p, 'terminarz')).toBeUndefined();
    expect(p.callbacks.size).toBe(0);
    p.load('start'); p.idle();
    expect(frameFor(p, 'terminarz')).toBeUndefined();
    expect(frameFor(p, 'lab')).toBeUndefined();
    expect(frameFor(p, 'klirens')).toBeTruthy();
    p.load('klirens');
    expect(p.callbacks.size).toBe(0);
  });

  it.each([['docpro', 'klirens'], ['klirens', 'docpro']])(
    'z kartą na %s wczytuje Start, lecz nie uruchamia w tle kolejnego formularza (%s)',
    (active, other) => {
      const p = idleShell(active);
      p.win.sessionStorage.getItem = key => key === 'vildaCurrentPatientId' ? 'fictional' : null;
      p.load(active);
      p.idle();
      expect(frameFor(p, 'start')).toBeTruthy();
      p.load('start');
      p.idle();
      expect(frameFor(p, other)).toBeUndefined();
      p.shell.navigate(other);
      expect(frameFor(p, other).hidden).toBe(false);
    },
  );

  it('ponownie sprawdza pacjenta wybranego po zaplanowaniu wczytania klirensu', () => {
    const p = idleShell();
    p.load('docpro'); p.idle(); p.load('start');
    expect(p.callbacks.size).toBe(1);
    p.win.sessionStorage.getItem = key => key === 'vildaCurrentPatientId' ? 'fictional' : null;
    p.idle();
    expect(frameFor(p, 'klirens')).toBeUndefined();
  });

  it('navigation cancels an old idle callback even if it is delivered after cancellation', () => {
    const p = idleShell(); p.load('docpro');
    const stale = [...p.callbacks.values()][0];
    p.shell.navigate('lab');
    expect(p.win.cancelIdleCallback).toHaveBeenCalled();
    expect(frameFor(p, 'lab')).toBeTruthy();
    stale({ didTimeout: false, timeRemaining: () => 30 });
    expect(frameFor(p, 'start')).toBeUndefined();
    p.load('lab'); p.idle();
    expect(frameFor(p, 'start')).toBeTruthy();
  });

  it('does not start a speculative frame while the host is hidden', () => {
    const p = idleShell(); p.load('docpro');
    p.doc.hidden = true; p.idle();
    expect(frameFor(p, 'start')).toBeUndefined();
    p.doc.hidden = false; p.doc.dispatchEvent({ type: 'visibilitychange' }); p.idle();
    expect(frameFor(p, 'start')).toBeTruthy();
  });

  it('does not preload from an already queued slot after app-update quarantine', () => {
    const p = idleShell(); p.load('docpro');
    p.win.location.reload = vi.fn();
    p.shell.reloadForAppUpdate('fictional-update');
    p.idle();
    expect(frameFor(p, 'start')).toBeUndefined();
  });

  it('has a delayed cancellable fallback when requestIdleCallback is unavailable', () => {
    const p = powloka(); p.load('docpro');
    p.tick(2499); expect(frameFor(p, 'start')).toBeUndefined();
    p.tick(1); expect(frameFor(p, 'start')).toBeTruthy();
    expect(frameFor(p, 'terminarz')).toBeUndefined();
  });
});

describe('production shell keeps mini-summary reconciliation tied to actual changes', () => {
  function ready() {
    const p = powloka(); p.load('docpro');
    const start = open(p, 'start');
    const refresh = vi.fn(); start.contentWindow.__vildaShellSummaryRefresh = refresh;
    open(p, 'lab'); p.shell.navigate('docpro'); refresh.mockClear();
    return { ...p, start, refresh };
  }

  it('skips repeated unchanged warm routes while always reconciling visible Start', () => {
    const p = ready();
    p.shell.navigate('lab'); p.shell.navigate('docpro');
    expect(p.refresh).not.toHaveBeenCalled();
    p.shell.navigate('start');
    expect(p.refresh).toHaveBeenCalledTimes(1);
  });

  it.each(['input', 'change', 'vilda:patient-loaded', 'vilda:user-state-cleared'])(
    'reconciles after a real %s event in an existing pane', type => {
      const p = ready();
      frameFor(p, 'docpro').contentDocument.dispatchEvent({ type });
      p.shell.navigate('lab');
      expect(p.refresh).toHaveBeenCalledTimes(1);
      p.shell.navigate('docpro');
      expect(p.refresh).toHaveBeenCalledTimes(1);
    });

  it('does not consume a dirty change before the Start API is ready', () => {
    const p = powloka(); p.load('docpro'); open(p, 'start');
    open(p, 'lab');
    const refresh = vi.fn(); frameFor(p, 'start').contentWindow.__vildaShellSummaryRefresh = refresh;
    p.shell.navigate('docpro');
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
