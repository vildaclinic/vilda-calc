import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const marker = {
  cacheName: 'odbior-trwalego-profilu-webkit',
  pathname: '/__odbior_trwalego_profilu__',
  value: 'fikcyjny-odbior-profilu',
};

export async function putMarker(page) {
  return page.evaluate(async ({ cacheName, pathname, value }) => {
    const key = new URL(pathname, location.origin).href;
    const cache = await caches.open(cacheName);
    await cache.put(key, new Response(value, { status: 200 }));
    async function read(responsePromise) {
      const response = await responsePromise;
      return response ? { status: response.status, value: await response.text() } : null;
    }
    return {
      same: await read(cache.match(key)),
      reopened: await read((await caches.open(cacheName)).match(key)),
      storage: await read(caches.match(key, { cacheName })),
    };
  }, marker);
}

export async function observe(page) {
  return page.evaluate(async marker => {
    const errors = {};
    async function read(label, fn) {
      try { return await fn(); } catch (error) { errors[label] = String(error); return null; }
    }
    function workerInfo(worker) {
      return worker ? { state: worker.state, scriptURL: worker.scriptURL } : null;
    }
    const registration = await read('registration', async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      return reg ? { scope: reg.scope, active: workerInfo(reg.active), waiting: workerInfo(reg.waiting),
        installing: workerInfo(reg.installing) } : null;
    });
    const worker = await read('controller', () => navigator.serviceWorker.controller);
    const version = worker ? await read('version', () => new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => { channel.port1.close(); resolve(null); }, 2000);
      channel.port1.onmessage = ({ data }) => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(data?.type === 'VILDA_WERSJA' && typeof data.wersja === 'string' ? data.wersja : null);
      };
      try { worker.postMessage({ type: 'VILDA_WERSJA' }, [channel.port2]); }
      catch (error) { clearTimeout(timer); channel.port1.close(); reject(error); }
    })) : null;
    const names = await read('cacheNames', () => caches.keys());
    const counts = {}, shellApp = {};
    // CacheStorage.match with cacheName reads a missing entry without creating its cache.
    const storedMarker = await read('marker', async () => {
      const response = await caches.match(new URL(marker.pathname, location.origin).href, { cacheName: marker.cacheName });
      return response ? { status: response.status, value: await response.text() } : null;
    });
    for (const name of names ?? []) {
      if (name === marker.cacheName) {
        // This isolated cache has a single possible key. Opening it here could recreate it.
        counts[name] = storedMarker ? 1 : errors.marker ? null : 0;
        continue;
      }
      counts[name] = await read('count ' + name, async () => (await (await caches.open(name)).keys()).length);
      if (!name.startsWith('pwa-kalorii-shell-v')) continue;
      shellApp[name] = await read('app.html ' + name, async () => {
        const url = new URL('app.html', registration?.scope || location.href).href;
        const response = await caches.match(url, { cacheName: name });
        if (!response) return null;
        const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
        const sha256 = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
        return { status: response.status, sha256 };
      });
    }
    const estimate = await read('estimate', () => navigator.storage.estimate());
    return { url: location.href, estimate, registration, controller: workerInfo(worker), version, caches: counts,
      shellApp, marker: storedMarker, errors };
  }, marker);
}

export async function releaseProof(origin, root) {
  const files = {};
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  let version = null;
  for (const file of ['service-worker-kalorii.js', 'app.html']) {
    const url = new URL(file, origin).href;
    const disk = await readFile(path.join(root, file));
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
    const served = Buffer.from(await response.arrayBuffer());
    const servedSha256 = digest(served), expectedSha256 = digest(disk);
    if (file === 'service-worker-kalorii.js') {
      version = /^const\s+SW_VERSION\s*=\s*['"]([^'"]+)['"]/m.exec(disk.toString('utf8'))?.[1] ?? null;
    }
    files[file] = { url, status: response.status, servedSha256, expectedSha256,
      matches: response.status === 200 && expectedSha256 === servedSha256 };
  }
  return { origin, version, matches: Boolean(version) && Object.values(files).every(file => file.matches), files };
}
