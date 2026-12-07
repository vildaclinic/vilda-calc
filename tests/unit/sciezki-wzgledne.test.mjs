import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// P-WYJSCIE-W-APLIKACJI: GitHub Pages serves the app under /vilda-calc/, so a path that starts with "/" leaves the
// app. A page that points at its own file through the server root works only on a host serving the app at "/".
const root = new URL('../../', import.meta.url);
const source = path => readFileSync(new URL(path, root), 'utf8');
const pages = readdirSync(root).filter(name => name.endsWith('.html')).sort();
const attribute = /\b(href|src|content|poster|action|data-video-src)="(\/[^/"][^"]*)"/g;

describe('ścieżki do plików aplikacji są względne', () => {
  it('żadna strona nie wskazuje własnego pliku aplikacji przez korzeń serwera', () => {
    const found = [];
    for (const name of pages) {
      for (const [, attr, value] of source(name).matchAll(attribute)) {
        const file = value.slice(1).split(/[?#]/)[0];
        // Only files of this app count: a root path to a file that is not in the repository is not ours to fix here.
        if (file && existsSync(new URL(file, root))) found.push(`${name}: ${attr}="${value}"`);
      }
    }
    expect(found).toEqual([]);
  });

  it('ikony stron wskazują katalog pwa-icons/ względnie, jak manifest', () => {
    const manifest = JSON.parse(source('manifest.json'));
    expect(manifest.icons.every(icon => icon.src.startsWith('./pwa-icons/'))).toBe(true);
    for (const name of ['index.html', 'docpro.html', 'kalkulator-klirens.html', 'przelicznik-jednostek.html', 'steroidy.html']) {
      const html = source(name);
      expect(html, name).toMatch(/<link rel="icon" type="image\/png" sizes="48x48" href="pwa-icons\/icon-48x48\.png">/);
      expect(html, name).not.toContain('"/pwa-icons/');
    }
  });

  it('„Wychodzę” w DocPro nie prowadzi do korzenia serwera', () => {
    const module = source('vilda_professional_module.js');
    expect(module).not.toMatch(/location\.href\s*=\s*"\/"|location\.pathname\s*=\s*"\/"/);
    const exit = module.match(/function f\(\)\{\/\* P-WYJSCIE-W-APLIKACJI[\s\S]*?\}t\.addEventListener\("click",c\),i\.addEventListener\("click",f\)/)?.[0];
    expect(exit).toBeTruthy();
    // In a shell pane: switch the shell to Start and keep the confirmation open; never navigate the pane itself.
    expect(exit).toContain('s.navigate("start",');
    expect(exit).toContain('h.location.hash="/start"');
    // Standalone: the app's main page through a relative address.
    expect(exit).toContain('l();try{window.location.href="index.html"}catch{}');
    expect(exit.indexOf('if(s){')).toBeLessThan(exit.indexOf('l();'));
  });
});
