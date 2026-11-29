import { once } from 'node:events';
import { createReadStream, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

// Te same typy MIME i dyrektywa cache co w tests/support/home-rollout-server.mjs.
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

export async function uruchomSerwer(previousRoot, currentRoot) {
  const previous = realpathSync(previousRoot);
  const current = realpathSync(currentRoot);
  let root = previous;
  let port = 0;
  const server = createServer((request, response) => {
    let name;
    try {
      name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1) || 'index.html';
    } catch {
      response.writeHead(400).end();
      return;
    }
    const file = path.resolve(root, name);
    if (!file.startsWith(root + path.sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': types[path.extname(name)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    const stream = createReadStream(file);
    stream.on('error', error => response.destroy(error));
    response.once('close', () => stream.destroy());
    stream.pipe(response);
  });

  async function start() {
    if (server.listening) return;
    const ready = once(server, 'listening');
    server.listen(port, '127.0.0.1');
    await ready;
    port = server.address().port;
  }

  async function stop() {
    if (!server.listening) return;
    const closed = new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
    server.closeAllConnections();
    await closed;
  }

  await start();
  return {
    url: 'http://127.0.0.1:' + port + '/',
    deployCurrent() { root = current; },
    deployPrevious() { root = previous; },
    start,
    stop,
    close: stop,
  };
}
