import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SW_SOURCE = fs.readFileSync(path.join(ROOT, 'service-worker-kalorii.js'), 'utf8');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'runtime/clinical-workspace-v1/manifest.json'), 'utf8'));
const PACK_BYTES = fs.readFileSync(path.join(ROOT, MANIFEST.precachePack.path));
const PACK_URL = '/' + MANIFEST.precachePack.path;
const VISIT_PACK = JSON.parse(fs.readFileSync(path.join(ROOT, 'runtime/visit-ui-precache/manifest.json'), 'utf8')).pack;
const HISTORICAL_FILES = MANIFEST.historicalFiles || [];
const PACK_FILES = MANIFEST.files.concat(HISTORICAL_FILES);
// The source list remains append-only: historical addresses precede the new graph,
// one family after another in release order. The manifest lists historical files by path.
const RELEASED_TREES = ['37562593af68', '4002da88b355', 'e410c8725541', '67818dc1656f', '0278bf7106c2', '4e66d55ea4b2'];
const MODULE_FILES = RELEASED_TREES.flatMap(tree => HISTORICAL_FILES.filter(file => file.path.split('/')[2] === tree))
  .concat(MANIFEST.files);
const MODULE_URLS = MODULE_FILES.map(file => '/' + file.path);
const MODULES = new Set(MODULE_URLS);
const PREVIOUS_SHELL = 'pwa-kalorii-shell-v1.1.488';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Execute the production worker, including install.waitUntil and cache lookup.
// Cache.put consumes its response just as the browser does. The network serves
// the real built archive; individual module responses are opt-in per test.
function worker({ scope = '/', packResponse, moduleResponse, failPut = () => false } = {}) {
  const base = new URL(scope, 'https://vilda.test');
  const requests = [], writes = [], stores = new Map(), listeners = new Map();
  const key = value => {
    const url = new URL(typeof value === 'string' ? value : value.url, base);
    return url.pathname + url.search;
  };
  const caches = {
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async open(name) {
      if (!stores.has(name)) {
        const entries = new Map();
        stores.set(name, {
          entries,
          async put(address, response) {
            const url = key(address);
            if (failPut(url)) throw new Error('cache write failed');
            const copy = response.clone();
            await response.arrayBuffer();
            entries.set(url, copy);
            writes.push(url);
          },
          async match(address) { return entries.get(key(address))?.clone(); },
          async keys() { return [...entries.keys()].map(url => new Request(new URL(url, base))); },
          async delete(address) { return entries.delete(key(address)); },
        });
      }
      return stores.get(name);
    },
  };
  const fetch = async request => {
    requests.push(request);
    const url = new URL(request.url);
    const relative = '/' + url.pathname.slice(base.pathname.length);
    if (relative === PACK_URL) return packResponse ? packResponse(request) : new Response(PACK_BYTES);
    if (relative === '/' + VISIT_PACK.path) return new Response(fs.readFileSync(path.join(ROOT, VISIT_PACK.path)));
    if (MODULES.has(relative)) {
      if (moduleResponse) return moduleResponse(request, relative);
      throw new Error('unexpected individual module fetch');
    }
    return new Response('/* independent static resource */');
  };
  const self = {
    location: new URL('service-worker-kalorii.js', base), crypto: webcrypto,
    registration: {}, clients: { claim: async () => {} }, skipWaiting() {},
    addEventListener(type, callback) { listeners.set(type, callback); },
  };
  const sw = new Function('self', 'caches', 'fetch', `${SW_SOURCE}
    return { installShell, readFromShellCache, createClinicalWorkspacePrecacheState,
      fetchAndStorePrecacheUrl, CLINICAL_WORKSPACE_PRECACHE_PACK, INSTALL_CORE_URLS, SHELL_CACHE };`)(self, caches, fetch);
  const installEvent = () => {
    let pending;
    listeners.get('install')({ waitUntil(promise) { pending = promise; } });
    return pending;
  };
  return { sw, caches, requests, writes, installEvent };
}

async function seedPreviousShell(caches, overrides = new Map()) {
  const previous = await caches.open(PREVIOUS_SHELL);
  for (const file of MODULE_FILES) {
    const url = '/' + file.path, override = overrides.get(url);
    if (override === null) continue;
    await previous.put(url, override ?? new Response(fs.readFileSync(path.join(ROOT, file.path)), {
      headers: { 'Content-Type': 'text/plain' },
    }));
  }
  return previous;
}

describe('clinical workspace immutable precache transport', () => {
  it('pins the exact built archive and every original required module URL independently of the loader', () => {
    const { sw } = worker();
    expect(sw.CLINICAL_WORKSPACE_PRECACHE_PACK).toEqual({
      url: PACK_URL, sha256: MANIFEST.precachePack.sha256,
      files: PACK_FILES.map(file => ({ url: '/' + file.path, sha256: file.sha256 })),
    });
    expect(digest(PACK_BYTES)).toBe(MANIFEST.precachePack.sha256);
    expect(PACK_BYTES.length).toBe(MANIFEST.precachePack.byteLength);
    const pack = JSON.parse(PACK_BYTES), unique = new Set();
    expect(pack.schemaVersion).toBe(2);
    for (const file of pack.files) {
      if (unique.has(file.sha256)) expect(file.source).toBeNull();
      else expect(digest(file.source)).toBe(file.sha256);
      unique.add(file.sha256);
    }
    expect(unique.size).toBeLessThan(pack.files.length);
    expect(MANIFEST.files).toHaveLength(51);
    expect(HISTORICAL_FILES).toHaveLength(304);
    expect(MODULE_URLS).toHaveLength(355);
    const retainedTrees = HISTORICAL_FILES.reduce((counts, file) => {
      const prefix = file.path.split('/')[2]; counts[prefix] = (counts[prefix] || 0) + 1; return counts;
    }, {});
    expect(retainedTrees).toEqual({ '37562593af68': 49, '4002da88b355': 51, 'e410c8725541': 51, '67818dc1656f': 51, '0278bf7106c2': 51, '4e66d55ea4b2': 51 });
    for (const url of MODULE_URLS) expect(sw.INSTALL_CORE_URLS).toContain(url);
    expect(sw.INSTALL_CORE_URLS).not.toContain(PACK_URL);
  });

  it.each(['/', '/vilda-calc/'])('installs every exact module body and resolves scoped offline requests under %s', async scope => {
    const { sw, caches, requests, writes, installEvent } = worker({ scope });
    await installEvent();
    const archiveRequests = requests.filter(request => request.url.endsWith(PACK_URL));
    expect(archiveRequests).toHaveLength(1);
    expect(archiveRequests[0].url).toBe('https://vilda.test' + scope + PACK_URL.slice(1));
    expect(archiveRequests[0].cache).toBe('reload');
    expect(archiveRequests[0].redirect).toBe('error');
    expect(writes.filter(url => MODULES.has(url))).toEqual(MODULE_URLS);
    const cache = await caches.open(sw.SHELL_CACHE);
    expect(await cache.match(PACK_URL)).toBeUndefined();
    for (const file of MODULE_FILES) {
      const response = await sw.readFromShellCache(new Request('https://vilda.test' + scope + file.path));
      const original = fs.readFileSync(path.join(ROOT, file.path));
      expect(response, file.path).toBeDefined();
      expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
      expect(Number(response.headers.get('content-length'))).toBe(original.byteLength);
      expect(original.equals(Buffer.from(await response.arrayBuffer())), file.path).toBe(true);
    }
    // Every retained family adds 51 byte-for-byte comparisons of module bodies.
  }, 30_000);

  it('fetches a fresh archive per install and never reuses unchecked module bodies from an older cache', async () => {
    const { sw, caches, requests, installEvent } = worker();
    const previous = await caches.open(PREVIOUS_SHELL);
    for (const url of MODULE_URLS) await previous.put(url, new Response('/* stale module */'));
    await installEvent();
    await installEvent();
    expect(requests.filter(request => request.url.endsWith(PACK_URL))).toHaveLength(2);
    const cached = await sw.readFromShellCache(new Request('https://vilda.test' + MODULE_URLS[0]));
    expect(Buffer.from(await cached.arrayBuffer())).toEqual(fs.readFileSync(path.join(ROOT, MODULE_FILES[0].path)));
  });

  it('reuses fully verified previous modules with canonical headers without fetching the archive', async () => {
    const scope = '/vilda-calc/';
    const { sw, caches, requests, writes, installEvent } = worker({ scope, packResponse: () => {
      throw new Error('unexpected clinical archive fetch');
    } });
    await seedPreviousShell(caches);
    writes.length = 0;
    await installEvent();

    expect(requests.some(request => request.url.endsWith(PACK_URL))).toBe(false);
    expect(writes.filter(url => MODULES.has(url))).toEqual(MODULE_URLS);
    const cached = await sw.readFromShellCache(new Request('https://vilda.test' + scope + MODULE_FILES[0].path));
    expect(cached.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(digest(Buffer.from(await cached.arrayBuffer()))).toBe(MODULE_FILES[0].sha256);
  });

  it('updates an installed patient-record family and keeps both versions available offline', async () => {
    const { sw, caches, requests, installEvent } = worker({ scope: '/vilda-calc/' });
    const missing = new Map(MANIFEST.files.map(file => ['/' + file.path, null]));
    const installed = await seedPreviousShell(caches, missing);
    await installEvent();
    expect(requests.filter(request => request.url.endsWith(PACK_URL))).toHaveLength(1);
    const entry = 'client/patient-clinical-workspace/index.mjs';
    const previous = HISTORICAL_FILES.find(file => file.path.endsWith('4e66d55ea4b2/' + entry));
    const current = MANIFEST.files.find(file => file.path.endsWith('/' + entry));
    expect(await installed.match('/' + current.path)).toBeUndefined();
    for (const file of [previous, current]) {
      const response = await sw.readFromShellCache(new Request('https://vilda.test/vilda-calc/' + file.path));
      expect(digest(Buffer.from(await response.arrayBuffer()))).toBe(file.sha256);
    }
  });

  it('repairs one corrupted previous module through its verified scoped URL', async () => {
    const scope = '/vilda-calc/';
    const file = MODULE_FILES.at(-1), url = '/' + file.path;
    const { sw, caches, requests, writes, installEvent } = worker({
      scope,
      packResponse: () => { throw new Error('unexpected clinical archive fetch'); },
      moduleResponse(request, relative) {
        expect(relative).toBe(url);
        expect(request.url).toBe('https://vilda.test' + scope + file.path);
        expect(request.cache).toBe('reload');
        expect(request.redirect).toBe('error');
        expect(writes.filter(address => MODULES.has(address))).toEqual([]);
        return new Response(fs.readFileSync(path.join(ROOT, file.path)), { headers: { 'Content-Type': 'text/plain' } });
      },
    });
    const previous = await seedPreviousShell(caches, new Map([[url, new Response('wrong body')]]));
    writes.length = 0;
    await installEvent();

    expect(requests.filter(request => request.url.endsWith(url))).toHaveLength(1);
    expect(requests.some(request => request.url.endsWith(PACK_URL))).toBe(false);
    expect(writes.filter(address => MODULES.has(address))).toEqual(MODULE_URLS);
    expect(await (await previous.match(url)).text()).toBe('wrong body');
    const cached = await sw.readFromShellCache(new Request('https://vilda.test' + scope + file.path));
    expect(cached.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(digest(Buffer.from(await cached.arrayBuffer()))).toBe(file.sha256);
  });

  it.each([true, false])('uses full archive verification after a failed individual repair (valid archive: %s)', async valid => {
    const file = MODULE_FILES.at(-1), url = '/' + file.path;
    const { sw, caches, requests, writes, installEvent } = worker({
      moduleResponse: () => new Response('wrong network body'),
      packResponse() {
        expect(writes.filter(address => MODULES.has(address))).toEqual([]);
        return new Response(valid ? PACK_BYTES : 'wrong archive body');
      },
    });
    await seedPreviousShell(caches, new Map([[url, null]]));
    writes.length = 0;
    if (!valid) {
      await expect(installEvent()).rejects.toThrow('Verified precache pack digest mismatch');
      expect(writes.filter(address => MODULES.has(address))).toEqual([]);
    } else {
      await installEvent();
      expect(writes.filter(address => MODULES.has(address))).toEqual(MODULE_URLS);
      const cached = await sw.readFromShellCache(new Request('https://vilda.test' + url));
      expect(digest(Buffer.from(await cached.arrayBuffer()))).toBe(file.sha256);
    }
    expect(requests.filter(request => request.url.endsWith(url))).toHaveLength(1);
    expect(requests.filter(request => request.url.endsWith(PACK_URL))).toHaveLength(1);
  });

  it.each(['network', '503', 'truncated', 'changed bytes', 'redirected'])('rejects install.waitUntil before the first module write on %s', async failure => {
    const packResponse = () => {
      if (failure === 'network') throw new TypeError('network unavailable');
      if (failure === '503') return new Response(PACK_BYTES, { status: 503 });
      if (failure === 'truncated') return new Response(PACK_BYTES.subarray(0, -1));
      if (failure === 'changed bytes') return new Response(Buffer.concat([PACK_BYTES, Buffer.from(' ')]));
      const response = new Response(PACK_BYTES);
      Object.defineProperty(response, 'redirected', { value: true });
      return response;
    };
    const { requests, writes, installEvent } = worker({ packResponse });
    await expect(installEvent()).rejects.toThrow();
    expect(writes.filter(url => MODULES.has(url))).toEqual([]);
    expect(requests.filter(request => request.url.endsWith(PACK_URL))).toHaveLength(1);
    expect(requests.some(request => MODULES.has(new URL(request.url).pathname))).toBe(false);
  });

  // Give a corrupted archive its matching outer digest to exercise the member
  // boundary independently: the pinned original module digests stay unchanged.
  it.each([
    ['missing member', pack => { pack.files.pop(); }],
    ['extra member', pack => { pack.files.push(pack.files[0]); }],
    ['duplicate member', pack => { pack.files[pack.files.length - 1] = pack.files[0]; }],
    ['absolute URL', pack => { pack.files[0].path = 'https://other.test/module.mjs'; }],
    ['parent path', pack => { pack.files[0].path = '../module.mjs'; }],
    ['wrong member digest', pack => { pack.files[0].sha256 = '0'.repeat(64); }],
    ['changed last source', pack => { pack.files[pack.files.length - 1].source += '\n// changed'; }],
    ['non-string source', pack => { pack.files[0].source = {}; }],
    ['unknown file property', pack => { pack.files[0].extra = true; }],
    ['unknown root property', pack => { pack.extra = true; }],
    ['unsupported schema', pack => { pack.schemaVersion = 3; }],
    ['reference before first source', pack => { pack.files[0].source = null; }],
    ['second body for the same digest', pack => {
      const reference = pack.files.find(file => file.source === null);
      reference.source = pack.files.find(file => file.sha256 === reference.sha256).source;
    }],
  ])('rejects %s before caching any otherwise valid earlier member', async (_name, mutate) => {
    const pack = JSON.parse(PACK_BYTES);
    mutate(pack);
    const bytes = Buffer.from(JSON.stringify(pack));
    const { sw, writes } = worker({ packResponse: () => new Response(bytes) });
    const config = { ...sw.CLINICAL_WORKSPACE_PRECACHE_PACK, sha256: digest(bytes) };
    const state = sw.createClinicalWorkspacePrecacheState(config);
    await expect(sw.fetchAndStorePrecacheUrl(MODULE_URLS[0], {
      required: true, clinicalWorkspacePack: state,
    })).rejects.toThrow();
    expect(writes).toEqual([]);
  });

  it('keeps a failed pack rejected within one install instead of fetching it again or falling back', async () => {
    const { sw, requests, writes } = worker({ packResponse: () => new Response('corrupt') });
    const state = sw.createClinicalWorkspacePrecacheState();
    for (const url of MODULE_URLS.slice(0, 2)) {
      await expect(sw.fetchAndStorePrecacheUrl(url, { required: true, clinicalWorkspacePack: state })).rejects.toThrow();
    }
    expect(requests).toHaveLength(1);
    expect(writes).toEqual([]);
  });

  it('rejects required installation on a module cache write failure and fetches afresh for the retry', async () => {
    let failing = true;
    const { requests, writes, installEvent } = worker({ failPut: url => failing && url === MODULE_URLS[0] });
    await expect(installEvent()).rejects.toThrow('cache write failed');
    expect(writes.filter(url => MODULES.has(url))).toEqual([]);
    failing = false;
    await installEvent();
    expect(requests.filter(request => request.url.endsWith(PACK_URL))).toHaveLength(2);
    expect(writes.filter(url => MODULES.has(url))).toEqual(MODULE_URLS);
  });
});
