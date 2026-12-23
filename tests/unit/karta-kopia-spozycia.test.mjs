import {afterEach, describe, expect, it, vi} from 'vitest';
import {sprzatnij, urzadzenie, wytnijFunkcje, zrodlo} from './sesja-zapisu-uprzaz.mjs';
import {profilTegoSamegoKonta} from '../support/profil-tego-samego-konta.mjs';

// K13 w Karcie (pkt 38 instrukcji EDM). „Edytuj” i „Usuń pomiar” w Historii obejmują też jedyną kopię tego pomiaru
// w historii spożycia (payload.intake.history) najnowszej wizyty. Prawdziwy sejf w pamięci, dane fikcyjne.
afterEach(() => { vi.useRealTimers(); sprzatnij(); });
const plain = (ageMonths, height, weight, more) => ({ageMonths, ageYears:ageMonths / 12, height, weight, ...more});
const older = () => [plain(120, 141, 33), plain(144, 153, 40)];
const past = more => plain(156, 158, 46, more);
const visitId = '00000000-0000-4000-8000-000000000013', own = 'm-visit-' + visitId;
const visit = ({user, growth = older(), intake = [...older(), plain(159, 158, 74)], ...more} = {}) => ({
  name:'Fikcyjna Kopia',
  visit:{version:1, visitId, patientId:null, clinicalDateISO:'2026-09-20', createdAtISO:'2026-09-20T10:00:00.000Z', origin:'explicit'},
  user:{firstName:'Kopia', lastName:'Fikcyjna', sex:'M', age:13, ageMonths:3, height:158, weight:74, measuredAtISO:'2026-09-20', ...user},
  ...(growth && {advanced:{data:{measurements:growth}}}),
  ...(intake && {intake:{pal:'1.6', history:intake, estKcalPerDay:4569}}), ...more,
});
const mode = name => ({pro:() => name === 'pro', free:() => name === 'free', pending:() => name === 'pending'});
async function chart(payload, plan = 'pro') {
  const d = await urzadzenie({krypto:false});
  const {patientId} = await d.v.savePatient(payload, {dedup:false});
  d.win.VildaGrowthMode = mode(plan);
  return card(d, patientId);
}
function card(d, patientId) {
  const head = async () => (await d.v.getPatient(patientId)).snapshots[0].payload;
  const event = async wanted => {
    const found = (await d.v.listPatientTimelineEvents(patientId)).filter(e => e.type === 'measurement' && e.rowRef && wanted(e.rowRef));
    expect(found).toHaveLength(1);
    return found[0];
  };
  return {d, patientId, head, event, current:() => event(ref => ref.current), at:key => event(ref => !ref.current && ref.key.startsWith(key)),
    edit:(e, changes) => d.v.updateMeasurementRow(patientId, e.rowRef, {ageMonths:Number(e.rowRef.key.split('|')[0]), height:e.height, weight:e.weight, dateISO:e.dateISO, ...changes}),
    remove:e => d.v.deleteMeasurementRow(patientId, e.rowRef)};
}

describe('K13 w Karcie • poprawka pomiaru bieżącej wizyty', () => {
  it('kopia bez identyfikatora dostaje nową masę i zachowuje kształt zapisany przez formularz', async () => {
    const {current, edit, head} = await chart(visit());
    const item = await current();
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edit(item, {weight:47});
    const saved = await head();
    expect(saved.user).toMatchObject({weight:47, measurementUid:own});
    expect(saved.intake).toEqual({pal:'1.6', history:[...older(), plain(159, 158, 47)], estKcalPerDay:null});
    expect(saved.advanced.data.measurements).toEqual(older());
  });

  it.each([
    ['zmiana wieku przenosi kopię i zachowuje kolejność', {intake:[plain(159, 158, 74), plain(161, 159, 48)]}, {ageMonths:162}, [plain(161, 159, 48), plain(162, 158, 74)]],
    ['drugi pomiar w tym samym miesiącu zostaje', {intake:[plain(159, 157.5, 46), plain(159, 158, 74)]}, {weight:47}, [plain(159, 157.5, 46), plain(159, 158, 47)]],
    ['zaokrąglona kopia (granica 0,05)', {intake:[plain(159, 157.95, 74.05)]}, {height:158.2, weight:47}, [plain(159, 158.2, 47)]],
    ['wiek 0 mies.', {user:{age:0, ageMonths:0, height:54, weight:43}, growth:[], intake:[plain(0, 54, 43)]}, {weight:4.3}, [plain(0, 54, 4.3)]],
    ['dorosły bez zapisanego „Wzrastania”', {user:{age:40, ageMonths:0, height:178, weight:97}, growth:null, intake:[plain(468, 178, 80), plain(480, 178, 97)]}, {weight:79}, [plain(468, 178, 80), plain(480, 178, 79)]],
    ['wizyta z samą historią spożycia', {growth:null}, {weight:47}, [...older(), plain(159, 158, 47)]],
    ['pomiar bez dnia', {user:{measuredAtISO:undefined}}, {weight:47}, [...older(), plain(159, 158, 47)]],
    ['wiersz z dawnym polem months', {intake:[plain(159, 158, 74, {months:159})]}, {ageMonths:160}, [plain(160, 158, 74, {months:160})]],
  ])('%s', async (_, setup, change, expected) => {
    const {current, edit, head} = await chart(visit(setup));
    const item = await current();
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edit(item, change);
    expect((await head()).intake).toMatchObject({history:expected, estKcalPerDay:null});
  });

  it('korekta samego dnia nie zmienia kopii ani zapisanego wyniku', async () => {
    const {current, edit, head} = await chart(visit());
    await edit(await current(), {dateISO:'2026-09-19'});
    expect((await head()).user.measuredAtISO).toBe('2026-09-19');
    expect((await head()).intake).toEqual({pal:'1.6', history:[...older(), plain(159, 158, 74)], estKcalPerDay:4569});
  });

  it('bez kopii w historii spożycia unieważnia tylko wynik policzony z dawnej masy', async () => {
    const {current, edit, head} = await chart(visit({intake:older()}));
    const item = await current();
    expect(item.rowRef.intakeCopy).toBe('none');
    await edit(item, {weight:47});
    expect((await head()).intake).toEqual({pal:'1.6', history:older(), estKcalPerDay:null});
  });

  it('wizyta bez historii spożycia nie dostaje jej w Karcie', async () => {
    const {current, edit, head} = await chart(visit({intake:null}));
    const item = await current();
    expect(item.rowRef.intakeCopy).toBe('none');
    await edit(item, {weight:47});
    expect(await head()).not.toHaveProperty('intake');
  });

  it.each([['sam wzrost', {weight:null}], ['sama masa', {height:null}]])('%s nie ma kopii, bo spożycie wymaga obu wartości', async (_, user) => {
    const intake = [...older(), plain(159, 158, 74)];
    const {current, edit, head} = await chart(visit({user, intake}));
    const item = await current();
    expect(item.rowRef.intakeCopy).toBe('none');
    await edit(item, {height:item.height ?? 158, weight:item.weight ?? 47});
    expect((await head()).intake.history).toEqual(intake);
  });
});

describe('K13 w Karcie • poprawka wcześniejszego pomiaru', () => {
  const row = {uid:'m-past', dateISO:'2026-06-17'};
  const setup = {growth:[...older(), past(row)], intake:[...older(), past(), plain(159, 158, 74)]};

  it('zmienia tylko liczby kopii. Identyfikator i dzień ma nadal tylko wiersz „Wzrastania”', async () => {
    const {at, edit, head} = await chart(visit(setup));
    const item = await at('156|');
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edit(item, {weight:45});
    const saved = await head();
    expect(saved.advanced.data.measurements[2]).toEqual({...past(row), weight:45});
    expect(saved.intake).toEqual({pal:'1.6', history:[...older(), {...past(), weight:45}, plain(159, 158, 74)], estKcalPerDay:null});
    expect(saved.user.weight).toBe(74);
  });

  it('usuwa kopię razem z pomiarem', async () => {
    const {at, remove, head} = await chart(visit(setup));
    await remove(await at('156|'));
    const saved = await head();
    expect(saved.advanced.data.measurements).toEqual(older());
    expect(saved.intake).toEqual({pal:'1.6', history:[...older(), plain(159, 158, 74)], estKcalPerDay:null});
  });

  it('kopia z tym samym identyfikatorem zmienia się jak dotąd, a okno o tym mówi', async () => {
    const {at, edit, head} = await chart(visit({...setup, intake:[...older(), past(row), plain(159, 158, 74)]}));
    const item = await at('156|');
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edit(item, {weight:45});
    expect((await head()).intake.history[2]).toEqual({...past(row), weight:45});
  });

  it('równy pomiar bieżącej wizyty w tym samym miesiącu zachowuje swój wiersz', async () => {
    const twin = {user:{age:13, ageMonths:0, height:158, weight:46}, growth:[...older(), past(row)]};
    const single = await chart(visit({...twin, intake:[...older(), past()]}));
    const alone = await single.at('156|');
    expect(alone.rowRef.intakeCopy).toBe('none');
    await single.edit(alone, {weight:45});
    expect((await single.head()).intake.history).toEqual([...older(), past()]);
    const both = await chart(visit({...twin, intake:[...older(), past(), past()]}));
    const item = await both.at('156|');
    expect(item.rowRef.intakeCopy).toBe('copy');
    await both.edit(item, {weight:45});
    expect((await both.head()).intake.history.map(x => x.weight)).toEqual([33, 40, 46, 45]);
  });
});

describe('K13 w Karcie • niezależny pomiar o tych samych liczbach', () => {
  const row = {uid:'m-past', dateISO:'2026-06-17'};
  // Kopię wskazuje identyfikator. Drugi równy wiersz jest osobną obserwacją (pkt 38).
  it.each([['bez dnia', {}], ['z dniem', {dateISO:'2026-06-17'}]])('obok połączonej kopii zostaje przy korekcie i przy usunięciu (%s)', async (_, more) => {
    const setup = {growth:[...older(), past(row)], intake:[...older(), past(row), past(more), plain(159, 158, 74)]};
    const edited = await chart(visit(setup)), item = await edited.at('156|');
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edited.edit(item, {weight:45});
    expect((await edited.head()).intake.history).toEqual([...older(), {...past(row), weight:45}, past(more), plain(159, 158, 74)]);
    const removed = await chart(visit(setup));
    await removed.remove(await removed.at('156|'));
    expect((await removed.head()).intake.history).toEqual([...older(), past(more), plain(159, 158, 74)]);
  });

  it('wiersz z dniem nie jest własnym wierszem wizyty: zmienia się kopia wcześniejszego pomiaru, nie dzisiejszy', async () => {
    const {at, edit, head} = await chart(visit({user:{ageMonths:0, weight:46}, growth:[...older(), past(row)], intake:[...older(), past({dateISO:row.dateISO}), past()]}));
    await edit(await at('156|'), {weight:45});
    expect((await head()).intake.history).toEqual([...older(), {...past({dateISO:row.dateISO}), weight:45}, past()]);
  });
});

describe('K13 w Karcie • kopia z numerem wizyty', () => {
  it.each([['bez numeru', {}], ['z numerem', {visitId}]])('zmienia się, gdy to ta sama wizyta (wiersz „Wzrastania” %s)', async (_, source) => {
    const now = plain(159, 158, 74);
    const {current, edit, head} = await chart(visit({user:{measurementUid:own}, growth:[...older(), {...now, uid:own, dateISO:'2026-09-20', ...source}], intake:[...older(), {...now, visitId}]}));
    const item = await current();
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edit(item, {weight:47});
    expect((await head()).intake.history.at(-1)).toMatchObject({weight:47, visitId});
  });
});

describe('K13 w Karcie • kopia niepewna zostaje bez zmian', () => {
  const now = plain(159, 158, 74), row = {uid:'m-past', dateISO:'2026-06-17'};
  const gh = more => ({ghTherapyPoints:[{id:'gh-1', ageYears:13, ageMonths:3, height:158, weight:74, ...more}]});
  const pastGrowth = [...older(), past(row)];
  it.each([
    ['dwa jednakowe wiersze', 'current', {intake:[now, {...now}]}],
    ['inne wartości w tym miesiącu', 'current', {intake:[plain(159, 158, 70)]}],
    ['różnica 0,06 kg', 'current', {intake:[plain(159, 158, 74.06)]}],
    ['inny identyfikator', 'current', {intake:[{...now, uid:'m-other'}]}],
    ['inny dzień', 'current', {intake:[{...now, dateISO:'2026-09-01'}]}],
    ['inna wizyta', 'current', {intake:[{...now, visitId:'00000000-0000-4000-8000-000000000099'}]}],
    ['inna wizyta, a wiersz „Wzrastania” swojej wizyty nie podaje', 'current', {user:{measurementUid:own}, growth:[...older(), {...now, uid:own, dateISO:'2026-09-20'}], intake:[{...now, visitId:'00000000-0000-4000-8000-000000000099'}]}],
    ['wcześniejszy pomiar bez numeru wizyty, a wiersz spożycia z numerem', '156|', {growth:pastGrowth, intake:[past({visitId:'00000000-0000-4000-8000-000000000099'}), now]}],
    ['wiersz punktu GH', 'current', {intake:[{...now, ghId:'gh-1', ghSync:true}]}],
    ['ten sam pomiar także we „Wzrastaniu”', 'current', {growth:[...older(), {...now, uid:'m-past', dateISO:'2026-09-05'}]}],
    ['kilka pomiarów spożycia z miesiąca wcześniejszego pomiaru', '156|', {growth:pastGrowth, intake:[past(), plain(156, 157.5, 45), now]}],
    ['punkt GH bez identyfikatora z wcześniejszym pomiarem', '156|', {growth:pastGrowth, intake:[past(), now], ghTherapyPoints:[{id:'gh-1', ageYears:13, ageMonths:0, height:158, weight:46}]}],
    ['dwa takie pomiary we „Wzrastaniu”', '156|', {growth:[...pastGrowth, past({uid:'m-twin', dateISO:'2026-06-20'})], intake:[past(), now]}],
  ])('%s', async (_, key, setup) => {
    const payload = visit(setup), intake = structuredClone(payload.intake.history);
    const h = await chart(payload), item = key === 'current' ? await h.current() : (await h.d.v.listPatientTimelineEvents(h.patientId)).find(e => e.rowRef?.uid === 'm-past');
    expect(item.rowRef.intakeCopy).toBe('other');
    await h.edit(item, {weight:44});
    expect((await h.head()).intake.history).toEqual(intake);
    const next = key === 'current' ? await h.current() : (await h.d.v.listPatientTimelineEvents(h.patientId)).find(e => e.rowRef?.uid === 'm-past');
    await h.remove(next);
    expect((await h.head()).intake.history).toEqual(intake);
  });

  it('punkt GH zapisany z tego pomiaru nie jest drugą kopią i zostaje razem ze swoim wierszem', async () => {
    const mirror = {...now, uid:own, ghId:'gh-1', ghSync:true};
    const payload = visit({growth:[...older(), {...mirror}], intake:[...older(), now, mirror], ...gh({measurementUid:own})});
    const {current, edit, head} = await chart(payload);
    const item = await current();
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edit(item, {weight:47});
    const saved = await head();
    expect(saved.intake.history).toEqual([...older(), {...now, weight:47}, mirror]);
    expect(saved.ghTherapyPoints).toEqual(payload.ghTherapyPoints);
  });

  // DocPro i starsze wersje zapisują punkt bez identyfikatora pomiaru. Wiersz bez dopisków zapisał jednak formularz.
  it.each([['bez wiersza w spożyciu', []], ['z wierszem w spożyciu', [{...now, ghId:'gh-1', ghSync:true}]]])('punkt GH bez identyfikatora nie zasłania własnego pomiaru wizyty (%s)', async (_, mirror) => {
    const payload = visit({intake:[...older(), now, ...mirror], ...gh()});
    const {current, edit, remove, head} = await chart(payload), item = await current();
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edit(item, {weight:47});
    expect((await head()).intake.history).toEqual([...older(), {...now, weight:47}, ...mirror]);
    await remove(await current());
    expect((await head()).intake.history).toEqual([...older(), ...mirror]);
    expect((await head()).ghTherapyPoints).toEqual(payload.ghTherapyPoints);
  });

  it('punkt GH zapisany z wcześniejszego pomiaru (wspólny identyfikator) nie jest drugą kopią', async () => {
    const h = await chart(visit({growth:pastGrowth, intake:[past(), now], ghTherapyPoints:[{id:'gh-1', ageYears:13, ageMonths:0, height:158, weight:46, measurementUid:'m-past'}]}));
    const item = await h.event(ref => ref.uid === 'm-past');
    expect(item.rowRef.intakeCopy).toBe('copy');
    await h.edit(item, {weight:44});
    expect((await h.head()).intake.history).toEqual([{...past(), weight:44}, now]);
  });

  it('sam wiersz punktu GH z identyfikatorem pomiaru zostaje, a okno o tym mówi', async () => {
    const mirror = {...now, uid:own, ghId:'gh-1', ghSync:true}, payload = visit({growth:[...older(), {...mirror}], intake:[...older(), mirror], ...gh({measurementUid:own})});
    const {current, edit, head} = await chart(payload), item = await current();
    expect(item.rowRef.intakeCopy).toBe('other');
    await edit(item, {weight:47});
    expect((await head()).intake.history).toEqual([...older(), mirror]);
  });

  it('odwołanie bez informacji z Karty nie zmienia kopii bez identyfikatora', async () => {
    const {d, patientId, head} = await chart(visit({growth:pastGrowth, intake:[...older(), past(), now]}));
    await d.v.updateMeasurementRow(patientId, {uid:'m-past'}, {weight:45});
    expect((await head()).advanced.data.measurements[2].weight).toBe(45);
    expect((await head()).intake).toEqual({pal:'1.6', history:[...older(), past(), now], estKcalPerDay:4569});
  });
});

describe('K13 w Karcie • usunięcie bieżącego pomiaru', () => {
  it.each([['bez identyfikatora', {}], ['z identyfikatorem', {uid:'m-past', dateISO:'2026-06-17'}]])('kopia awansowanego pomiaru %s zostaje jedna', async (_, copy) => {
    const {current, remove, head} = await chart(visit({growth:[...older(), past({uid:'m-past', dateISO:'2026-06-17'})], intake:[...older(), past(copy), plain(159, 158, 74)]}));
    await remove(await current());
    const saved = await head();
    expect(saved.user).toMatchObject({age:13, ageMonths:0, height:158, weight:46, measurementUid:'m-past', measuredAtISO:'2026-06-17'});
    expect(saved.intake).toEqual({pal:'1.6', history:[...older(), past(copy)], estKcalPerDay:null});
  });
});

describe('K13 w Karcie • pomiar bieżący z kopią połączoną i drugą, zapisaną przez formularz', () => {
  // Tak wygląda zapis, gdy awansowany pomiar miał w spożyciu wspólny identyfikator, a potem zapisano wizytę ponownie.
  const row = {uid:'m-past', dateISO:'2026-06-17'};
  const promoted = () => visit({user:{ageMonths:0, weight:46, measuredAtISO:'2026-06-17', measurementUid:'m-past'},
    growth:[...older(), past(row)], intake:[...older(), past(), past(row)]});
  it('korekta zmienia obie', async () => {
    const {current, edit, head} = await chart(promoted()), item = await current();
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edit(item, {weight:44});
    expect((await head()).intake.history).toEqual([...older(), {...past(), weight:44}, {...past(row), weight:44}]);
  });
  it('niezależny wiersz z dniem zostaje', async () => {
    const payload = promoted(); payload.intake.history = [...older(), past(row), past({dateISO:row.dateISO})];
    const {current, edit, head} = await chart(payload);
    await edit(await current(), {weight:44});
    expect((await head()).intake.history).toEqual([...older(), {...past(row), weight:44}, past({dateISO:row.dateISO})]);
  });
  it('usunięcie zabiera obie', async () => {
    const {current, remove, head} = await chart(promoted());
    await remove(await current());
    expect((await head()).intake.history).toEqual(older());
  });
});

describe('K13 w Karcie • „Sprawdź pomiary”', () => {
  it('przed rozstrzygnięciem dawnych wpisów Karta nie zmienia ani pomiaru, ani kopii', async () => {
    const {current, edit, remove, head} = await chart(visit({growthHistoryReviewRequired:true})), before = await head();
    await expect(edit(await current(), {weight:47})).rejects.toMatchObject({code:'MEASUREMENT_AMBIGUOUS'});
    await expect(remove(await current())).rejects.toMatchObject({code:'MEASUREMENT_AMBIGUOUS'});
    expect(await head()).toEqual(before);
  });
});

describe('K13 w Karcie • zdanie przed zatwierdzeniem', () => {
  const note = new Function(wytnijFunkcje(zrodlo('vilda_auth_ui.js'), 'measurementCopyNote') + ';return measurementCopyNote')();
  it.each([
    ['copy', false, 'Poprawka obejmie też ten pomiar w historii pomiarów (Spożycie, wykresy).'],
    ['copy', true, 'Zniknie też z historii pomiarów (Spożycie, wykresy).'],
    ['other', false, 'Historia pomiarów (Spożycie, wykresy) ma w tym wieku kilka pomiarów, inny pomiar albo punkt GH, więc poprawka obejmie tylko ten pomiar.'],
    ['other', true, 'Historia pomiarów (Spożycie, wykresy) ma w tym wieku kilka pomiarów, inny pomiar albo punkt GH, więc usunięcie obejmie tylko ten pomiar.'],
    ['none', false, ''], [undefined, true, ''],
  ])('%s, usunięcie: %s', (intakeCopy, removal, text) => expect(note({intakeCopy}, removal)).toBe(text));
});

describe('K13 w Karcie • Free', () => {
  it('ta sama reguła dla kopii zapisanej przez formularz', async () => {
    const {current, edit, head} = await chart(visit({growth:[], growthBasic:{data:{measurements:older()}}}), 'free');
    const item = await current();
    expect(item.rowRef.intakeCopy).toBe('copy');
    await edit(item, {weight:47});
    expect((await head()).intake).toEqual({pal:'1.6', history:[...older(), plain(159, 158, 47)], estKcalPerDay:null});
  });
});

describe('K13 w Karcie • dwa urządzenia tego samego konta', () => {
  let clock = Date.parse('2026-10-20T09:00:00Z');
  const later = () => vi.setSystemTime(clock += 60e3);
  async function pair() {
    vi.useFakeTimers({toFake:['Date']}); later();
    const devices = [];
    for (const label of ['A', 'B']) {
      const d = await urzadzenie({krypto:false});
      d.v.lock('manual'); d.v.setStorageAdapter(d.v.createInMemoryAdapter());
      await profilTegoSamegoKonta(d.win, 'Kopia#Karty!2026aa', {label, iterations:1000});
      d.win.VildaGrowthMode = mode('pro'); devices.push(d);
    }
    const [a, b] = devices, {patientId} = await a.v.savePatient(visit(), {dedup:false});
    await sync(a, b);
    return {a:card(a, patientId), b:card(b, patientId)};
  }
  async function sync(from, to) {
    later();
    const {credential, ...copy} = structuredClone(await from.v.exportSyncPayload());
    await to.v.mergeSyncPayload(copy); later();
  }
  const both = async ({a, b}, first, second) => { await sync(first.d, second.d); await sync(second.d, first.d); await sync(first.d, second.d);
    const heads = [await a.head(), await b.head()]; expect(heads[0]).toEqual(heads[1]); return heads[0]; };

  it.each([['a', 'b'], ['b', 'a']])('korekta na jednym nie cofa się po scaleniu z dawną kopią (najpierw %s)', async (first, second) => {
    const p = await pair();
    await p.a.edit(await p.a.current(), {weight:47});
    expect(await both(p, p[first], p[second])).toMatchObject({user:{weight:47}, intake:{history:[...older(), plain(159, 158, 47)], estKcalPerDay:null}});
  });
  it('usunięty pomiar nie wraca do spożycia', async () => {
    const p = await pair();
    await p.a.remove(await p.a.current());
    expect((await both(p, p.b, p.a)).intake).toMatchObject({history:older(), estKcalPerDay:null});
  });
  it('dwie różne korekty: pomiar i jego kopia pochodzą z tej samej wersji', async () => {
    const p = await pair();
    await p.a.edit(await p.a.current(), {weight:47}); later();
    await p.b.edit(await p.b.current(), {weight:48});
    const saved = await both(p, p.a, p.b);
    expect([47, 48]).toContain(saved.user.weight);
    expect(saved.intake.history.at(-1).weight).toBe(saved.user.weight);
  });
});
