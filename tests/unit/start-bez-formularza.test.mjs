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

function run({ flag = true, guest = false, storageError = false, gabinet = false } = {}) {
  const classes = new Set(), listeners = {}, timers = [];
  const window = {
    __VILDA_HOME_GABINET_PREVIEW__: flag ? true : undefined,
    addEventListener: (name, callback) => { listeners[name] = callback; },
    setTimeout: (callback, delay) => { timers.push({ callback, delay }); },
  };
  const document = {
    documentElement: { classList: {
      add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
    } },
    getElementById: id => (id === 'vhomeGabinet' && gabinet ? {} : null),
  };
  const sessionStorage = { getItem: key => {
    if (storageError) throw new Error('blocked');
    return key === 'VildaGuestMode' && guest ? '1' : null;
  } };
  runInNewContext(script, { window, document, sessionStorage });
  return { classes, listeners, timers };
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
