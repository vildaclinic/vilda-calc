// P-PRO-HISTORY „Odzyskanie pomiarów z wcześniejszej wizyty” (EDM pkt 51): prawdziwy sejf, dane wyłącznie fikcyjne.
import { afterEach, describe, expect, it } from 'vitest';
import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';
import { HIST, clone, plain, row } from './dorosly-wizyta-uprzaz.mjs';

afterEach(sprzatnij);
const teraz = { isCurrent: () => true };
const tryb = nazwa => ({ pro: () => nazwa === 'pro', free: () => nazwa === 'free', pending: () => nazwa === 'pending' });
const osoba = (age, ageMonths, over) => ({ firstName: 'Joanna', lastName: 'Fikcyjny', sex: 'F', age, ageMonths, height: 165, weight: 58, ...over });
const wizyta = dzien => ({ version: 1, visitId: globalThis.crypto.randomUUID(), clinicalDateISO: dzien, createdAtISO: new Date().toISOString(), origin: 'explicit' });
const zapis = (user, dzien, wiersze, kopie = wiersze.map(plain)) => ({ name: 'Fikcyjny Joanna', user, visit: wizyta(dzien),
  advanced: { name: '', boneAgeYears: null, motherHeight: null, fatherHeight: null, data: { measurements: clone(wiersze) } }, intake: { history: clone(kopie) } });
const uidy = snapshot => (snapshot.payload.advanced?.data?.measurements || []).map(r => r.uid);
const dostepne = found => found.sources.flatMap((s, source) => s.items.flatMap((item, index) => item.available ? [{ source, index }] : []));
const wiek = found => found.sources.map(s => s.items.map(i => i.row.ageMonths));

async function konto() {
  const d = await urzadzenie({ krypto: false });
  d.v.lock(); await profilTegoSamegoKonta(d.win, d.A.haslo, { label: 'Fikcyjna lekarka', iterations: 10000 });
  loadBrowserScript('vilda_tempo_wzrastania.js', d.win); d.win.VildaGrowthMode = tryb('pro'); return d;
}
const glowa = (v, id) => v.getLatestSnapshot(id);
const slad = async (v, sid) => (await v.exportSyncPayload()).patients.flatMap(p => p.snapshots).find(r => r.snapshotId === sid).payload._visitCorrection.growth.originals;
async function zmien(v, id, zmiana) {
  const g = await glowa(v, id), p = clone(g.payload); zmiana(p);
  await v.updateSnapshotPayload(id, g.snapshotId, p, { preserveSavedAt: true });
}
// Zapis sprzed poprawki: ponowny zapis wizyty osoby dorosłej wpisywał advanced.data = null. Kopie w „Spożyciu” zostawały.
const utrata = (v, id) => zmien(v, id, p => { p.advanced.data = null; });
async function karta({ strata = true, wiersze = HIST, kopie, pierwsza = () => {}, druga = () => {} } = {}) {
  const v1 = zapis(osoba(17, 11), '2026-05-17', wiersze, kopie), v2 = zapis(osoba(18, 6, { weight: 60 }), '2026-12-17', wiersze, kopie); pierwsza(v1); druga(v2);
  const d = await konto(), v = d.v, { patientId: id } = await v.savePatient(v1, { dedup: false });
  // Dwa zapisy w tej samej milisekundzie nie mają kolejności: po przypięciu starszego to on byłby ostatni.
  const pierwszy = Date.now(); while (Date.now() === pierwszy) await new Promise(resolve => { setTimeout(resolve, 1); });
  await v.savePatient(v2, { patientId: id, dedup: false });
  if (strata) await utrata(v, id);
  return { d, v, id, szukaj: () => v.getMissingGrowthHistory(id, teraz), odzyskaj: (found, choices) => v.recoverGrowthHistory(id, found.ref, choices, teraz) };
}

describe('wyszukiwanie', () => {
  it('odczyt pokazuje pomiary z wcześniejszej wizyty i niczego nie zapisuje', async () => {
    const { v, id, szukaj } = await karta(), przed = await v.exportSyncPayload(), found = await szukaj();
    // Ostatnia pozycja to pomiar samej wcześniejszej wizyty (17 lat 11 mies.), z identyfikatorem jak w Szybkiej ścieżce.
    expect(wiek(found)).toEqual([[84, 108, 120, 144, 215]]);
    expect(found).toMatchObject({ visitDateISO: '2026-12-17', sources: [{ clinicalDateISO: '2026-05-17' }] });
    expect(found.sources[0].items[2]).toMatchObject({ row: { height: 141, weight: 33, boneAgeYears: 9.5, comment: 'Uwaga fikcyjna' }, available: true, confirmed: true });
    expect((await v.exportSyncPayload()).patients).toEqual(przed.patients); expect(uidy(await glowa(v, id))).toEqual([]);
  });
  it('nie pokazuje niczego bez utraty, w Free i przy nieustalonym planie', async () => {
    const bez = await karta({ strata: false }); expect(await bez.szukaj()).toBeNull();
    const { d, szukaj } = await karta();
    for (const nazwa of ['free', 'pending']) { d.win.VildaGrowthMode = tryb(nazwa); expect(await szukaj()).toBeNull(); }
  });
  it('lista jest od 18 lat 0 mies.; miesiąc wcześniej jej nie ma', async () => {
    for (const [age, ageMonths, jest] of [[17, 11, false], [18, 0, true]]) {
      const { szukaj } = await karta({ pierwsza: p => Object.assign(p.user, { age: 17, ageMonths: 5 }), druga: p => Object.assign(p.user, { age, ageMonths }) });
      expect(!!(await szukaj())).toBe(jest);
    }
  });
  it('wizyta w koszu nie jest źródłem, także gdy trafiła tam po pokazaniu listy', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), found = await szukaj(), [, zrodlo] = await v.getPatientVisits(id);
    await v.moveVisitToTrash(id, zrodlo.visitId, { snapshotId: zrodlo.snapshotId, revision: zrodlo.rev, contentDigest: await v.visitContentDigest(zrodlo.payload), ...teraz });
    expect(await szukaj()).toBeNull(); await expect(odzyskaj(found, dostepne(found))).rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    expect(uidy(await glowa(v, id))).toEqual([]);
  });
  it('przed decyzją w „Sprawdź pomiary” listy nie ma', async () => {
    // Najnowsza wizyta straciła tabelę i ma dawny zapis podstawowy: pomiar, którego nie ma w historii PRO.
    const d = await konto(), v = d.v; delete d.win.VildaGrowthMode;
    const { patientId: id } = await v.savePatient(zapis(osoba(17, 11), '2026-05-17', HIST), { dedup: false }), szukaj = () => v.getMissingGrowthHistory(id, teraz);
    const { snapshotId } = await v.savePatient(zapis(osoba(18, 6), '2026-12-17', HIST), { patientId: id, dedup: false });
    await zmien(v, id, p => { p.advanced.data = null; p.growthBasic = { data: { measurements: [{ ageMonths: 133, height: 146, weight: 38 }] } }; });
    d.win.VildaGrowthMode = tryb('pro'); expect(await szukaj()).toBeNull();
    const { ref } = await v.getGrowthReview(id, snapshotId, teraz); await v.resolveGrowthHistory(id, ref, [{ action: 'archive', target: null }], teraz);
    expect(wiek(await szukaj())).toEqual([[84, 108, 120, 144, 215]]);
  });
  it('pomiary usunięte kolejno w dwóch następnych wizytach nie wracają z najstarszej', async () => {
    const { v, id, szukaj } = await karta({ strata: false, wiersze: HIST.slice(0, 2) }), [, { visitId }] = await v.getPatientVisits(id), pierwszej = row('m-visit-' + visitId, 215, 165, 58);
    await v.deleteMeasurementRow(id, { uid: 'm-2' }); await zmien(v, id, p => { p.advanced.data.measurements.push(pierwszej); });
    await v.savePatient(zapis(osoba(19, 0), '2027-06-17', [HIST[0], pierwszej]), { patientId: id, dedup: false }); await v.deleteMeasurementRow(id, { uid: 'm-1' });
    expect(uidy(await glowa(v, id))).toEqual([pierwszej.uid]); expect(await szukaj()).toBeNull();
  });
  describe('dwa pomiary z jednego miesiąca wieku o tych samych liczbach', () => {
    const p1 = row('m-a', 120, 141, 33, { dateISO: '2018-06-01' }), p20 = row('m-b', 120, 141, 33, { dateISO: '2018-06-20' });
    // Najnowsza wizyta straciła tabelę, a potem lekarz dopisał jeden pomiar.
    const zDopisanym = async (wiersz, wiersze = [HIST[0], p1]) => {
      const k = await karta({ wiersze }); await zmien(k.v, k.id, p => { p.advanced.data = { measurements: [clone(wiersz)] }; }); return k;
    };
    it('inny identyfikator i inny dzień: dopisany nie zastępuje dawnego, a utracone są na liście i dają się dodać', async () => {
      const { v, id, szukaj, odzyskaj } = await zDopisanym(p20), found = await szukaj();
      expect(found?.sources[0].items.map(i => [i.row.ageMonths, i.row.dateISO, i.available])).toEqual([[84, null, true], [120, '2018-06-01', true], [215, null, true]]);
      await odzyskaj(found, dostepne(found)); expect(uidy(await glowa(v, id)).filter(uid => /^m-[ab]$/.test(uid)).sort()).toEqual(['m-a', 'm-b']);
      expect(await szukaj()).toBeNull();
    });
    it.each([
      ['ten sam identyfikator z poprawionym dniem', { ...p20, uid: 'm-a' }], ['inny identyfikator, ten sam dzień', { ...p1, uid: 'm-b' }],
      ['bez dnia', { ...p20, dateISO: null }], ['bez identyfikatora', { ...p20, uid: undefined }],
    ])('%s: to nadal ten sam pomiar, więc tabela przetrwała i listy nie ma', async (_, wiersz) => {
      expect(await (await zDopisanym(wiersz)).szukaj()).toBeNull();
    });
    it('decyzja o jednym nie ukrywa drugiego', async () => {
      const { v, id, szukaj, odzyskaj } = await karta({ wiersze: [HIST[0], p1] }), found = await szukaj();
      await odzyskaj(found, [{ source: 0, index: 0 }]);
      await v.savePatient(zapis(osoba(18, 9), '2027-03-17', [HIST[0], p20]), { patientId: id, dedup: false });
      await v.savePatient(zapis(osoba(19, 0), '2027-06-17', []), { patientId: id, dedup: false }); await utrata(v, id);
      expect((await szukaj()).sources.flatMap(s => s.items.map(i => i.row)).filter(r => r.ageMonths === 120).map(r => r.dateISO)).toEqual(['2018-06-20']);
    });
  });
  it('ten sam pomiar z innym wzrostem w dwóch wcześniejszych wizytach: starszy nie jest zaznaczony, a obu naraz nie da się dodać', async () => {
    const jeden = height => [row(null, 120, height, 33)], v0 = zapis(osoba(18, 0), '2026-06-03', jeden(141), []), v1 = zapis(osoba(18, 0), '2026-06-17', jeden(142), []);
    const d = await konto(), v = d.v, { patientId: id } = await v.savePatient(v0, { dedup: false }); await v.savePatient(v1, { patientId: id, dedup: false });
    await v.savePatient(zapis(osoba(18, 6), '2026-12-17', [], []), { patientId: id, dedup: false }); await utrata(v, id);
    const found = await v.getMissingGrowthHistory(id, teraz), odzyskaj = choices => v.recoverGrowthHistory(id, found.ref, choices, teraz);
    // Obie wizyty mają ten sam własny pomiar (18 lat 0 mies.), więc jest na liście raz.
    expect(found.sources.map(s => s.items.map(i => [i.row.ageMonths, i.row.height, i.available, i.confirmed]))).toEqual([[[120, 142, true, true], [216, 165, true, true]], [[120, 141, true, false]]]);
    await expect(odzyskaj([{ source: 0, index: 0 }, { source: 1, index: 0 }])).rejects.toMatchObject({ code: 'MEASUREMENT_AMBIGUOUS' }); expect(uidy(await glowa(v, id))).toEqual([]);
    await odzyskaj([{ source: 1, index: 0 }]); expect((await glowa(v, id)).payload.advanced.data.measurements.map(r => r.height)).toEqual([141]); expect(await v.getMissingGrowthHistory(id, teraz)).toBeNull();
  });
  it('pomiar usunięty pojedynczo nie wraca na listę, także po późniejszej utracie pozostałych', async () => {
    const { v, id, szukaj } = await karta({ strata: false });
    await v.deleteMeasurementRow(id, { uid: 'm-3' }); expect(await szukaj()).toBeNull();
    const p = clone((await glowa(v, id)).payload); delete p._visitCorrection; p.visit = wizyta('2026-12-20'); p.user.weight = 62; p.timestampISO = new Date().toISOString();
    await v.savePatient(p, { patientId: id, dedup: false }); await utrata(v, id);
    expect(wiek(await szukaj())).toEqual([[84, 108, 144, 222]]);
  });
  it('usunięcie albo poprawka i utrata w tej samej wizycie: pomiar jest na liście, ale nie jest zaznaczony', async () => {
    for (const [zmiana, kopia, dostepny] of [[null, undefined, true], [{ height: 142 }, { height: 142 }, false], [{ boneAgeYears: 10 }, { boneAgeYears: 10 }, true], [{ dateISO: '2018-06-20' }, { dateISO: '2018-06-20' }, false]]) {
      const { v, id, szukaj } = await karta({ strata: false }), wpis = (await v.listPatientTimelineEvents(id)).find(e => e.uid === 'm-3').rowRef;
      await (zmiana ? v.updateMeasurementRow(id, wpis, zmiana) : v.deleteMeasurementRow(id, wpis)); await utrata(v, id);
      const items = (await szukaj()).sources[0].items; expect(items.map(i => i.confirmed)).toEqual([true, true, false, true, false]);
      expect(items[2].available).toBe(dostepny); expect(items[2].copies[0]).toEqual(kopia && expect.objectContaining(kopia));
    }
  });
  it('pomiar ze śladem usunięcia nie jest zaznaczony także wtedy, gdy w „Spożyciu” jest jego zgodna kopia', async () => {
    for (const [slad, zaznaczony] of [[true, false], [false, true]]) {
      const { v, id, szukaj } = await karta({ strata: false }), kopie = clone((await glowa(v, id)).payload.intake.history);
      await v.deleteMeasurementRow(id, { uid: 'm-3' }); expect((await glowa(v, id)).payload.removedMeasurements).toMatchObject([{ uid: 'm-3', step: 1 }]);
      await zmien(v, id, p => { p.intake.history = kopie; if (!slad) delete p.removedMeasurements; }); await utrata(v, id);
      expect((await szukaj()).sources[0].items[2]).toMatchObject({ row: { ageMonths: 120 }, available: true, confirmed: zaznaczony });
    }
  });
  it('pomiar usunięty i wpisany ponownie pod nowym identyfikatorem nie znika z listy po utracie tabeli', async () => {
    const { v, id, szukaj } = await karta({ strata: false }), dawny = (await glowa(v, id)).payload.advanced.data.measurements.find(r => r.uid === 'm-3');
    await v.deleteMeasurementRow(id, { uid: 'm-3' }); await zmien(v, id, p => { p.advanced.data.measurements.push({ ...clone(dawny), uid: 'm-9' }); });
    await utrata(v, id); const items = (await szukaj()).sources[0].items;
    expect(items.map(i => i.row.ageMonths)).toEqual([84, 108, 120, 144, 215]); expect(items[2]).toMatchObject({ available: true, confirmed: false });
  });
  it('usunięty pod innym identyfikatorem niż we wcześniejszej wizycie też nie jest zaznaczony', async () => {
    const { v, id, szukaj } = await karta({ strata: false, druga: p => { p.advanced.data.measurements.find(r => r.uid === 'm-3').uid = 'm-9'; } });
    await v.deleteMeasurementRow(id, { uid: 'm-9' }); expect((await glowa(v, id)).payload.removedMeasurements).toMatchObject([{ uid: 'm-9', step: 1 }]);
    await utrata(v, id); const { items } = (await szukaj()).sources[0];
    expect(items.map(i => [i.row.ageMonths, i.available, i.confirmed])).toEqual([[84, true, true], [108, true, true], [120, true, false], [144, true, true], [215, true, false]]);
  });
  it('usunięty i przywrócony w późniejszej wizycie jest zaznaczony jak pomiar bez śladu', async () => {
    const { v, id, szukaj } = await karta({ strata: false, wiersze: [HIST[2]] }); await v.deleteMeasurementRow(id, { uid: 'm-3' });
    await v.savePatient(zapis(osoba(19, 0), '2027-06-17', [HIST[2]]), { patientId: id, dedup: false }); expect((await glowa(v, id)).payload.removedMeasurements).toMatchObject([{ uid: 'm-3', step: 2 }]);
    await utrata(v, id); expect((await szukaj()).sources[0].items[0]).toMatchObject({ row: { ageMonths: 120 }, available: true, confirmed: true });
  });
  it('odzyskanie pomiaru ze śladem usunięcia odnotowuje, że pomiar wrócił', async () => {
    const { v, id, szukaj, odzyskaj } = await karta({ strata: false }); await v.deleteMeasurementRow(id, { uid: 'm-3' }); await utrata(v, id);
    const found = await szukaj(); await odzyskaj(found, [{ source: 0, index: 2 }]);
    const { payload } = await glowa(v, id); expect(uidy({ payload })).toEqual(['m-3']); expect(payload.removedMeasurements).toMatchObject([{ uid: 'm-3', step: 2 }]);
  });
  it('bez kopii w „Spożyciu” poprawka w tej samej wizycie nie zostawia śladu, więc nic nie jest zaznaczone', async () => {
    const { v, id, szukaj } = await karta({ strata: false, kopie: [] }), wpis = (await v.listPatientTimelineEvents(id)).find(e => e.uid === 'm-3').rowRef;
    await v.updateMeasurementRow(id, wpis, { height: 142 }); await utrata(v, id);
    expect((await szukaj()).sources[0].items.map(i => [i.available, i.confirmed])).toEqual(Array(5).fill([true, false]));
  });
  it('jedyny zapis po pierwszym zostawił wizytę bez tabeli: pomiary są zaznaczone, także bez kopii w „Spożyciu”', async () => {
    for (const data of [null, { boneAgeMonths: null }]) {
      const { v, id, szukaj } = await karta({ strata: false, kopie: [] }); await zmien(v, id, p => { p.advanced.data = data; });
      expect((await szukaj()).sources[0].items.map(i => i.confirmed)).toEqual(Array(5).fill(true));
    }
  });
  it('kopia w „Spożyciu” zniknęła albo zmieniła się w tym samym zapisie co tabela: tylko ten pomiar nie jest zaznaczony', async () => {
    for (const zmiana of [h => h.splice(2, 1), h => { h[2].height = 142; }]) {
      const { v, id, szukaj } = await karta({ strata: false, wiersze: HIST.map(({ uid, ...r }) => r) }); await zmien(v, id, p => { p.advanced.data = null; zmiana(p.intake.history); });
      expect((await szukaj()).sources[0].items.map(i => [i.available, i.confirmed])).toEqual([1, 1, 0, 1, 1].map(jest => [true, !!jest]));
    }
  });
  it('lekarz usunął kolejno wszystkie: nic nie jest zaznaczone', async () => {
    const { v, id, szukaj } = await karta({ strata: false }); for (const { uid } of HIST) await v.deleteMeasurementRow(id, { uid });
    expect((await szukaj()).sources[0].items.map(i => i.confirmed)).toEqual(Array(5).fill(false));
  });
  it('zapis bez identyfikatorów: zaznaczone tylko pomiary, których kopia została w „Spożyciu”', async () => {
    const { v, id, szukaj } = await karta({ wiersze: HIST.map(({ uid, ...r }) => r) }); expect((await szukaj()).sources[0].items.map(i => i.confirmed)).toEqual([true, true, true, true, true]);
    await zmien(v, id, p => { p.intake.history.splice(0, 1); p.intake.history[1].height = 142; }); expect((await szukaj()).sources[0].items.slice(0, 4).map(i => i.confirmed)).toEqual([false, false, false, false]);
  });
  it('pomiar samej wcześniejszej wizyty: z wiekiem kostnym i komentarzem, bez powtórzenia punktu leczenia i bez pomiaru późniejszego niż najnowsza wizyta', async () => {
    const pelny = p => { p.advanced.boneAgeYears = 16; p.advanced.boneAgeContext = { version: 1, current: { years: 16, atAgeMonths: 215, dateISO: '2026-05-17', source: 'entered' }, last: null }; Object.assign(p.advanced.data, { currentArrowEnabled: true, currentArrowComment: 'Uwaga bieżąca' }); };
    const { szukaj } = await karta({ pierwsza: pelny }); expect((await szukaj()).sources[0].items[4].row).toMatchObject({ ageMonths: 215, boneAgeYears: 16, comment: 'Uwaga bieżąca' });
    const gh = p => { p.ghTherapyPoints = [{ id: 'g1', type: 'start', ageYears: 17, ageMonths: 11, height: 165, weight: 58, dose: 0.03, dateISO: '2026-05-17' }]; };
    expect(wiek(await (await karta({ pierwsza: gh, druga: gh })).szukaj())).toEqual([[84, 108, 120, 144]]);
    const { v, id, szukaj: pozniej } = await karta({ strata: false }); await v.savePatient(zapis(osoba(18, 2), '2026-08-17', HIST), { patientId: id, dedup: false }); await utrata(v, id);
    expect(wiek(await pozniej())).toEqual([[84, 108, 120, 144]]);
  });
  it('inna wartość w najnowszej wizycie jest pokazana i nie do wyboru', async () => {
    const { v, id, szukaj, odzyskaj } = await karta();
    await zmien(v, id, p => { p.advanced.data = { measurements: [row('m-nowy', 120, 142, 33)] }; p.intake.history[0].height = 124; });
    const found = await szukaj();
    expect(found.sources[0].items.map(i => i.available)).toEqual([false, true, false, true, true]);
    expect(found.sources[0].items[2].existing[0].height).toBe(142); expect(found.sources[0].items[0].copies[0].height).toBe(124);
    await expect(odzyskaj(found, [{ source: 0, index: 2 }])).rejects.toMatchObject({ code: 'MEASUREMENT_AMBIGUOUS' });
    await odzyskaj(found, dostepne(found)); expect(uidy(await glowa(v, id))).toEqual(['m-2', 'm-nowy', 'm-4', 'm-visit-' + found.sources[0].visitId]);
  });
});

describe('zapis po potwierdzeniu', () => {
  it('dodaje tylko zaznaczone, bez innych zmian, i zapisuje skąd, kto i kiedy', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), przed = await v.getPatientVisits(id), found = await szukaj();
    await odzyskaj(found, dostepne(found).slice(1, 3));
    const [po, starsza] = await v.getPatientVisits(id), tresc = ({ advanced, _visitCorrection, _contentAtISO, _pinnedState, ...reszta }) => reszta;
    expect(po.payload.advanced.data.measurements).toEqual(HIST.slice(1, 3)); expect(tresc(po.payload)).toEqual(tresc(przed[0].payload));
    expect(po).toMatchObject({ snapshotId: przed[0].snapshotId, savedAtISO: przed[0].savedAtISO, rev: przed[0].rev + 1 }); expect(starsza).toEqual(przed[1]);
    expect(await slad(v, po.snapshotId)).toMatchObject([{ source: { patientId: id, visitId: starsza.visitId, snapshotId: starsza.snapshotId, revision: starsza.rev },
      author: v.getCurrentUser().userId, choices: ['archive', 'import', 'import', 'archive', 'archive'].map((action, target) => ({ action, target })),
      original: { visit: { clinicalDateISO: '2026-05-17' }, advanced: { data: { measurements: [...HIST, { uid: 'm-visit-' + starsza.visitId, ageMonths: 215, height: 165, weight: 58 }] } } } }]);
    expect(await szukaj()).toBeNull();
  });
  it('wybór samego pomiaru wcześniejszej wizyty jest decyzją o całej liście, także po następnej wizycie', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), found = await szukaj(); await odzyskaj(found, [{ source: 0, index: 4 }]);
    expect(uidy(await glowa(v, id))).toEqual(['m-visit-' + found.sources[0].visitId]); expect(await szukaj()).toBeNull();
    await v.savePatient(zapis(osoba(19, 0), '2027-06-17', [], []), { patientId: id, dedup: false }); expect(await szukaj()).toBeNull();
  });
  it('pomiar wcześniejszej wizyty obecny w najnowszej nie jest pokazywany drugi raz', async () => {
    const { v, id, szukaj } = await karta(), [, starsza] = await v.getPatientVisits(id);
    await zmien(v, id, p => { p.advanced.data = { measurements: [row('m-visit-' + starsza.visitId, 215, 165, 58)] }; });
    expect(wiek(await szukaj())).toEqual([[84, 108, 120, 144]]);
  });
  it('nie zapisuje niczego, gdy wizyta albo jej źródło zmieniły się od pokazania listy', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), found = await szukaj();
    await zmien(v, id, p => { p.user.weight = 70; });
    await expect(odzyskaj(found, dostepne(found))).rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    const drugie = await szukaj(); await zmien(v, id, p => { p.user.weight = 71; });
    await expect(odzyskaj(drugie, dostepne(drugie))).rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    const nowe = await szukaj(); await v.setSnapshotPinned(id, nowe.sources[0].snapshotId, true);
    await expect(odzyskaj(nowe, dostepne(nowe))).rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    expect(uidy(await glowa(v, id))).toEqual([]);
  });
  it('odzyskany, a potem usunięty w Karcie pomiar nie wraca na listę; po ponownej utracie całej tabeli wraca', async () => {
    const { v, id, szukaj, odzyskaj } = await karta({ wiersze: [HIST[2]] }), found = await szukaj(); await odzyskaj(found, dostepne(found));
    await utrata(v, id); expect(wiek(await szukaj())).toEqual([[120, 215]]); const nowe = await szukaj(); await odzyskaj(nowe, dostepne(nowe));
    for (const uid of uidy(await glowa(v, id))) await v.deleteMeasurementRow(id, { uid }); expect(uidy(await glowa(v, id))).toEqual([]); expect(await szukaj()).toBeNull();
  });
  it('po częściowej decyzji i ponownej utracie tabeli wracają na listę tylko dodane pomiary', async () => {
    for (const [wybrane, strata2] of [[[1, 2], p => { p.advanced.data = null; }], [[1, 2], p => { p.advanced.data = { boneAgeMonths: null }; }], [[4], p => { p.advanced.data = null; }]]) {
      const { v, id, szukaj, odzyskaj } = await karta(), found = await szukaj(), wiersze = wybrane.map(index => found.sources[0].items[index].row.ageMonths);
      await odzyskaj(found, wybrane.map(index => ({ source: 0, index }))); const dodane = uidy(await glowa(v, id)); await zmien(v, id, strata2);
      const nowe = await szukaj(); expect(wiek(nowe)).toEqual([wiersze]);
      await odzyskaj(nowe, dostepne(nowe)); expect(uidy(await glowa(v, id))).toEqual(dodane); expect(await szukaj()).toBeNull(); expect(await slad(v, (await glowa(v, id)).snapshotId)).toHaveLength(2);
      for (const uid of dodane) await v.deleteMeasurementRow(id, { uid }); expect(await szukaj()).toBeNull();
    }
  });
  // Następna wizyta ma tabelę poprzedniej i jej pomiar, tak jak zapisuje ją formularz. Gdy tabelę przenosi sam sejf, tego pomiaru nie ma.
  const nastepna = async (v, id, dzien = '2027-06-17', age = 19, zPomiarem = true) => {
    const { payload } = await glowa(v, id), { visitId } = payload.visit, { age: lata, ageMonths, height, weight } = payload.user;
    const wiersze = [...(payload.advanced.data?.measurements || []), ...(zPomiarem ? [row('m-visit-' + visitId, lata * 12 + ageMonths, height, weight)] : [])];
    await v.savePatient(zapis(osoba(age, 0), dzien, wiersze, payload.intake.history), { patientId: id, dedup: false });
  };
  const wpisZ = async (v, id, ageMonths) => (await v.listPatientTimelineEvents(id)).find(e => e.type === 'measurement' && e.ageMonths === ageMonths).rowRef;
  it.each([['usunięty', null], ['poprawiony', { height: 142 }]])('odzyskany pomiar %s dopiero w następnej wizycie nie wraca na listę', async (_, zmiana) => {
    for (const wiersze of [HIST, HIST.map(({ uid, ...r }) => r)]) for (const [wybrane, zPomiarem] of [[[2], true], [[2], false], [[0, 1, 2, 3, 4], true]]) {
      const { v, id, szukaj, odzyskaj } = await karta({ wiersze }), found = await szukaj(); await odzyskaj(found, wybrane.map(index => ({ source: 0, index }))); await nastepna(v, id, '2027-06-17', 19, zPomiarem);
      for (const index of wybrane) { const wpis = await wpisZ(v, id, found.sources[0].items[index].row.ageMonths); await (zmiana ? v.updateMeasurementRow(id, wpis, zmiana) : v.deleteMeasurementRow(id, wpis)); }
      expect(await szukaj()).toBeNull();
      // Usunięcie dodanego pomiaru dowodzi, że tabela przetrwała. Nie wraca więc też usunięty pomiar samej wizyty z decyzją.
      if (zPomiarem) { await v.deleteMeasurementRow(id, await wpisZ(v, id, 222)); expect(await szukaj()).toBeNull(); }
      await nastepna(v, id, '2028-06-17', 20); expect(await szukaj()).toBeNull();
    }
  });
  it.each([['wiek', { ageMonths: 121 }], ['wzrost', { height: 142 }]])('odzyskany bez identyfikatora dostaje go; %s poprawiony w następnej wizycie, a potem usunięty: listy nie ma', async (_, zmiana) => {
    const { v, id, szukaj, odzyskaj } = await karta({ wiersze: HIST.map(({ uid, ...r }) => r) }); await odzyskaj(await szukaj(), [{ source: 0, index: 2 }]);
    const { payload, snapshotId } = await glowa(v, id), [uid] = uidy({ payload }); expect(uid).toMatch(/^m-/);
    expect((await slad(v, snapshotId))[0].original.advanced.data.measurements.map(r => r.uid)).toEqual([undefined, undefined, uid, undefined, expect.any(String)]);
    await nastepna(v, id); await v.updateMeasurementRow(id, await wpisZ(v, id, 120), zmiana); expect(await szukaj()).toBeNull();
    await v.deleteMeasurementRow(id, await wpisZ(v, id, zmiana.ageMonths || 120)); expect(await szukaj()).toBeNull();
  });
  it('gdy tabelę straciła dopiero następna wizyta, dodane pomiary wracają na listę, a pominięte i usunięte nie', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), found = await szukaj(); await odzyskaj(found, [{ source: 0, index: 1 }, { source: 0, index: 2 }]);
    // Źródłem jest teraz wizyta z decyzją, więc na liście jest też jej własny pomiar (18 lat 6 mies.).
    await nastepna(v, id); await utrata(v, id); expect(wiek(await szukaj())).toEqual([[108, 120, 222]]);
    // Pomiar dopisany w niej po utracie nie znaczy, że pozostałe usunięto.
    await zmien(v, id, p => { p.advanced.data = { measurements: [row('m-nowy', 132, 146, 37)] }; }); expect(wiek(await szukaj())).toEqual([[108, 120, 222]]); await utrata(v, id);
    // Kolejna wizyta zaczyna już z tabelą, ale tych pomiarów nikt nie usunął.
    await nastepna(v, id, '2028-06-17', 20); expect(uidy(await glowa(v, id))).toHaveLength(1); expect(wiek(await szukaj())).toEqual([[108, 120, 222]]);
    const drugi = await karta(), lista = await drugi.szukaj(); await drugi.odzyskaj(lista, [{ source: 0, index: 1 }, { source: 0, index: 2 }]);
    await nastepna(drugi.v, drugi.id); await drugi.v.deleteMeasurementRow(drugi.id, { uid: 'm-2' }); await nastepna(drugi.v, drugi.id, '2028-06-17', 20); await utrata(drugi.v, drugi.id);
    expect(wiek(await drugi.szukaj())).toEqual([[120, 222, 228]]);
  });
  it('odrzuca wybór powtórzony, spoza listy i pusty wpis, bez zapisu', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), found = await szukaj(), przed = await glowa(v, id), jeden = { source: 0, index: 1 };
    for (const zly of [[jeden, { ...jeden }], [{ source: 0, index: 9 }], [{ source: 1, index: 0 }], [jeden, {}], [null]]) await expect(odzyskaj(found, zly)).rejects.toMatchObject({ code: expect.any(String) });
    expect(await glowa(v, id)).toEqual(przed); await odzyskaj(found, [jeden]); expect(uidy(await glowa(v, id))).toEqual(['m-2']);
  });
  it('„Nie dodawaj żadnego pomiaru” zapisuje tylko decyzję; lista nie wraca po następnej wizycie', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(); await odzyskaj(await szukaj(), []);
    expect(uidy(await glowa(v, id))).toEqual([]); expect(await szukaj()).toBeNull();
    const p = zapis(osoba(19, 0), '2027-06-17', [], []); p.advanced.motherHeight = 165; await v.savePatient(p, { patientId: id, dedup: false }); expect(await szukaj()).toBeNull();
  });
});

// Zmiany z grudnia 2026, które dotykają tych samych danych: kopie w „Spożyciu”, wiek kostny, punkty leczenia GH i dwa
// pomiary z jednego miesiąca wieku.
describe('po odzyskaniu działa to, co w Karcie działało przed utratą', () => {
  const os = async (v, id) => (await v.listPatientTimelineEvents(id)).filter(e => e.type === 'measurement');
  const wpis = async (v, id, ageMonths) => (await os(v, id)).find(e => e.ageMonths === ageMonths).rowRef;
  const punkt = over => p => { p.ghTherapyPoints = [{ id: 'g1', type: 'start', ageYears: 10, ageMonths: 0, height: 141, weight: 33, dose: 0.03, ...over }]; };
  const pozycja = (found, ageMonths) => found.sources[0].items.find(i => i.row.ageMonths === ageMonths);
  const bezUid = HIST.map(r => ({ ...plain(r), uid: undefined }));

  it('odzyskany pomiar można poprawić i usunąć razem z kopią w „Spożyciu”, także bez identyfikatora', async () => {
    for (const [wiersze, kopie] of [[HIST, HIST.map(plain)], [HIST, bezUid], [HIST.map(({ uid, ...r }) => r), bezUid]]) {
      const { v, id, szukaj, odzyskaj } = await karta({ wiersze, kopie }), found = await szukaj(); await odzyskaj(found, dostepne(found));
      const kopia = async () => (await glowa(v, id)).payload.intake.history.filter(r => r.ageMonths === 120).map(r => [r.height, r.weight]);
      await v.updateMeasurementRow(id, await wpis(v, id, 120), { weight: 34 }); expect(await kopia()).toEqual([[141, 34]]);
      expect((await os(v, id)).find(e => e.ageMonths === 120)).toMatchObject({ height: 141, weight: 34, boneAgeYears: 9.5 });
      await v.deleteMeasurementRow(id, await wpis(v, id, 120)); expect(await kopia()).toEqual([]);
      expect((await os(v, id)).map(e => e.ageMonths)).toEqual([222, 215, 144, 108, 84]); expect(await szukaj()).toBeNull();
    }
  });
  it('kopia z tym samym identyfikatorem i inną liczbą albo innym dniem: Karta odmówiłaby poprawki, więc pomiar nie jest do wyboru', async () => {
    const dzien = HIST.map(r => r.uid === 'm-3' ? { ...r, dateISO: '2018-06-20' } : r);
    for (const [wiersze, zmiana] of [[HIST, c => { c.weight = 32; }], [HIST, c => { c.dateISO = '2018-06-20'; }], [dzien, c => { delete c.dateISO; }]]) {
      const inna = p => zmiana(p.intake.history.find(r => r.uid === 'm-3')), bez = await karta({ strata: false, wiersze, druga: inna });
      for (const proba of [r => bez.v.updateMeasurementRow(bez.id, r, { height: 142 }), r => bez.v.deleteMeasurementRow(bez.id, r)]) {
        await expect(wpis(bez.v, bez.id, 120).then(proba)).rejects.toMatchObject({ code: 'MEASUREMENT_AMBIGUOUS' });
      }
      const { szukaj } = await karta({ wiersze, druga: inna }); expect(pozycja(await szukaj(), 120)).toMatchObject({ available: false, confirmed: false, existing: [], copies: [{ height: 141 }] });
    }
  });
  it('punkt leczenia GH z tymi samymi liczbami i odzyskany wiersz to nadal jeden pomiar', async () => {
    for (const uid of [{}, { measurementUid: 'm-3' }]) {
      const gh = punkt(uid), { v, id, szukaj, odzyskaj } = await karta({ pierwsza: gh, druga: gh }), found = await szukaj(); await odzyskaj(found, dostepne(found));
      expect((await os(v, id)).filter(e => e.ageMonths === 120)).toMatchObject([{ uid: 'm-3', height: 141, weight: 33, boneAgeYears: 9.5 }]);
    }
  });
  it('punkt leczenia GH z inną liczbą jest pokazany, a program nie dodaje drugiego pomiaru z tego wieku', async () => {
    for (const over of [{ weight: 32 }, { weight: 32, measurementUid: 'm-3' }]) {
      const gh = punkt(over), { v, id, szukaj, odzyskaj } = await karta({ pierwsza: gh, druga: gh }), found = await szukaj();
      expect(pozycja(found, 120)).toMatchObject({ available: false, existing: [{ height: 141, weight: 32, therapy: true }] });
      await odzyskaj(found, dostepne(found)); expect((await os(v, id)).filter(e => e.ageMonths === 120)).toMatchObject([{ ghId: 'g1', weight: 32 }]);
    }
  });
  it('kopia punktu leczenia w „Spożyciu” z identyfikatorem pomiaru nie jest jego innym zapisem', async () => {
    const lustro = p => { p.intake.history.push({ uid: 'm-3', ghId: 'g0', ghSync: true, ageMonths: 120, ageYears: 10, height: 141, weight: 32 }); };
    const { szukaj } = await karta({ pierwsza: lustro, druga: lustro }); expect(pozycja(await szukaj(), 120)).toMatchObject({ available: true, confirmed: true, copies: [] });
  });
  it('wiek kostny wcześniejszej wizyty, którego nie ma punkt leczenia, wraca z jej pomiarem', async () => {
    const wizytaGH = { ageYears: 17, ageMonths: 11, height: 165, weight: 58, dateISO: '2026-05-17' };
    for (const [over, source, jest] of [[{}, 'measured', true], [{ boneAge: 16 }, 'measured', false], [{}, 'legacy', false]]) {
      const gh = punkt({ ...wizytaGH, ...over }), wk = p => { gh(p); p.user.measuredAtISO = '2026-05-17'; p.advanced.boneAgeYears = 16; p.advanced.boneAgeContext = { version: 1, current: { years: 16, atAgeMonths: 215, dateISO: '2026-05-17', source }, last: null }; };
      const { v, id, szukaj, odzyskaj } = await karta({ pierwsza: wk, druga: gh }), found = await szukaj(); expect(wiek(found)).toEqual([[84, 108, 120, 144, ...(jest ? [215] : [])]]);
      await odzyskaj(found, dostepne(found)); const pomiary = (await os(v, id)).filter(e => e.ageMonths === 215); expect(pomiary).toHaveLength(1);
      expect(pomiary[0].boneAgeYears ?? null).toBe(jest || over.boneAge ? 16 : null);
    }
  });
  it('wiek kostny zapisany jako tekst jest czytany tak samo jak w całej Karcie, a zapis zostaje bez zmian', async () => {
    const wiersze = HIST.map(r => r.uid === 'm-3' ? { ...r, boneAgeYears: '9,5' } : r), kopie = wiersze.map(r => ({ ...plain(r), ...(r.uid === 'm-3' ? { boneAgeYears: 9.5 } : {}) }));
    const { v, id, szukaj, odzyskaj } = await karta({ wiersze, kopie }), found = await szukaj(); expect(pozycja(found, 120)).toMatchObject({ row: { boneAgeYears: 9.5 }, confirmed: true, copies: [] });
    await odzyskaj(found, dostepne(found)); expect((await glowa(v, id)).payload.advanced.data.measurements[2].boneAgeYears).toBe('9,5');
  });
  it('pomiar z tego samego miesiąca wieku co bieżący: do wyboru tylko z innym dniem', async () => {
    const wczesniej = p => { Object.assign(p.user, { age: 18, ageMonths: 6, measuredAtISO: '2026-12-03' }); }, dzis = p => { p.user.measuredAtISO = '2026-12-17'; };
    const { v, id, szukaj, odzyskaj } = await karta({ pierwsza: wczesniej, druga: dzis }), found = await szukaj(); expect(pozycja(found, 222).available).toBe(true);
    await odzyskaj(found, dostepne(found)); expect((await os(v, id)).filter(e => e.ageMonths === 222).map(e => [e.weight, e.dateISO]).sort()).toEqual([[58, '2026-12-03'], [60, '2026-12-17']]);
    const bezDnia = await karta({ pierwsza: wczesniej }); expect(pozycja(await bezDnia.szukaj(), 222)).toMatchObject({ available: false, existing: [{ weight: 60, therapy: false }] });
  });
  it('nowa wizyta, która od pierwszego zapisu nie ma tabeli: pomiary są zaznaczone', async () => {
    const { szukaj } = await karta({ strata: false, druga: p => { p.advanced.data = null; p.advanced.motherHeight = 165; } });
    expect((await szukaj()).sources[0].items.map(i => i.confirmed)).toEqual(Array(5).fill(true));
  });
});

describe('najnowsza wizyta zapisana w dawnym kształcie, z tabelą podstawową', () => {
  // Zapis sprzed rozdzielenia historii Free i PRO miał też growthBasic i pola kalkulatora podstawowego.
  const nowy = row(null, 218, 165, 59), dawny = (p, wiersze) => {
    p.advanced.data = wiersze.length ? { measurements: clone(wiersze) } : null;
    p.growthBasic = { data: { measurements: clone(wiersze) } }; p._vildaPersist = { byId: { toggleGrowthCalculations: true, weight: '60' } };
  };
  async function dawnaKarta(wiersze) {
    const d = await konto(), v = d.v; delete d.win.VildaGrowthMode;
    const v1 = zapis(osoba(17, 11), '2026-05-17', HIST), v2 = zapis(osoba(18, 6, { weight: 60 }), '2026-12-17', HIST);
    v1.growthBasic = { data: { measurements: clone(HIST) } };
    const { patientId: id } = await v.savePatient(v1, { dedup: false }); await v.savePatient(v2, { patientId: id, dedup: false });
    await zmien(v, id, p => dawny(p, wiersze)); d.win.VildaGrowthMode = tryb('pro');
    return { v, id, szukaj: () => v.getMissingGrowthHistory(id, teraz), odzyskaj: (found, choices) => v.recoverGrowthHistory(id, found.ref, choices, teraz) };
  }
  it.each([['bez tabeli', []], ['z nowym pomiarem bez identyfikatora', [nowy]]])('%s: dodaje zaznaczone i odkłada dawny zapis do dziennika', async (_, wiersze) => {
    const { v, id, szukaj, odzyskaj } = await dawnaKarta(wiersze), found = await szukaj(), przed = (await glowa(v, id)).payload;
    expect(wiek(found)).toEqual([[84, 108, 120, 144, 215]]);
    await odzyskaj(found, [{ source: 0, index: 1 }, { source: 0, index: 2 }]);
    const { snapshotId, payload } = await glowa(v, id), wlasne = (przed.advanced.data?.measurements || []).map(r => r.uid);
    // Pomiar z obu tabel zachowuje identyfikator, pod którym widziała go Karta (P-ZGODNA-KOPIA).
    expect(wlasne).toEqual(wiersze.map(() => expect.stringMatching(/^m-para-/)));
    expect(uidy({ payload })).toEqual(['m-2', 'm-3', ...wlasne]);
    expect(payload.advanced.data.measurements[1]).toMatchObject({ height: 141, weight: 33, boneAgeYears: 9.5 });
    expect(payload.user).toEqual(przed.user); expect(payload.visit).toEqual(przed.visit); expect(payload.intake).toEqual(przed.intake);
    expect(payload).not.toHaveProperty('growthBasic'); expect(payload._vildaPersist).toEqual({ byId: { weight: '60' } });
    const [archiwum, decyzja, ...reszta] = await slad(v, snapshotId); expect(reszta).toEqual([]);
    expect(archiwum).toMatchObject({ choices: null, source: { snapshotId }, original: { growthBasic: { data: { measurements: wiersze } } } });
    expect(decyzja.choices.map(c => c.action)).toEqual(['archive', 'import', 'import', 'archive', 'archive']); expect(await szukaj()).toBeNull();
    // Dalsza praca na tej wizycie: poprawka i usunięcie w Karcie.
    await v.updateMeasurementRow(id, (await v.listPatientTimelineEvents(id)).find(e => e.uid === 'm-3').rowRef, { weight: 34 }); await v.deleteMeasurementRow(id, { uid: 'm-2' });
    expect((await glowa(v, id)).payload.advanced.data.measurements.map(r => r.weight)).toEqual([34, ...wiersze.map(r => r.weight)]); expect(await szukaj()).toBeNull();
  });
  it('„Nie dodawaj żadnego pomiaru” zapisuje decyzję i lista nie wraca', async () => {
    const { v, id, szukaj, odzyskaj } = await dawnaKarta([nowy]); await odzyskaj(await szukaj(), []);
    const { snapshotId, payload } = await glowa(v, id); expect(payload.advanced.data.measurements.map(r => r.height)).toEqual([165]);
    expect((await slad(v, snapshotId)).map(w => w.choices && w.choices.map(c => c.action))).toEqual([null, Array(5).fill('archive')]); expect(await szukaj()).toBeNull();
  });
});

describe('wcześniejsza wizyta zapisana w dawnym kształcie, z pomiarem bez identyfikatora', () => {
  // Karta i kolejne zapisy znają taki pomiar pod identyfikatorem m-para-… (P-ZGODNA-KOPIA). Wyszukiwanie też musi.
  const jeden = [row(null, 120, 141, 33)], dawna = p => { p.growthBasic = { data: { measurements: clone(jeden) } }; };
  async function para({ kopie = [], dawnaNajnowsza = false } = {}) {
    const d = await konto(), v = d.v; delete d.win.VildaGrowthMode;
    const v1 = zapis(osoba(17, 11), '2026-05-17', jeden, kopie), v2 = zapis(osoba(18, 6, { weight: 60 }), '2026-12-17', jeden, kopie); dawna(v1); dawna(v2);
    const { patientId: id, snapshotId: s1 } = await v.savePatient(v1, { dedup: false }); await v.savePatient(v2, { patientId: id, dedup: false });
    d.win.VildaGrowthMode = tryb('pro');
    // Zwykły zapis w PRO utrwala identyfikator, pod którym Karta widzi pomiar.
    if (!dawnaNajnowsza) await zmien(v, id, p => { p.user.weight = 61; });
    const szukaj = () => v.getMissingGrowthHistory(id, teraz), wpis = async () => (await v.listPatientTimelineEvents(id)).find(e => /^m-para-/.test(e.uid)).rowRef;
    return { v, id, s1, szukaj, wpis, odzyskaj: (found, choices) => v.recoverGrowthHistory(id, found.ref, choices, teraz) };
  }
  it.each([['wiek', { ageMonths: 121 }], ['wzrost', { height: 142 }]])('poprawiony w najnowszej wizycie %s: tabela przetrwała, listy nie ma', async (_, zmiana) => {
    const { v, id, szukaj, wpis } = await para(); await v.updateMeasurementRow(id, await wpis(), zmiana);
    expect((await glowa(v, id)).payload.advanced.data.measurements).toMatchObject([zmiana]); expect(await szukaj()).toBeNull();
  });
  it('wiek poprawiony we wcześniejszej wizycie: ten sam pomiar jest w najnowszej, listy nie ma', async () => {
    const { v, id, s1, szukaj } = await para({ dawnaNajnowsza: true });
    const p = clone((await v.getPatientVisits(id)).find(w => w.snapshotId === s1).payload); expect(p.advanced.data.measurements[0].uid).toMatch(/^m-para-/);
    Object.assign(p.advanced.data.measurements[0], { ageMonths: 121, ageYears: 121 / 12 }); await v.updateSnapshotPayload(id, s1, p, { preserveSavedAt: true });
    expect(await szukaj()).toBeNull();
  });
  it('kopia w „Spożyciu” z poprawioną wartością: obie wartości widoczne, pomiar niezaznaczony', async () => {
    const { v, id, szukaj, wpis } = await para({ kopie: jeden.map(plain) }); await v.updateMeasurementRow(id, await wpis(), { height: 142 });
    expect((await glowa(v, id)).payload.intake.history).toMatchObject([{ ageMonths: 120, height: 142 }]); await utrata(v, id);
    expect((await szukaj()).sources[0].items[0]).toMatchObject({ row: { ageMonths: 120, height: 141 }, copies: [{ height: 142 }], available: true, confirmed: false });
  });
  it.each([['z identyfikatorem', true], ['bez identyfikatora', false]])('odzyskany wraca, a poprawka obejmuje jego kopię w „Spożyciu” %s', async (_, zUid) => {
    const { v, id, szukaj, wpis, odzyskaj } = await para({ kopie: jeden.map(plain) }); if (zUid) await zmien(v, id, p => { p.intake.history[0].uid = p.advanced.data.measurements[0].uid; }); await utrata(v, id);
    const found = await szukaj(); expect(found.sources[0].items[0]).toMatchObject({ available: true, confirmed: zUid }); await odzyskaj(found, [{ source: 0, index: 0 }]);
    await v.updateMeasurementRow(id, await wpis(), { weight: 34 }); const { payload } = await glowa(v, id);
    expect([payload.advanced.data.measurements, payload.intake.history].map(t => t.map(r => r.weight))).toEqual([[34], [34]]);
  });
});

describe('dane, których wcześniejsza wizyta nie zmierzyła albo lekarz usunął', () => {
  it.each([['bez kontekstu', undefined], ['z kontekstem bez daty badania', { version: 1, current: { years: 9.5, atAgeMonths: 215, source: 'legacy' } }]])(
    'wiek kostny powtórzony z dawnego pomiaru, %s, nie wraca jako badanie tej wizyty', async (_, boneAgeContext) => {
      const { v, id, szukaj, odzyskaj } = await karta({ pierwsza: p => Object.assign(p.advanced, { boneAgeYears: 9.5, ...(boneAgeContext && { boneAgeContext }) }) });
      const found = await szukaj(); expect(found.sources[0].items.map(i => i.row.boneAgeYears)).toEqual([null, null, 9.5, null, null]);
      await odzyskaj(found, dostepne(found));
      expect((await glowa(v, id)).payload.advanced.data.measurements.map(r => r.boneAgeYears ?? null)).toEqual([null, null, 9.5, null, null]);
    });
  const bezUid = [row(null, 215, 165, 58)];
  it.each([
    ['z identyfikatorem wizyty, bez kopii', null, []], ['bez identyfikatora', bezUid, []], ['bez identyfikatora, w dawnym kształcie', bezUid, [], true],
    ['z identyfikatorem wizyty, z kopiami', null, HIST.map(plain)],
  ])('wszystkie dawne pomiary usunięte „×” w formularzu nowej wizyty (pomiar poprzedniej wizyty %s): nic nie jest zaznaczone', async (_, wiersze, kopie, dawny) => {
    const d = await konto(), v = d.v; if (dawny) delete d.win.VildaGrowthMode;
    const v1 = zapis(osoba(17, 11), '2026-05-17', HIST, kopie), { patientId: id } = await v.savePatient(v1, { dedup: false });
    // Formularz, który miał tabelę, dopisał do niej tylko pomiar poprzedniej wizyty.
    const tabela = wiersze || [row('m-visit-' + v1.visit.visitId, 215, 165, 58)], v2 = zapis(osoba(18, 6), '2026-12-17', tabela, kopie);
    if (dawny) v2.growthBasic = { data: { measurements: clone(tabela) } };
    await v.savePatient(v2, { patientId: id, dedup: false, allowAdvancedLoss: true }); d.win.VildaGrowthMode = tryb('pro');
    const p = clone((await glowa(v, id)).payload); expect(p.advanced.data.measurements.map(r => r.ageMonths)).toEqual([215]);
    expect((await v.getMissingGrowthHistory(id, teraz)).sources[0].items.map(i => [i.available, i.confirmed])).toEqual(Array(4).fill([true, false]));
  });
  it('niedatowany wiek kostny, którego nie ma przy żadnym dawnym pomiarze, wraca z pomiarem tej wizyty', async () => {
    const { szukaj } = await karta({ pierwsza: p => { p.advanced.boneAgeYears = 16; } });
    expect((await szukaj()).sources[0].items.map(i => i.row.boneAgeYears)).toEqual([null, null, 9.5, null, 16]);
  });
  it.each([
    ['dwie różne kopie', [{ height: 142 }, { height: 143 }], [142, 143]], ['kopia z innym identyfikatorem', [{ height: 142, uid: 'obcy' }], []],
    ['kopia punktu leczenia', [{ height: 142, ghId: 'gh-1' }], [], true],
  ])('w „Spożyciu” z tego samego miesiąca: %s', async (_, inne, widoczne, zaznaczony = false) => {
    const jeden = [row('m-1', 120, 141, 33)], d = await konto(), v = d.v, { patientId: id } = await v.savePatient(zapis(osoba(17, 11), '2026-05-17', jeden, []), { dedup: false });
    await v.savePatient(zapis(osoba(18, 6), '2026-12-17', jeden, []), { patientId: id, dedup: false });
    await zmien(v, id, p => { p.advanced.data = null; p.intake.history = inne.map(r => ({ ageMonths: 120, ageYears: 10, weight: 33, ...r })); });
    const item = (await v.getMissingGrowthHistory(id, teraz)).sources[0].items[0];
    expect([item.copies.map(r => r.height), item.available, item.confirmed]).toEqual([widoczne, true, zaznaczony]);
  });
});

describe('dwa prawdziwe pomiary z jednego miesiąca wieku, w „Spożyciu” bez dnia', () => {
  const bezDnia = (h, w) => ({ ageMonths: 222, ageYears: 18.5, height: h, weight: w });
  it('poprzednia i najnowsza wizyta: pomiar poprzedniej jest zaznaczony, bez innej wartości', async () => {
    const d = await konto(), v = d.v, kopie = [...HIST.map(plain), bezDnia(165, 60), bezDnia(165, 58)];
    const { patientId: id } = await v.savePatient(zapis(osoba(18, 6, { measuredAtISO: '2026-12-19' }), '2026-12-19', HIST, []), { dedup: false });
    await v.savePatient(zapis(osoba(18, 6, { weight: 60, measuredAtISO: '2026-12-29' }), '2026-12-29', HIST, kopie), { patientId: id, dedup: false }); await utrata(v, id);
    const items = (await v.getMissingGrowthHistory(id, teraz)).sources[0].items; expect(items.at(-1).row).toMatchObject({ ageMonths: 222, weight: 58 });
    expect(items.map(i => [i.copies.length, i.available, i.confirmed])).toEqual(items.map(() => [0, true, true]));
  });
  it('dwie wcześniejsze wizyty: żadna nie jest poprawką drugiej', async () => {
    const d = await konto(), v = d.v, kopie = [...HIST.map(plain), bezDnia(165, 58), bezDnia(165, 59)].map(r => r.ageMonths === 222 ? { ...r, ageMonths: 216, ageYears: 18 } : r);
    // Formularz drugiej wizyty dopisuje do tabeli pomiar pierwszej, z jego dniem.
    const v1 = zapis(osoba(18, 0, { measuredAtISO: '2026-06-18' }), '2026-06-18', HIST, []), tabela = [...HIST, { ...row('m-visit-' + v1.visit.visitId, 216, 165, 58), dateISO: '2026-06-18' }];
    const { patientId: id } = await v.savePatient(v1, { dedup: false });
    await v.savePatient(zapis(osoba(18, 0, { weight: 59, measuredAtISO: '2026-07-02' }), '2026-07-02', tabela, []), { patientId: id, dedup: false });
    await v.savePatient(zapis(osoba(18, 6, { weight: 60, measuredAtISO: '2026-12-29' }), '2026-12-29', HIST, kopie), { patientId: id, dedup: false }); await utrata(v, id);
    const items = (await v.getMissingGrowthHistory(id, teraz)).sources.flatMap(s => s.items).filter(i => i.row.ageMonths === 216);
    expect(items.map(i => i.row.weight).sort()).toEqual([58, 59]); expect(items.map(i => [i.copies.length, i.confirmed])).toEqual([[0, true], [0, true]]);
  });
});

describe('dwa urządzenia', () => {
  it('odzyskanie przechodzi na drugie urządzenie, a starszy pakiet go nie cofa', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), b = (await konto()).v, stary = await v.exportSyncPayload();
    await b.mergeSyncPayload(stary); const found = await szukaj(); await odzyskaj(found, dostepne(found));
    await b.mergeSyncPayload(await v.exportSyncPayload());
    for (const x of [v, b]) {
      await x.mergeSyncPayload(stary); const g = await glowa(x, id);
      expect(uidy(g)).toEqual(['m-1', 'm-2', 'm-3', 'm-4', 'm-visit-' + found.sources[0].visitId]); expect(g.payload._visitCorrection.alternatives).toEqual([]);
      expect(await slad(x, g.snapshotId)).toHaveLength(1); expect(await x.getMissingGrowthHistory(id, teraz)).toBeNull();
    }
  });
  // Drugie urządzenie otwiera następną wizytę przed odzyskaniem. W jej tabeli jest tylko pomiar poprzedniej wizyty.
  const otwarta = async (b, id) => {
    const g = await glowa(b, id), { visitId } = g.payload.visit;
    return () => b.savePatient(zapis(osoba(19, 0, { weight: 62 }), '2027-06-17', [row('m-visit-' + visitId, 222, 165, 60)], []), { patientId: id, dedup: false });
  };
  it('następna wizyta zapisana na drugim urządzeniu bez wiedzy o odzyskaniu: pomiary wracają na listę, niezaznaczone', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), b = (await konto()).v; await b.mergeSyncPayload(await v.exportSyncPayload());
    const zapisz = await otwarta(b, id), found = await szukaj(); await odzyskaj(found, [0, 2, 4].map(index => ({ source: 0, index })));
    await zapisz(); await v.mergeSyncPayload(await b.exportSyncPayload()); await b.mergeSyncPayload(await v.exportSyncPayload());
    for (const x of [v, b]) {
      expect(uidy(await glowa(x, id))).toHaveLength(1); const nowe = await x.getMissingGrowthHistory(id, teraz);
      // Pominięte wtedy 9 lat 0 mies. i 12 lat 0 mies. nie wracają.
      expect(wiek(nowe)).toEqual([[84, 120, 215]]); expect(nowe.sources[0].items.map(i => [i.available, i.confirmed])).toEqual([[true, false], [true, false], [true, false]]);
    }
    const nowe = await szukaj(); await odzyskaj(nowe, dostepne(nowe)); expect(uidy(await glowa(v, id))).toHaveLength(4); expect(await szukaj()).toBeNull();
    // Usunięcie po ponownym odzyskaniu zostawia ślad, więc decyzja znowu obowiązuje.
    await v.deleteMeasurementRow(id, { uid: 'm-3' }); expect(await szukaj()).toBeNull();
  });
  it('ten sam pomiar bez identyfikatora odzyskany osobno na dwóch urządzeniach: jeden pomiar, bez konfliktu, także gdy wizyty są różne', async () => {
    for (const innaWizyta of [false, true]) {
      const { v, id, szukaj, odzyskaj } = await karta({ wiersze: HIST.map(({ uid, ...r }) => r) }), b = (await konto()).v; await b.mergeSyncPayload(await v.exportSyncPayload());
      const zapisz = await otwarta(b, id); await odzyskaj(await szukaj(), [{ source: 0, index: 2 }]);
      if (innaWizyta) await zapisz(); const fb = await b.getMissingGrowthHistory(id, teraz); await b.recoverGrowthHistory(id, fb.ref, [{ source: 0, index: 2 }], teraz);
      const a = await v.exportSyncPayload(); await v.mergeSyncPayload(await b.exportSyncPayload()); await b.mergeSyncPayload(a);
      for (const x of [v, b]) {
        const { payload } = await glowa(x, id); expect(payload._visitCorrection?.alternatives || []).toEqual([]);
        expect(payload.advanced.data.measurements.filter(r => r.ageMonths === 120)).toHaveLength(1); expect(await x.getMissingGrowthHistory(id, teraz)).toBeNull();
      }
      if (innaWizyta) { await v.updateMeasurementRow(id, (await v.listPatientTimelineEvents(id)).find(e => e.ageMonths === 120).rowRef, { ageMonths: 121 }); expect(await szukaj()).toBeNull(); }
    }
  });
  it('drugie urządzenie dopisało w następnej wizycie własny pomiar z tego samego miesiąca: ukryty jest tylko on', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), b = (await konto()).v; await b.mergeSyncPayload(await v.exportSyncPayload());
    const { visitId } = (await glowa(b, id)).payload.visit, found = await szukaj(); await odzyskaj(found, [0, 2, 4].map(index => ({ source: 0, index })));
    await b.savePatient(zapis(osoba(19, 0), '2027-06-17', [row('m-b', 120, 142, 33), row('m-visit-' + visitId, 222, 165, 60)], []), { patientId: id, dedup: false });
    await v.mergeSyncPayload(await b.exportSyncPayload()); const { items } = (await szukaj()).sources[0];
    expect(items.map(i => [i.row.ageMonths, i.available, i.confirmed])).toEqual([[84, true, false], [120, false, false], [215, true, false]]); expect(items[1].existing).toMatchObject([{ height: 142 }]);
  });
  it('równoległa korekta na drugim urządzeniu zostaje do porównania razem z odzyskanymi pomiarami', async () => {
    const { v, id, szukaj, odzyskaj } = await karta(), b = (await konto()).v; await b.mergeSyncPayload(await v.exportSyncPayload());
    const found = await szukaj(); await odzyskaj(found, dostepne(found)); await zmien(b, id, p => { p.user.weight = 66; });
    const a = await v.exportSyncPayload(); await v.mergeSyncPayload(await b.exportSyncPayload()); await b.mergeSyncPayload(a);
    for (const x of [v, b]) {
      const { payload } = await glowa(x, id), obie = [payload, ...payload._visitCorrection.alternatives.map(k => k.payload)];
      expect(obie.map(k => [k.user.weight, uidy({ payload: k }).length]).sort()).toEqual([[60, 5], [66, 0]]); expect(await x.getMissingGrowthHistory(id, teraz)).toBeNull();
    }
  });
});
