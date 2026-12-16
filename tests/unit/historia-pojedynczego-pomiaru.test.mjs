import {afterEach, describe, expect, it} from 'vitest';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

// Real vault, encryption and memory transaction using fictional patient records.
afterEach(sprzatnij);
const key = '120|142.00|34.00';
const first = '2026-02-18', second = '2026-02-24';
const point = (day, uid) => ({ageMonths:120, height:142, weight:34,
  ...(day ? {dateISO:day} : {}), ...(uid ? {uid} : {})});
const pair = () => [point(first, 'm-1'), point(second, 'm-2')];
function visit(rows, currentDay = '2026-02-28') {
  return {
    name:'Fikcyjna Historia',
    visit:{version:1, visitId:globalThis.crypto.randomUUID(), patientId:null, clinicalDateISO:'2026-03-01',
      createdAtISO:new Date().toISOString(), origin:'explicit'},
    user:{firstName:'Historia', lastName:'Fikcyjna', age:10, ageMonths:0, height:142, weight:34,
      sex:'F', measuredAtISO:currentDay},
    advanced:{data:{currentAgeMonths:120, currentHeight:142, currentWeight:34, measurements:rows}},
  };
}
async function seed(payload) {
  const d = await urzadzenie({krypto:false});
  const {patientId} = await d.v.savePatient(payload, {dedup:false});
  return {d, vault:d.v, id:patientId};
}
const timeline = async (vault, id) => (await vault.listPatientTimelineEvents(id)).filter(e => e.type === 'measurement');
const record = async (vault, id) => (await vault.getPatient(id)).snapshots[0].payload;
const operations = {
  'edycja':(v, id, ref) => v.updateMeasurementRow(id, ref, {height:143, dateISO:'2026-02-19'}),
  'usunięcie':(v, id, ref) => v.deleteMeasurementRow(id, ref),
};
const denied = {code:'MEASUREMENT_AMBIGUOUS'};
const changed = {code:'VISIT_REVISION_CHANGED'};

describe('Historia rozróżnia pomiary mimo takich samych wartości', () => {
  it('pokazuje obydwa identyfikatory i bieżący pomiar osobno, zachowuje wejście wykresu', async () => {
    const {vault, id} = await seed(visit(pair()));
    const before = await vault.getPatient(id);
    const events = await vault.listPatientTimelineEvents(id);
    const items = events.filter(e => e.type === 'measurement');
    expect(items.map(e => [e.uid, e.dateISO, e.rowRef.current])).toEqual([
      ['m-1', first, false], ['m-2', second, false], [null, '2026-02-28', true],
    ]);
    for (const e of items) {
      expect(e.rowRef).toMatchObject({key, uid:e.uid, dateISO:e.dateISO, patientId:id,
        snapshotId:before.snapshots[0].snapshotId, visitId:before.snapshots[0].payload.visit.visitId, revision:0});
    }
    expect(events.clinicalMeasurements).toHaveLength(1);
    expect(vault._extractSnapshotMeasurements(before.snapshots[0])).toHaveLength(1);
    expect(await vault.getPatient(id)).toEqual(before);
  });

  for (const [label, apply] of Object.entries(operations)) {
    it(label + ' dotyczy tylko wybranego UID i jego kopii. Druga wizyta i druga osoba pozostają bez zmian', async () => {
      const {vault, id} = await seed(visit(pair(), first));
      const other = await vault.savePatient(visit(pair()), {dedup:false});
      const beforeOther = await vault.getPatient(other.patientId);
      const payload = visit(pair(), second);
      payload.growthBasic = {data:{measurements:pair().reverse()}};
      payload.intake = {history:[...pair(), point(second, 'm-intake')]};
      const current = await vault.savePatient(payload, {patientId:id, dedup:false});
      const before = await vault.getPatient(id);
      expect(before.snapshots[0].snapshotId).toBe(current.snapshotId);
      const [a, b] = await timeline(vault, id);
      expect(a).toMatchObject({uid:'m-1', dateISO:first});
      expect(b).toMatchObject({uid:'m-2', dateISO:second});
      expect((await apply(vault, id, a.rowRef)).wasCurrent).toBe(false);
      const after = await vault.getPatient(id), head = after.snapshots[0], saved = head.payload;
      expect(head).toMatchObject({snapshotId:current.snapshotId, rev:1, savedAtISO:before.snapshots[0].savedAtISO});
      expect(saved.visit).toEqual(before.snapshots[0].payload.visit);
      expect(saved.user).toEqual(before.snapshots[0].payload.user);
      const expected = label === 'edycja' ? [{...pair()[0], height:143, dateISO:'2026-02-19'}, pair()[1]] : [pair()[1]];
      expect(saved.advanced.data.measurements).toEqual(expected);
      expect(saved.growthBasic.data.measurements).toEqual([...expected].reverse());
      expect(saved.intake.history).toEqual([...expected, point(second, 'm-intake')]);
      expect(after.snapshots.slice(1)).toEqual(before.snapshots.slice(1));
      expect(await vault.getPatient(other.patientId)).toEqual(beforeOther);
    });

    it(label + ' wybiera UID nawet gdy oba odrębne pomiary mają tę samą datę', async () => {
      const {vault, id} = await seed(visit([point(first, 'm-A'), point(first, 'm-B')]));
      await apply(vault, id, {uid:'m-B', key});
      const saved = await record(vault, id);
      const rows = saved.advanced.data.measurements;
      expect(rows[0]).toEqual(point(first, 'm-A'));
      expect(rows).toHaveLength(label === 'edycja' ? 2 : 1);
      if (label === 'edycja') expect(rows[1]).toMatchObject({uid:'m-B', height:143});
    });

    it(label + ' po UID pozostawia anonimowe wiersze z tego samego dnia w obu tabelach', async () => {
      const explicit = point(first, 'm-A'), legacy = point(first);
      const {vault, id} = await seed({...visit([explicit, legacy]), growthBasic:{data:{measurements:[legacy]}}});
      const [a] = await timeline(vault, id);
      await expect(apply(vault, id, {key, dateISO:first})).rejects.toMatchObject(denied);
      await apply(vault, id, a.rowRef);
      const saved = await record(vault, id);
      expect(saved.advanced.data.measurements).toEqual(label === 'edycja' ?
        [{...explicit, height:143, dateISO:'2026-02-19'}, legacy] : [legacy]);
      expect(saved.growthBasic.data.measurements).toEqual([legacy]);
    });

    it(label + ' wiersza innej wizyty z tą samą datą i liczbami nie dotyka aktualnego pomiaru', async () => {
      const source = {...point(first,'m-prior'), snapshotId:globalThis.crypto.randomUUID()};
      const {vault, id} = await seed(visit([source], first));
      const before = await record(vault, id);
      expect((await apply(vault, id, {uid:'m-prior', key})).wasCurrent).toBe(false);
      expect((await record(vault, id)).user).toEqual(before.user);
    });

    it(label + ' starszego pomiaru wiąże tylko jednoznaczne kopie o pierwotnej dacie', async () => {
      const rows = [point(first), point(second)];
      const {vault, id} = await seed({...visit(rows), growthBasic:{data:{measurements:[...rows].reverse()}}});
      const [a, b] = await timeline(vault, id);
      expect(a.rowRef).toMatchObject({key, uid:null, dateISO:first});
      expect(b.rowRef).toMatchObject({key, uid:null, dateISO:second});
      await apply(vault, id, b.rowRef);
      const saved = await record(vault, id);
      const selected = saved.advanced.data.measurements;
      expect(selected[0]).toEqual(point(first));
      expect(saved.growthBasic.data.measurements).toEqual([...selected].reverse());
      expect(selected).toHaveLength(label === 'edycja' ? 2 : 1);
      if (label === 'edycja') expect(selected[1]).toMatchObject({
        uid:expect.stringMatching(/^m-.+/), height:143, dateISO:'2026-02-19',
      });
    });

    it(label + ' odmawia niejednoznacznych odwołań i nigdy nie zastępuje UID zgodnymi wartościami', async () => {
      const {d, vault, id} = await seed(visit(pair()));
      const before = await vault.getPatient(id);
      const mark = d.znacznik();
      for (const ref of [{key}, {key, dateISO:first}, {uid:'nieobecny', key}, {uid:'nieobecny', key, dateISO:first},
        {uid:'m-2', key, dateISO:first}, {uid:'m-2', key:'119|142.00|34.00'}, {uid:12, key}, {uid:' ', key}]) {
        await expect(apply(vault, id, ref)).rejects.toMatchObject(denied);
      }
      expect(d.po(mark).zdarzenia).toEqual([]);
      expect(await vault.getPatient(id)).toEqual(before);
    });

    it(label + ' nie wybiera pierwszego ze starszych wpisów przy braku dnia, błędzie daty lub remisie', async () => {
      const {vault, id} = await seed(visit([point(first), point(first), point(second), point(null)]));
      const before = await vault.getPatient(id);
      for (const ref of [{key}, {key, dateISO:null}, {key, dateISO:first}, {key, dateISO:'2026-02-31'},
        {key, dateISO:'2026-02-17'}]) await expect(apply(vault, id, ref)).rejects.toMatchObject(denied);
      expect(await vault.getPatient(id)).toEqual(before);
    });

    it(label + ' odmawia powtórzonego UID oraz sprzecznych kopii', async () => {
      const {vault, id} = await seed({...visit([point(first,'m-x'), point(first,'m-x'), point(first,'m-y')]),
        growthBasic:{data:{measurements:[point(second,'m-y')]}}});
      const before = await vault.getPatient(id);
      for (const uid of ['m-x','m-y']) await expect(apply(vault, id, {uid})).rejects.toMatchObject(denied);
      expect(await vault.getPatient(id)).toEqual(before);
    });

    it(label + ' zatrzymuje się po korekcie, zmianie wersji, wizyty, pacjenta i sesji', async () => {
      const {d, vault, id} = await seed(visit(pair()));
      const [{rowRef}] = await timeline(vault, id);
      const other = await vault.savePatient(visit(pair()), {dedup:false});
      await expect(apply(vault, other.patientId, rowRef)).rejects.toMatchObject(changed);
      await vault.updateMeasurementRow(id, {uid:'m-2'}, {height:148});
      const before = await vault.getPatient(id);
      await expect(apply(vault, id, rowRef)).rejects.toMatchObject(changed);
      await expect(apply(vault, id, {...rowRef, revision:before.snapshots[0].rev})).rejects.toMatchObject(changed);
      expect(await vault.getPatient(id)).toEqual(before);
      const [{rowRef:current}] = await timeline(vault, id);
      await vault.savePatient(visit(pair()), {patientId:id, dedup:false});
      const newer = await vault.getPatient(id);
      await expect(apply(vault, id, current)).rejects.toMatchObject(changed);
      const [{rowRef:latest}] = await timeline(vault, id);
      await d.przelacz('A');
      await expect(apply(vault, id, latest)).rejects.toMatchObject({code:'SESSION_CHANGED'});
      expect(await vault.getPatient(id)).toEqual(newer);
    });
  }

  it('wymaga pierwotnego dnia dawnego wpisu, nawet jeśli tylko jeden wiersz ma takie liczby', async () => {
    const payload = visit([point(first)]);
    payload.user.height = 151;
    const {vault, id} = await seed(payload);
    const before = await vault.getPatient(id);
    await expect(vault.deleteMeasurementRow(id,{key})).rejects.toMatchObject(denied);
    await expect(vault.updateMeasurementRow(id,{key},{height:144, dateISO:first})).rejects.toMatchObject(denied);
    expect(await vault.getPatient(id)).toEqual(before);
    await vault.updateMeasurementRow(id,{key, dateISO:first},{height:144, dateISO:second});
    expect((await record(vault, id)).advanced.data.measurements[0]).toMatchObject({
      height:144, dateISO:second, uid:expect.stringMatching(/^m-.+/),
    });
  });

  it('kopia GH nie jest celem usunięcia ręcznego pomiaru ani źródłem jego identyfikatora', async () => {
    const mirror = {...point(first, 'm-GH'), ghSync:true, ghId:'fictional-gh-point'};
    const payload = visit([pair()[0], mirror]);
    payload.ghTherapyPoints = [{id:mirror.ghId, ageYears:10, ageMonths:0, height:142, weight:34}];
    const {vault, id} = await seed(payload);
    await expect(vault.deleteMeasurementRow(id,{uid:mirror.uid, key})).rejects.toMatchObject(denied);
    await vault.deleteMeasurementRow(id,{uid:'m-1', key});
    const after = await record(vault, id);
    expect(after.advanced.data.measurements).toEqual([mirror]);
    expect(after.ghTherapyPoints).toEqual(payload.ghTherapyPoints);
  });

  it('edycja aktualnego pomiaru dotyczy wyłącznie pasującej daty i jej UID', async () => {
    const {vault, id} = await seed(visit(pair(), second));
    const result = await vault.updateMeasurementRow(id, {uid:'m-2', key}, {height:144, dateISO:'2026-02-25'});
    expect(result.wasCurrent).toBe(true);
    const saved = await record(vault, id);
    expect(saved.user).toMatchObject({height:144, measuredAtISO:'2026-02-25'});
    expect(saved.advanced.data.currentHeight).toBe(144);
    expect(saved.advanced.data.measurements).toEqual([pair()[0], {...point('2026-02-25','m-2'), height:144}]);
  });

  it('usunięcie bieżącego dnia z trzema jednakowymi wartościami promuje najpóźniejszy pozostały dzień', async () => {
    const {vault, id} = await seed(visit(pair()));
    const current = (await timeline(vault, id)).find(e => e.rowRef.current);
    const result = await vault.deleteMeasurementRow(id, current.rowRef);
    expect(result.wasCurrent).toBe(true);
    const saved = await record(vault, id);
    expect(saved.user.measuredAtISO).toBe(second);
    expect(saved.advanced.data.measurements).toEqual(pair());
  });

  it('nie nadaje starszemu pomiarowi daty jednej z dwóch podobnych wizyt po usunięciu bieżącego dnia', async () => {
    const {vault, id} = await seed(visit([], first));
    await vault.savePatient(visit([], second), {patientId:id, dedup:false});
    const selected = visit([point(null)]);
    selected.user.height = 151;
    await vault.savePatient(selected, {patientId:id, dedup:false});
    const before = await vault.getPatient(id);
    const current = (await timeline(vault, id)).find(e => e.rowRef.current);
    await vault.deleteMeasurementRow(id, current.rowRef);
    const after = await vault.getPatient(id);
    expect(after.snapshots[0].payload.user).toMatchObject({height:142, weight:34});
    expect(after.snapshots[0].payload.user.measuredAtISO).toBeUndefined();
    expect(after.snapshots.slice(1)).toEqual(before.snapshots.slice(1));
  });

  it('zachowuje jedyny pomiar nawet jeśli ma UID i kopię w drugiej tabeli', async () => {
    const {vault, id} = await seed({...visit([pair()[0]], first), growthBasic:{data:{measurements:[pair()[0]]}}});
    const before = await vault.getPatient(id);
    const [measurement] = await timeline(vault, id);
    await expect(vault.deleteMeasurementRow(id, measurement.rowRef)).rejects.toThrow('jedyny pomiar');
    expect(await vault.getPatient(id)).toEqual(before);
  });

  it('zamknięcie okna po odczycie danych zatrzymuje zapis przed zatwierdzeniem', async () => {
    const {d, vault, id} = await seed(visit(pair()));
    const before = await vault.getPatient(id);
    const [{rowRef}] = await timeline(vault, id);
    let active = true;
    const gate = d.magazyn.po('listSnapshotsForUser', () => { active = false; });
    const mark = d.znacznik();
    await expect(vault.updateMeasurementRow(id, rowRef, {weight:45}, {isCurrent:() => active})).rejects.toMatchObject(changed);
    await gate.gotowe;
    expect(d.po(mark).zapisy).toEqual([]);
    expect(d.po(mark).zdarzenia).toEqual([]);
    expect(await vault.getPatient(id)).toEqual(before);
  });

  it('po zmianie zapisu w trakcie zatwierdzania transakcja nie nadpisuje nowszej wersji', async () => {
    const {d, vault, id} = await seed(visit(pair()));
    const [{rowRef}] = await timeline(vault, id);
    const account = d.A.userId;
    const [original] = await d.baza.listSnapshotsForUser(account,id);
    const concurrent = {...original, rev:original.rev + 1};
    const gate = d.magazyn.po('listSnapshotsForUser', () => d.baza.putSnapshotForUser(account, concurrent));
    await expect(vault.deleteMeasurementRow(id,rowRef)).rejects.toMatchObject(changed);
    await gate.gotowe;
    expect(await d.baza.listSnapshotsForUser(account,id)).toEqual([concurrent]);
  });
});
