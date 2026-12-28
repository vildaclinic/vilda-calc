// Pomiary z dzieciństwa w wizycie osoby dorosłej: zapis przez prawdziwy sejf i prawdziwy moduł formularza.
// Dane wyłącznie fikcyjne.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sprzatnij } from './sesja-zapisu-uprzaz.mjs';
import { HIST, clone, edit, encounter, env, open, plain, pro, save, saved, setAge } from './dorosly-wizyta-uprzaz.mjs';

afterEach(sprzatnij);

const ODMOWA = 'Dane tego samego pomiaru różnią się.';
const uuid = () => globalThis.crypto.randomUUID();
const osoba = (age, ageMonths, over) => ({ firstName: 'Joanna', lastName: 'Fikcyjny', sex: 'F', age, ageMonths, height: 165, weight: 58, ...over });
const wizyta = dzien => ({ version: 1, visitId: uuid(), clinicalDateISO: dzien, createdAtISO: new Date().toISOString(), origin: 'explicit' });
const zapis = (user, visit, wiersze, kopie) => ({ name: 'Fikcyjny Joanna', user, ...(visit ? { visit } : {}),
  advanced: { name: '', boneAgeYears: null, motherHeight: null, fatherHeight: null, data: { measurements: clone(wiersze) } },
  intake: { history: clone(kopie) }, zscore: { dataSource: 'OLAF' } });
const pomiary = p => p?.advanced?.data?.measurements ?? null;
// Wzrost tego samego pomiaru: [„Wzrastanie”, „Spożycie”].
const wzrost = (p, uid) => [pomiary(p)?.find(r => r.uid === uid)?.height ?? null, p?.intake?.history?.find(r => r.uid === uid)?.height ?? null];
const zmienione = (uid, change) => HIST.map(plain).map(r => r.uid === uid ? { ...r, ...change } : r);
const ROZNE = zmienione('m-3', { height: 142 });
const CZTERY = ['m-1', 'm-2', 'm-3', 'm-4'];

// Tabela „Wzrastania” w nowej wizycie: na stronie ma wiersze poprzedniej wizyty, a bez nich uzupełnia je sejf. Po odświeżeniu jest pusta.
let wierszeFormularza = [];
// Formularz z wierszami w obu tabelach łączy zgodne kopie, więc poprawka i „×” w „Spożyciu” zmieniają obie.
const wTabelach = (h, uid, change) => { edit(h, uid, change); const row = h.table.find(r => r.uid === uid); if (row) Object.assign(row, change); };
const usunWTabelach = (h, uid) => { for (const list of [h.win.intakeHistory, h.intakeDom, h.table]) { const i = list.findIndex(r => r.uid === uid); if (i >= 0) list.splice(i, 1); } h.api.forgetVisitGrowthRow(uid); };
// Wizyta z 17 l. 11 mies. w sejfie i otwarta „Nowa wizyta” w wieku 18 l. 6 mies.
async function nowa({ kopie = HIST.map(plain), wiek = [18, 6], przed = [17, 11] } = {}) {
  const { win, v } = await pro();
  const { patientId } = await v.savePatient(zapis(osoba(...przed, { measuredAtISO: '2026-05-17' }), wizyta('2026-05-17'), HIST, kopie), { dedup: false });
  const source = await v.getLatestSnapshot(patientId), storage = new Map();
  const start = () => env({ model: win.VildaGrowthHistory, vault: v, patientId, storage, age: wiek[0], ageMonths: wiek[1] });
  const h = start();
  open(h, source.payload);
  const { visitId } = h.win.VildaVisitContext.beginNew({ patientId });
  h.win.intakeHistory = clone(kopie); h.intakeDom = clone(kopie); h.table = clone(wierszeFormularza);
  // Otwarcie karty wpisało wiek z poprzedniej wizyty. Lekarz podaje dzisiejszy wiek i masę.
  setAge(h, ...wiek); h.fields.get('weight').value = '60';
  await encounter(h, v, patientId, { source, visitId });
  // Odświeżenie strony: nowy moduł, ta sama sesja karty, szkic i zapamiętany rekord źródłowy.
  const f5 = async old => {
    const szkic = clone(old.api.collectUserData()), n = start();
    open(n, szkic, { saved: source.payload });
    await encounter(n, v, patientId, { source, visitId });
    return n;
  };
  return { h, f5, v, patientId, stan: () => saved(v, patientId, visitId) };
}

// Zapisana wizyta otwarta przez „Edytuj wizytę”.
async function edycja({ wiersze = HIST, kopie = wiersze.map(plain), wiek = [18, 6], tozsamosc = true } = {}) {
  const { win, v } = await pro();
  const { patientId } = await v.savePatient(zapis(osoba(...wiek, { measuredAtISO: '2026-12-01' }), tozsamosc && wizyta('2026-12-01'), wiersze, kopie), { dedup: false });
  const [row] = await v.getPatientVisits(patientId), source = await v.getLatestSnapshot(patientId);
  const h = env({ model: win.VildaGrowthHistory, vault: v, patientId, age: wiek[0], ageMonths: wiek[1] });
  open(h, row.payload);
  if (wiek[0] < 18) { h.table = clone(wiersze); h.win.advancedGrowthData = { measurements: clone(wiersze) }; }
  await encounter(h, v, patientId, { mode: 'edit', source, visitId: row.visitId });
  return { h, v, patientId, stan: () => saved(v, patientId, row.visitId) };
}

describe.each([['bez wierszy w formularzu', []], ['z wierszami w formularzu', HIST]])('pierwszy zapis nowej wizyty osoby dorosłej, %s', (_, wiersze) => {
  beforeEach(() => { wierszeFormularza = wiersze; });
  afterEach(() => { wierszeFormularza = []; });
  it(wiersze.length ? 'nowa poprawka i „×” w „Spożyciu” obejmują obie kopie' : 'nowa poprawka w „Spożyciu” wstrzymuje zapis i nic nie zostaje zapisane', async () => {
    const w = await nowa(); wTabelach(w.h, 'm-3', { height: 142 });
    expect(w.h.api.collectUserData().user).toMatchObject({ age: 18, ageMonths: 6 });
    if (wiersze.length) usunWTabelach(w.h, 'm-1');
    const r = await save(w.h);
    if (wiersze.length) {
      expect(r).toMatchObject({ saved: true }); const p = await w.stan();
      expect(wzrost(p, 'm-3')).toEqual([142, 142]); for (const list of [pomiary(p), p.intake.history]) expect(list.map(x => x.uid)).toEqual(['m-2', 'm-3', 'm-4']);
      return;
    }
    expect(r.saved).toBe(false); expect(r.alert).toContain(ODMOWA); expect(await w.stan()).toBeUndefined();
  });
  // Wyjątek opisany w ALGORITHMS.md: pusta lista wygląda dla ochrony sejfu jak utrata historii, nie jak jej usunięcie.
  // P-BRAMA-WIEK-DZIEN: tabela z formularza cofnęłaby poprawkę, więc okno pyta.
  if (wiersze.length) it('pomiar poprawiony w drugim oknie zostaje w obu historiach', async () => {
    for (const zmiana of [{ weight: 34 }, { ageMonths: 118, ageYears: 118 / 12 }]) {
      const w = await nowa(), drugie = clone((await w.v.getLatestSnapshot(w.patientId)).payload), pytania = [];
      for (const rows of [pomiary(drugie), drugie.intake.history]) Object.assign(rows.find(r => r.uid === 'm-3'), zmiana);
      await w.v.savePatient(drugie, { patientId: w.patientId, dedup: false });
      w.v.setSaveConflictResolver(async pytanie => { pytania.push(...pytanie.foreign.map(item => [item.rodzaj, item.pomiar.uid])); return 'scal'; });
      expect(await save(w.h)).toMatchObject({ saved: true });
      const po = await w.stan();
      expect(pytania).toEqual([['zmieniony', 'm-3']]);
      for (const rows of [pomiary(po), po.intake.history]) expect(rows.find(r => r.uid === 'm-3')).toMatchObject(zmiana);
      expect(pomiary(po).map(r => r.uid)).toEqual(expect.arrayContaining(CZTERY));
    }
  });

  it('„×” przy wszystkich pomiarach: „Spożycie” zostaje puste, a „Wzrastanie” z poprzedniej wizyty przywraca sejf', async () => {
    const w = await nowa(); for (const uid of CZTERY) usunWTabelach(w.h, uid);
    expect(await save(w.h)).toMatchObject({ saved: true }); const p = await w.stan();
    expect([p.intake.history, pomiary(p).map(r => r.uid)]).toEqual([[], CZTERY]);
  });
  it('dawna różnica kopii nie wstrzymuje zapisu; obie wartości zostają, a nowa poprawka po zapisie trafia do obu', async () => {
    const w = await nowa({ kopie: ROZNE });
    expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([141, 142]);
    expect((await w.stan()).user).toMatchObject({ age: 18, ageMonths: 6, weight: 60 });
    await w.h.adopt(); w.h.fields.get('weight').value = '61';
    expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([141, 142]);
    expect((await w.stan()).user.weight).toBe(61);
    await w.h.adopt(); edit(w.h, 'm-3', { height: 143 });
    expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([143, 143]);
  });
  it('dawna różnica i nowa poprawka tej samej kopii wstrzymują zapis; wartość zgodna ze „Wzrastaniem” go odblokowuje', async () => {
    const w = await nowa({ kopie: ROZNE }); edit(w.h, 'm-3', { height: 143 });
    const r = await save(w.h); expect(r.saved).toBe(false); expect(r.alert).toContain(ODMOWA);
    edit(w.h, 'm-3', { height: 141 });
    expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([141, 141]);
  });
  it('dawna różnica samego dnia pomiaru nie wstrzymuje zapisu', async () => {
    const w = await nowa({ kopie: zmienione('m-3', { dateISO: '2018-06-18' }) });
    expect(await save(w.h)).toMatchObject({ saved: true });
  });
  it('dwie różne kopie z poprzedniej wizyty: po „×” przy jednej zapis przechodzi, druga i zachowany pomiar zostają', async () => {
    const w = await nowa({ kopie: [...HIST.map(plain), { ...plain(HIST[2]), height: 142 }] });
    for (const list of [w.h.win.intakeHistory, w.h.intakeDom]) list.splice(2, 1);
    expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([141, 142]);
  });
  it('u dziecka dawna różnica nadal wstrzymuje zapis', async () => {
    const w = await nowa({ kopie: ROZNE, wiek: [17, 11], przed: [17, 6] });
    w.h.win.advancedGrowthData = { measurements: clone(HIST) };
    const r = await save(w.h); expect(r.saved).toBe(false); expect(r.alert).toContain(ODMOWA);
  });
});

describe.each([['bez wierszy w formularzu', []], ['z wierszami w formularzu', HIST]])('odświeżenie strony przed pierwszym zapisem nowej wizyty, %s', (_, wiersze) => {
  beforeEach(() => { wierszeFormularza = wiersze; });
  afterEach(() => { wierszeFormularza = []; });
  for (const [kiedy, przed] of [['przed odświeżeniem', true], ['po odświeżeniu', false]]) it('nowa poprawka ' + kiedy + (wiersze.length ? ' i „×” obejmują obie kopie' : ' wstrzymuje zapis, powrót do zapisanej wartości go odblokowuje'), async () => {
    const w = await nowa(), zmien = h => { wTabelach(h, 'm-3', { height: 142 }); if (wiersze.length) usunWTabelach(h, 'm-1'); };
    if (przed) zmien(w.h);
    const n = await w.f5(w.h); if (!przed) zmien(n);
    const r = await save(n);
    if (wiersze.length) {
      expect(r).toMatchObject({ saved: true }); const p = await w.stan();
      expect(wzrost(p, 'm-3')).toEqual([142, 142]); for (const list of [pomiary(p), p.intake.history]) expect(list.map(x => x.uid)).toEqual(['m-2', 'm-3', 'm-4']);
      return;
    }
    expect(r.saved).toBe(false); expect(r.alert).toContain(ODMOWA); expect(await w.stan()).toBeUndefined();
    edit(n, 'm-3', { height: 141 });
    expect(await save(n)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([141, 141]);
  });
  it('zapis bez poprawek i późniejsza korekta masy zachowują cztery pomiary', async () => {
    const w = await nowa(), n = await w.f5(w.h);
    expect(await save(n)).toMatchObject({ saved: true }); expect(pomiary(await w.stan()).map(r => r.uid)).toEqual(CZTERY);
    await n.adopt(); n.fields.get('weight').value = '61';
    expect(await save(n)).toMatchObject({ saved: true });
    expect(pomiary(await w.stan()).map(r => r.uid)).toEqual(CZTERY); expect((await w.stan()).user.weight).toBe(61);
  });
  it('dawna różnica kopii nie wstrzymuje zapisu', async () => {
    const w = await nowa({ kopie: ROZNE }), n = await w.f5(w.h);
    expect(await save(n)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([141, 142]);
  });
});

describe('granica 18 lat w otwartej wizycie', () => {
  it('dawna różnica i poprawka w tabeli, potem 18 lat: zapis przechodzi z poprawką', async () => {
    const w = await edycja({ kopie: ROZNE, wiek: [17, 11] });
    for (const list of [w.h.table, w.h.win.advancedGrowthData.measurements]) list.find(r => r.uid === 'm-3').height = 140;
    const r = await save(w.h); expect(r.saved).toBe(false); expect(r.alert).toContain(ODMOWA); // poniżej 18 lat jak dotąd
    setAge(w.h, 18, 0); w.h.win.advancedGrowthData = null;
    expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([140, 142]);
  });
  it('jedyny pomiar usunięty „×” w tabeli nie wraca po 18 latach, choć w „Spożyciu” została jego sprzeczna kopia', async () => {
    const jeden = [HIST[2]], w = await edycja({ wiersze: jeden, kopie: [{ ...plain(HIST[2]), height: 142 }], wiek: [17, 11] });
    w.h.table = []; w.h.win.advancedGrowthData = { measurements: [] }; w.h.api.forgetVisitGrowthRow('m-3');
    setAge(w.h, 18, 0); w.h.win.advancedGrowthData = null;
    expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([null, 142]);
  });
  it('po obniżeniu wieku poniżej 18 lat sprzeczność widoczna w formularzu wstrzymuje zapis', async () => {
    const w = await edycja(); setAge(w.h, 17, 11);
    w.h.table = [{ ...HIST[2], height: 143 }]; w.h.win.advancedGrowthData = { measurements: clone(w.h.table) };
    const r = await save(w.h);
    expect(r.saved).toBe(false); expect(r.alert).toContain(ODMOWA); expect(wzrost(await w.stan(), 'm-3')).toEqual([141, 141]);
  });
  it('po obniżeniu wieku poprawka w „Spożyciu” przy dawnej różnicy dnia trafia do obu kopii', async () => {
    const w = await edycja({ kopie: zmienione('m-3', { dateISO: '2018-06-18' }) }); setAge(w.h, 17, 11);
    w.h.win.advancedGrowthData = { measurements: [] }; edit(w.h, 'm-3', { height: 142 });
    expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrost(await w.stan(), 'm-3')).toEqual([142, 142]);
    expect(pomiary(await w.stan()).find(r => r.uid === 'm-3')).toMatchObject({ boneAgeYears: 9.5, arrowComment: 'Uwaga fikcyjna' });
  });
});

describe('kopie i starsze zapisy', () => {
  // Druga kopia o tym samym identyfikatorze może powstać w otwartym formularzu albo być już w zapisanej wizycie.
  const usunJedna = (h, uid = 'm-3') => { for (const list of [h.win.intakeHistory, h.intakeDom]) list.splice(list.findIndex(r => r.uid === uid), 1); h.api.forgetVisitGrowthRow(uid); };
  const wzrosty = p => [pomiary(p), p.intake.history].map(list => list.filter(r => r.uid === 'm-3').map(r => r.height));
  for (const [nazwa, druga, wZapisie] of [['równa, dodana w formularzu', {}, false], ['równa, z zapisanej wizyty', {}, true], ['inna, z zapisanej wizyty', { height: 142 }, true]]) {
    const otwarta = async () => {
      const kopia = { ...plain(HIST[2]), ...druga }, w = await edycja({ kopie: [...HIST.map(plain), ...(wZapisie ? [kopia] : [])] });
      if (!wZapisie) for (const list of [w.h.win.intakeHistory, w.h.intakeDom]) list.push(clone(kopia));
      return w;
    };
    it('druga kopia (' + nazwa + '): „×” przy jednej zostawia pomiar, „×” przy obu usuwa go w tym samym zapisie', async () => {
      const w = await otwarta(), widoczne = () => w.h.api.collectUserData().advanced.data.measurements.map(r => r.uid);
      expect(widoczne()).toEqual(CZTERY);
      usunJedna(w.h); expect(widoczne()).toEqual(CZTERY);
      expect(w.h.api.collectUserData().advanced.data.measurements.find(r => r.uid === 'm-3').height).toBe(141);
      usunJedna(w.h); expect(widoczne()).toEqual(['m-1', 'm-2', 'm-4']);
      expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrosty(await w.stan())).toEqual([[], []]);
    });
    it('druga kopia (' + nazwa + '): po „×” przy jednej poprawka pozostałej trafia też na zachowany pomiar', async () => {
      const w = await otwarta(); usunJedna(w.h); edit(w.h, 'm-3', { height: 143 });
      expect(await save(w.h)).toMatchObject({ saved: true }); expect(wzrosty(await w.stan())).toEqual([[143], [143]]);
    });
  }
  for (const gdzie of ['na liście', 'na ekranie, zanim lista się przeliczy'])
    it('kopia przejęta w tej wizycie przez punkt GH (' + gdzie + ') nie zmienia zachowanego pomiaru', async () => {
      const w = await edycja(); edit(w.h, 'm-3', { ghId: 'gh-fikcyjny', ghSync: true, height: 142 });
      if (gdzie !== 'na liście') w.h.win.intakeHistory = null;
      expect(await save(w.h)).toMatchObject({ saved: true }); expect(pomiary(await w.stan())).toEqual(HIST);
    });
  it('„×” przy pomiarze z punktu GH nie usuwa ręcznego pomiaru o tym samym identyfikatorze', async () => {
    const w = await edycja({ kopie: zmienione('m-3', { ghId: 'gh-fikcyjny' }) }); usunJedna(w.h);
    expect(w.h.api.collectUserData().advanced.data.measurements.map(r => r.uid)).toEqual(CZTERY);
  });
  it('wyczyszczone pole w „Spożyciu”: masa znika też z zachowanego pomiaru, poprawka wieku w tym samym wierszu przechodzi, a wyczyszczony wiek zostaje', async () => {
    const w = await edycja();
    // Lista „Spożycia” pomija niepełny wiersz, ale wiersz nadal jest na ekranie.
    for (const [uid, change] of [['m-1', { ageMonths: 85, weight: null }], ['m-2', { ageMonths: null }], ['m-3', { weight: null }], ['m-4', { ageMonths: null, weight: null }]]) {
      w.h.win.intakeHistory = w.h.win.intakeHistory.filter(r => r.uid !== uid); Object.assign(w.h.intakeDom.find(r => r.uid === uid), change);
    }
    for (const proba of ['korekta', 'kolejny zapis']) {
      expect(await save(w.h), proba).toMatchObject({ saved: true });
      expect(pomiary(await w.stan()), proba).toEqual([{ ...HIST[0], ageMonths: 85, ageYears: 85 / 12, weight: null }, HIST[1], { ...HIST[2], weight: null }, { ...HIST[3], weight: null }]);
      await w.h.adopt();
    }
  });
  for (const [nazwa, rob] of [['poprawka jednej z dwóch kopii', h => { h.intakeDom.find(r => r.uid === 'm-2').height = 136; }], ['„×” przy jednej z dwóch kopii', h => usunJedna(h, 'm-2')]])
    it('odczyt formularza, zanim lista „Spożycia” się przeliczy, bierze poprawkę z ekranu; ' + nazwa + ' nie zmienia zachowanego pomiaru', async () => {
      const w = await edycja({ kopie: [...HIST.map(plain), plain(HIST[1])] });
      rob(w.h); edit(w.h, 'm-3', { height: 142 }); w.h.win.intakeHistory = null;
      expect(await save(w.h)).toMatchObject({ saved: true });
      expect(pomiary(await w.stan())).toEqual([HIST[0], HIST[1], { ...HIST[2], height: 142 }, HIST[3]]);
    });
  for (const [nazwa, wiersze] of [['bez identyfikatorów pomiarów', HIST.map(({ uid, dateISO, ...r }) => r)], ['z identyfikatorami pomiarów', HIST]]) it('starszy zapis bez tożsamości wizyty, ' + nazwa + ': dwie korekty zachowują pomiary', async () => {
    const w = await edycja({ wiersze, tozsamosc: false });
    for (const masa of [61, 62]) {
      w.h.fields.get('weight').value = String(masa);
      expect(await save(w.h)).toMatchObject({ saved: true });
      const [row, ...inne] = await w.v.getPatientVisits(w.patientId);
      expect(inne).toEqual([]); expect(row.payload.user.weight).toBe(masa); expect(pomiary(row.payload)).toEqual(wiersze);
      await w.h.adopt();
    }
  });
});

// Dokumentacja wskazuje, gdzie można usunąć różnicę kopii i poprawić pomiar bez kopii.
describe('poprawka i usunięcie pomiaru w Karcie', () => {
  const zgodne = HIST.map(plain), bezKopii = zgodne.filter(r => r.uid !== 'm-3'), bezUid = zgodne.map(({ uid, ...r }) => uid === 'm-3' ? r : { uid, ...r });
  for (const [nazwa, kopie, odmowa, spozycie] of [
    ['zgodne kopie', zgodne, false, [[143], []]], ['różne wartości', ROZNE, true, [[142], [142]]], ['różny dzień', zmienione('m-3', { dateISO: '2018-06-18' }), true, [[141], [141]]],
    // „K13 w Karcie pacjenta”: jedyna kopia o tych samych liczbach zmienia się razem z pomiarem, także bez identyfikatora.
    ['kopia bez identyfikatora', bezUid, false, [[143], []]], ['brak kopii w „Spożyciu”', bezKopii, false, [[], []]],
  ]) it(nazwa + (odmowa ? ': Karta odmawia' : ': Karta zapisuje zmianę'), async () => {
    for (const [i, rob] of [(v, id, ref) => v.updateMeasurementRow(id, ref, { height: 143, weight: 33 }), (v, id, ref) => v.deleteMeasurementRow(id, ref)].entries()) {
      const w = await edycja({ kopie }), e = (await w.v.listPatientTimelineEvents(w.patientId)).find(x => x.type === 'measurement' && x.uid === 'm-3');
      const proba = rob(w.v, w.patientId, e.rowRef), wzrosty = list => list.filter(r => r.ageMonths === 120).map(r => r.height);
      if (odmowa) await expect(proba).rejects.toMatchObject({ code: 'MEASUREMENT_AMBIGUOUS' }); else await proba;
      const po = (await w.v.getPatient(w.patientId)).snapshots[0].payload;
      expect(wzrosty(pomiary(po))).toEqual(odmowa ? [141] : [[143], []][i]); expect(wzrosty(po.intake.history)).toEqual(spozycie[i]);
    }
  });
});
