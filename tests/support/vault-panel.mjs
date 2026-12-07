// Model the shell's live top-level document while unit tests create its panels.
// A new storage object represents a separate shell. Browser tests exercise full
// navigations that replace the shell while retaining the real sessionStorage.
const tabs = new WeakMap();
export function attachVaultPanel(win, {withinShell = false} = {}) {
  const storage = win.sessionStorage;
  if (!tabs.has(storage)) {
    const root = withinShell ? { document:{} } : win;
    root.Document = class { get currentScript() { return this.executingScript; } };
    root.frames = []; root.length = 0;
    tabs.set(storage, root);
  }
  const top = tabs.get(storage);
  win.top = top;
  if (win !== top && !top.frames.includes(win)) {
    top.frames.push(win); top.length = top.frames.length;
  }
}

export function loadVaultPanel(win, load, options) {
  attachVaultPanel(win, options);
  const doc = win.document;
  const original = doc.currentScript;
  doc.executingScript = doc.currentScript = {src:new URL('vilda_vault.js', win.location.href).href};
  try { return load(); }
  finally { doc.currentScript = original; delete doc.executingScript; }
}
