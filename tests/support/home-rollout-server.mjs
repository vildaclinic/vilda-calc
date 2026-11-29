import { execFileSync } from 'node:child_process';
import { createReadStream, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const current = fileURLToPath(new URL('../../', import.meta.url));
const previousCommit = 'b401713f8d66f9993b510f325614f47914f11618';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

// Each test serves an independent origin. Its read-only release tree can be
// shared within one Playwright worker, including between Chromium contexts.
let previousTree;
function readPreviousRelease(browserName) {
  if (previousTree) return previousTree;
  const previous = mkdtempSync(path.join(tmpdir(), 'vilda-home-pr1-' + browserName + '-'));
  const archive = path.join(previous, 'previous.tar');
  try {
    execFileSync('git', ['archive', '-o', archive, previousCommit], { cwd: current });
    execFileSync('tar', ['-xf', archive, '-C', previous]);
    rmSync(archive);
  } catch (error) {
    rmSync(previous, { recursive: true, force: true });
    throw error;
  }
  previousTree = previous;
  process.once('exit', () => rmSync(previous, { recursive: true, force: true }));
  return previous;
}

// Both complete applications use the same origin during an update.
export async function homeRolloutServer(prefix = '/', browserName = 'browser') {
  const previous = readPreviousRelease(browserName);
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
    deployPrevious() { root = previous; },
    setOnline(value) { online = value; },
    async close() {
      const stopped = new Promise(resolve => { server.close(resolve); });
      server.closeAllConnections();
      await stopped;
    },
  };
}

export async function withHomeDeployment({ browserName }, use) {
  const server = await homeRolloutServer('/', browserName);
  try { await use(server); } finally { await server.close(); }
}

export async function withPreviousHomeRelease({ browserName }, use) {
  await withHomeDeployment({ browserName }, server => use(server.url));
}
