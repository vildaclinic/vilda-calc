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

function fixture({ prefs = {}, cloud = null, mode = 'local', route = 'legacy', userId = 'konto-A', patients = [{ lastSavedAtISO: ago(60000) }], putFails = false, cancel = false } = {}) {
  const state = { user: userId, generation: 1, salt: 'sol-1', files: 0, writes: 0, prefs, gate: null };
  const on = {}, doc = new EventTarget();
  doc.readyState = 'loading'; doc.body = { appendChild() {} };
  doc.createElement = () => ({ click() { state.files++; } });
  const envelope = kind => ({ kind, ...(state.salt ? { recoverySalt: state.salt } : {}) });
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
    listPatients: async () => patients, onUnlock: cb => { on.unlock = cb; }, onLock: cb => { on.lock = cb; },
  };
  const win = { VildaVault: vault, document: doc, Blob, setTimeout, clearTimeout, navigator: {},
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, console: { warn() {}, error() {} },
    VildaSyncIntegration: { isSyncEnabled: () => !!cloud, getCloudCopyStatus: () => cloud } };
  win.window = win.top = win.self = win.parent = win;
  loadBrowserScript('vilda_file_export.js', win);
  win.VildaFileExport.setStorageAdapter({ getPrefs: async () => state.prefs, getFolderHandle: async () => null,
    putPrefs: async (_, value) => { if (putFails) throw Error('dysk'); state.writes++; state.prefs = value; } });
  return { state, api: win.VildaFileExport };
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(T0); });
afterEach(() => vi.useRealTimers());

describe('zapis informacji o pliku kopii konta', () => {
  it('kopia ręczna zapisuje datę i znacznik klucza, ale nie odsuwa kopii automatycznej', async () => {
    const { state, api } = fixture();
    await api.exportVaultBackupToFile();
    expect(state.prefs).toMatchObject({ accountFileAtISO: new Date(T0).toISOString(), accountFileKeyId: 'sol-1' });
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
  it('ostrzega do czasu nowej kopii, a kolejna zmiana ostrzega ponownie', async () => {
    const { state, api } = fixture();
    await api.exportVaultBackupToFile();
    expect(await api.getAccountFileAdvice()).toBeNull();
    for (const salt of ['sol-2', 'sol-3']) {
      state.salt = salt; await api.noteRecoveryKeyChanged();
      expect(await api.getAccountFileAdvice()).toBe('key-changed');
      await api.exportVaultBackupToFile();
      expect(await api.getAccountFileAdvice()).toBeNull();
    }
  });
  it('bez wcześniejszej informacji o pliku ostrzega ostrożnie, a nowa kopia to kończy', async () => {
    const { state, api } = fixture({ prefs: { lastVaultBackupAtISO: ago(1000) } });
    state.salt = 'sol-2'; await api.noteRecoveryKeyChanged();
    expect(await api.getAccountFileAdvice()).toBe('key-changed');
    await api.tryAutoVaultBackup({ force: true });
    expect(await api.getAccountFileAdvice()).toBeNull();
  });
  it('zmiana klucza w trakcie eksportu: plik ze starym kluczem nie uspokaja', async () => {
    const { state, api } = fixture();
    let open; state.gate = new Promise(resolve => { open = resolve; });
    const saving = api.exportVaultBackupToFile();
    await vi.waitFor(() => expect(state.gate).toBeTruthy());
    for (let i = 0; i < 20; i++) await Promise.resolve();
    state.salt = 'sol-2'; const noted = api.noteRecoveryKeyChanged();
    open(); await saving; await noted;
    expect(state.prefs).toMatchObject({ accountFileKeyId: 'sol-1', supersededKeyId: 'sol-1' });
    expect(await api.getAccountFileAdvice()).toBe('key-changed');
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
    const source = read(file), before = transformSource(source, true, layer[file]);
    expect(createHash('sha256').update(before).digest('hex')).toBe(layer[file].baseSHA256);
    expect(transformSource(before, false, layer[file])).toBe(source);
    expect(priorSyncImportSource(file, source, layer[file].baseSHA256)).toBe(before);
  });
});
