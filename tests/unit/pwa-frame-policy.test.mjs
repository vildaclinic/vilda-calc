import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const source = path => readFileSync(new URL(path, root), 'utf8');
const self = { location: new URL('https://example.invalid/vilda-calc/service-worker-kalorii.js'), addEventListener() {} };
const protect = new Function('self', source('service-worker-kalorii.js') + '\nreturn protectDocumentResponse;')(self);
const panes = ['cukrzyca', 'docpro', 'homa-ir', 'index', 'kalkulator-gh', 'kalkulator-klirens', 'materialy-edukacyjne', 'notatki', 'przelicznik-jednostek', 'steroidy', 'terminarz', 'ustawienia'];
const interactive = new Set([...panes, 'app', 'subskrypcja']);
const entry = /<script data-vilda-frame-access>([\s\S]*?)<\/script>/;

it('każdy dokument ma politykę nagłówka, a interaktywne strony dodatkowo sprawdzają osadzenie przed treścią', async () => {
  const sample = source('index.html').match(entry)[0];
  for (const name of readdirSync(root).filter(name => name.endsWith('.html'))) {
    const html = source(name), slug = name.slice(0, -5);
    const allowed = panes.includes(slug) ? 'self' : 'none';
    const response = protect(new Response(name, { headers: { 'Content-Type': 'text/html', 'Content-Security-Policy': "object-src 'none'" } }), '/' + name);
    expect(response.headers.get('Content-Security-Policy'), name).toBe(`object-src 'none', frame-ancestors '${allowed}'`);
    expect(response.headers.get('X-Frame-Options'), name).toBe(allowed === 'self' ? 'SAMEORIGIN' : 'DENY');
    expect(await response.text(), name).toBe(name);
    expect(html, name).not.toMatch(/<meta\b[^>]*frame-ancestors/i);
    if (interactive.has(slug)) {
      expect(html.match(entry)?.[0], name).toBe(sample);
      expect(html.indexOf(sample), name).toBeLessThan(html.indexOf('<body'));
      expect(html.match(/<html\b[^>]*>/i)[0], name).toContain(`data-vilda-frame="${allowed}"`);
      expect(html.match(/<html\b[^>]*>/i)[0], name).not.toMatch(/\b(inert|hidden|style)=?/);
    }
  }
});

describe('decyzja o dostępie do widoku', () => {
  const origin='https://example.invalid';
  it.each([
    ['self', [], true], ['none', [], true], ['self', [origin, origin], true], ['none', [origin], false],
    ['self', [origin, 'other'], false], ['self', [origin, 'unreadable'], false],
  ])('polityka %s, pochodzenie kolejnych przodków %j, widok dostępny %s', (policy, parents, allowed) => {
    const window={origin}; let top=window;
    for (const value of parents) {
      const parent={ get origin() { if (value === 'unreadable') throw new Error('inaccessible'); return value; } };
      top.parent=parent; top=parent;
    }
    window.top=top; top.parent=top;
    const writes=[];
    const documentElement={dataset:{vildaFrame:policy},setAttribute:(...args)=>writes.push(args),style:{setProperty:(...args)=>writes.push(args)}};
    runInNewContext(source('index.html').match(entry)[1],{window,document:{documentElement}});
    expect(writes).toEqual(allowed ? [] : [['inert',''],['display','none','important']]);
  });
});
