import { afterEach, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { SEJF_Z_AUDYT, slad } from '../support/free-jak-audyt.mjs';
import { dwaUrzadzenia, klon, koniec, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';

// P-BRAMA-USUNIETY: najnowszy zapis to inna wizyta niż ta, z której otwarto formularz. Brak wiersza nie dowodzi wtedy usunięcia: wizyta mogła powstać
// na urządzeniu, które tego pomiaru jeszcze nie znało. „Przyjmij dane z bazy” kasowało prawdziwy pomiar. Dwa prawdziwe sejfy PRO z synchronizacją, dane fikcyjne.
// Free działa jak przed tą regułą (decyzja właściciela 2026-12-28): blok „Free bez zmian”.
afterEach(koniec);
const NOWY = { ageMonths: 120, ageYears: 10, height: 127, weight: 24 }, UID = { uid: 'm-f-nowy' };
const wiersze = p => [...(p.advanced?.data?.measurements ?? []), ...(p.growthBasic?.data?.measurements ?? [])].map(r => [r.ageMonths, r.height, r.weight]).sort((a, b) => a[0] - b[0]);
const DWA = [[126, 131.5, 26.5], [132, 134.9, 28]], V1 = [138, 138, 29.5], V2 = [139, 139.6, 30.2];
const dopisz = pola => p => { p.advanced.data.measurements.unshift({ ...NOWY, ...pola }); };
const usun132 = p => { p.advanced.data.measurements = p.advanced.data.measurements.filter(r => r.ageMonths !== 132); };
const wKarcie = d => d.a.deleteMeasurementRow(d.patientId, { key: '132|134.90|28.00', uid: 'm-f-132', dateISO: null });
async function wizyta(d, v, { dzien = '2026-09-20', mies = 9, zmien } = {}) {
  const w = await d.otworzNowa(v);
  w.f.visit.clinicalDateISO = w.f.user.measuredAtISO = dzien; w.f.user.ageMonths = mies;
  zmien?.(w.f);
  return w;
}
// `przed`: co zrobiono na B, zanim otwarto tam formularz. `naA`: co zrobiono potem na A. Synchronizacja dopiero po otwarciu.
// `bezZrodla`: „Zapisz dane” poza nową wizytą Gabinetu nie podaje sejfowi, z którego zapisu otwarto formularz.
async function przebieg({ plan, v1, przed, naA, wB, odpowiedz = 'scal', zrodla, zeSladem, bezZrodla, poSync }) {
  const d = await dwaUrzadzenia(v1, plan, zrodla);
  d.odpowiadaj(odpowiedz);
  let m = 0; const dalej = () => zegar(++m);
  dalej(); await przed?.(d, dalej);
  dalej(); const nowa = await wizyta(d, d.b);
  if (bezZrodla) { delete nowa.opcje.zrodloWizyty; delete nowa.opcje.firstVisit; }
  dalej(); await naA(d, dalej);
  await d.sync(d.a, d.b);
  if (poSync) { dalej(); await poSync(d); }
  wB?.(nowa.f);
  dalej(); await nowa.zapisz();
  const glowa = await d.glowa(d.b);
  return { pytania: d.pytania.b.flat().map(i => [i.rodzaj, i.pomiar.ageMonths, i.pomiar.height, i.pomiar.weight]), wiersze: wiersze(glowa),
    ...(zeSladem && { slad: slad(d.pytania, glowa) }) };
}
const pola = [['z identyfikatorem', UID], ['bez identyfikatora', {}]];
// „Scal pacjentów” zapisuje nową wersję z tą samą wizytą, z której otwarto formularz na B.
const scalDruga = async (d, v, dalej, wiersze = []) => {
  const druga = klon((await d.ostatnia(v)).payload);
  delete druga._visitCorrection; delete druga.user.measurementUid; delete druga.patientId; delete druga.visit.patientId; delete druga.growthBasic;
  druga.visit.visitId = crypto.randomUUID(); druga.visit.clinicalDateISO = druga.user.measuredAtISO = '2026-02-17';
  Object.assign(druga.user, { ageMonths: 2, height: 136.1, weight: 28.7 }); druga.advanced.data.measurements = wiersze; druga.ghTherapyPoints = [];
  const { patientId } = await v.savePatient(druga, { dedup: false, forceNew: true }); dalej();
  await v.mergePatients(patientId, d.patientId);
};
// Ponowny zapis tej samej wizyty poza Gabinetem tworzy osobny zapis o tym samym identyfikatorze wizyty.
const zapiszPonownie = async (d, v, zmien) => {
  const dane = klon((await d.ostatnia(v)).payload); delete dane._visitCorrection;
  const baselinePayload = klon(dane); zmien(dane);
  await v.savePatient(dane, { patientId: d.patientId, dedup: false, baselinePayload });
};

describe('P-BRAMA-USUNIETY • wizyta zapisana na urządzeniu, które nie znało pomiaru', () => {
  it.each(pola)('pomiar %s dopisany poprawką poprzedniej wizyty: bez pytania, pomiar zostaje', async (_, uid) => {
    const dane = { przed: d => d.popraw(d.b, dopisz(uid)), naA: async d => (await wizyta(d, d.a)).zapisz() };
    expect(await przebieg(dane)).toEqual({ pytania: [], wiersze: [[120, 127, 24], ...DWA, V1] });
    await koniec();
    const poprawiony = await przebieg({ ...dane, wB: f => { f.advanced.data.measurements.find(r => r.ageMonths === 120).weight = 25; } });
    expect(poprawiony).toEqual({ pytania: [], wiersze: [[120, 127, 25], ...DWA, V1] });
  });

  // Wizyta z A powstała z V1, więc nie zna ani pomiaru dopisanego w V2, ani pomiaru samej V2.
  it.each(pola)('pomiar %s i pomiar całej poprzedniej wizyty: bez pytania, oba zostają', async (_, uid) => {
    for (const [dzien, mies] of [['2026-09-01', 8], ['2026-08-01', 7]]) { // późniejsza i z tego samego dnia
      const x = await przebieg({ przed: async d => (await wizyta(d, d.b, { dzien: '2026-08-01', mies: 7, zmien: dopisz(uid) })).zapisz(),
        naA: async d => (await wizyta(d, d.a, { dzien, mies })).zapisz() });
      expect(x).toEqual({ pytania: [], wiersze: [[120, 127, 24], ...DWA, V1, V2] });
      await koniec();
    }
  });

  it('dwie wizyty z tego samego dnia z tym samym pomiarem: identyfikator mówi, z której powstała następna', async () => {
    const zmien = f => { Object.assign(f.user, { ageMonths: 6, height: 138, weight: 29.5 }); dopisz(UID)(f); };
    const x = await przebieg({ przed: async d => (await wizyta(d, d.b, { dzien: '2026-06-17', mies: 6, zmien })).zapisz(), naA: async d => (await wizyta(d, d.a)).zapisz() });
    expect(x).toEqual({ pytania: [], wiersze: [[120, 127, 24], ...DWA, V1, V1] });
  });
});

// Ślad pochodzenia najnowszej wizyty musi pochodzić z wizyty źródłowej i z tej, która miała wiersz od pierwszego zapisu.
describe('P-BRAMA-USUNIETY • pozorny dowód usunięcia: pomiar zostaje', () => {
  const X = [120, 127, 24], bezUsunietego = x => { expect(x.pytania.map(p => p[0])).not.toContain('usuniety'); expect(x.wiersze).toContainEqual(X); };
  const naB = (dzien, mies, zmien) => async d => (await wizyta(d, d.b, { dzien, mies, zmien })).zapisz(), naA = async d => (await wizyta(d, d.a, { dzien: '2026-08-20', mies: 8 })).zapisz();

  it('najnowsza wizyta ma punkt leczenia GH z tego samego miesiąca, ale z wcześniejszej wizyty', async () => {
    const v1 = p => { p.ghTherapyPoints.push({ ...p.ghTherapyPoints[0], id: 'gh-2', type: 'cont', ageMonths: 6, height: 138, weight: 29.5 }); };
    bezUsunietego(await przebieg({ v1, przed: naB('2026-06-30', 6, dopisz(UID)), naA }));
  });

  it('dwie wizyty z tego samego miesiąca o tych samych wartościach', async () => {
    bezUsunietego(await przebieg({ przed: naB('2026-06-17', 6, f => { Object.assign(f.user, { height: 138, weight: 29.5 }); dopisz(UID)(f); }), naA }));
  });

  it('pomiar ma starsza wizyta, której urządzenie A nie znało, a do źródłowej dopisała go dopiero poprawka', async () => {
    const x = await przebieg({ naA: async d => (await wizyta(d, d.a, { mies: 9 })).zapisz(), przed: async (d, dalej) => {
      await naB('2026-07-10', 7, dopisz(UID))(d); dalej();
      await (await wizyta(d, d.a, { dzien: '2026-08-10', mies: 8 })).zapisz(); await d.sync(d.a, d.b); dalej();
      await d.popraw(d.b, dopisz(UID));
    } });
    bezUsunietego(x);
    expect(x.pytania).toEqual([]);
  });
});

describe('P-BRAMA-USUNIETY • podobny pomiar nie dowodzi, z której wizyty powstała najnowsza: pomiar zostaje', () => {
  const X = [120, 127, 24], V2B = { dzien: '2026-08-01', mies: 7 };
  const punktV2 = f => { f.ghTherapyPoints.push({ ...f.ghTherapyPoints[0], id: 'gh-2', type: 'cont', ageMonths: 7, height: 139.6, weight: 30.2 }); };
  const bezUsunietego = x => { expect(x.pytania.map(p => p[0])).not.toContain('usuniety'); expect(x.wiersze).toContainEqual(X); };
  const zB = async d => (await wizyta(d, d.b, { ...V2B, zmien: dopisz(UID) })).zapisz(), zA = zmien => async d => (await wizyta(d, d.a, { ...V2B, zmien })).zapisz();
  const nastepna = async (d, zmien) => (await wizyta(d, d.a, { zmien })).zapisz();

  // Oba urządzenia bez sieci zapisały własną wizytę z tego samego dnia i o tych samych wartościach.
  it.each([['najpierw B', false], ['najpierw B', true], ['najpierw A', false], ['najpierw A', true]])('równoległe wizyty, %s, punkt leczenia GH na A: %s', async (kolejnosc, zPunktem) => {
    const a = zA(zPunktem ? punktV2 : undefined);
    bezUsunietego(await przebieg({ naA: d => nastepna(d), przed: async (d, dalej) => {
      for (const zapis of kolejnosc === 'najpierw B' ? [zB, a] : [a, zB]) { await zapis(d); dalej(); }
    } }));
  });

  it('równoległa wizyta z A jest już w Koszu', async () => {
    bezUsunietego(await przebieg({ przed: async (d, dalej) => { await zB(d); dalej(); await zA(punktV2)(d); }, naA: async (d, dalej) => {
      const [rowna] = await d.wiersze(d.a);
      await nastepna(d); dalej();
      await d.a.moveVisitToTrash(d.patientId, rowna.visitId, { snapshotId: rowna.snapshotId, revision: rowna.rev, contentDigest: await d.a.visitContentDigest(rowna.payload), isCurrent: () => true });
      expect((await d.wiersze(d.a)).map(w => w.visitId)).not.toContain(rowna.visitId);
    } }));
  });

  it.each([['punkt leczenia GH', punktV2], ['wiersz', f => { f.advanced.data.measurements.push({ ageMonths: 139, ageYears: 139 / 12, height: 139.6, weight: 30.2, uid: 'm-reczny' }); }]])(
    '%s z wartościami tamtej wizyty wpisano na A ręcznie', async (_, zmien) => {
      bezUsunietego(await przebieg({ przed: zB, naA: d => nastepna(d, zmien) }));
    });

  it.each(pola)('na A scalono z pacjentem jego drugą kartę, a pomiar %s dopisano na B', async (_, uid) => {
    bezUsunietego(await przebieg({ przed: d => d.popraw(d.b, dopisz(uid)), naA: (d, dalej) => scalDruga(d, d.a, dalej) }));
  });
  // Scalony zapis ma pomiar od początku i tę samą wizytę, co zapis, z którego powstała wizyta na A. Identyfikator nie mówi wtedy, z którego z nich.
  it.each(pola)('pomiar %s przyniosła druga karta scalona na B, a A zapisało następną wizytę bez niej', async (_, uid) => {
    bezUsunietego(await przebieg({ przed: (d, dalej) => scalDruga(d, d.b, dalej, [{ ...NOWY, ...uid }]), naA: d => nastepna(d) }));
  });
});

// „Zapisz dane” poza nową wizytą Gabinetu nie podaje, z którego zapisu otwarto formularz. Sejf nie orzeka wtedy usunięcia, także gdy rekord ma jeden
// zapis tej wizyty: ten właściwy mógł zniknąć (porządkowanie wersji, Kosz) albo nie dać się odczytać. Dotąd „Przyjmij dane z bazy” kasowało prawdziwy pomiar.
describe('P-BRAMA-USUNIETY • zapis bez wersji źródłowej (poza nową wizytą Gabinetu)', () => {
  const X = [120, 127, 24], notatka = p => { p.user.notatka = 'fikcyjna'; };
  const zapisZX = async d => (await d.b.getPatient(d.patientId)).snapshots.find(w => w.payload.advanced.data.measurements.some(r => r.ageMonths === 120));
  it.each(pola)('na A scalono drugą kartę, a pomiar %s dopisano na B: pomiar zostaje', async (_, uid) => {
    const x = await przebieg({ bezZrodla: true, przed: d => d.popraw(d.b, dopisz(uid)), naA: (d, dalej) => scalDruga(d, d.a, dalej) });
    expect(x).toEqual({ pytania: [['dodany', 134, 136.1, 28.7]], wiersze: [X, ...DWA, [134, 136.1, 28.7], V1] });
  });
  it.each(pola)('oba urządzenia zapisały ponownie tę samą wizytę, pomiar %s zna tylko B: pomiar zostaje bez pytania', async (_, uid) => {
    const x = await przebieg({ bezZrodla: true, przed: d => zapiszPonownie(d, d.b, dopisz(uid)), naA: d => zapiszPonownie(d, d.a, notatka) });
    expect(x).toEqual({ pytania: [], wiersze: [X, ...DWA, V1] });
  });

  // Po zapisie z pomiarem nie ma śladu w wizytach pacjenta, a zostaje jeden zapis tej wizyty: z A, które pomiaru nie znało.
  const znika = {
    'automatyczne porządkowanie wersji': async d => {
      loadBrowserScript('vilda_retention.js', d.B.win);
      zegar(60 * 72); await d.b.pruneSnapshotsForPatient(d.patientId);
    },
    'przeniesienie do Kosza': async d => d.b.moveSnapshotToTrash(d.patientId, (await zapisZX(d)).snapshotId),
    'usunięcie wersji': async d => d.b.deleteSnapshot(d.patientId, (await zapisZX(d)).snapshotId),
  };
  it.each(Object.keys(znika).flatMap(jak => pola.map(([nazwa, uid]) => [jak, nazwa, uid])))('zapis z pomiarem znika (%s), pomiar %s: zostaje bez pytania', async (jak, _, uid) => {
    for (const zrodla of [undefined, SEJF_Z_AUDYT]) {
      const d = await dwaUrzadzenia(undefined, 'pro', zrodla);
      zegar(1); await zapiszPonownie(d, d.b, dopisz(uid));
      zegar(2); const nowa = await wizyta(d, d.b), zeZrodlem = await wizyta(d, d.b); delete nowa.opcje.zrodloWizyty; delete nowa.opcje.firstVisit;
      zegar(3); await zapiszPonownie(d, d.a, notatka);
      zegar(4); await d.sync(d.a, d.b); await znika[jak](d);
      // Pierwszy zapis tej wizyty, też bez pomiaru: porządkowanie zabrało go samo.
      if ((await d.b.getPatient(d.patientId)).snapshots.length > 1) await d.b.deleteSnapshot(d.patientId, d.snapshotId);
      const zostaly = (await d.b.getPatient(d.patientId)).snapshots;
      expect([zostaly.length, wiersze(zostaly[0].payload)]).toEqual([1, DWA]);
      zegar(60 * 73);
      // Nowa wizyta w Gabinecie podaje źródło, którego już nie ma: odmowa, jak dotąd.
      await expect(zeZrodlem.zapisz()).rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
      await nowa.zapisz();
      expect([d.pytania.b, wiersze(await d.glowa(d.b))]).toEqual([[], [X, ...DWA, V1]]);
      await koniec();
    }
  });

  // Granica: usunięty pomiar wraca wtedy bez pytania zawsze, tak jak przed tą regułą.
  it.each([['w Karcie', wKarcie], ['w Karcie, a potem zapisano następną wizytę', async (d, dalej) => { await wKarcie(d); dalej(); await (await wizyta(d, d.a)).zapisz(); }],
    ['ponownym zapisem tej samej wizyty', d => zapiszPonownie(d, d.a, usun132)]])('usunięty %s: wraca bez pytania', async (_, naA) => {
    expect(await przebieg({ bezZrodla: true, naA })).toEqual({ pytania: [], wiersze: [...DWA, V1] });
  });
  // Korekty tej samej wizyty z dwóch urządzeń czekają na porównanie. Pomiar z drugiej z nich nie jest usunięty.
  it.each([['bez następnej wizyty', false], ['z następną wizytą na A', true]])('nierozstrzygnięty konflikt korekt wizyty, %s: pomiar zostaje bez pytania', async (_, zNastepna) => {
    const dane = { przed: d => d.popraw(d.b, dopisz(UID)), naA: async (d, dalej) => {
      await d.popraw(d.a, notatka); dalej();
      if (zNastepna) await (await wizyta(d, d.a)).zapisz();
    } };
    expect(await przebieg({ ...dane, bezZrodla: true })).toEqual({ pytania: [], wiersze: [X, ...DWA, V1] }); await koniec();
    // Nowa wizyta w Gabinecie podaje źródło, więc sejf najpierw każe rozstrzygnąć konflikt.
    await expect(przebieg(dane)).rejects.toMatchObject({ code: 'VISIT_CORRECTION_CONFLICT' });
  });
});

// Przypadek właściciela: formularz nowej wizyty otwarty na B, pomiar usunięty na A, synchronizacja, zapis na B.
describe('P-BRAMA-USUNIETY • dwa urządzenia PRO, usunięcie w Karcie po otwarciu wizyty', () => {
  it('pytanie, a każdy przycisk robi to, co opisuje', async () => {
    const pytania = [['usuniety', 132, 134.9, 28]];
    expect(await przebieg({ naA: wKarcie })).toEqual({ pytania, wiersze: [DWA[0], V1] }); await koniec();
    expect(await przebieg({ naA: wKarcie, odpowiedz: 'nadpisz' })).toEqual({ pytania, wiersze: [...DWA, V1] }); await koniec();
    await expect(przebieg({ naA: wKarcie, odpowiedz: 'anuluj' })).rejects.toMatchObject({ vildaSaveAborted: true });
  });
  // Granica: wybór wersji bez pomiaru w „Konflikcie korekt wizyty” to świadomy wybór lekarza, więc liczy się jako usunięcie.
  it.each(pola)('konflikt korekt rozstrzygnięty na wersję bez pomiaru %s: okno pyta', async (_, uid) => {
    const dane = { przed: d => d.popraw(d.b, dopisz(uid)), naA: d => d.popraw(d.a, p => { p.user.notatka = 'fikcyjna'; }), poSync: async d => {
      const row = await d.ostatnia(d.b), wersja = klon(row.payload); expect(wersja._visitCorrection.alternatives.length).toBeGreaterThan(0);
      delete wersja._visitCorrection; wersja.advanced.data.measurements = wersja.advanced.data.measurements.filter(r => r.ageMonths !== 120);
      await d.b.updateSnapshotPayload(d.patientId, row.snapshotId, wersja, { expectedVisit: await d.oczekiwana(d.b, row, true) });
    } };
    const pytania = [['usuniety', 120, 127, 24]];
    expect(await przebieg(dane)).toEqual({ pytania, wiersze: [...DWA, V1] }); await koniec();
    expect(await przebieg({ ...dane, odpowiedz: 'nadpisz' })).toEqual({ pytania, wiersze: [[120, 127, 24], ...DWA, V1] });
  });
});

describe('P-BRAMA-USUNIETY • usunięcie pewne mimo następnej wizyty', () => {
  const nastepna = async (d, zmien) => (await wizyta(d, d.a, { zmien })).zapisz();
  const wNastepnej = [['w formularzu następnej wizyty', d => nastepna(d, usun132)], ['w Karcie po zapisie następnej wizyty', async (d, dalej) => { await nastepna(d); dalej(); await wKarcie(d); }]];
  it.each([['w poprzedniej wizycie, potem następna', async (d, dalej) => { await wKarcie(d); dalej(); await nastepna(d); }], ...wNastepnej])(
    'usunięty %s: pytanie, a każdy przycisk robi to, co opisuje', async (_, naA) => {
    expect(await przebieg({ naA })).toEqual({ pytania: [['usuniety', 132, 134.9, 28]], wiersze: [DWA[0], V1] });
    await koniec();
    expect((await przebieg({ naA, odpowiedz: 'nadpisz' })).wiersze).toEqual([...DWA, V1]);
  });

  it('dwie wizyty z jednego miesiąca, usunięty w ostatniej, potem następna: pytanie zostaje', async () => {
    const x = await przebieg({ v1: p => { p.ghTherapyPoints = []; for (const w of p.advanced.data.measurements) delete w.uid; },
      przed: async d => { await (await wizyta(d, d.b, { dzien: '2026-06-30', mies: 6, zmien: f => { Object.assign(f.user, { height: 138.4, weight: 29.8 }); } })).zapisz(); await d.sync(d.b, d.a); },
      naA: async (d, dalej) => { await d.a.deleteMeasurementRow(d.patientId, { key: '132|134.90|28.00', uid: null, dateISO: null }); dalej(); await nastepna(d); } });
    expect(x.pytania).toEqual([['usuniety', 132, 134.9, 28]]);
    expect(x.wiersze).not.toContainEqual([132, 134.9, 28]);
  });

  const poprawV = async d => { await d.popraw(d.b, p => { p.user.notatka = 'fikcyjna'; }); await d.sync(d.b, d.a); };
  it('poprzednią wizytę wcześniej poprawiono, ale pomiar ma starsza wizyta bez poprawek: pytanie zostaje', async () => {
    const x = await przebieg({ przed: async (d, dalej) => { await (await wizyta(d, d.b, { dzien: '2026-08-01', mies: 7 })).zapisz(); dalej(); await poprawV(d); }, naA: d => nastepna(d, usun132) });
    expect(x).toEqual({ pytania: [['usuniety', 132, 134.9, 28]], wiersze: [DWA[0], V1, V2] });
  });

  // Granica: poprawka jedynej wizyty mogła dopiero dopisać ten pomiar. Bez pewności okno nie mówi o usunięciu i nic nie znika.
  it('jedyną wcześniejszą wizytę poprawiono przed otwarciem: bez pytania, pomiar zostaje', async () => {
    expect(await przebieg({ przed: poprawV, naA: d => nastepna(d, usun132) })).toEqual({ pytania: [], wiersze: [...DWA, V1] });
  });

  it('pomiar poprzedniej wizyty jest tylko punktem leczenia GH: pytanie, gdy punkt ma jego identyfikator, bez niego pomiar wraca', async () => {
    const punkt = zUid => p => { p.ghTherapyPoints.push({ ...p.ghTherapyPoints[0], id: 'gh-2', type: 'cont', ageMonths: 6, height: 138, weight: 29.5, ...(zUid && { measurementUid: 'm-visit-' + p.visit.visitId }) }); };
    expect(await przebieg({ v1: punkt(true), naA: d => nastepna(d, usun132) })).toEqual({ pytania: [['usuniety', 132, 134.9, 28]], wiersze: [DWA[0]] });
    await koniec();
    expect(await przebieg({ v1: punkt(false), naA: d => nastepna(d, usun132) })).toEqual({ pytania: [], wiersze: DWA });
  });
});

// Zachowania opisane w „Granicach” P-BRAMA-USUNIETY w docs/clinical/ALGORITHMS.md.
describe('P-BRAMA-USUNIETY • granice', () => {
  const nastepna = async (d, zmien) => (await wizyta(d, d.a, { zmien })).zapisz();
  const punkt = (ageMonths, pola) => p => { p.ghTherapyPoints.push({ ...p.ghTherapyPoints[0], id: 'gh-nowy', type: 'cont', ageYears: Math.floor(ageMonths / 12), ageMonths: ageMonths % 12, ...pola }); };
  const usunV1 = p => { for (const t of ['advanced', 'growthBasic']) if (p[t]?.data?.measurements) p[t].data.measurements = p[t].data.measurements.filter(r => r.ageMonths !== 138); };

  it('nowy albo zmieniony punkt leczenia GH z tego samego miesiąca, nawet o innych wartościach: usunięty pomiar wraca bez pytania', async () => {
    const inny = { height: 131, weight: 26 };
    for (const zmien of [punkt(132, inny), p => { Object.assign(p.ghTherapyPoints[0], inny); }]) {
      expect(await przebieg({ naA: d => d.popraw(d.a, p => { usun132(p); zmien(p); }) })).toEqual({ pytania: [], wiersze: [...DWA, V1] });
      await koniec();
    }
    // Ten sam dawny punkt bez zmian niczego nie zasłania.
    expect((await przebieg({ naA: d => d.popraw(d.a, usun132) })).pytania).toEqual([['usuniety', 132, 134.9, 28]]);
  });

  // Pomiar wizyty wczytanej usunięto w Karcie, a wizyta została z pomiarem z historii.
  it('pomiar wizyty wczytanej: zasłania go także dawny punkt z tego samego miesiąca o innych wartościach', async () => {
    const dane = { naA: async d => d.a.deleteMeasurementRow(d.patientId, { key: '138|138.00|29.50', uid: 'm-visit-' + (await d.ostatnia(d.a)).payload.visit.visitId, dateISO: '2026-06-17', current: true }) };
    expect(await przebieg(dane)).toEqual({ pytania: [['usuniety', ...V1]], wiersze: DWA }); await koniec();
    expect(await przebieg({ ...dane, v1: punkt(138, { height: 136, weight: 28.6 }) })).toEqual({ pytania: [], wiersze: [...DWA, V1] });
  });

  it('pomiar samej poprzedniej wizyty usunięty dopiero w następnej: wraca bez pytania, bo tamta wizyta nadal go ma', async () => {
    expect(await przebieg({ naA: d => nastepna(d, usunV1) })).toEqual({ pytania: [], wiersze: [...DWA, V1] });
  });

  it('po przyjęciu punkt leczenia GH nadal daje pomiar do tempa, tak jak po „Usuń pomiar” w Karcie', async () => {
    const punkty = async kolejnosc => {
      const d = await dwaUrzadzenia(); let nowa;
      for (const krok of kolejnosc) { zegar(kolejnosc.indexOf(krok) + 1); if (krok === 'usun') await wKarcie(d); else nowa = await wizyta(d, d.b); }
      await d.sync(d.a, d.b); zegar(5); if (kolejnosc[0] === 'usun') nowa = await wizyta(d, d.b);
      await nowa.zapisz();
      const glowa = await d.glowa(d.b), tempo = d.B.win.VildaGrowthHistory.tempoMeasurements(glowa).map(r => [r.ageMonths, r.height]);
      const ile = d.pytania.b.length; await koniec();
      return { ile, wiersze: wiersze(glowa), tempo };
    };
    const przyjete = await punkty(['otworz', 'usun']), wzorzec = await punkty(['usun']);
    expect([przyjete.ile, wzorzec.ile]).toEqual([1, 0]);
    expect(przyjete.wiersze).not.toContainEqual([132, 134.9, 28]);
    expect(przyjete.tempo).toContainEqual([132, 134.9]);
    expect(przyjete.tempo).toEqual(wzorzec.tempo);
  });

  it('pomiar bez identyfikatora ze zmienionym naraz wiekiem, wzrostem i masą to „dopisany” i „usunięty”', async () => {
    const zmiana = { ageMonths: 130, ageYears: 130 / 12, height: 133.5, weight: 27.5 }, bezUid = p => { delete p.advanced.data.measurements[1].uid; p.ghTherapyPoints = []; };
    const dane = { v1: bezUid, naA: d => d.popraw(d.a, p => { Object.assign(p.advanced.data.measurements[1], zmiana); }) };
    const x = await przebieg(dane); await koniec();
    expect(x).toEqual({ pytania: [['dodany', 130, 133.5, 27.5], ['usuniety', 132, 134.9, 28]], wiersze: [DWA[0], [130, 133.5, 27.5], V1] });
    expect((await przebieg({ ...dane, odpowiedz: 'nadpisz' })).wiersze).toEqual([...DWA, V1]);
  });

  it('w poprzedniej wizycie skasowano wzrost i masę: bez następnej wizyty nie ma pytania, z następną jest', async () => {
    const skasuj = d => d.popraw(d.a, p => { p.user.height = p.user.weight = null; });
    expect(await przebieg({ naA: skasuj })).toEqual({ pytania: [], wiersze: [...DWA, V1] }); await koniec();
    const dane = { naA: async (d, dalej) => { await skasuj(d); dalej(); await nastepna(d); } };
    expect(await przebieg(dane)).toEqual({ pytania: [['usuniety', ...V1]], wiersze: DWA }); await koniec();
    expect((await przebieg({ ...dane, odpowiedz: 'nadpisz' })).wiersze).toEqual([...DWA, V1]);
  });

  it('zapis nowej wizyty z formularza karty scalonej do innej kończy się odmową, także po ponowieniu', async () => {
    const d = await dwaUrzadzenia(), nowa = await wizyta(d, d.b), dane = klon((await d.ostatnia(d.b)).payload);
    zegar(1); delete dane._visitCorrection; delete dane.user.measurementUid;
    Object.assign(dane, { patientId: undefined, visit: { ...dane.visit, visitId: crypto.randomUUID(), clinicalDateISO: '2026-05-10' } }); delete dane.visit.patientId;
    const { patientId: cel } = await d.b.savePatient(JSON.parse(JSON.stringify(dane)), { dedup: false, forceNew: true });
    zegar(2); await d.b.mergePatients(d.patientId, cel);
    const przed = await d.b.getPatient(cel);
    for (let i = 0; i < 2; i += 1) { zegar(3 + i); await expect(nowa.zapisz()).rejects.toMatchObject({ code: 'PATIENT_DELETED', mergedIntoPatientId: cel }); }
    expect((await d.b.getPatient(cel)).snapshots.map(s => [s.snapshotId, wiersze(s.payload)])).toEqual(przed.snapshots.map(s => [s.snapshotId, wiersze(s.payload)]));
    expect(d.pytania.b).toEqual([]);
  });
});

// Decyzja właściciela 2026-12-28: na koncie Free nie ma tej ochrony. Te same układy na sejfie sprzed niej dają to samo pytanie i ten sam zapis.
describe('P-BRAMA-USUNIETY • Free bez zmian', () => {
  const nastepna = async (d, zmien) => (await wizyta(d, d.a, { zmien })).zapisz(), bezPunktow = p => { p.ghTherapyPoints = []; };
  const druga = async d => { await (await wizyta(d, d.b, { dzien: '2026-08-17', mies: 8 })).zapisz(); await d.sync(d.b, d.a); };
  const wiek = p => { p.user.ageMonths += 1; p.visit.clinicalDateISO = p.user.measuredAtISO = '2026-09-17'; };
  const jakNaAudyt = async dane => {
    const [dzis, audyt] = [await przebieg({ ...dane, plan: 'free', zeSladem: true }), (await koniec(), await przebieg({ ...dane, plan: 'free', zeSladem: true, zrodla: SEJF_Z_AUDYT }))];
    expect(dzis).toEqual(audyt);
    expect(dzis.pytania.map(([rodzaj]) => rodzaj)).not.toContain('usuniety');
    return dzis.wiersze;
  };
  it.each([
    ['usunięty w poprzedniej wizycie', { naA: wKarcie }],
    ['usunięty w poprzedniej wizycie, potem następna', { naA: async (d, dalej) => { await wKarcie(d); dalej(); await nastepna(d); } }],
    ['usunięty w formularzu następnej wizyty', { naA: d => nastepna(d, usun132) }],
    ['usunięty w Karcie po zapisie następnej wizyty', { naA: async (d, dalej) => { await nastepna(d); dalej(); await wKarcie(d); } }],
  ])('pomiar %s: zostaje bez pytania', async (_, dane) => {
    expect(await jakNaAudyt(dane)).toEqual([...DWA, V1]);
  });
  it.each([
    ['pomiar dopisany na B, następna wizyta na A', { przed: d => d.popraw(d.b, dopisz(UID)), naA: d => nastepna(d) }, [120, 127, 24]],
    ['dzień poprzedniej wizyty poprawiony na A', { v1: bezPunktow, przed: druga, naA: d => d.popraw(d.a, wiek) }, [140, 139.6, 30.2]],
    ['wzrost poprzedniej wizyty poprawiony na A, masa tutaj', { v1: bezPunktow, przed: druga, naA: d => d.popraw(d.a, p => { p.user.height = 140.1; }),
      wB: f => { for (const t of ['advanced', 'growthBasic']) for (const r of f[t]?.data?.measurements ?? []) if (r.ageMonths === 140) r.weight = 30.4; } }, V1],
  ])('%s', async (_, dane, zostaje) => {
    expect(await jakNaAudyt(dane)).toContainEqual(zostaje);
  });
});
