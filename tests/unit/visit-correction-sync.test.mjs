import {randomUUID, webcrypto} from 'node:crypto';
import {afterEach, expect, it, vi} from 'vitest';
import {utworzAtrapeWorkera} from '../support/atrapa-workera-sync.mjs';
import {utworzUrzadzenie, sprzatnijUrzadzenia} from '../support/urzadzenie-sync.mjs';
import {utworzIndexedDB, AtrapaIDBKeyRange} from '../support/atrapa-indexeddb.mjs';
import {deliverDirectDelta, sealTestEvent} from '../support/bound-legacy-event.mjs';
import {fictionalRecordContext, signFictionalTransfer} from '../support/fictional-patient-transfer.mjs';
import {naglowek} from './sesja-zapisu-uprzaz.mjs';

afterEach(async () => {
  try { await sprzatnijUrzadzenia(); } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});
const clock = minute => vi.setSystemTime(new Date(Date.UTC(2026, 6, 3, 10, minute)));

async function devices() {
  vi.useFakeTimers({toFake:['Date']});
  clock(0);
  vi.stubGlobal('IDBKeyRange', AtrapaIDBKeyRange);
  const options = {atrapa:utworzAtrapeWorkera({tryb:'v37a'}), magazynSejfu:'natywny', dodatki:{crypto:webcrypto}};
  const first = await utworzUrzadzenie({...options, nazwa:'A', indexedDB:utworzIndexedDB()});
  const a = first.vault;
  const {patientId, snapshotId} = await a.savePatient({
    ...naglowek(1, {masa:30.2, wzrost:139}),
    visit:{version:1, visitId:randomUUID(), clinicalDateISO:'2026-07-01',
      createdAtISO:new Date().toISOString(), origin:'explicit'}
  }, {dedup:false});
  const other = await first.zapiszKarte(2);
  const clone = async name => (await utworzUrzadzenie({...options, nazwa:name, zBlizniaka:first})).vault;
  const b = await clone('B'), c = await clone('C');
  const read = async vault => {
    const rows = await vault.getPatientVisits(patientId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({snapshotId, patientId, revisionCount:1});
    return rows[0];
  };
  const submit = async (vault, row, patch, resolve = false) => {
    const expectedVisit = {patientId, snapshotId, visitId:row.visitId, revision:row.rev,
      contentDigest:await vault.visitContentDigest(row.payload), isCurrent:() => true, resolveVisitConflict:resolve};
    const payload = structuredClone(row.payload);
    delete payload._visitCorrection; // Formularz nie zarządza historią.
    Object.assign(payload.user, patch);
    return vault.updateSnapshotPayload(patientId, snapshotId, payload, {expectedVisit});
  };
  const edit = async (vault, patch, resolve) => submit(vault, await read(vault), patch, resolve);
  return {a, b, c, patientId, snapshotId, other, read, submit, edit, first};
}

const full = async (from, to) => to.mergeSyncPayload(await from.exportSyncPayload());
const measure = ({user}) => [user.weight, user.height];
const pending = row => [row.payload, ...row.payload._visitCorrection.alternatives.map(b => b.payload)].map(measure);
const reviewed = row => row.payload._visitCorrection.history.map(b => measure(b.payload));

it.each(['pełna kopia', 'delta', 'dziennik'])('%s zachowuje obie korekty wspólnej wersji w obu kierunkach', async path => {
  const {a, b, c, patientId, snapshotId, other, read, edit} = await devices();
  const untouched = await a.getPatientVisits(other.patientId);
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  async function packet(from) {
    if (path === 'pełna kopia') {
      const data = await from.exportSyncPayload();
      return to => to.mergeSyncPayload(data);
    }
    if (path === 'delta') {
      const delta = await from.buildPatientDelta(patientId);
      return to => deliverDirectDelta(to, delta);
    }
    const event = await from._eventLog.buildSnapshotEvent(patientId, snapshotId, 'abcdefgh');
    const {env, expected} = await sealTestEvent(from, event);
    return async to => expect(await to._eventLog.applyEncryptedEvent(env, expected)).toMatchObject({status:'applied'});
  }
  const first = await packet(a), second = await packet(b);
  await second(a);
  await first(b);
  // Na trzecim urządzeniu odtwórz oba wpisy i zdubluj starszy.
  await first(c);
  await second(c);
  await first(c);
  for (const vault of [a, b, c]) {
    const row = await read(vault);
    expect(row.payload._visitCorrection?.alternatives).toHaveLength(1);
    expect(pending(row)).toEqual([[30.2,147],[41,139]]);
    expect(row.payload).toEqual((await read(a)).payload);
    expect(await vault.getPatientVisits(other.patientId)).toEqual(untouched);
    expect((await full(a, vault)).updatedSnapshotCount).toBe(0);
  }
  const replay = await packet(c);
  const conflict = await read(a);
  // Brak jawnego potwierdzenia albo inna treść archiwum nie zamykają konfliktu.
  await expect(edit(a, {height:149})).rejects.toMatchObject({code:'VISIT_CORRECTION_CONFLICT'});
  await expect(a.updateSnapshotPayload(patientId, snapshotId, conflict.payload)).rejects.toMatchObject({code:'VISIT_CORRECTION_CONFLICT'});
  expect(await read(a)).toEqual(conflict);
  clock(3);
  await edit(a, {weight:41, height:147}, true);
  await (await packet(a))(b);
  await full(b, c);
  for (const vault of [a, b, c]) {
    await replay(vault);
    await first(vault);
    const row = await read(vault);
    expect(pending(row)).toEqual([[41,147]]);
    expect(reviewed(row)).toEqual(expect.arrayContaining([[41,139],[30.2,147]]));
    expect(reviewed(row)).toHaveLength(2);
    expect(row.payload).toEqual((await read(a)).payload);
  }
});

it('trzy urządzenia, remis zegarów oraz ponowienie pakietów nie mnożą ani nie zagnieżdżają kopii', async () => {
  const {a, b, c, read, edit, submit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  await edit(b, {height:147});
  await edit(c, {waist:60});
  const snapshot = await a.exportSyncPayload();
  await full(b, a);
  const stale = await read(a);
  await full(c, b);
  await c.mergeSyncPayload(snapshot);
  await full(c, a);
  await expect(submit(a, stale, {height:149}, true)).rejects.toMatchObject({code:'VISIT_REVISION_CHANGED'});
  await full(a, b);
  await full(b, c);
  for (const vault of [a, b, c]) {
    const row = await read(vault);
    expect(pending(row)).toHaveLength(3);
    const variants = [row.payload, ...row.payload._visitCorrection.alternatives.map(b => b.payload)];
    expect(variants.map(b => b.user.waist)).toContain(60);
    expect(variants.map(measure)).toEqual(expect.arrayContaining([[41,139],[30.2,147]]));
    expect(variants.slice(1).every(p => !Object.hasOwn(p, '_visitCorrection'))).toBe(true);
    expect(row.payload).toEqual((await read(a)).payload);
    expect((await full(a, vault)).updatedSnapshotCount).toBe(0);
  }
});

it('kolejna poprawka i gwiazdka nie tworzą konfliktu, równoległa zmiana z tej samej bazy go tworzy', async () => {
  const {a, b, c, patientId, snapshotId, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  const old = await a.exportSyncPayload();
  await full(a, b);
  clock(2);
  await edit(b, {height:147});
  clock(3);
  await a.setSnapshotPinned(patientId, snapshotId, true);
  await full(a, b);
  await full(b, a);
  await a.mergeSyncPayload(old);
  const head = await read(a);
  expect(pending(head)).toEqual([[41,147]]);
  expect(head.payload._pinned).toBe(true);
  clock(4);
  await edit(c, {height:151});
  await full(c, a);
  await full(a, c);
  expect(pending(await read(a))).toEqual([[30.2,151],[41,147]]);
  expect((await read(c)).payload).toEqual((await read(a)).payload);
  expect((await read(c)).payload._pinned).toBe(true);
});

it('powtórzenie identycznej poprawki nie wymaga rozstrzygnięcia i nie zatrzymuje kolejnej edycji', async () => {
  const {a, b, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {weight:41});
  await full(a, b);
  await full(b, a);
  expect(await read(a)).toEqual(await read(b));
  expect(pending(await read(a))).toEqual([[41,139]]);
  clock(3);
  await edit(a, {height:147});
  await full(a, b);
  expect(pending(await read(b))).toEqual([[41,147]]);
});

it('różne decyzje o rozstrzygnięciu wymagają ponownego porównania, ale historia nie powiela poprzednich kopii', async () => {
  const {a, b, c, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  await full(b, a);
  await full(a, b);
  await full(a, c);
  clock(3);
  await edit(a, {weight:41, height:147}, true);
  clock(4);
  await edit(b, {weight:41, height:148}, true);
  await full(a, b);
  await full(b, a);
  await full(a, c);
  for (const vault of [a, b, c]) {
    const row = await read(vault);
    expect(pending(row)).toEqual([[41,148],[41,147]]);
    expect(reviewed(row)).toHaveLength(2);
    expect(row.payload).toEqual((await read(a)).payload);
  }
  clock(5);
  await edit(c, {weight:41, height:149}, true);
  await full(c, a);
  await full(c, b);
  await full(b, c);
  const resolved = await read(c);
  expect(pending(resolved)).toEqual([[41,149]]);
  expect(reviewed(resolved)).toHaveLength(4);
  expect(resolved.payload._visitCorrection.history.every(b => !Object.hasOwn(b, 'ancestors'))).toBe(true);
  expect(resolved.payload._visitCorrection.history.every(b => !Object.hasOwn(b.payload, '_visitCorrection'))).toBe(true);
  expect((await read(a)).payload).toEqual(resolved.payload);
  expect((await read(b)).payload).toEqual(resolved.payload);
});

it('odrzuca błędne powiązanie alternatywy z kartą lub wizytą i zabrania zagnieżdżonej historii', async () => {
  const {a, b, c, first, snapshotId, other, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  await full(b, a);
  const own = await read(c), untouched = await c.getPatientVisits(other.patientId);
  const source = await a.exportSyncPayload();
  const context = await fictionalRecordContext(first.win);
  for (const change of [
    draft => { draft.visit.patientId = other.patientId; },
    draft => { draft.visit.visitId = randomUUID(); },
    draft => { draft._visitCorrection = {version:1}; },
  ]) {
    const data = structuredClone(source);
    const row = data.patients.flatMap(p => p.snapshots).find(s => s.snapshotId === snapshotId);
    change(row.payload._visitCorrection.alternatives[0].payload);
    await expect(c.mergeSyncPayload(await signFictionalTransfer(context, 'full', data)))
      .rejects.toMatchObject({code:'PATIENT_RECORD_INVALID'});
    expect(await read(c)).toEqual(own);
    expect(await c.getPatientVisits(other.patientId)).toEqual(untouched);
  }
  await full(a, c);
  expect(await read(c)).toEqual(await read(a));
});

it('blokuje użycie nierozstrzygniętego źródła nowej wizyty nawet ze zgodnym skrótem', async () => {
  const {a, b, patientId, snapshotId, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  await edit(b, {height:147});
  await full(b, a);
  const draft = async () => {
    const row = await read(a);
    const visit = {...row.payload.visit, patientId, visitId:randomUUID(), clinicalDateISO:'2026-07-03'};
    const options = {patientId, dedup:false, baselinePayload:row.payload,
      zrodloWizyty:{snapshotId, rev:row.rev, updatedAtISO:row.updatedAtISO,
        profileRevisionId:(await a.getPatient(patientId)).profile?.revisionId,
        contentDigest:await a.visitContentDigest(row.payload)}};
    return a.savePatient({...naglowek(1, {masa:41, wzrost:147}), visit}, options);
  };
  clock(2);
  await expect(draft()).rejects.toMatchObject({code:'VISIT_CORRECTION_CONFLICT'});
  expect(pending(await read(a))).toHaveLength(2);
  await edit(a, {weight:41, height:147}, true);
  clock(3);
  await draft();
  expect(await a.getPatientVisits(patientId)).toHaveLength(2);
});

it('kosz wymaga sprawdzenia treści mimo zgodnej rewizji i czasu, a przywrócenie oraz przypięcie zachowują obie korekty', async () => {
  const {a, b, first, patientId, snapshotId, read, edit} = await devices();
  first.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
  clock(1);
  await edit(a, {weight:41});
  const opened = await read(a);
  const options = {snapshotId, revision:opened.rev, isCurrent:() => true};
  const move = extra => a.moveVisitToTrash(patientId, opened.visitId, {...options, ...extra});
  await edit(b, {height:147});
  await full(b, a);
  const before = await read(a);
  expect(before).toMatchObject({rev:opened.rev, updatedAtISO:opened.updatedAtISO});
  clock(3);
  await expect(move({})).rejects.toMatchObject({code:'VISIT_TRASH_CONFLICT'});
  await expect(move({contentDigest:a.visitContentDigest(opened.payload)})).rejects.toMatchObject({code:'VISIT_TRASH_CONFLICT'});
  expect(await read(a)).toEqual(before);
  expect(await a.listTrashedVisits(patientId)).toEqual([]);
  const {trashId} = await move({contentDigest:a.visitContentDigest(before.payload)});
  clock(4);
  await a.restoreTrashedVisit(patientId, before.visitId, {trashId, isCurrent:() => true});
  clock(5);
  await a.setSnapshotPinned(patientId, snapshotId, true);
  await full(a, b);
  for (const vault of [a, b]) {
    const after = await read(vault);
    expect(pending(after)).toEqual(pending(before));
    expect(after.payload._pinned).toBe(true);
    expect(after.payload._visitCorrection).toEqual(before.payload._visitCorrection);
  }
});

it('scalenie kart nie gubi poprawki z drugiego urządzenia i przenosi obie treści pod docelową kartę', async () => {
  const {a, b, patientId, snapshotId, other, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  clock(3);
  await a.mergePatients(patientId, other.patientId);
  await full(a, b);
  await full(b, a);
  const target = other.patientId;
  for (const vault of [a, b]) {
    const rows = await vault.getPatientVisits(target);
    const moved = rows.find(row => row.snapshotId === snapshotId);
    expect(moved?.payload.visit.patientId).toBe(target);
    expect(pending(moved)).toEqual([[30.2,147],[41,139]]);
    expect(moved.payload._visitCorrection.alternatives[0].payload.visit.patientId).toBe(target);
    expect(await vault.getPatient(patientId)).toBeNull();
  }
});

it('zegary nie cofają następnej zmiany po niezależnym zapisaniu takiej samej poprawki masy', async () => {
  const {a, b, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(a, {height:147});
  clock(3);
  await edit(b, {weight:41});
  const older = await b.exportSyncPayload();
  await full(a, b);
  await a.mergeSyncPayload(older);
  for (const vault of [a, b]) {
    expect(pending(await read(vault))).toEqual([[41,147]]);
    expect(await read(vault)).toEqual(await read(a));
  }
});

it('nowszy zapis tej samej wizyty pozostaje bieżący, a retencja chroni obie wcześniejsze korekty', async () => {
  const {a, b, patientId, snapshotId, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  await full(b, a);
  const conflict = await read(a);
  for (let i = 3; i <= 4; i++) {
    clock(i);
    const payload = structuredClone(conflict.payload);
    payload.user.height = 150+i;
    await a.savePatient(payload, {patientId, dedup:false, forceNewSnapshot:true});
  }
  vi.setSystemTime(new Date('2026-11-14T12:00:00Z'));
  const prune = await a.pruneSnapshotsForPatient(patientId, {cap:1, recentHours:0, minCount:0});
  expect(prune.prunedCount).toBe(1);
  expect(prune.prunedIds).not.toContain(snapshotId);
  await full(a, b);
  for (const vault of [a, b]) {
    const [head] = await vault.getPatientVisits(patientId);
    expect(head.visitId).toBe(conflict.visitId);
    expect(head.snapshotId).not.toBe(snapshotId);
    expect(head.payload.user.height).toBe(154);
    expect(head.payload._visitCorrection).toBeUndefined();
    expect(head.earlierCorrections).toHaveLength(1);
    expect(pending(head.earlierCorrections[0])).toEqual(pending(conflict));
  }
});

async function legacyPacket(vault, win, snapshotId, beforeVisitIds = false) {
  const data = await vault.exportSyncPayload();
  const slot = data.patients.flatMap(p => p.snapshots).find(row => row.snapshotId === snapshotId);
  delete slot.payload._visitCorrection;
  if (beforeVisitIds) {
    delete slot.payload.visit;
    delete slot.payload._pinnedState;
    delete slot.payload._contentAtISO;
  }
  return signFictionalTransfer(await fictionalRecordContext(win), 'full', data);
}

it.each([false, true])('starszy klient bez informacji o podstawie zachowuje korekty w obu kierunkach (wcześniejsza decyzja: %s)', async resolved => {
  const {a, b, c, first, snapshotId, patientId, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  await full(b, a);
  if (resolved) {
    clock(3);
    await edit(a, {weight:41, height:147}, true);
  }
  const known = await read(a);
  const current = await a.exportSyncPayload();
  clock(4);
  await edit(c, {weight:45});
  clock(5);
  await c.setSnapshotPinned(patientId, snapshotId, true);
  const old = await legacyPacket(c, first.win, snapshotId);
  // A receives an unmarked correction. B receives a conflict after an old
  // client has already saved its version without ancestry on this device.
  await a.mergeSyncPayload(old);
  await b.mergeSyncPayload(old);
  expect((await read(b)).payload._visitCorrection).toBeUndefined();
  await b.mergeSyncPayload(current);
  for (const vault of [a,b]) {
    const row = await read(vault);
    expect(row.payload._visitCorrection).toBeDefined();
    expect(pending(row)).toEqual([[45,139], ...pending(known)]);
    expect(reviewed(row)).toEqual(reviewed(known));
    expect(row.payload._pinned).toBe(true);
    expect(row.payload).toEqual((await read(a)).payload);
    await vault.mergeSyncPayload(old);
    expect(await read(vault)).toEqual(row);
  }
  clock(6);
  await edit(a, {height:147, weight:45}, true);
  await full(a, b);
  for (const vault of [a,b]) {
    const final = await read(vault);
    await vault.mergeSyncPayload(old);
    expect(await read(vault)).toEqual(final);
    expect(pending(final)).toEqual([[45,147]]);
    expect(reviewed(final)).toEqual(expect.arrayContaining([[41,139],[30.2,147],[45,139]]));
    expect(final.payload).toEqual((await read(a)).payload);
  }
});

it('stary klient przekazujący znaną wersję z późniejszą gwiazdką nie tworzy nowego konfliktu', async () => {
  const {a, b, c, first, snapshotId, patientId, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  await full(b, a);
  clock(3);
  await edit(a, {height:147, weight:41}, true);
  const saved = await read(a);
  clock(4);
  await edit(c, {height:147});
  clock(5);
  await c.setSnapshotPinned(patientId, snapshotId, true);
  await a.mergeSyncPayload(await legacyPacket(c, first.win, snapshotId));
  const result = await read(a);
  expect(result.payload._visitCorrection).toEqual(saved.payload._visitCorrection);
  expect(result.payload._pinned).toBe(true);
  expect(pending(result)).toEqual([[41,147]]);
});

it('karta docelowa po scaleniu zachowuje równoległą poprawkę starszego klienta i wcześniejszy konflikt', async () => {
  const {a, b, c, first, other, patientId, snapshotId, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  await full(b, a);
  clock(3);
  await edit(c, {weight:45});
  const old = await legacyPacket(c, first.win, snapshotId);
  clock(4);
  await a.mergePatients(patientId, other.patientId);
  await a.mergeSyncPayload(old);
  const moved = (await a.getPatientVisits(other.patientId)).find(row => row.snapshotId === snapshotId);
  expect(moved.payload.visit.patientId).toBe(other.patientId);
  expect(pending(moved)).toEqual([[45,139],[30.2,147],[41,139]]);
  for (const copy of moved.payload._visitCorrection.alternatives) {
    expect(copy.payload.visit.patientId).toBe(other.patientId);
  }
  expect(await a.getPatient(patientId)).toBeNull();
});

it('dwa stare zapisy bez informacji o wersjach wyjściowych zachowują dotychczasową kolejność W3', async () => {
  const {a, b, c, first, snapshotId, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  const firstPacket = await legacyPacket(a, first.win, snapshotId);
  const secondPacket = await legacyPacket(b, first.win, snapshotId);
  await c.mergeSyncPayload(firstPacket);
  await c.mergeSyncPayload(secondPacket);
  await c.mergeSyncPayload(firstPacket);
  const current = await read(c);
  expect(current.payload._visitCorrection).toBeUndefined();
  expect(measure(current.payload)).toEqual([30.2,147]);
});

it('nieoznaczona poprawka sprzed identyfikatorów wizyt trafia do porównania, ale oryginał go nie powiela', async () => {
  const {a, b, c, first, snapshotId, read, edit} = await devices();
  const original = await legacyPacket(c, first.win, snapshotId, true);
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  await full(b, a);
  const known = await read(a);
  await a.mergeSyncPayload(original);
  expect(await read(a)).toEqual(known);
  clock(3);
  await edit(c, {weight:45});
  await a.mergeSyncPayload(await legacyPacket(c, first.win, snapshotId, true));
  const result = await read(a);
  expect(result.visitId).toBe(known.visitId);
  expect(pending(result)).toEqual([[45,139],[30.2,147],[41,139]]);
  expect(result.payload._visitCorrection.ancestors).toEqual([]);
});

it('przy identycznej rewizji i godzinie do istniejącego konfliktu dołącza też nieoznaczona zmiana ze starszego klienta', async () => {
  const {a, b, c, first, snapshotId, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  await edit(b, {height:147});
  await edit(c, {weight:45});
  await full(b, a);
  const two = await read(a);
  expect(await read(c)).toMatchObject({rev:two.rev, updatedAtISO:two.updatedAtISO});
  const old = await legacyPacket(c, first.win, snapshotId);
  await a.mergeSyncPayload(old);
  const three = await read(a);
  expect(pending(three)).toHaveLength(3);
  expect(pending(three)).toEqual(expect.arrayContaining([[45,139],[30.2,147],[41,139]]));
  await a.mergeSyncPayload(old);
  expect(await read(a)).toEqual(three);
});

it('dwa rekordy z późniejszą wspólną gwiazdką zachowują oba pomiary i zwiększają rewizję W3 tylko raz', async () => {
  const {a, b, c, patientId, snapshotId, read, edit} = await devices();
  clock(1);
  await edit(a, {weight:41});
  clock(2);
  await edit(b, {height:147});
  clock(3);
  await c.setSnapshotPinned(patientId, snapshotId, true);
  await full(c, a);
  await full(c, b);
  const former = await read(a);
  expect(await read(b)).toMatchObject({rev:former.rev, updatedAtISO:former.updatedAtISO});
  const first = await a.exportSyncPayload(), second = await b.exportSyncPayload();
  await a.mergeSyncPayload(second);
  await b.mergeSyncPayload(first);
  await full(a, b);
  await full(b, a);
  for (const vault of [a,b]) {
    const row = await read(vault);
    expect(row.rev).toBe(former.rev + 1);
    expect(pending(row)).toEqual([[30.2,147],[41,139]]);
    expect(row.payload._pinned).toBe(true);
    expect(await read(a)).toEqual(row);
    expect((await full(c, vault)).updatedSnapshotCount).toBe(0);
    expect(await read(vault)).toEqual(row);
  }
});

it('opóźniona kopia konfliktu nie zmienia samej gwiazdki ani rewizji, a odbiorca przyjmuje dokładnie zapis nadawcy', async () => {
  const {a, b, patientId, snapshotId, read, edit} = await devices();
  clock(1);
  await edit(b, {weight:32});
  clock(2);
  await edit(a, {weight:28.5});
  await full(b, a);
  await full(a, b);
  const prior = await read(b);
  expect(pending(prior)).toEqual([[28.5,139],[32,139]]);
  clock(3);
  await b.setSnapshotPinned(patientId, snapshotId, true);
  const pinned = await read(b);
  expect(pinned.rev).toBe(prior.rev + 1);
  expect(pinned.payload._pinnedState.zl).toBeUndefined();
  const packet = await b.exportSyncPayload();
  const result = await full(a, b);
  expect(await read(b)).toEqual(pinned);
  expect(result.updatedSnapshotCount).toBe(0);
  await a.mergeSyncPayload(packet);
  expect(await read(a)).toEqual(pinned);
  expect((await full(a, b)).updatedSnapshotCount).toBe(0);
  clock(4);
  await a.setSnapshotPinned(patientId, snapshotId, false);
  await full(a, b);
  expect(await read(a)).toEqual(await read(b));
  expect((await read(b)).rev).toBe(pinned.rev + 1);
  expect((await read(b)).payload._pinnedState.zl).toBeUndefined();
});
