import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wytnijFunkcje } from './sesja-zapisu-uprzaz.mjs';

// P-BLOKADA-POWLOKI (decyzja właściciela z 2026-12-03): blokada z bezczynności i „Wyloguj się” w powłoce app.html
// przeładowują powłokę na jej własnym adresie, na Starcie z ekranem logowania. Samodzielne strony nadal przechodzą
// na index.html. Produkcyjne funkcje z vilda_auth_ui.js wycięte po nazwie; atrapy dotyczą tylko okna.
// Przebieg w przeglądarce: tests/e2e/blokada-powloki.spec.mjs i blokada-powloki-mobile.spec.mjs.
const source = fs.readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const cut = ['vildaShellHostDocument', 'vildaReloadShellAtStart'].map(name => wytnijFunkcje(source, name)).join(';');
const helpers = win => new Function('i', cut + ';return {host:vildaShellHostDocument,reload:vildaReloadShellAtStart};')(win);

function windowLike({ shellApi = false, shellClass = false } = {}) {
  const win = {
    document: { documentElement: { classList: { contains: name => shellClass && name === 'vilda-shell-host' } } },
    history: { calls: [], replaceState(...args) { this.calls.push(args); } },
  };
  if (shellApi) win.VildaShell = {};
  win.top = win;
  return win;
}

describe('dokument powłoki (vildaShellHostDocument)', () => {
  it('powłoka: dokument główny z API powłoki albo z klasą vilda-shell-host', () => {
    expect(helpers(windowLike({ shellApi: true })).host()).toBe(true);
    expect(helpers(windowLike({ shellClass: true })).host()).toBe(true);
  });
  it('samodzielna strona: dokument główny bez powłoki', () => {
    expect(helpers(windowLike()).host()).toBe(false);
  });
  it('panel w ramce powłoki: to nie jest dokument powłoki', () => {
    const pane = windowLike({ shellApi: true, shellClass: true });
    pane.top = windowLike({ shellApi: true });
    expect(helpers(pane).host()).toBe(false);
  });
  it('niedostępne okno główne (obca domena) nie rzuca', () => {
    const framed = windowLike({ shellApi: true });
    Object.defineProperty(framed, 'top', { get() { throw new Error('cross-origin'); } });
    expect(helpers(framed).host()).toBe(false);
  });
});

describe('przeładowanie powłoki na Start (vildaReloadShellAtStart)', () => {
  const location = hash => ({ pathname: '/vilda-calc/app.html', search: '?fikcyjny=1', hash, reloads: 0, reload() { this.reloads += 1; } });
  for (const hash of ['#/lab', '#/start', '']) {
    it(`adres ${hash || 'bez kotwicy'} → ten sam dokument na #/start, potem jedno przeładowanie`, () => {
      const win = windowLike({ shellApi: true }), where = location(hash);
      helpers(win).reload(where);
      expect(win.history.calls).toEqual([[null, '', '/vilda-calc/app.html?fikcyjny=1#/start']]);
      expect(where.reloads).toBe(1);
    });
  }
  it('odmowa zmiany adresu nie zatrzymuje przeładowania', () => {
    const win = windowLike({ shellApi: true }), where = location('#/lab');
    win.history.replaceState = () => { throw new Error('SecurityError'); };
    helpers(win).reload(where);
    expect(where.reloads).toBe(1);
  });
});

describe('okablowanie w obsłudze blokady modułu konta', () => {
  const count = (text, part) => text.split(part).length - 1;
  it('bezczynność i wylogowanie: powłoka zostaje na swoim adresie, samodzielna strona przechodzi na index.html', () => {
    const part = 'if(a==="manual"||a==="idle"){var r=i.location;if(vildaShellHostDocument()){vildaReloadShellAtStart(r);return}'
      + 'if(r&&r.pathname&&!r.pathname.endsWith("index.html")&&r.pathname!=="/"){r.replace("index.html");return}}';
    expect(count(source, part)).toBe(1);
    expect(count(source, 'r.replace("index.html")')).toBe(1);
  });
  it('pomocnicy leżą w wycinku startu modułu konta (granica P-BEZCZYNNOSC-KARTA), każdy zdefiniowany raz', () => {
    const from = source.indexOf('var authBootReady=false;'), to = source.indexOf('function uo(', from);
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    for (const name of ['vildaShellHostDocument', 'vildaReloadShellAtStart']) {
      const definition = `function ${name}(`;
      expect(count(source, definition), name).toBe(1);
      const at = source.indexOf(definition);
      expect(at > from && at < to, name).toBe(true);
    }
  });
});
