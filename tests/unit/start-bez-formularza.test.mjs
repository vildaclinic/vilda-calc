// P-START-BEZ-FORMULARZA: synchroniczny skrypt w <head> index.html ukrywa pierwotny formularz Startu
// do wyboru ekranu Gabinetu. Test uruchamia dokładnie ten skrypt z dokumentu.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const css = readFileSync(new URL('inline_index_00.css', root), 'utf8');
const marker = html.indexOf('<!-- P-START-BEZ-FORMULARZA');
const script = html.slice(marker).match(/<script>([\s\S]*?)<\/script>/)[1];

function run({ flag = true, guest = false, historical = false, selected = true, storageError = false, gabinet = false } = {}) {
  const classes = new Set(), listeners = {}, timers = [];
  const events = () => {
    const callbacks = {};
    return {
      addEventListener(name, callback) { (callbacks[name] ??= new Set()).add(callback); },
      removeEventListener(name, callback) { callbacks[name]?.delete(callback); },
      emit(name) { callbacks[name]?.forEach(cb => cb()); },
    };
  };
  const window = {
    ...events(),
    __VILDA_HOME_GABINET_PREVIEW__: flag ? true : undefined,
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
    clearTimeout: id => { if (id) timers[id - 1].cancelled = true; },
  };
  listeners.load = () => window.emit('load');
  const document = {
    ...events(),
    documentElement: { classList: {
      add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
    } },
    getElementById: id => (id === 'vhomeGabinet' && gabinet ? {} : null),
  };
  const sessionStorage = { getItem: key => {
    if (storageError) throw new Error('blocked');
    if (key === 'vildaHomeHistoricalEdit' && historical) return '1';
    if (key === 'vildaCurrentPatientId' && selected) return 'test';
    return key === 'VildaGuestMode' && guest ? '1' : null;
  } };
  runInNewContext(script, { window, document, sessionStorage });
  return { classes, listeners, timers, window, document };
}

describe('P-START-BEZ-FORMULARZA: rozruch Startu z Gabinetem', () => {
  it('stoi w <head> po arkuszu z regułą, przed body', () => {
    const link = html.indexOf('inline_index_00.css');
    expect(link).toBeGreaterThan(0);
    expect(marker).toBeGreaterThan(link);
    expect(marker).toBeLessThan(html.indexOf('</head>'));
    expect(css).toMatch(/html\.vhome-booting \.main-content:not\(\[data-vhome-screen\]\) \{\s*visibility: hidden !important;/);
  });

  it('bez przełącznika Gabinetu i w trybie gościa nie ukrywa formularza', () => {
    expect(run({ flag: false }).classes.has('vhome-booting')).toBe(false);
    expect(run({ guest: true }).classes.has('vhome-booting')).toBe(false);
  });

  it('z przełącznikiem ukrywa formularz, także przy niedostępnym sessionStorage', () => {
    expect(run().classes.has('vhome-booting')).toBe(true);
    expect(run({ storageError: true }).classes.has('vhome-booting')).toBe(true);
  });

  it('po load zdejmuje klasę tylko wtedy, gdy Gabinet nie zbudował swojego ekranu', () => {
    const missing = run();
    missing.listeners.load();
    expect(missing.classes.has('vhome-booting')).toBe(false);
    const built = run({ gabinet: true });
    built.listeners.load();
    expect(built.classes.has('vhome-booting')).toBe(true);
  });

  it('limit 8 s zdejmuje klasę, a pod ekranem logowania czeka na jego zamknięcie', () => {
    const page = run({ gabinet: true });
    expect(page.timers).toHaveLength(1);
    expect(page.timers[0].delay).toBe(8000);
    page.classes.add('vilda-auth-locked');
    page.timers.shift().callback();
    expect(page.classes.has('vhome-booting')).toBe(true);
    expect(page.timers).toHaveLength(1);
    page.classes.delete('vilda-auth-locked');
    page.timers.shift().callback();
    expect(page.classes.has('vhome-booting')).toBe(false);
  });
});

describe('P-ODTWORZ-WIEK przy odświeżeniu korekty', () => {
  const shield = 'vhome-resuming';
  function restore(result, busy = true) {
    const page = run({ historical: true });
    page.window.VildaDataImportExport = { whenInitialMainSessionRestoreSettled: () => result };
    page.window.VildaHomeEncounter = { state: () => ({ busy }) };
    page.listeners.load();
    return page;
  }

  it('chroni tylko formularz korekty z wybraną osobą', () => {
    expect(css).toContain('html.vhome-resuming .main-content:not([data-vhome-screen])');
    expect(run({ historical: true }).classes.has(shield)).toBe(true);
    for (const opts of [{}, { guest: true, historical: true }, { selected: false, historical: true },
      { storageError: true }, { flag: false, historical: true }]) {
      expect(run(opts).classes.has(shield)).toBe(false);
    }
  });

  it('czeka na zakończenie obu operacji, także gdy upłynął limit zwykłego Startu', async () => {
    let finish;
    const page = restore(new Promise(resolve => { finish = resolve; }));
    page.timers.find(timer => timer.delay === 8000).callback();
    page.document.emit('vilda:home-encounter-changed');
    expect(page.classes.has(shield)).toBe(true);
    finish({ ready: true });
    await Promise.resolve();
    expect(page.classes.has(shield)).toBe(true);
    page.window.VildaHomeEncounter.state = () => ({ busy: false });
    page.document.emit('vilda:home-encounter-changed');
    expect(page.classes.has(shield)).toBe(false);
    expect(page.timers.find(t => t.delay === 45000).cancelled).toBe(true);
  });

  it('kończy osłonę także po odmowie, wyjątku i braku modułu', async () => {
    const missing = run({ historical: true });
    missing.listeners.load();
    const denied = restore(Promise.resolve({ ready: false }), false);
    const failed = restore(Promise.reject(new Error('vault unavailable')));
    await Promise.resolve();
    for (const page of [missing, denied, failed]) expect(page.classes.has(shield)).toBe(false);
  });

  it('sprzątanie sesji i limit oczekiwania działają mimo zawieszonego modułu', () => {
    for (const target of ['window', 'document', 'timeout']) {
      const page = restore(new Promise(() => {}));
      if (target === 'timeout') {
        page.classes.add('vilda-auth-locked');
        page.timers.at(-1).callback();
        expect(page.classes.has(shield)).toBe(true);
        page.classes.delete('vilda-auth-locked');
        page.timers.at(-1).callback();
      } else page[target].emit('vilda:user-state-cleared');
      expect(page.classes.has(shield)).toBe(false);
    }
  });
});
