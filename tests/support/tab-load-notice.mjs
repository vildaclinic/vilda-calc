import { loadBrowserScript } from './load-browser-script.mjs';

// Use the runtime parser and the same session storage as the subject under test.
export function tabPersistence(sessionStorage, standalone = false) {
  const win = { sessionStorage, navigator: { standalone } };
  loadBrowserScript('vilda_persistence_adapter.js', win);
  return win.VildaPersistence;
}
