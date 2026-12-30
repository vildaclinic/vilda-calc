// P-KLUCZ-OPISY: co przeglądarka wie o ostatnim pliku kopii konta i kiedy Ustawienia ostrzegają.
// Prawdziwy vilda_file_export.js; dane fikcyjne.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { transformSource } from '../../tools/source-byte-delta.mjs';
import { priorSyncImportSource } from '../../tools/sync-import-source-delta.mjs';

const DAY = 86400000, T0 = Date.parse('2026-12-28T10:00:00Z');
const ago = ms => new Date(Date.now() - ms).toISOString();

function fixture({ prefs = {}, cloud = null, mode = 'local', route = 'legacy', userId = 'konto-A', patients = [{ lastSavedAtISO: ago(60000) }], external = [], putFails = false, cancel = false } = {}) {
  const state = { user: userId, generation: 1, files: 0, writes: 0, prefs, gate: null };
  const on = {}, doc = new EventTarget();
  doc.readyState = 'loading'; doc.body = { appendChild() {} };
  doc.createElement = () => ({ click() { state.files++; } });
  const envelope = kind => ({ kind });
  const vault = {
    getCurrentUser: () => state.user ? { userId: state.user, label: 'Fikcyjne konto' } : null, isUnlocked: () => !!state.user,
    isCloudOnlyMode: () => mode === 'cloud-only', preparePatientClinicalRoute: async () => ({ mode: route }),
    captureSyncOperationSession: () => state.generation,
    assertSyncOperationSession(value) { if (value !== state.generation) throw Error('session'); return true; },
    exportVaultBackup: async () => {
      const file = envelope('vault-backup');
      if (state.gate) await state.gate;
      if (cancel) state.generation++;
      return file;
    },
    exportPatientEnvelope: async () => envelope('patient'),
    listPatients: async () => patients, listExternalPatients: async () => external, onUnlock: cb => { on.unlock = cb; }, onLock: cb => { on.lock = cb; },
  };
  const win = { VildaVault: vault, document: doc, Blob, setTimeout, clearTimeout, navigator: {},
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, console: { warn() {}, error() {} },
    VildaSyncIntegration: { isSyncEnabled: () => !!cloud, getCloudCopyStatus: () => cloud } };
  win.window = win.top = win.self = win.parent = win;
  loadBrowserScript('vilda_file_export.js', win);
  win.VildaFileExport.setStorageAdapter({ getPrefs: async () => state.prefs, getFolderHandle: async () => null,
    putPrefs: async (_, value) => { if (putFails) throw Error('dysk'); state.writes++; state.prefs = value; } });
  return { state, on, api: win.VildaFileExport };
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(T0); });
afterEach(() => vi.useRealTimers());

describe('zapis informacji o pliku kopii konta', () => {
  it('kopia ręczna zapisuje datę i nazwę, ale nie odsuwa kopii automatycznej', async () => {
    const { state, api } = fixture();
    await api.exportVaultBackupToFile();
    expect(state.prefs).toMatchObject({ accountFileAtISO: new Date(T0).toISOString() });
    expect(state.prefs.accountFileName).toMatch(/\.wiw$/);
    expect(state.prefs.lastVaultBackupAtISO).toBeUndefined();
    expect(await api.tryAutoVaultBackup()).toMatchObject({ skipped: false });
    expect(state.files).toBe(2);
    expect(state.writes, 'kopia automatyczna zapisuje wszystko razem').toBe(2);
    expect(state.prefs).toMatchObject({ lastVaultBackupAtISO: new Date(T0).toISOString(), accountFileName: state.prefs.lastVaultBackupFilename });
    expect(await api.getAutoBackupStatus()).toMatchObject({ accountFileAtISO: new Date(T0).toISOString(), keyChanged: false });
  });
  it('przerwany eksport i kopia jednego pacjenta niczego nie zapisują', async () => {
    const stopped = fixture({ cancel: true });
    await expect(stopped.api.exportVaultBackupToFile()).rejects.toMatchObject({ code: 'FILE_EXPORT_SESSION_CHANGED' });
    expect(stopped.state.prefs).toEqual({});
    const patient = fixture();
    await patient.api.exportPatient('fikcyjna-karta');
    expect(patient.state.files).toBe(1); expect(patient.state.prefs).toEqual({});
  });
  it('nieudany zapis informacji nie psuje gotowej kopii', async () => {
    const { state, api } = fixture({ putFails: true });
    expect(await api.exportVaultBackupToFile()).toMatchObject({ method: 'download' });
    expect(state.files).toBe(1);
  });
});

describe('zmiana klucza', () => {
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  it('ostrzega do czasu nowej kopii, a kolejna zmiana ostrzega ponownie', async () => {
    const { api } = fixture();
    await api.exportVaultBackupToFile();
    expect(await api.getAccountFileAdvice()).toBeNull();
    for (const key of ['klucz-2', 'klucz-3']) {
      expect(await api.changeRecoveryKey(async () => key)).toBe(key);
      expect(await api.getAccountFileAdvice()).toBe('key-changed');
      await api.exportVaultBackupToFile();
      expect(await api.getAccountFileAdvice()).toBeNull();
    }
  });
  it('kopia automatyczna też kończy ostrzeżenie', async () => {
    const { api } = fixture({ prefs: { lastVaultBackupAtISO: ago(1000) } });
    await api.changeRecoveryKey(async () => 'klucz-2');
    expect(await api.getAccountFileAdvice()).toBe('key-changed');
    await api.tryAutoVaultBackup({ force: true });
    expect(await api.getAccountFileAdvice()).toBeNull();
  });
  it('zmiana czeka na trwający eksport, a plik ze starym kluczem nie uspokaja', async () => {
    const { state, api } = fixture(), order = [];
    let open; state.gate = new Promise(resolve => { open = resolve; });
    const saving = api.exportVaultBackupToFile().then(() => order.push('plik'));
    const changing = api.changeRecoveryKey(async () => { order.push('klucz'); });
    await flush(); expect(order).toEqual([]);
    open(); await saving; await changing;
    expect(order).toEqual(['plik', 'klucz']);
    expect(await api.getAccountFileAdvice()).toBe('key-changed');
  });
  it('informacja istnieje już w chwili zmiany i zostaje, gdy sesja kończy się tuż po niej', async () => {
    const { state, api } = fixture();
    await api.exportVaultBackupToFile();
    await expect(api.changeRecoveryKey(async () => {
      expect(state.prefs.recoveryKeyChangedAtISO).toBeTruthy();
      throw Object.assign(Error('sesja'), { code: 'SESSION_CHANGED' });
    })).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    expect(await api.getAccountFileAdvice()).toBe('key-changed');
  });
  it('blokada konta w trakcie zmiany nie zamienia niepewnego wyniku w „nie zmieniono”', async () => {
    const { state, on, api } = fixture();
    await api.exportVaultBackupToFile();
    await expect(api.changeRecoveryKey(async () => {
      state.user = null; state.generation++; on.lock();
      throw Object.assign(Error('sesja'), { code: 'SESSION_CHANGED' });
    })).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    expect(state.prefs.recoveryKeyChangedAtISO).toBeTruthy();
  });
  it('nieudana zmiana przywraca poprzedni stan', async () => {
    const { api } = fixture(), fail = () => api.changeRecoveryKey(async () => { throw Error('złe hasło'); });
    await api.exportVaultBackupToFile();
    await expect(fail()).rejects.toThrow('złe hasło');
    expect(await api.getAccountFileAdvice()).toBeNull();
    await api.changeRecoveryKey(async () => 'klucz-2');
    await expect(fail()).rejects.toThrow('złe hasło');
    expect(await api.getAccountFileAdvice()).toBe('key-changed');
  });
  it('awaria zapisu informacji nie zatrzymuje zmiany, a koniec sesji w kolejce tak', async () => {
    expect(await fixture({ putFails: true }).api.changeRecoveryKey(async () => 'klucz-2')).toBe('klucz-2');
    const { state, api } = fixture(), change = vi.fn();
    let open; state.gate = new Promise(resolve => { open = resolve; });
    const saving = api.exportVaultBackupToFile().catch(() => {}), changing = api.changeRecoveryKey(change);
    state.generation++; open(); await saving;
    await expect(changing).rejects.toMatchObject({ code: 'FILE_EXPORT_SESSION_CHANGED' });
    expect(change).not.toHaveBeenCalled();
  });
});

describe('ostrzeżenie o braku świeżej kopii', () => {
  const old = { accountFileAtISO: new Date(T0 - 8 * DAY).toISOString() }, fresh = { accountFileAtISO: new Date(T0 - DAY).toISOString() };
  const saved = days => [{ lastSavedAtISO: new Date(T0 - 20 * DAY).toISOString() }, { lastSavedAtISO: new Date(T0 - days * DAY).toISOString() }];
  it.each([
    ['bez synchronizacji, brak pliku', {}, 'no-file'],
    ['chmura bez potwierdzenia, brak pliku', { cloud: { state: 'missing' } }, 'no-file'],
    ['chmura potwierdzona, brak pliku', { cloud: { state: 'confirmed' } }, 'cloud-only-copy'],
    ['chmura czeka, brak pliku', { cloud: { state: 'waiting' } }, 'cloud-only-copy'],
    ['chmura potwierdzona, stary plik', { cloud: { state: 'confirmed' }, prefs: old, patients: saved(1) }, null],
    ['stary plik i nowsze zmiany', { prefs: old, patients: saved(1) }, 'old-file'],
    ['stary plik bez nowszych zmian', { prefs: old, patients: saved(9) }, null],
    ['świeży plik i nowsze zmiany', { prefs: fresh, patients: saved(0) }, null],
    ['stary plik ręczny, świeży automatyczny', { prefs: { ...old, lastVaultBackupAtISO: new Date(T0 - DAY).toISOString() }, patients: saved(0) }, null],
    ['brak pacjentów', { patients: [] }, null],
    ['tylko osoba spoza bazy, brak pliku', { patients: [], external: saved(1) }, 'no-file'],
    ['zmiana klucza bez żadnego pliku', { prefs: { recoveryKeyChangedAtISO: ago(1000) } }, 'no-file'],
    ['zmiana klucza bez pliku, chmura potwierdzona', { cloud: { state: 'confirmed' }, prefs: { recoveryKeyChangedAtISO: ago(1000) } }, 'cloud-only-copy'],
    ['konto tylko w chmurze', { mode: 'cloud-only' }, null],
    ['kartoteka chroniona', { route: 'protected-workspace' }, null],
    ['sesja jednorazowa', { userId: 'eph-1' }, null],
    ['zablokowane konto', { userId: null }, null],
  ])('%s', async (_, options, expected) => {
    expect(await fixture(options).api.getAccountFileAdvice()).toBe(expected);
  });
});

describe('warstwa źródeł recovery-key-source-delta.json', () => {
  const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
  const layer = JSON.parse(read('tests/fixtures/recovery-key-source-delta.json'));
  it.each(Object.keys(layer))('%s odtwarza się w obie strony', file => {
    const source = priorSyncImportSource(file, read(file), layer[file].integratedSHA256), before = transformSource(source, true, layer[file]);
    expect(createHash('sha256').update(before).digest('hex')).toBe(layer[file].baseSHA256);
    expect(transformSource(before, false, layer[file])).toBe(source);
    expect(priorSyncImportSource(file, source, layer[file].baseSHA256)).toBe(before);
  });
});
