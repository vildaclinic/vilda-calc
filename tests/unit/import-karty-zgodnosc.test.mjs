import { afterEach, expect, it, vi } from 'vitest';
import { okno } from './sesja-zapisu-uprzaz.mjs';

const password = 'Fikcyjny#Import2026!';
async function device(label, zrodlo) {
  const { win } = okno({ krypto: false });
  const vault = win.VildaVault;
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  if (zrodlo) await vault.importSyncCode(await zrodlo.exportSyncCode(password), password, {label});
  else await vault.createUser(password, { label, iterations: 1000 });
  return { vault, crypto: win.VildaCrypto };
}
const visit = firstName => ({ name: 'Fikcyjny ' + firstName, user: { firstName, lastName: 'Fikcyjny', sex: 'M', age: 7 } });
const note = (vault, patientId, title) => vault.savePatientNote({ patientId, title, body: 'Fikcyjna treść ' + title, category: 'inne' });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('z dwóch wersji bez daty zapisu w starszym pliku wybiera nagłówek drugiej wizyty', async () => {
  const source = await device('Fikcyjne źródło'), target = await device('Fikcyjny cel');
  const { patientId } = await source.vault.savePatient(visit('Pierwszy'));
  const c = source.crypto, parsed = c.parseEnvelope(await source.vault.exportPatientEnvelope(patientId));
  const key = await c.unwrapMasterFromEnvelope(parsed, password);
  const { header, payload: body } = await c.readEnvelopeContents(parsed, key);
  delete body.patientHeader;
  body.snapshots = [
    { snapshotId: 'z-pierwsza', payload: visit('Pierwszy') },
    { snapshotId: 'a-druga', payload: visit('Drugi') },
  ];
  const file = c.buildEnvelope({ ...parsed, iterations: parsed.kdf.iterations, salt: parsed.kdf.salt, header: await c.encryptJson(key, header), payload: await c.encryptJson(key, body) });

  // Każde nadanie daty importowanej wersji trafia w inną milisekundę, niezależnie od szybkości maszyny CI.
  const RealDate = Date;
  let time = RealDate.now();
  vi.stubGlobal('Date', class extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(++time); }
    static now() { return ++time; }
  });
  expect(await target.vault.importPatientFromEnvelope(file, password, { confirmBackupReview: () => true })).toMatchObject({ addedSnapshots: 2 });
  const restored = await target.vault.getPatient(patientId);
  expect(restored.header.name).toBe('Fikcyjny Drugi');
  expect(restored.snapshots.map(row => row.snapshotId)).toEqual(['a-druga', 'z-pierwsza']);
  expect(restored.snapshots[0].savedAtISO > restored.snapshots[1].savedAtISO).toBe(true);
});

it('przywraca oczekującą notatkę lokalną tej samej karty po imporcie nowszej wizyty i innej notatki z pliku', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const at = minute => vi.setSystemTime(new Date(Date.UTC(2026, 10, 20, 10, minute)));
  at(0);
  const { vault: local } = await device('Fikcyjne urządzenie lokalne');
  const { vault: source } = await device('Fikcyjne źródło pliku', local);
  const { vault: remote } = await device('Fikcyjne urządzenie z usunięciem', local);
  const { patientId: id } = await local.savePatient(visit('Pierwszy'));
  const { patientId: other } = await local.savePatient(visit('Drugi'));
  await source.mergeSyncPayload(await local.exportSyncPayload());
  at(1);
  const waiting = await note(local, id, 'Zachowana lokalnie');
  const unrelated = await note(local, other, 'Notatka drugiego pacjenta');
  await remote.mergeSyncPayload(await local.exportSyncPayload());
  at(2);
  await remote.removePatient(id);
  await remote.removePatient(other);
  const { schemaVersion, patientNoteTombstones } = await remote.exportSyncPayload();
  // Delty usunięcia notatek dotarły do urządzenia przed deltami usunięcia kart.
  await local.mergeSyncPayload({ schemaVersion, patients: [], tombstones: [], patientNotes: [], patientNoteTombstones });
  const before = await local.exportSyncPayload();
  for (const [n, pid] of [[waiting, id], [unrelated, other]]) {
    const tomb = before.patientNoteTombstones.find(row => row.id === n.id);
    const live = before.patientNotes.find(row => row.id === n.id);
    expect(tomb).toMatchObject({ deletedWithPatient: { patientId: pid } });
    expect(live.updatedAtISO <= tomb.deletedAtISO).toBe(true);
  }
  at(3);
  const added = await source.savePatient(visit('Pierwszy'), { patientId: id, dedup: false });
  const included = await note(source, id, 'Z pliku');
  const file = await source.exportPatientEnvelope(id);
  expect((await source.listPatientNotesForPatient(id)).map(row => row.id)).toEqual([included.id]);
  at(4);
  expect(await local.importPatientFromEnvelope(file, password)).toMatchObject({ patientId: id, addedSnapshots: 1 });
  const after = await local.exportSyncPayload();
  expect((await local.getPatient(id)).snapshots[0].snapshotId).toBe(added.snapshotId);
  expect((await local.listPatientNotesForPatient(id)).map(row => row.id).sort()).toEqual([waiting.id, included.id].sort());
  expect(after.patientNoteTombstones.some(row => row.id === waiting.id)).toBe(false);
  const rescued = after.patientNotes.find(row => row.id === waiting.id);
  expect(rescued.body).toBe('Fikcyjna treść Zachowana lokalnie');
  expect(rescued.updatedAtISO > patientNoteTombstones.find(row => row.id === waiting.id).deletedAtISO).toBe(true);
  for (const collection of ['patientNotes', 'patientNoteTombstones']) {
    expect(after[collection].find(row => row.id === unrelated.id)).toEqual(before[collection].find(row => row.id === unrelated.id));
  }
});
