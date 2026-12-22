import { readdirSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const pages = readdirSync(root).filter(name => name.endsWith('.html')).sort();
const source = readFileSync(new URL('service-worker-kalorii.js', root), 'utf8');
const self = { location: new URL('https://example.invalid/vilda-calc/service-worker-kalorii.js'),
  registration: { scope: 'https://example.invalid/vilda-calc/' }, addEventListener() {}, crypto: globalThis.crypto };
const worker = new Function('self', source + '\nreturn { homeNavigationResponse, PREVIOUS_HOME_DOCUMENTS, NEWER_HOME_DOCUMENTS };')(self);
const entryPattern = /<script data-vilda-home-entry>([\s\S]*?)<\/script>/;
const current = readFileSync(new URL('index.html', root), 'utf8');

describe('Gabinet starts at the accepted document boundary', () => {
  it('every published page runs one identical synchronous bootstrap after its own CSP and before native scripts', () => {
    expect(pages).toHaveLength(23);
    // Strony dodane po PR #1100 nie mają starszego dokumentu, więc nie mają też jego skrótu.
    expect([...worker.NEWER_HOME_DOCUMENTS]).toEqual(['/kalkulator-gh.html']);
    expect([...Object.keys(worker.PREVIOUS_HOME_DOCUMENTS), ...worker.NEWER_HOME_DOCUMENTS].sort()).toEqual(pages.map(name => '/' + name));
    for (const name of pages) {
      const html = readFileSync(new URL(name, root), 'utf8');
      const boot = html.match(entryPattern);
      expect(boot?.[0], name).toBe(current.match(entryPattern)[0]);
      expect(html.match(/<script\b/i)?.index, name).toBe(boot.index);
      expect(html.slice(0, boot.index), name).toMatch(/<meta\b[^>]*http-equiv="Content-Security-Policy"[^>]*>/i);
      expect(html.indexOf('data-vilda-home-worker>'), name).toBe(-1);
    }
  });

  it('every published page blocks third-party analytics scripts and connections', () => {
    const analyticsOrigins = [
      'https://www.googletagmanager.com',
      'https://www.google-analytics.com',
      'https://analytics.google.com',
      'https://region1.google-analytics.com',
    ];
    for (const name of pages) {
      const html = readFileSync(new URL(name, root), 'utf8');
      const csp = html.match(/<meta\b[^>]*http-equiv="Content-Security-Policy"[^>]*content="([^"]*)"/i)?.[1];
      expect(csp, name).toBeDefined();
      const scriptSrc = csp.match(/script-src([^;]*);/)?.[1] || '';
      const connectSrc = csp.match(/connect-src([^;]*);/)?.[1] || '';
      expect(scriptSrc, `${name}: local application scripts remain allowed`).toContain("'self'");
      expect(connectSrc, `${name}: local application connections remain allowed`).toContain("'self'");
      for (const origin of analyticsOrigins) {
        expect(scriptSrc, `${name}: script-src blocks ${origin}`).not.toContain(origin);
        expect(connectSrc, `${name}: connect-src blocks ${origin}`).not.toContain(origin);
      }
    }
  });

  it.each([
    [false, false, null, true], [true, false, null, false], [true, true, null, true],
    [true, true, [true, true], true], [true, true, [false, false], false],
    [false, false, [false, true], false], [true, false, [true, true], false],
  ])('controller %s, marked response %s, shell %j enables both flags: %s', (controlled, marked, shell, expected) => {
    const window = { frameElement: shell && { matches: () => true } };
    const parent = shell && { __VILDA_HOME_WORKSPACE_PREVIEW__: shell[0], __VILDA_HOME_GABINET_PREVIEW__: shell[1] };
    runInNewContext(current.match(entryPattern)[1], {
      window, parent, navigator: { serviceWorker: controlled ? { controller: {} } : undefined },
      document: { currentScript: { hasAttribute: name => marked && name === 'data-vilda-home-worker' } },
    });
    expect([window.__VILDA_HOME_WORKSPACE_PREVIEW__ === true, window.__VILDA_HOME_GABINET_PREVIEW__ === true])
      .toEqual([expected, expected]);
  });

  it('marks the delivered page, preserves CSP and raw cache bytes, and leaves foreign or unknown HTML untouched', async () => {
    const response = new Response(current, { headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Content-Encoding': 'gzip', 'Content-Security-Policy': "script-src 'self' 'unsafe-inline'",
    } });
    const marked = await worker.homeNavigationResponse(response, '/index.html');
    expect(await marked.text()).toContain('<script data-vilda-home-entry data-vilda-home-worker>');
    expect(marked.headers.get('content-encoding')).toBeNull();
    expect(marked.headers.get('content-security-policy')).toBe(response.headers.get('content-security-policy'));
    expect(await response.clone().text()).toBe(current);
    expect(await worker.homeNavigationResponse(response, '/unknown.html')).toBe(response);
    // Nowsza strona dostaje ten sam znacznik.
    const kalkulator = readFileSync(new URL('kalkulator-gh.html', root), 'utf8');
    const oznaczona = await worker.homeNavigationResponse(new Response(kalkulator, { headers: { 'Content-Type': 'text/html' } }), '/kalkulator-gh.html');
    expect(await oznaczona.text()).toContain('<script data-vilda-home-entry data-vilda-home-worker>');
    const foreign = new Response('<html><script>example()</script></html>', { headers: { 'Content-Type': 'text/html' } });
    expect(await worker.homeNavigationResponse(foreign, '/docpro.html')).toBe(foreign);
  });
});
