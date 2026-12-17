import { execFileSync } from 'node:child_process';
import { createReadStream, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const current = fileURLToPath(new URL('../../', import.meta.url));
const previousCommit = 'b401713f8d66f9993b510f325614f47914f11618';
// SW 1.1.802 still understands the authenticated records and schema 6.
const compatibleCommit = 'b2136dc8486c4f03458839079bd5fe34397484e3';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

// Each test serves an independent origin. Its read-only release tree can be
// shared within one Playwright worker, including between Chromium contexts.
const releaseTrees = new Map();
function readRelease(browserName, commit) {
  if (releaseTrees.has(commit)) return releaseTrees.get(commit);
  const previous = mkdtempSync(path.join(tmpdir(), 'vilda-home-' + commit.slice(0, 8) + '-' + browserName + '-'));
  const archive = path.join(previous, 'previous.tar.gz');
  try {
    execFileSync('git', ['archive', '--format=tar.gz', '-1', '-o', archive, commit], { cwd: current });
    execFileSync('tar', ['-xf', archive, '-C', previous]);
    rmSync(archive);
  } catch (error) {
    rmSync(previous, { recursive: true, force: true });
    throw error;
  }
  releaseTrees.set(commit, previous);
  process.once('exit', () => rmSync(previous, { recursive: true, force: true }));
  return previous;
}

// Both complete applications use the same origin during an update.
export async function homeRolloutServer(prefix = '/', browserName = 'browser') {
  const previous = readRelease(browserName, previousCommit);
  let root = previous;
  let online = true;
  const server = createServer((request, response) => {
    if (!online) { request.socket.destroy(); return; }
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const name = pathname.slice(prefix.length) || 'index.html';
    const file = path.resolve(root, name);
    if (!pathname.startsWith(prefix) || !file.startsWith(path.resolve(root) + path.sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      response.writeHead(404); response.end(); return;
    }
    response.writeHead(200, { 'Content-Type': types[path.extname(name)] || 'application/octet-stream',
      'Cache-Control': 'no-cache' });
    createReadStream(file).pipe(response);
  });
  await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve); });
  return {
    url: 'http://127.0.0.1:' + server.address().port + prefix,
    deployCurrent() { root = current; },
    deployCompatible() { root = readRelease(browserName, compatibleCommit); },
    deployPrevious() { root = previous; },
    setOnline(value) { online = value; },
    async close() {
      const stopped = new Promise(resolve => { server.close(resolve); });
      server.closeAllConnections();
      await stopped;
    },
  };
}

// The old release can no longer read the upgraded vault (PR #1198). Compare
// its exact stored chart bytes across the rollback without downgrading the DB.
export async function storedCharts(page, userId) {
  return page.evaluate(async id => {
    const read = request => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await read(indexedDB.open('vilda_user_' + id));
    try {
      const stores = ['patients', 'snapshots'];
      const tx = db.transaction(stores, 'readonly');
      const [patients, snapshots] = await Promise.all(stores.map(store => read(tx.objectStore(store).getAll())));
      return { version: db.version, patients, snapshots };
    } finally { db.close(); }
  }, userId);
}

export async function withHomeDeployment({ browserName }, use) {
  const server = await homeRolloutServer('/', browserName);
  try { await use(server); } finally { await server.close(); }
}

export async function withPreviousHomeRelease({ browserName }, use) {
  await withHomeDeployment({ browserName }, server => use(server.url));
}
