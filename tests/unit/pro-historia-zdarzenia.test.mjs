import {afterEach, describe, expect, it, vi} from 'vitest';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {sprzatnij, urzadzenie} from './sesja-zapisu-uprzaz.mjs';

afterEach(sprzatnij);
const day = '2026-09-11';
const point = (uid, dateISO) => ({ageMonths:133, height:146, weight:38,
  ...(uid ? {uid} : {}), ...(dateISO ? {dateISO} : {})});
const visit = (rows, user = {}) => ({
  name:'Fikcyjna Historia',
  visit:{version:1, visitId:globalThis.crypto.randomUUID(), patientId:null, clinicalDateISO:'2026-12-17',
    createdAtISO:new Date().toISOString(), origin:'explicit'},
  user:{firstName:'Historia', lastName:'Fikcyjna', age:11, ageMonths:4, sex:'F', dobISO:'2015-08-07', ...user},
  advanced:{data:{measurements:rows}},
});
const mode = name => ({pro:() => name === 'pro', free:() => name === 'free', pending:() => name === 'pending'});
const observations = events => events.filter(e => e.type === 'measurement');
async function seed(payload) {
  const d = await urzadzenie({krypto:false});
  const {patientId} = await d.v.savePatient(payload, {dedup:false});
  d.win.VildaGrowthMode = mode('pro');
  const events = () => d.v.listPatientTimelineEvents(patientId);
  const head = async () => (await d.v.getPatient(patientId)).snapshots[0].payload;
  return {d, patientId, events, head, rows:async () => observations(await events()),
    edit:(ref, changes) => d.v.updateMeasurementRow(patientId, ref, changes),
    remove:ref => d.v.deleteMeasurementRow(patientId, ref)};
}

describe('PRO • pojedyncze zdarzenia na osi czasu', () => {
  it.each(['pro', 'pending'])('%s nie odczytuje Basic nawet przy pustej historii PRO, zachowuje GH', selected => {
    const vault = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:mode(selected)}).VildaVault;
    const payload = visit([]);
    const get = vi.fn(() => { throw new Error('Nie wolno odczytać danych Free.'); });
    Object.defineProperty(payload, 'growthBasic', {enumerable:true, get});
    expect(vault._extractSnapshotMeasurements({payload})).toEqual([]);
    payload.ghTherapyPoints = [{id:'test-gh', ageYears:10, ageMonths:5, height:142, weight:34}];
    expect(vault._extractSnapshotMeasurements({payload})).toMatchObject([{ageMonths:125, height:142, weight:34}]);
    payload.advanced.data.measurements.push(point('m-1', day));
    expect(vault._extractSnapshotMeasurements({payload}).map(r => r.ageMonths)).toEqual([125,133]);
    expect(get).not.toHaveBeenCalled();
  });

  it('potwierdzone Free zachowuje odczyt własnych pomiarów', () => {
    const vault = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:mode('free')}).VildaVault;
    const payload = {...visit([]), growthBasic:{data:{measurements:[point('m-free', day)]}}};
    expect(vault._extractSnapshotMeasurements({payload})).toMatchObject([point('m-free', day)]);
  });

  it.each(['one', 'both'])('po dawnej kopii o innym identyfikatorze rozstrzygnięcie „%s” przywraca edycję i dostęp do pełnej historii', async action => {
    const payload = visit([point('m-pro'), {uid:'m-older', ageMonths:120, height:138, weight:32}]);
    payload.growthBasic = {data:{measurements:[point('m-dawny')]}};
    const {d, patientId, events, edit, remove, rows, head} = await seed(payload);
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const before = await events(), [item] = observations(before);
    expect(before.growthHistoryReviewRequired).toBe(true);
    expect(before.clinicalMeasurements).toEqual([]);
    expect(observations(before).map(r => r.ageMonths)).toEqual([133,120]);
    expect(item.growthVelocity).toBeNull();
    expect(await head()).not.toHaveProperty('growthBasic');
    const mark = d.znacznik();
    await expect(edit(item.rowRef, {height:140})).rejects.toThrow('Sprawdź pomiary');
    await expect(remove(item.rowRef)).rejects.toThrow('Sprawdź pomiary');
    expect(d.po(mark).zapisy).toEqual([]);
    const options = {isCurrent:() => true};
    const {ref} = await d.v.getGrowthReview(patientId, null, options);
    await d.v.resolveGrowthHistory(patientId, ref, [{action,target:0}], options);
    const after = await events();
    expect(after.growthHistoryReviewRequired).toBeUndefined();
    expect(after.clinicalMeasurements).toHaveLength(2);
    expect(observations(after)[0].growthVelocity).toBeGreaterThan(0);
    const resolved = observations(after).filter(row => row.ageMonths === 133);
    expect(resolved).toHaveLength(action === 'both' ? 2 : 1);
    expect(new Set(resolved.map(r => r.uid)).size).toBe(resolved.length);
    await edit(resolved[0].rowRef, {dateISO:day});
    const corrected = await rows();
    expect(corrected.find(event => event.uid === resolved[0].uid).dateISO).toBe(day);
    if (action === 'both') expect(corrected.find(event => event.uid === resolved[1].uid).dateISO).toBeNull();
    await remove(corrected.find(event => event.uid === resolved[0].uid).rowRef);
    expect((await rows()).map(e => e.uid)).toEqual(action === 'both' ? [resolved[1].uid,'m-older'] : ['m-older']);
    expect(await d.v.getGrowthReview(patientId, null, options)).toBeNull();
  });

  it('po dawnej anonimowej kopii o tych samych wartościach historia, tempo i korekta są dostępne bez pytania', async () => {
    const payload = visit([point(), {uid:'m-older', ageMonths:120, height:138, weight:32}]);
    payload.growthBasic = {data:{measurements:[point()]}};
    const {d, patientId, events, edit, rows} = await seed(payload);
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    expect(await d.v.getGrowthReview(patientId, null, {isCurrent:() => true})).toBeNull();
    const list = await events();
    expect(list.growthHistoryReviewRequired).toBeUndefined();
    expect(list.clinicalMeasurements).toHaveLength(2);
    // 146 − 138 cm w 13 miesięcy.
    expect(observations(list).map(r => [r.ageMonths, r.growthVelocity])).toEqual([[133,7.4],[120,null]]);
    await edit(observations(list)[0].rowRef, {height:145});
    expect(await rows()).toMatchObject([{height:145, uid:expect.stringMatching(/^m-.+/)}, {uid:'m-older', height:138}]);
  });

  it('brak pomiaru dzisiaj, jeden ręczny wpis bez daty, korekta daty i wartości oraz usunięcie tylko tego wpisu', async () => {
    const {head, rows, edit, remove} = await seed(visit([point('m-history')]));
    const original = await head();
    const [item] = await rows();
    expect(item).toMatchObject({uid:'m-history', dateISO:null, rowRef:{current:false}});
    await edit(item.rowRef, {weight:38.5});
    const [updated] = await rows();
    expect(updated).toMatchObject({uid:item.uid, dateISO:null, weight:38.5});
    await edit(updated.rowRef, {dateISO:'2026-09-06'});
    const [before] = await rows();
    expect(before).toMatchObject({uid:item.uid, dateISO:'2026-09-06', ageMonths:132});
    await expect(edit(before.rowRef, {ageMonths:132,dateISO:'2026-09-07'})).rejects.toThrow('Sprawdź datę');
    await edit(before.rowRef, {dateISO:'2026-09-07'});
    const [after] = await rows();
    expect(after).toMatchObject({uid:item.uid, dateISO:'2026-09-07', ageMonths:133});
    await edit(after.rowRef, {dateISO:null});
    const [cleared] = await rows();
    expect(cleared).toMatchObject({uid:item.uid, dateISO:null, ageMonths:133, weight:38.5, height:146});
    expect((await head()).advanced.data.measurements[0]).not.toHaveProperty('dateISO');
    await remove(cleared.rowRef);
    expect(await rows()).toEqual([]);
    const saved = await head();
    expect(saved).not.toHaveProperty('growthBasic');
    expect(saved.user).toEqual(original.user);
    expect(saved.visit).toEqual(original.visit);
  });

  it('dwa ręczne i bieżący pomiar o tej samej dacie i wartościach mają trzy niezależne identyfikatory', async () => {
    const payload = visit([point('m-1',day),point('m-2',day)],
      {ageMonths:1, measuredAtISO:day, height:146, weight:38});
    const {events, head, rows, edit, remove} = await seed(payload);
    const initial = await events();
    const currentUid = 'm-visit-' + payload.visit.visitId;
    expect(observations(initial).map(r => [r.uid, r.rowRef.current])).toEqual([
      ['m-1',false],['m-2',false],[currentUid,true],
    ]);
    expect(initial.clinicalMeasurements).toHaveLength(1);
    const current = (await head()).user;
    await edit(observations(initial)[1].rowRef, {height:147});
    expect((await head()).user).toEqual(current);
    await remove((await rows()).find(r => r.uid === 'm-1').rowRef);
    expect((await head()).advanced.data.measurements).toEqual([{...point('m-2',day),height:147}]);
    expect((await head()).user).toEqual(current);
    await edit((await rows()).find(r => r.uid === currentUid).rowRef, {weight:39});
    expect((await head()).user).toMatchObject({measurementUid:currentUid, weight:39});
    expect((await head()).advanced.data.measurements).toEqual([{...point('m-2',day),height:147}]);
  });

  it('kopia bieżącego pomiaru o UID tej samej wizyty pozostaje jednym zdarzeniem po kolejnych korektach', async () => {
    const payload = visit([], {ageMonths:1,measuredAtISO:day,height:146,weight:38});
    const uid = 'm-visit-' + payload.visit.visitId;
    payload.advanced.data.measurements.push(point(uid,day));
    const {head, rows, edit} = await seed(payload);
    const original = await rows();
    expect(original).toMatchObject([{uid,rowRef:{current:true}}]);
    await edit(original[0].rowRef, {height:147});
    const updated = await rows();
    expect(updated).toMatchObject([{uid,height:147,rowRef:{current:true}}]);
    await edit(updated[0].rowRef, {dateISO:'2026-09-10'});
    expect(await rows()).toMatchObject([{uid,height:147,dateISO:'2026-09-10',rowRef:{current:true}}]);
    const stored = await head();
    expect(stored.user).toMatchObject({height:147,measuredAtISO:'2026-09-10',measurementUid:uid});
    expect(stored.advanced.data.measurements).toMatchObject([{uid,height:147,dateISO:'2026-09-10'}]);
  });

  it.each([null, 'm-original'])('jednoznaczna dawna kopia ze znanym dniem i UID %s nie pyta przed korektą', async uid => {
    const payload = visit([point(uid,day)]);
    payload.growthBasic = {data:{measurements:[point(uid,day)]}};
    const {d,patientId,head,rows,edit} = await seed(payload);
    const history = await rows();
    expect(history).toMatchObject([{uid,dateISO:day,rowRef:{current:false}}]);
    expect(await d.v.getGrowthReview(patientId,null,{isCurrent:() => true})).toBeNull();
    await edit(history[0].rowRef, {height:147});
    const corrected = await rows();
    expect(corrected).toMatchObject([{uid:uid || expect.stringMatching(/^m-.+/),dateISO:day,height:147}]);
    await edit(corrected[0].rowRef, {dateISO:'2026-09-10'});
    expect(await rows()).toMatchObject([{uid:corrected[0].uid,dateISO:'2026-09-10',height:147}]);
    expect(await head()).not.toHaveProperty('growthBasic');
  });

  it('awans przy usuwaniu bieżącego zachowuje UID i brak daty starszego wiersza', async () => {
    const {head, rows, remove, edit} = await seed(visit([point('m-old')],
      {height:148,weight:39,measuredAtISO:'2026-12-17'}));
    await remove((await rows()).find(row => row.rowRef.current).rowRef);
    const promoted = await rows();
    expect(promoted).toHaveLength(1);
    expect(promoted[0]).toMatchObject({uid:'m-old', dateISO:null, rowRef:{current:true}});
    expect((await head()).user).not.toHaveProperty('measuredAtISO');
    await edit(promoted[0].rowRef, {height:145});
    expect((await head()).user).toMatchObject({height:145,measurementUid:'m-old'});
    expect((await head()).advanced.data.measurements).toEqual([{...point('m-old'),height:145}]);
  });

  it('odrzuca awans gdy nie można wskazać jednej najpóźniejszej obserwacji', async () => {
    const {head, rows, remove} = await seed(visit([point('m-a'),point('m-b')],
      {height:148,weight:39,measuredAtISO:'2026-12-17'}));
    const before = await head();
    await expect(remove((await rows()).find(row => row.rowRef.current).rowRef))
      .rejects.toMatchObject({code:'MEASUREMENT_AMBIGUOUS'});
    expect(await head()).toEqual(before);
  });

  it.each(['free','pending'])('nie używa odwołania z PRO po zmianie planu na %s', async selected => {
    const {d, rows, remove, edit} = await seed(visit([point('m-history')]));
    const [item] = await rows();
    d.win.VildaGrowthMode = mode(selected);
    const start = d.znacznik();
    await expect(edit(item.rowRef,{weight:40})).rejects.toMatchObject({code:'VISIT_REVISION_CHANGED'});
    await expect(remove(item.rowRef)).rejects.toMatchObject({code:'VISIT_REVISION_CHANGED'});
    expect(d.po(start).zapisy).toEqual([]);
  });
});

describe('PRO • tempo z oryginalnych zdarzeń po wczytaniu wizyty', () => {
  const prior = {uid:'m-prior',ageMonths:127,height:141,weight:36,dateISO:'2026-03-16'};
  const current = {height:149,weight:40,measuredAtISO:'2026-12-18'};

  it('bieżący dzień pomiaru wygrywa z dniem konsultacji, a korekta historycznego dnia od razu zmienia wynik', async () => {
    const {d,rows,edit,remove,events} = await seed(visit([prior],current));
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const [main,previous] = await rows();
    expect(main).toMatchObject({growthVelocity:10.5,growthVelocityInterval:{
      metoda:'dni',gapDays:277,para:{od:{uid:prior.uid,dateISO:prior.dateISO},do:{uid:main.uid,dateISO:current.measuredAtISO}}}});
    expect((await events()).clinicalMeasurements[0].growthVelocity).toBe(10.5);
    await edit(previous.rowRef,{dateISO:null});
    const [changed,other] = await rows();
    expect(changed).toMatchObject({growthVelocity:10.7,growthVelocityInterval:{metoda:'wiek',gapDays:null,gapM:9}});
    await remove(other.rowRef);
    expect((await rows())[0].growthVelocity).toBeNull();
  });

  it('dwa dni z identycznym wiekiem, masą i wzrostem to dwie obserwacje, nawet gdy siatka ma tylko jeden punkt', async () => {
    const {d,events} = await seed(visit([point('m-1',day),point('m-2','2026-09-24')]));
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const timeline = await events();
    expect(timeline.clinicalMeasurements).toHaveLength(1);
    expect(timeline.clinicalMeasurements[0].growthVelocity).toBeNull();
    expect(observations(timeline)).toMatchObject([
      {uid:'m-2',growthVelocity:0,growthVelocityKrotki:true,growthVelocityInterval:{metoda:'dni',gapDays:13,para:{od:{uid:'m-1'}}}},
      {uid:'m-1',growthVelocity:null},
    ]);
    expect(timeline.some(e => e.observationType === 'growth-arrest')).toBe(false);
  });

  it('nie zakłada kolejności dwóch pomiarów w tym samym miesiącu bez dni, nie tworzy alarmu', async () => {
    const {d,events} = await seed(visit([{...prior,uid:'m-1',dateISO:null},{...prior,uid:'m-2',dateISO:null,height:142}],
      {...current,height:143}));
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const timeline = await events();
    expect(observations(timeline)).toHaveLength(3);
    expect(observations(timeline).every(row => row.growthVelocity == null)).toBe(true);
    expect(timeline.some(e => e.observationType === 'growth-slowdown')).toBe(false);
  });

  it('ocenia dokładny wynik przed zaokrągleniem i zachowuje dni w modelu ostrzeżenia', async () => {
    const {d,events} = await seed(visit([prior],{...current,height:144}));
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    const timeline = await events();
    const warning = timeline.find(e => e.observationType === 'growth-slowdown');
    expect(warning?.tempo).toMatchObject({metoda:'dni',gapDays:277,slow:true});
    expect(warning.tempo.cmPerYear).toBeCloseTo(3*365.25/277,8);
    expect(observations(timeline)[0].growthVelocityInterval.cmPerYear).toBe(warning.tempo.cmPerYear);
  });

  it('łączy kopię leczenia z punktem GH po ID i korzysta z jego dnia', async () => {
    const data = visit([{...prior,uid:'gh-copy',dateISO:null,ghSync:true,ghId:'tx'}],current);
    data.ghTherapyPoints = [{id:'tx',ageYears:10,ageMonths:7,height:141,weight:36,dateISO:prior.dateISO}];
    const {d,rows} = await seed(data);
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    expect(await rows()).toMatchObject([
      {growthVelocity:10.5,growthVelocityInterval:{gapDays:277,para:{od:{uid:'gh-tx'}}}},
      {uid:'gh-tx',dateISO:prior.dateISO},
    ]);
  });

  it('projekcja rozpoznaje jedynie jawne kopie, pomija obce i usunięte obserwacje i nie czyta danych Free', () => {
    const {tempoMeasurements} = loadBrowserScript('vilda_vault.js',{VildaGrowthMode:mode('pro')}).VildaGrowthHistory;
    const data = visit([prior,{...prior,uid:'m-2'}, {...prior,uid:'m-3',patientId:'other'},
      {...prior,uid:'m-4',deletedAtISO:'2026-12-17'}, {...prior,uid:'m-5',invalidatedAtISO:'2026-12-17'}],current);
    data.visit.patientId = 'patient';
    data.ghTherapyPoints = [{id:'tx',measurementUid:prior.uid,ageYears:10,ageMonths:7,height:141,weight:36,dateISO:prior.dateISO}];
    Object.defineProperty(data,'growthBasic',{get(){throw new Error('Dane Free');}});
    expect(tempoMeasurements(data).map(p=>p.uid)).toEqual(['m-prior','m-2']);
    expect(tempoMeasurements({...data,_visitTrashGroup:'trash'})).toEqual([]);
  });
});
