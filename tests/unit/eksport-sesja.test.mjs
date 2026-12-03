import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function originLocks() {
  let tail = Promise.resolve();
  return { request: vi.fn((name, { signal }, work) => {
    const next = tail.then(() => {
      signal.throwIfAborted();
      return work();
    });
    tail = next.catch(() => {});
    return next;
  }) };
}

function directory(hooks = {}) {
  const sink = { saved: 'previous', closes: 0, aborts: 0 };
  const writer = () => {
    let staged;
    return {
      async write(blob) { staged = JSON.parse(await blob.text()); await hooks.write?.(); },
      async abort() { sink.aborts++; staged = null; await hooks.abort?.(); },
      async close() { sink.closes++; await hooks.close?.(); sink.saved = staged; }
    };
  };
  return Object.assign(sink, { name: 'Fikcyjny folder', queryPermission: async () => 'granted',
    requestPermission: async () => 'granted', getFileHandle: vi.fn(async () => ({
      createWritable: async () => ({ getWriter: writer })
    })) });
}

function page({ locks, folder } = {}) {
  const active = { userId: 'konto-A', label: 'Konto fikcyjne' };
  let unlocked = true, generation = 1, locked, opened;
  const events = [], downloads = [];
  const vault = {
    getCurrentUser: () => unlocked ? active : null, isUnlocked: () => unlocked,
    onLock: callback => { locked = callback; }, onUnlock: callback => { opened = callback; },
    captureSyncOperationSession: () => generation,
    assertSyncOperationSession(token) { if (token !== generation || !unlocked) throw Error('Nieaktualna sesja'); },
    preparePatientClinicalRoute: async () => ({ mode: 'legacy' }),
    exportVaultBackup: vi.fn(async () => ({ type: 'konto', owner: active.userId })),
    exportPatientEnvelope: vi.fn(async patientId => ({ type: 'pacjent', patientId })),
    isCloudOnlyMode: () => false
  };
  const urls = new Map();
  const document = { readyState: 'loading', addEventListener() {}, body: { appendChild() {} },
    createElement() { return { click() { downloads.push({ filename: this.download, blob: urls.get(this.href) }); } }; } };
  const win = { Blob, navigator: { locks }, showDirectoryPicker: async () => folder,
    VildaVault: vault, document, URL: { createObjectURL(blob) { urls.set('test', blob); return 'test'; }, revokeObjectURL() {} } };
  win.window = win; loadBrowserScript('vilda_file_export.js', win);
  const api = win.VildaFileExport;
  const storage = { getFolderHandle: vi.fn(async () => folder), getPrefs: vi.fn(async () => ({})), putPrefs: vi.fn() };
  api.setStorageAdapter(storage); api.onExport(value => events.push(value));
  return { api, vault, storage, document, downloads, events,
    lock() { unlocked = false; generation++; locked?.(); },
    open(userId = active.userId) { active.userId = userId; generation++; unlocked = true; opened?.(); } };
}

const exports = {
  pacjent: f => f.api.exportPatient('karta-1', { filename: 'kopia.wiw' }),
  konto: f => f.api.exportVaultBackupToFile({ filename: 'kopia.wiw' }),
  automatyczna: f => f.api.tryAutoVaultBackup({ force: true })
};

describe('Eksport .wiw jednej sesji', () => {
  it.each(Object.keys(exports))('przerywa eksport (%s), gdy sesja kończy się podczas przygotowania koperty', async kind => {
    const folder = directory(), f = page({ locks: originLocks(), folder });
    const entered = deferred(), release = deferred(), producer = kind === 'pacjent' ? f.vault.exportPatientEnvelope : f.vault.exportVaultBackup;
    producer.mockImplementationOnce(() => { entered.resolve(); return release.promise; });
    const rejected = expect(exports[kind](f)).rejects.toMatchObject({ code: 'FILE_EXPORT_SESSION_CHANGED' });
    await entered.promise;
    f.lock(); f.open(); // To samo ID użytkownika w nowej sesji.
    await rejected;
    expect(folder.getFileHandle).not.toHaveBeenCalled(); expect(f.downloads).toEqual([]);
    expect(f.events).toEqual([]); expect(f.storage.putPrefs).not.toHaveBeenCalled();
    // Stary odczyt może jeszcze trwać, a nowa sesja może już zapisać kopię.
    await exports.konto(f);
    release.resolve({ type: 'stara' });
    expect(folder.saved).toEqual({ type: 'konto', owner: 'konto-A' });
    expect(f.events).toHaveLength(1);
  });

  it('ponownie sprawdza sesję po oczekiwaniu na uprawnienia do folderu', async () => {
    const pending = deferred(), prompted = deferred(), folder = directory();
    folder.queryPermission = async () => 'prompt';
    folder.requestPermission = () => { prompted.resolve(); return pending.promise; };
    const f = page({ locks: originLocks(), folder });
    const rejected = expect(exports.pacjent(f)).rejects.toMatchObject({ code: 'FILE_EXPORT_SESSION_CHANGED' });
    await prompted.promise; f.open('konto-B'); await rejected;
    pending.resolve('granted');
    expect(folder.getFileHandle).not.toHaveBeenCalled();
    expect(f.downloads).toEqual([]); expect(f.events).toEqual([]);
  });

  it('przerywa otwarty zapis przed zatwierdzeniem i zachowuje poprzednią kopię', async () => {
    const writing = deferred(), finish = deferred();
    const folder = directory({ write() { writing.resolve(); return finish.promise; }, abort() { finish.resolve(); } });
    const f = page({ locks: originLocks(), folder });
    const rejected = expect(exports.automatyczna(f)).rejects.toMatchObject({ code: 'FILE_EXPORT_SESSION_CHANGED' });
    await writing.promise; f.lock(); await rejected;
    expect(folder).toMatchObject({ saved: 'previous', closes: 0, aborts: 1 });
    expect(f.storage.putPrefs).not.toHaveBeenCalled();
    expect(f.events).toEqual([]); expect(f.downloads).toEqual([]);
  });

  it('przetrzymuje blokadę podczas close aż do wyniku i kolejny eksport zachowuje najnowszą kopię', async () => {
    const closing = deferred(), finish = deferred();
    const folder = directory({ close() { closing.resolve(); return finish.promise; } });
    const locks = originLocks(), a = page({ locks, folder }), b = page({ locks, folder });
    const rejected = expect(exports.pacjent(a)).rejects.toMatchObject({ code: 'FILE_EXPORT_SESSION_CHANGED' });
    await closing.promise; a.lock();
    const next = exports.konto(b);
    expect(locks.request.mock.calls.map(([name]) => name)).toEqual(['vilda-wiw-file-export-v1', 'vilda-wiw-file-export-v1']);
    expect(b.vault.exportVaultBackup).not.toHaveBeenCalled();
    finish.resolve(); await rejected;
    await expect(next).resolves.toMatchObject({ method: 'fsa', filename: 'kopia.wiw' });
    expect(folder).toMatchObject({ saved: { type: 'konto', owner: 'konto-A' }, closes: 2, aborts: 0 });
    expect(a.events).toEqual([]); expect(a.downloads).toEqual([]); expect(b.events).toHaveLength(1);
  });

  it('wycofuje eksport oczekujący w drugiej karcie przed przygotowaniem pliku', async () => {
    const writing = deferred(), finish = deferred();
    const folder = directory({ write() { writing.resolve(); return finish.promise; } });
    const locks = originLocks(), a = page({ locks, folder }), b = page({ locks, folder });
    const first = exports.pacjent(a); await writing.promise;
    const rejected = expect(exports.konto(b)).rejects.toMatchObject({ code: 'FILE_EXPORT_SESSION_CHANGED' });
    b.lock(); b.open(); finish.resolve(); await first; await rejected;
    expect(b.vault.exportVaultBackup).not.toHaveBeenCalled(); expect(b.events).toEqual([]);
    expect(folder.saved).toEqual({ type: 'pacjent', patientId: 'karta-1' });
  });

  it('bez Web Locks przekazuje poprawny plik przeglądarce albo respektuje wymóg zapisu do folderu', async () => {
    const folder = directory(), f = page({ folder });
    await expect(exports.pacjent(f)).resolves.toEqual({ method: 'download', filename: 'kopia.wiw' });
    expect(JSON.parse(await f.downloads[0].blob.text())).toEqual({ type: 'pacjent', patientId: 'karta-1' });
    await expect(f.api.exportVaultBackupToFile({ allowFallbackDownload: false })).rejects.toMatchObject({ code: 'FILE_EXPORT_COORDINATION_UNAVAILABLE' });
    expect(folder.getFileHandle).not.toHaveBeenCalled(); expect(f.events).toHaveLength(1);
  });

  it('pomija pobranie przy zamknięciu sesji tuż przed przekazaniem pliku przeglądarce', async () => {
    const f = page();
    f.document.body.appendChild = () => { f.lock(); f.open(); };
    await expect(exports.konto(f)).rejects.toMatchObject({ code: 'FILE_EXPORT_SESSION_CHANGED' });
    expect(f.downloads).toEqual([]); expect(f.events).toEqual([]);
  });

  it('po odmowie uprawnienia bieżąca sesja może pobrać plik, a brak potwierdzenia sesji wstrzymuje pobieranie', async () => {
    const folder = directory(), f = page({ folder, locks: originLocks() });
    folder.queryPermission = folder.requestPermission = async () => 'denied';
    await expect(exports.konto(f)).resolves.toMatchObject({ method: 'download' });
    expect(f.downloads).toHaveLength(1); expect(f.events).toHaveLength(1);
    delete f.vault.captureSyncOperationSession;
    await expect(exports.pacjent(f)).rejects.toMatchObject({ code: 'FILE_EXPORT_SESSION_CHANGED' });
    expect(f.downloads).toHaveLength(1); expect(f.events).toHaveLength(1);
  });
});
