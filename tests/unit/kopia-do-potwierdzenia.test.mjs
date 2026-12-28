// P-KOPIA-DO-POTWIERDZENIA: kopia plikowa powstaje, dopóki serwer nie potwierdzi wysłania danych.
// Prawdziwe vilda_sync_integration.js i vilda_file_export.js w jednym oknie; dane fikcyjne.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { transformSource } from '../../tools/source-byte-delta.mjs';
import { priorSyncImportSource } from '../../tools/sync-import-source-delta.mjs';

const MIN = 60000, DAY = 86400000;
const tick = ms => vi.advanceTimersByTimeAsync(ms);
const KEY = 'vilda-cloud-copy-v1:konto-A';

function windowFixture({ epoch = false, mode = 'local', enabled = 'true', copy, lastSyncAt = null, folder = null, storage = new Map(), shared = { prefs: {}, files: 0 } } = {}) {
  const callbacks = {}, events = new EventTarget(), doc = new EventTarget();
  const state = { user: null, generation: 0, lastSyncAt };
  storage.set('vilda-sync-enabled-v1', enabled); storage.set('vilda-probe-done-v1', '1');
  if (copy) storage.set(KEY, JSON.stringify(copy));
  const on = name => callback => { (callbacks[name] ||= []).push(callback); };
  const emit = (name, event) => (callbacks[name] || []).forEach(cb => cb(event));
  const store = { key: i => [...storage.keys()][i] ?? null, get length() { return storage.size; }, getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
  const vault = {
    getCurrentUser: () => state.user ? { userId: state.user, label: 'Fikcyjne konto' } : null, isUnlocked: () => !!state.user,
    epochSyncRequired: () => epoch, isCloudOnlyMode: () => mode === 'cloud-only', isEphemeralMode: () => mode === 'ephemeral',
    isCloudOnlyAdapterActive: () => false, selectPatientClinicalRoute: () => ({ mode: 'legacy', writeAvailable: false }),
    preparePatientClinicalRoute: async () => ({ mode: 'legacy' }),
    captureSyncOperationSession: () => state.generation,
    assertSyncOperationSession(g) { if (g !== state.generation) throw Error('session'); return true; },
    exportVaultBackup: vi.fn(async () => ({ fictional: true })),
    onPatientSaved: on('saved'), onPatientDeleted: on('deleted'), onUnlock: on('unlock'), onLock: on('lock'),
  };
  // Jak w vilda_sync.js: potwierdzenie zaczyna się przed odczytem danych, a kończy po odpowiedzi serwera.
  const server = vi.fn(async () => ({ action: 'uploaded' }));
  const sync = {
    async syncPush() {
      const confirm = win.VildaSyncIntegration.beginCloudPublication?.();
      let result;
      try { result = await server(); }
      catch (error) {
        if (error.code === 'PRO_REQUIRED') win.VildaSyncIntegration.warnCloudPublicationRefused();
        throw error;
      }
      confirm?.(); return result;
    },
    syncPull: async () => ({ action: 'up-to-date' }), syncFull: async () => ({}), isEventLogEnabled: () => false,
    getSyncStatus: async () => ({ registered: true, lastSyncAt: state.lastSyncAt }),
    onSyncStart: on('start'), onSyncComplete: on('complete'), onSyncError: on('error'),
  };
  doc.hidden = false; doc.readyState = 'complete';
  doc.body = { appendChild() {} };
  doc.createElement = () => ({ click() { shared.files++; } });
  const win = { VildaVault: vault, VildaSync: sync, VildaProAccess: { hasAccess: () => true }, document: doc, Blob,
    localStorage: store, sessionStorage: store, navigator: { onLine: true }, location: { origin: 'https://fikcyjne.invalid' },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, showDirectoryPicker: async () => folder,
    setTimeout, clearTimeout, setInterval, clearInterval, addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events) };
  win.window = win.top = win.self = win.parent = win;
  loadBrowserScript('vilda_sync_integration.js', win);
  loadBrowserScript('vilda_file_export.js', win);
  win.VildaFileExport.setStorageAdapter({ getPrefs: async () => shared.prefs,
    putPrefs: async (_, value) => { shared.prefs = value; }, getFolderHandle: async () => folder });
  state.user = 'konto-A'; state.generation++; emit('unlock');
  const lock = () => { state.user = null; state.generation++; emit('lock'); };
  // Prawdziwy sejf zmienia sesję w ostatnim nasłuchu odblokowania, już po modułach strony.
  const unlock = user => { state.user = user; emit('unlock'); state.generation++; };
  return { state, storage, shared, lock, unlock, server, win, vault, emit,
    save: () => emit('saved', { patientId: 'fikcyjna-karta', snapshotId: 'w1' }),
    status: () => win.VildaSyncIntegration.getCloudCopyStatus(),
    record: () => JSON.parse(storage.get(KEY) ?? 'null') };
}

describe('kopia plikowa do potwierdzenia wysłania', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-28T10:00:00Z')); });
  afterEach(() => vi.useRealTimers());
  const recent = () => ({ c: Date.now() - MIN });
  const now = () => new Date().toISOString();

  it('odmowa z powodu PRO: plik powstaje po każdym zapisie, a nie raz na 7 dni', async () => {
    const f = windowFixture(); // włączona synchronizacja, serwer nigdy niczego nie przyjął
    f.server.mockImplementation(async () => { throw Object.assign(Error('402'), { code: 'PRO_REQUIRED', httpStatus: 402 }); });
    await tick(1000);
    f.save(); await tick(3000); expect(f.shared.files).toBe(1);
    await tick(70000); expect(f.status()).toMatchObject({ state: 'missing', refused: true, confirmedAtISO: null });
    await tick(5 * MIN); f.save(); await tick(3000); expect(f.shared.files).toBe(2);
    // Zapis przed upływem minimalnego odstępu nie ginie: kopia powstaje po odstępie.
    f.save(); await tick(3000); expect(f.shared.files).toBe(2);
    await tick(5 * MIN); expect(f.shared.files).toBe(3);
    await tick(60 * MIN); expect(f.shared.files).toBe(3);
  });

  it('odmowa zostaje po ponownym otwarciu aplikacji, a potwierdzone wysłanie ją zdejmuje', async () => {
    const storage = new Map(), f = windowFixture({ storage, copy: { c: Date.now() - DAY, d: Date.now() - MIN, l: Date.now() - MIN, r: Date.now() - MIN }, lastSyncAt: now() });
    await tick(1000); f.save(); await tick(3000); expect(f.shared.files).toBe(1);
    await tick(70000); expect(f.server).toHaveBeenCalled();
    expect(f.status()).toMatchObject({ state: 'confirmed', refused: false });
  });

  it('samo pobranie danych (świeże lastSyncAt) nie zastępuje kopii', async () => {
    const f = windowFixture({ lastSyncAt: now() });
    f.server.mockRejectedValue(Error('offline'));
    await tick(1000); f.save(); await tick(3000);
    expect(f.shared.files).toBe(1);
  });

  it('działająca synchronizacja: bez pliku, także gdy potwierdzenie przychodzi po minucie', async () => {
    const f = windowFixture({ copy: recent(), lastSyncAt: now() });
    await tick(1000); f.save(); await tick(3000);
    expect(f.status()).toMatchObject({ state: 'waiting' });
    expect(await f.win.VildaFileExport.tryAutoVaultBackup()).toMatchObject({ skipped: true, reason: 'cloud-pending' });
    await tick(60000); expect(f.status()).toMatchObject({ state: 'confirmed' });
    expect(await f.win.VildaFileExport.tryAutoVaultBackup()).toMatchObject({ skipped: true, reason: 'sync-covers-backup' });
    await tick(60 * MIN); expect(f.shared.files).toBe(0);
  });

  it('brak potwierdzenia przez 15 minut: jeden plik bez kolejnego zapisu', async () => {
    const f = windowFixture({ copy: recent(), lastSyncAt: now() });
    f.server.mockRejectedValue(Error('offline'));
    await tick(1000); f.save(); await tick(14 * MIN); expect(f.shared.files).toBe(0);
    await tick(2 * MIN); expect(f.shared.files).toBe(1);
    await tick(120 * MIN); expect(f.shared.files).toBe(1);
  });

  it('zmiana przy wstrzymanej synchronizacji (odrzucone dane logowania) też czeka na potwierdzenie', async () => {
    const f = windowFixture({ copy: recent(), lastSyncAt: now() }); await tick(1000);
    f.emit('error', { operation: 'pull', error: { code: 'AUTH_FAILED', message: 'x' } });
    f.save(); await tick(70000); expect(f.server).not.toHaveBeenCalled();
    expect(f.status()).toMatchObject({ state: 'waiting' });
    await tick(16 * MIN); expect(f.shared.files).toBe(1);
  });

  it('zmiana w trakcie wysyłania pozostaje niepotwierdzona, aż obejmie ją następne wysłanie', async () => {
    const f = windowFixture({ copy: recent() });
    const finish = []; f.server.mockImplementation(() => new Promise(resolve => { finish.push(resolve); }));
    await tick(1000); f.save(); await tick(61000); expect(finish).toHaveLength(1);
    f.save(); await tick(10); expect(finish).toHaveLength(2); // drugie wysłanie w tej samej milisekundzie co zmiana
    finish[0]({ action: 'uploaded' }); await tick(1); expect(f.status()).toMatchObject({ state: 'waiting' });
    finish[1]({ action: 'uploaded' }); await tick(1); expect(f.status()).toMatchObject({ state: 'confirmed', unsentSinceISO: null });
  });

  it('starsze wysłanie zakończone po nowszym nie cofa potwierdzenia', async () => {
    const f = windowFixture({ copy: recent() });
    const finish = []; f.server.mockImplementation(() => new Promise(resolve => { finish.push(resolve); }));
    await tick(1000); f.save(); await tick(61000); f.save(); await tick(10); expect(finish).toHaveLength(2);
    finish[1]({ action: 'uploaded' }); await tick(1); expect(f.status().state).toBe('confirmed');
    finish[0]({ action: 'uploaded' }); await tick(1); expect(f.status().state).toBe('confirmed');
  });

  it('v4: przy potwierdzonej wysyłce zostaje dotychczasowa kopia raz na 7 dni', async () => {
    const f = windowFixture({ epoch: true, copy: recent() });
    await tick(1000); f.save(); await tick(3000); expect(f.shared.files).toBe(1);
    await tick(DAY); f.save(); await tick(3000); expect(f.shared.files).toBe(1);
    await tick(7 * DAY); f.save(); await tick(3000); expect(f.shared.files).toBe(2);
  });

  it('wyłączenie synchronizacji i usunięcie danych z serwera kasują potwierdzenie', async () => {
    const f = windowFixture({ copy: recent() });
    f.win.VildaSyncIntegration.setSyncEnabled(false); expect(f.record()).toBe(null); expect(f.status()).toBe(null);
    f.win.VildaSyncIntegration.setSyncEnabled(true); expect(f.status()).toMatchObject({ state: 'missing' });
    f.storage.set(KEY, JSON.stringify(recent())); f.win.VildaSyncIntegration.forgetCloudCopy();
    expect(f.status()).toMatchObject({ state: 'missing' });
  });

  it.each(['ephemeral', 'cloud-only'])('tryb %s nie zostawia zapisu w przeglądarce', async mode => {
    const f = windowFixture({ mode }); await tick(1000); f.save(); await tick(70000);
    expect([...f.storage.keys()].filter(key => key.startsWith('vilda-cloud-copy'))).toEqual([]);
  });

  it('potwierdzenie nie przechodzi na inne konto', async () => {
    const f = windowFixture({ copy: recent() });
    const confirm = f.win.VildaSyncIntegration.beginCloudPublication();
    f.state.user = 'konto-B'; confirm();
    expect(f.storage.has('vilda-cloud-copy-v1:konto-B')).toBe(false); expect(f.status()).toMatchObject({ state: 'missing' });
  });

  it('uszkodzony zapis i cofnięty zegar nie udają potwierdzenia', () => {
    const f = windowFixture(); f.storage.set(KEY, '{zły'); expect(f.status().state).toBe('missing');
    f.storage.set(KEY, JSON.stringify({ c: Date.now(), d: Date.now() + DAY, l: Date.now() + DAY })); expect(f.status().state).toBe('missing');
  });

  it('bez synchronizacji kopie działają jak dotąd', async () => {
    const f = windowFixture({ enabled: 'false' }); await tick(1000);
    f.save(); await tick(3000); expect(f.shared.files).toBe(1); expect(f.record()).toBe(null);
    f.save(); await tick(10 * MIN); expect(f.shared.files).toBe(1);
    expect((await f.win.VildaFileExport.getAutoBackupStatus()).cloud).toBe(null);
  });

  it('wybrany folder dostaje kopię po każdym zapisie także przy potwierdzonym wysłaniu', async () => {
    const written = [];
    const folder = { name: 'fikcyjny', queryPermission: async () => 'granted', requestPermission: async () => 'granted',
      getFileHandle: async () => ({ createWritable: async () => ({ write: async v => { written.push(v); }, close: async () => {}, abort: async () => {} }) }) };
    const f = windowFixture({ copy: recent(), lastSyncAt: now(), folder }); await tick(1000);
    f.save(); await tick(3000); expect(written.length + f.shared.files).toBe(1);
    await tick(6 * MIN); f.save(); await tick(3000); expect(written.length + f.shared.files).toBe(2);
    expect((await f.win.VildaFileExport.getAutoBackupStatus()).cloud).toMatchObject({ hasFolder: true });
  });

  it('blokada i ponowne otwarcie przed upływem 15 minut nie gubią kopii', async () => {
    const f = windowFixture({ copy: recent(), lastSyncAt: now() });
    f.server.mockRejectedValue(Error('offline'));
    await tick(1000); f.save(); await tick(5 * MIN); f.lock(); await tick(MIN); f.unlock('konto-A');
    await tick(8 * MIN); expect(f.shared.files).toBe(0);
    await tick(3 * MIN); expect(f.shared.files).toBe(1);
    f.lock(); f.unlock('konto-A'); await tick(60 * MIN); expect(f.shared.files).toBe(1);
  });

  it('ponawiane wysłanie nie jest nową zmianą: jeden zapis daje jeden plik', async () => {
    const f = windowFixture(); f.server.mockRejectedValue(Error('offline'));
    await tick(1000); f.save(); await tick(3 * MIN); expect(f.shared.files).toBe(1);
    for (let i = 0; i < 3; i++) {
      f.emit('complete', { operation: 'pull', result: { action: 'up-to-date' } }); await tick(2 * MIN);
      f.lock(); f.unlock('konto-A'); await tick(10 * MIN);
    }
    expect(f.server.mock.calls.length).toBeGreaterThan(5); expect(f.shared.files).toBe(1);
  });

  it('odświeżenie strony nie gubi kopii niepotwierdzonej zmiany', async () => {
    const storage = new Map(), shared = { prefs: {}, files: 0 };
    const f = windowFixture({ storage, shared, copy: recent(), lastSyncAt: now() });
    f.server.mockRejectedValue(Error('offline'));
    await tick(1000); f.save(); await tick(5 * MIN); f.lock();
    const g = windowFixture({ storage, shared, lastSyncAt: now() }); g.server.mockRejectedValue(Error('offline'));
    await tick(12 * MIN); expect(shared.files).toBe(1);
    await tick(60 * MIN); expect(shared.files).toBe(1);
  });

  it('po ponownym otwarciu udane wysłanie wyprzedza kopię', async () => {
    const f = windowFixture({ copy: recent(), lastSyncAt: now() });
    f.server.mockRejectedValue(Error('offline'));
    await tick(1000); f.save(); await tick(5 * MIN); f.lock(); f.unlock('konto-A');
    f.win.VildaSyncIntegration.beginCloudPublication()(); // start synchronizacji potwierdza całość
    await tick(60 * MIN); expect(f.shared.files).toBe(0);
  });

  it('kilka otwartych okien daje jedną wspólną kopię po odstępie, a nie po jednej z każdego', async () => {
    const storage = new Map(), shared = { prefs: {}, files: 0 };
    const windows = [0, 1, 2].map(() => windowFixture({ storage, shared }));
    for (const w of windows) w.server.mockImplementation(async () => { throw Object.assign(Error('402'), { code: 'PRO_REQUIRED', httpStatus: 402 }); });
    await tick(1000); windows[0].save(); await tick(3000); expect(shared.files).toBe(1);
    for (const w of windows) { w.save(); await tick(3000); }
    await tick(60 * MIN); expect(shared.files).toBe(2);
  });

  it('wyłączenie synchronizacji unieważnia potwierdzenia wszystkich kont w tej przeglądarce', async () => {
    const f = windowFixture({ copy: recent() });
    f.storage.set('vilda-cloud-copy-v1:konto-B', JSON.stringify(recent())); f.storage.set('inny-klucz', '1');
    f.win.VildaSyncIntegration.setSyncEnabled(false); f.win.VildaSyncIntegration.setSyncEnabled(true);
    f.unlock('konto-B'); expect(f.status()).toMatchObject({ state: 'missing' }); expect(f.storage.has('inny-klucz')).toBe(true);
  });

  it('sesja jednorazowa: bez próby kopii i bez opisu o plikach', async () => {
    const f = windowFixture({ mode: 'ephemeral', lastSyncAt: now() }); await tick(1000);
    f.save(); await tick(3000); expect(f.vault.exportVaultBackup).not.toHaveBeenCalled();
    expect((await f.win.VildaFileExport.getAutoBackupStatus()).cloud).toBe(null);
  });
});

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const layers = JSON.parse(read('tests/fixtures/cloud-copy-source-delta.json'));
it.each(Object.keys(layers))('odtwarza %s z poprzedniego wydania i z powrotem', file => {
  const layer = layers[file], source = read(file);
  const old = priorSyncImportSource(file, source, layer.baseSHA256), current = priorSyncImportSource(file, source, layer.integratedSHA256);
  expect(transformSource(old, false, layer)).toBe(current); expect(transformSource(current, true, layer)).toBe(old);
});
