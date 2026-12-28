import { afterEach, describe, expect, it } from 'vitest';
import { dwaUrzadzenia, klon, koniec, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';

// P-BRAMA-USUNIETY: najnowszy zapis to inna wizyta niż ta, z której otwarto formularz. Brak wiersza nie dowodzi wtedy usunięcia: wizyta mogła powstać
// na urządzeniu, które tego pomiaru jeszcze nie znało. „Przyjmij dane z bazy” kasowało prawdziwy pomiar. Dwa prawdziwe sejfy z synchronizacją, dane fikcyjne.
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
async function przebieg({ plan, v1, przed, naA, wB, odpowiedz = 'scal' }) {
  const d = await dwaUrzadzenia(v1, plan);
  d.odpowiadaj(odpowiedz);
  let m = 0; const dalej = () => zegar(++m);
  dalej(); await przed?.(d, dalej);
  dalej(); const nowa = await wizyta(d, d.b);
  dalej(); await naA(d, dalej);
  await d.sync(d.a, d.b);
  wB?.(nowa.f);
  dalej(); await nowa.zapisz();
  return { pytania: d.pytania.b.flat().map(i => [i.rodzaj, i.pomiar.ageMonths, i.pomiar.height, i.pomiar.weight]), wiersze: wiersze(await d.glowa(d.b)) };
}
const plany = ['pro', 'free'], pola = [['z identyfikatorem', UID], ['bez identyfikatora', {}]];

describe('P-BRAMA-USUNIETY • wizyta zapisana na urządzeniu, które nie znało pomiaru', () => {
  it.each(plany.flatMap(plan => pola.map(([opis, uid]) => [plan, opis, uid])))('%s, pomiar %s dopisany poprawką poprzedniej wizyty: bez pytania, pomiar zostaje', async (plan, _, uid) => {
    const dane = { plan, przed: d => d.popraw(d.b, dopisz(uid)), naA: async d => (await wizyta(d, d.a)).zapisz() };
    expect(await przebieg(dane)).toEqual({ pytania: [], wiersze: [[120, 127, 24], ...DWA, V1] });
    await koniec();
    const poprawiony = await przebieg({ ...dane, wB: f => { f.advanced.data.measurements.find(r => r.ageMonths === 120).weight = 25; } });
    expect(poprawiony).toEqual({ pytania: [], wiersze: [[120, 127, 25], ...DWA, V1] });
  });

  // Wizyta z A powstała z V1, więc nie zna ani pomiaru dopisanego w V2, ani pomiaru samej V2.
  it.each(plany.flatMap(plan => pola.map(([opis, uid]) => [plan, opis, uid])))('%s, pomiar %s i pomiar całej poprzedniej wizyty: bez pytania, oba zostają', async (plan, _, uid) => {
    for (const [dzien, mies] of [['2026-09-01', 8], ['2026-08-01', 7]]) { // późniejsza i z tego samego dnia
      const x = await przebieg({ plan, przed: async d => (await wizyta(d, d.b, { dzien: '2026-08-01', mies: 7, zmien: dopisz(uid) })).zapisz(),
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
describe.each(plany)('P-BRAMA-USUNIETY • pozorny dowód usunięcia, %s: pomiar zostaje', plan => {
  const X = [120, 127, 24], bezUsunietego = x => { expect(x.pytania.map(p => p[0])).not.toContain('usuniety'); expect(x.wiersze).toContainEqual(X); };
  const naB = (dzien, mies, zmien) => async d => (await wizyta(d, d.b, { dzien, mies, zmien })).zapisz(), naA = async d => (await wizyta(d, d.a, { dzien: '2026-08-20', mies: 8 })).zapisz();

  it('najnowsza wizyta ma punkt leczenia GH z tego samego miesiąca, ale z wcześniejszej wizyty', async () => {
    const v1 = p => { p.ghTherapyPoints.push({ ...p.ghTherapyPoints[0], id: 'gh-2', type: 'cont', ageMonths: 6, height: 138, weight: 29.5 }); };
    bezUsunietego(await przebieg({ plan, v1, przed: naB('2026-06-30', 6, dopisz(UID)), naA }));
  });

  it('dwie wizyty z tego samego miesiąca o tych samych wartościach', async () => {
    bezUsunietego(await przebieg({ plan, przed: naB('2026-06-17', 6, f => { Object.assign(f.user, { height: 138, weight: 29.5 }); dopisz(UID)(f); }), naA }));
  });

  it('pomiar ma starsza wizyta, której urządzenie A nie znało, a do źródłowej dopisała go dopiero poprawka', async () => {
    const x = await przebieg({ plan, naA: async d => (await wizyta(d, d.a, { mies: 9 })).zapisz(), przed: async (d, dalej) => {
      await naB('2026-07-10', 7, dopisz(UID))(d); dalej();
      await (await wizyta(d, d.a, { dzien: '2026-08-10', mies: 8 })).zapisz(); await d.sync(d.a, d.b); dalej();
      await d.popraw(d.b, dopisz(UID));
    } });
    bezUsunietego(x);
    expect(x.pytania).toEqual([]);
  });
});

describe.each(plany)('P-BRAMA-USUNIETY • podobny pomiar nie dowodzi, z której wizyty powstała najnowsza, %s: pomiar zostaje', plan => {
  const X = [120, 127, 24], V2B = { dzien: '2026-08-01', mies: 7 };
  const punktV2 = f => { f.ghTherapyPoints.push({ ...f.ghTherapyPoints[0], id: 'gh-2', type: 'cont', ageMonths: 7, height: 139.6, weight: 30.2 }); };
  const bezUsunietego = x => { expect(x.pytania.map(p => p[0])).not.toContain('usuniety'); expect(x.wiersze).toContainEqual(X); };
  const zB = async d => (await wizyta(d, d.b, { ...V2B, zmien: dopisz(UID) })).zapisz(), zA = zmien => async d => (await wizyta(d, d.a, { ...V2B, zmien })).zapisz();
  const nastepna = async (d, zmien) => (await wizyta(d, d.a, { zmien })).zapisz();

  // Oba urządzenia bez sieci zapisały własną wizytę z tego samego dnia i o tych samych wartościach.
  it.each([['najpierw B', false], ['najpierw B', true], ['najpierw A', false], ['najpierw A', true]])('równoległe wizyty, %s, punkt leczenia GH na A: %s', async (kolejnosc, zPunktem) => {
    const a = zA(zPunktem ? punktV2 : undefined);
    bezUsunietego(await przebieg({ plan, naA: d => nastepna(d), przed: async (d, dalej) => {
      for (const zapis of kolejnosc === 'najpierw B' ? [zB, a] : [a, zB]) { await zapis(d); dalej(); }
    } }));
  });

  it('równoległa wizyta z A jest już w Koszu', async () => {
    bezUsunietego(await przebieg({ plan, przed: async (d, dalej) => { await zB(d); dalej(); await zA(punktV2)(d); }, naA: async (d, dalej) => {
      const [rowna] = await d.wiersze(d.a);
      await nastepna(d); dalej();
      await d.a.moveVisitToTrash(d.patientId, rowna.visitId, { snapshotId: rowna.snapshotId, revision: rowna.rev, contentDigest: await d.a.visitContentDigest(rowna.payload), isCurrent: () => true });
      expect((await d.wiersze(d.a)).map(w => w.visitId)).not.toContain(rowna.visitId);
    } }));
  });

  it.each([['punkt leczenia GH', punktV2], ['wiersz', f => { f.advanced.data.measurements.push({ ageMonths: 139, ageYears: 139 / 12, height: 139.6, weight: 30.2, ...(plan === 'pro' && { uid: 'm-reczny' }) }); }]])(
    '%s z wartościami tamtej wizyty wpisano na A ręcznie', async (_, zmien) => {
      bezUsunietego(await przebieg({ plan, przed: zB, naA: d => nastepna(d, zmien) }));
    });

  // „Scal pacjentów” zapisuje nową wersję z tą samą wizytą, z której otwarto formularz na B.
  it.each(pola)('na A scalono z pacjentem jego drugą kartę, a pomiar %s dopisano na B', async (_, uid) => {
    const x = await przebieg({ plan, przed: d => d.popraw(d.b, dopisz(uid)), naA: async (d, dalej) => {
      const druga = klon((await d.ostatnia(d.a)).payload);
      delete druga._visitCorrection; delete druga.user.measurementUid; delete druga.patientId; delete druga.visit.patientId; delete druga.growthBasic;
      druga.visit.visitId = crypto.randomUUID(); druga.visit.clinicalDateISO = druga.user.measuredAtISO = '2026-02-17';
      Object.assign(druga.user, { ageMonths: 2, height: 136.1, weight: 28.7 }); druga.advanced.data.measurements = []; druga.ghTherapyPoints = [];
      const { patientId } = await d.a.savePatient(druga, { dedup: false, forceNew: true }); dalej();
      await d.a.mergePatients(patientId, d.patientId);
    } });
    bezUsunietego(x);
  });
});

// Free nie zapisuje przy wierszu, że to pomiar poprzedniej wizyty. Zmieniony dzień lub wzrost wyglądał jak usunięcie bez nowej wersji w oknie.
describe('P-BRAMA-USUNIETY • Free: własny pomiar poprzedniej wizyty zmieniony na drugim urządzeniu', () => {
  const druga = async d => { await (await wizyta(d, d.b, { dzien: '2026-08-17', mies: 8 })).zapisz(); await d.sync(d.b, d.a); };
  const wiek = o => p => { p.user.ageMonths += o; p.visit.clinicalDateISO = p.user.measuredAtISO = `2026-0${8 + o}-17`; }, bezPunktow = p => { p.ghTherapyPoints = []; };
  const V2F = [140, 139.6, 30.2];

  it.each([['wiek o miesiąc w dół', wiek(-1)], ['wiek o miesiąc w górę', wiek(1)], ['wiek i wzrost', p => { wiek(1)(p); p.user.height = 140.1; }]])('%s: bez pytania, pomiar zostaje', async (_, zmien) => {
    expect(await przebieg({ plan: 'free', v1: bezPunktow, przed: druga, naA: d => d.popraw(d.a, zmien) })).toEqual({ pytania: [], wiersze: [...DWA, V1, V2F] });
  });

  // Najnowszą wizytę zapisano z formularza otwartego na A, zanim dotarła tam druga wizyta z B.
  it('najnowsza wizyta nigdy nie miała tego pomiaru: bez pytania, pomiar zostaje', async () => {
    let offline;
    const x = await przebieg({ plan: 'free', v1: bezPunktow, przed: async d => { offline = await wizyta(d, d.a); await druga(d); }, naA: async (d, dalej) => {
      const row = await d.ostatnia(d.a);
      await offline.zapisz(); dalej();
      await d.popraw(d.a, wiek(1), row);
    } });
    expect(x).toEqual({ pytania: [], wiersze: [...DWA, V1, V2F] });
  });

  it('skasowany wzrost i masa tej wizyty, a potem następna wizyta: to usunięcie, więc okno pyta', async () => {
    const x = await przebieg({ plan: 'free', v1: bezPunktow, przed: druga, naA: async (d, dalej) => { await d.popraw(d.a, p => { p.user.height = p.user.weight = null; }); dalej(); await (await wizyta(d, d.a)).zapisz(); } });
    expect(x).toEqual({ pytania: [['usuniety', ...V2F]], wiersze: [...DWA, V1] });
  });
});

describe('P-BRAMA-USUNIETY • usunięcie pewne mimo następnej wizyty', () => {
  const nastepna = async (d, zmien) => (await wizyta(d, d.a, { zmien })).zapisz();
  const wNastepnej = [['w formularzu następnej wizyty', d => nastepna(d, usun132)], ['w Karcie po zapisie następnej wizyty', async (d, dalej) => { await nastepna(d); dalej(); await wKarcie(d); }]];
  it.each([
    ...plany.map(plan => [plan, 'w poprzedniej wizycie, potem następna', async (d, dalej) => { await wKarcie(d); dalej(); await nastepna(d); }]),
    ...wNastepnej.map(uklad => ['pro', ...uklad])
  ])('%s, usunięty %s: pytanie, a każdy przycisk robi to, co opisuje', async (plan, _, naA) => {
    expect(await przebieg({ plan, naA })).toEqual({ pytania: [['usuniety', 132, 134.9, 28]], wiersze: [DWA[0], V1] });
    await koniec();
    expect((await przebieg({ plan, naA, odpowiedz: 'nadpisz' })).wiersze).toEqual([...DWA, V1]);
  });

  // Formularz Free pokazuje wtedy z tego miesiąca tylko pomiar ostatniej wizyty.
  it.each(plany)('%s: dwie wizyty z jednego miesiąca, usunięty w ostatniej, potem następna: pytanie zostaje', async plan => {
    const x = await przebieg({ plan, v1: p => { p.ghTherapyPoints = []; for (const w of p.advanced.data.measurements) delete w.uid; },
      przed: async d => { await (await wizyta(d, d.b, { dzien: '2026-06-30', mies: 6, zmien: f => { Object.assign(f.user, { height: 138.4, weight: 29.8 }); } })).zapisz(); await d.sync(d.b, d.a); },
      naA: async (d, dalej) => { await d.a.deleteMeasurementRow(d.patientId, { key: '132|134.90|28.00', uid: null, dateISO: null }); dalej(); await nastepna(d); } });
    expect(x.pytania).toEqual([['usuniety', 132, 134.9, 28]]);
    expect(x.wiersze).not.toContainEqual([132, 134.9, 28]);
  });

  // Granica: Free nie zapisuje, z której wizyty powstała następna. To samo widać, gdy A nie znało pomiaru, a podobny ma z innego źródła.
  it.each(wNastepnej)('Free, usunięty %s: bez pytania, pomiar wraca', async (_, naA) => {
    expect(await przebieg({ plan: 'free', naA })).toEqual({ pytania: [], wiersze: [...DWA, V1] });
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

  // Wizyta źródłowa nie pokazuje już dawnego wieku. Bez tej pozycji po przyjęciu zostałyby dwie wersje jednego pomiaru.
  it('Free: wiek poprzedniej wizyty poprawiony, potem następna: po przyjęciu pomiar zostaje raz', async () => {
    const x = await przebieg({ plan: 'free', naA: async (d, dalej) => { await d.popraw(d.a, p => { p.user.ageMonths = 5; }); dalej(); await nastepna(d); } });
    expect(x.pytania).toEqual([['dodany', 137, 138, 29.5], ['usuniety', 138, 138, 29.5]]);
    expect(x.wiersze).toEqual([...DWA, [137, 138, 29.5]]);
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
  const wiersz = (f, ageMonths) => [...(f.advanced.data.measurements), ...(f.growthBasic?.data?.measurements ?? [])].find(r => r.ageMonths === ageMonths);
  const usunV1 = p => { for (const t of ['advanced', 'growthBasic']) if (p[t]?.data?.measurements) p[t].data.measurements = p[t].data.measurements.filter(r => r.ageMonths !== 138); };

  it.each(plany)('%s: nowy albo zmieniony punkt leczenia GH z tego samego miesiąca, nawet o innych wartościach: usunięty pomiar wraca bez pytania', async plan => {
    const inny = { height: 131, weight: 26 };
    for (const zmien of [punkt(132, inny), p => { Object.assign(p.ghTherapyPoints[0], inny); }]) {
      expect(await przebieg({ plan, naA: d => d.popraw(d.a, p => { usun132(p); zmien(p); }) })).toEqual({ pytania: [], wiersze: [...DWA, V1] });
      await koniec();
    }
    // Ten sam dawny punkt bez zmian niczego nie zasłania.
    expect((await przebieg({ plan, naA: d => d.popraw(d.a, usun132) })).pytania).toEqual([['usuniety', 132, 134.9, 28]]);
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

  it.each(plany)('%s: po przyjęciu punkt leczenia GH nadal daje pomiar do tempa, tak jak po „Usuń pomiar” w Karcie', async plan => {
    const punkty = async kolejnosc => {
      const d = await dwaUrzadzenia(undefined, plan); let nowa;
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

  it.each(plany)('%s: pomiar bez identyfikatora ze zmienionym naraz wiekiem, wzrostem i masą to „dopisany” i „usunięty”', async plan => {
    const zmiana = { ageMonths: 130, ageYears: 130 / 12, height: 133.5, weight: 27.5 }, bezUid = p => { delete p.advanced.data.measurements[1].uid; p.ghTherapyPoints = []; };
    const dane = { plan, v1: bezUid, naA: d => d.popraw(d.a, p => { Object.assign(p.advanced.data.measurements[1], zmiana); }) };
    const x = await przebieg(dane); await koniec();
    expect(x).toEqual({ pytania: [['dodany', 130, 133.5, 27.5], ['usuniety', 132, 134.9, 28]], wiersze: [DWA[0], [130, 133.5, 27.5], V1] });
    expect((await przebieg({ ...dane, odpowiedz: 'nadpisz' })).wiersze).toEqual([...DWA, V1]);
  });

  it('Free: pomiar poprzedniej wizyty zmieniony po zapisie następnej: po przyjęciu przepada poprawka wpisana tutaj, pokazana w oknie', async () => {
    const dane = { plan: 'free', wB: f => { wiersz(f, 138).weight = 28.4; }, naA: async (d, dalej) => {
      const row = await d.ostatnia(d.a); await d.popraw(d.a, p => { p.user.height = 137; }, row); dalej(); await nastepna(d);
    } };
    const x = await przebieg(dane); await koniec();
    expect(x).toEqual({ pytania: [['dodany', 138, 137, 29.5], ['usuniety', 138, 138, 28.4]], wiersze: [...DWA, [138, 137, 29.5]] });
    expect((await przebieg({ ...dane, odpowiedz: 'nadpisz' })).wiersze).toEqual([...DWA, [138, 138, 28.4]]);
  });

  it('Free: ten sam pomiar zmieniony dopiero w historii następnej wizyty: tylko „dopisany”, po przyjęciu zostają obie wersje', async () => {
    const x = await przebieg({ plan: 'free', naA: async (d, dalej) => { await nastepna(d); dalej(); await d.popraw(d.a, p => { Object.assign(wiersz(p, 138), { ageMonths: 137, ageYears: 137 / 12, height: 137 }); }); } });
    expect(x).toEqual({ pytania: [['dodany', 137, 137, 29.5]], wiersze: [...DWA, [137, 137, 29.5], V1] });
  });

  it('PRO: w poprzedniej wizycie skasowano wzrost i masę: bez następnej wizyty nie ma pytania, z następną jest', async () => {
    const skasuj = d => d.popraw(d.a, p => { p.user.height = p.user.weight = null; });
    expect(await przebieg({ naA: skasuj })).toEqual({ pytania: [], wiersze: [...DWA, V1] }); await koniec();
    const dane = { naA: async (d, dalej) => { await skasuj(d); dalej(); await nastepna(d); } };
    expect(await przebieg(dane)).toEqual({ pytania: [['usuniety', ...V1]], wiersze: DWA }); await koniec();
    expect((await przebieg({ ...dane, odpowiedz: 'nadpisz' })).wiersze).toEqual([...DWA, V1]);
  });

  it('PRO: zapis nowej wizyty z formularza karty scalonej do innej kończy się odmową, także po ponowieniu', async () => {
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
