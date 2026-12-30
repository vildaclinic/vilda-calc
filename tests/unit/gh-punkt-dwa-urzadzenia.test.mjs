import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { dwaUrzadzenia, klon, koniec, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';
import { funkcjaZ } from '../support/silnik-bmi.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-PUNKT-DWA-URZADZENIA (docs/clinical/ALGORITHMS.md). Dane fikcyjne. Urządzenie B otworzyło następną wizytę, a na A
// zmieniono albo dodano punkt leczenia GH. Zapis z B cofał tę zmianę bez pytania.
afterEach(koniec);
const lista = p => p.ghTherapyPoints;
const punkt = (id, ageMonths, dose, reszta) => ({ id, type: 'continue', ageYears: 11, ageMonths, height: 138, weight: 29.5, boneAge: null,
  dose, doseUnit: 'mg/kg/d', drug: 'Omnitrope 5 mg', program: 'SNP', ...reszta });
const H = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: { pro: () => true, free: () => false }, crypto: globalThis.crypto }).VildaGrowthHistory;
const tempo = p => H.tempoMeasurements(p).map(m => [m.ageMonths, m.height, m.weight]);
const dawki = p => lista(p).map(x => [x.id, x.dose]);

async function przebieg(naA, naB, { odp = 'scal', plan = 'pro', v1, przed, naUrzadzeniuA } = {}) {
  const d = await dwaUrzadzenia(v1, plan);
  if (odp === null) d.b.setSaveConflictResolver(null); else d.odpowiadaj(odp);
  zegar(2); const nowa = await d.otworzNowa(d.b);
  przed?.(nowa);
  zegar(3); if (naA) await d.popraw(d.a, naA); await naUrzadzeniuA?.(d); await d.sync(d.a, d.b);
  naB?.(nowa.f);
  zegar(4); const wynik = await nowa.zapisz();
  const glowa = await d.glowa(d.b);
  return { d, nowa, wynik, glowa, dawki: dawki(glowa), pytania: d.pytania.b.map(p => p.map(({ gdzie, rodzaj, pomiar, wZapisie, wObu }) =>
    [gdzie, rodzaj, pomiar.dose, wZapisie?.dose ?? null, !!wObu])) };
}
const GH = 'ghTherapyPoints', nowaDawka = p => { lista(p)[0].dose = '1.1'; };

describe('P-GH-PUNKT-DWA-URZADZENIA • brama zapisu', () => {
  it('dawka zmieniona gdzie indziej: okno pyta, po przyjęciu zostaje nowa, na obu urządzeniach', async () => {
    const x = await przebieg(nowaDawka);
    expect(x.pytania).toEqual([[[GH, 'zmieniony', '1.1', '0.8', false]]]);
    expect(x.dawki).toEqual([['gh-1', '1.1']]);
    await x.d.sync(x.d.b, x.d.a);
    expect(dawki(await x.d.glowa(x.d.a))).toEqual([['gh-1', '1.1']]);
  });
  it('„Zapisz to, co w formularzu” zostawia dawkę z formularza, „Anuluj zapis” niczego nie zapisuje', async () => {
    expect((await przebieg(nowaDawka, null, { odp: 'nadpisz' })).dawki).toEqual([['gh-1', '0.8']]);
    await koniec();
    await expect(przebieg(nowaDawka, null, { odp: 'anuluj' })).rejects.toThrow('Zapis anulowany');
  });
  it('punkt dodany gdzie indziej: okno pyta, a punkt dodany tutaj zostaje obok', async () => {
    const x = await przebieg(p => { lista(p).push(punkt('gh-9', 3, '1.0')); }, f => { lista(f).push(punkt('gh-5', 9, '0.9')); });
    expect(x.pytania).toEqual([[[GH, 'dodany', '1.0', null, false]]]);
    expect(x.dawki).toEqual([['gh-1', '0.8'], ['gh-5', '0.9'], ['gh-9', '1.0']]);
  });
  it('ten sam punkt zmieniony w obu miejscach: okno pokazuje obie dawki', async () => {
    const x = await przebieg(nowaDawka, f => { lista(f)[0].dose = '1.3'; });
    expect(x.pytania).toEqual([[[GH, 'zmieniony', '1.1', '1.3', true]]]);
    expect(x.dawki).toEqual([['gh-1', '1.1']]);
  });
  it('tutaj zmieniono wiek kostny punktu, a gdzie indziej dawkę: po przyjęciu zostają obie zmiany', async () => {
    const naB = f => { lista(f)[0].boneAge = 10; };
    const x = await przebieg(nowaDawka, naB);
    expect(x.pytania).toEqual([[[GH, 'zmieniony', '1.1', '0.8', false]]]);
    expect(x.d.pytania.b[0][0].punktWBazie.boneAge).toBeNull();
    expect([x.dawki, lista(x.glowa)[0].boneAge]).toEqual([[['gh-1', '1.1']], 10]);
    await koniec();
    const bez = await przebieg(nowaDawka, naB, { odp: null });
    expect([bez.dawki, lista(bez.glowa)[0].boneAge]).toEqual([[['gh-1', '1.1']], 10]);
  });
  it('masa zmieniona tutaj, a dawka gdzie indziej: dawka na kilogram nie trafia do innej masy', async () => {
    const x = await przebieg(nowaDawka, f => { lista(f)[0].weight = 29; });
    expect(x.pytania).toEqual([[[GH, 'zmieniony', '1.1', '0.8', true]]]);
    expect([x.dawki, lista(x.glowa)[0].weight]).toEqual([[['gh-1', '1.1']], 28]);
  });
  it('dwa różne punkty z tego samego miesiąca wpisane w obu miejscach: zostaje jeden, wybrany', async () => {
    const naA = p => { lista(p).push(punkt('gh-9', 6, '1.0')); }, naB = f => { lista(f).push(punkt('gh-5', 6, '0.9')); };
    const x = await przebieg(naA, naB);
    expect(x.pytania).toEqual([[[GH, 'zmieniony', '1.0', '0.9', true]]]);
    expect(x.dawki).toEqual([['gh-1', '0.8'], ['gh-9', '1.0']]);
    await koniec();
    expect((await przebieg(naA, naB, { odp: 'nadpisz' })).dawki).toEqual([['gh-1', '0.8'], ['gh-5', '0.9']]);
  });
  it.each([
    ['nic się nie zmieniło', null, null, [['gh-1', '0.8']]],
    ['zmiana tylko tutaj', null, f => { lista(f)[0].dose = '1.3'; }, [['gh-1', '1.3']]],
    ['punkt usunięty tylko tutaj', null, f => { f.ghTherapyPoints = []; }, []],
    ['ta sama dawka w obu miejscach', nowaDawka, nowaDawka, [['gh-1', '1.1']]],
    ['ta sama liczba zapisana inaczej', p => { Object.assign(lista(p)[0], { dose: 0.8, boneAge: '', igf1: null }); }, null, [['gh-1', '0.8']]],
    ['ta sama zmiana w obu miejscach obok własnej', p => { lista(p)[0].boneAge = 9.5; }, f => { Object.assign(lista(f)[0], { boneAge: 9.5, dose: '1.3' }); }, [['gh-1', '1.3']]],
    ['inne powiązanie z pomiarem', p => { Object.assign(lista(p)[0], { measurementUid: 'm-po-scaleniu', dateISO: '2025-12-11' }); }, f => { Object.assign(lista(f)[0], { measurementUid: 'm-f-132', dateISO: '2025-12-10' }); }, [['gh-1', '0.8']]],
    ['samo powiązanie z pomiarem', p => { Object.assign(lista(p)[0], { measurementUid: 'm-f-132', dateISO: '2025-12-10' }); }, null, [['gh-1', '0.8']]],
  ])('bez pytania: %s', async (_, naA, naB, wynik) => {
    const x = await przebieg(naA, naB);
    expect(x.pytania).toEqual([]);
    expect(x.dawki).toEqual(wynik);
  });
  it('bez okna: zmiana z bazy wchodzi, ale własna zmiana lekarza w tym punkcie zostaje', async () => {
    expect((await przebieg(nowaDawka, null, { odp: null })).dawki).toEqual([['gh-1', '1.1']]);
    await koniec();
    expect((await przebieg(nowaDawka, f => { lista(f)[0].dose = '1.3'; }, { odp: null })).dawki).toEqual([['gh-1', '1.3']]);
  });
  it('zapis, w którym nie można zapytać, jest odmówiony, a dawka w bazie zostaje', async () => {
    const d = await dwaUrzadzenia();
    zegar(2); const nowa = await d.otworzNowa(d.b);
    zegar(3); await d.popraw(d.a, nowaDawka); await d.sync(d.a, d.b);
    zegar(4); await expect(d.b.savePatient(nowa.f, { ...nowa.opcje, przyjeteZBazy: { patientId: d.patientId, wiersze: [], bezOkna: true } }))
      .rejects.toMatchObject({ code: 'MEASUREMENTS_CHANGED_ELSEWHERE' });
    expect(dawki(await d.glowa(d.b))).toEqual([['gh-1', '1.1']]);
  });
  it('strona, która nie pokazała przyjętego punktu, nie cofa go następnym zapisem i nie pyta drugi raz', async () => {
    const naA = p => { nowaDawka(p); lista(p).push(punkt('gh-9', 3, '1.0')); };
    let stary; const x = await przebieg(naA, null, { przed: n => { stary = klon(lista(n.f)); } });
    const baza = klon(x.nowa.f), f = klon(x.nowa.f), wiersze = x.wynik.przyjeteZBazy;
    expect(wiersze.map(w => [w.gdzie, w.pomiar.id, w.zamiast?.dose ?? null])).toEqual([[GH, 'gh-1', '0.8'], [GH, 'gh-9', null]]);
    f.ghTherapyPoints = stary; f.user.weight = 30.4;
    zegar(5); await x.d.b.savePatient(f, { ...x.nowa.opcje, zrodloWizyty: undefined, firstVisit: undefined, baselinePayload: baza, przyjeteZBazy: { patientId: x.d.patientId, wiersze } });
    expect(dawki(await x.d.glowa(x.d.b))).toEqual([['gh-1', '1.1'], ['gh-9', '1.0']]);
    expect(x.d.pytania.b).toHaveLength(1);
  });
  it('dawka i pomiar zmienione razem: jedno okno, przyjęte oba', async () => {
    const x = await przebieg(p => { nowaDawka(p); p.advanced.data.measurements[0].height = 132; });
    expect(x.pytania).toHaveLength(1);
    expect(x.pytania[0].map(([gdzie, rodzaj]) => [gdzie, rodzaj]).sort()).toEqual([['advanced', 'zmieniony'], [GH, 'zmieniony']]);
    expect(x.dawki).toEqual([['gh-1', '1.1']]);
    expect(x.glowa.advanced.data.measurements[0].height).toBe(132);
  });
  it('po przyjęciu dawki punkt zostaje przy swoim pomiarze, choć gdzie indziej zmienił się jego identyfikator', async () => {
    const lacz = uid => p => { p.advanced.data.measurements[1].uid = uid; Object.assign(lista(p)[0], { measurementUid: uid }); };
    const x = await przebieg(p => { lacz('m-po-scaleniu')(p); nowaDawka(p); }, null, { v1: lacz('m-para-fikcyjny') });
    const uidy = new Set(x.glowa.advanced.data.measurements.map(w => w.uid));
    expect(x.dawki).toEqual([['gh-1', '1.1']]);
    expect(uidy.has(lista(x.glowa)[0].measurementUid)).toBe(true);
    expect(tempo(x.glowa).filter(m => m[0] === 132)).toHaveLength(1);
  });
  describe('dwa punkty w jednym miesiącu wieku', () => {
    const dwa = p => { lista(p).push(punkt('gh-2', 3, '0.9')); };
    const miesiace = x => lista(x.glowa).map(p => [p.id, p.ageMonths, p.dose]);
    const A = [p => { lista(p)[1].ageMonths = 5; }, f => { lista(f).push(punkt('gh-5', 5, '1.2')); }];
    const B = [p => { lista(p).push(punkt('gh-9', 5, '1.0')); }, f => { lista(f)[1].ageMonths = 5; }];
    it('punkt przesunięty gdzie indziej na miesiąc punktu dodanego tutaj: zostaje wybrany', async () => {
      const x = await przebieg(...A, { v1: dwa });
      expect(x.d.pytania.b[0].map(i => [i.pomiar.id, i.kolizja[0].wFormularzu.id, i.kolizja[0].wBazie])).toEqual([['gh-2', 'gh-5', null]]);
      expect(miesiace(x)).toEqual([['gh-1', 0, '0.8'], ['gh-2', 5, '0.9']]);
      await koniec();
      expect(miesiace(await przebieg(...A, { v1: dwa, odp: 'nadpisz' }))).toEqual([['gh-1', 0, '0.8'], ['gh-2', 3, '0.9'], ['gh-5', 5, '1.2']]);
      await koniec();
      expect(miesiace(await przebieg(...A, { v1: dwa, odp: null }))).toEqual([['gh-1', 0, '0.8'], ['gh-2', 3, '0.9'], ['gh-5', 5, '1.2']]);
    });
    it('punkt dodany gdzie indziej w miesiącu, na który tutaj przesunięto inny: ten wraca do wersji z bazy', async () => {
      const x = await przebieg(...B, { v1: dwa });
      expect(x.d.pytania.b[0].map(i => [i.pomiar.id, i.kolizja[0].wFormularzu.id, i.kolizja[0].wBazie.ageMonths])).toEqual([['gh-9', 'gh-2', 3]]);
      expect(miesiace(x)).toEqual([['gh-1', 0, '0.8'], ['gh-2', 3, '0.9'], ['gh-9', 5, '1.0']]);
    });
    it.each([
      ['punkt wracający do wersji z bazy', () => {}, [['gh-9', ['gh-2', 'gh-5']]]],
      ['ten sam punkt z wynikiem IGF-1 z drugiego urządzenia', p => { lista(p)[1].igf1 = 300; }, [['gh-2', ['gh-5']], ['gh-9', []]]],
    ])('%s trafia na miesiąc punktu dodanego tutaj: okno nazywa oba, dwóch dawek w miesiącu nie ma', async (_, naA, kolizje) => {
      const x = await przebieg(p => { naA(p); B[0](p); }, f => { B[1](f); lista(f).push(punkt('gh-5', 3, '1.2')); }, { v1: dwa });
      expect(x.d.pytania.b[0].map(i => [i.pomiar.id, (i.kolizja || []).map(k => k.wFormularzu.id)])).toEqual(kolizje);
      expect(miesiace(x)).toEqual([['gh-1', 0, '0.8'], ['gh-2', 3, '0.9'], ['gh-9', 5, '1.0']]);
    });
  });
  it.each([
    ['wiek punktu', { ageMonths: 3 }, [135, 138, 29.5]],
    ['wzrost punktu', { height: 135 }, [138, 135, 29.5]],
    ['wiek, wzrost i masa', { ageMonths: 3, height: 136, weight: 28.8 }, [135, 136, 28.8]],
  ])('%s poprawiony gdzie indziej: pomiar poprzedniej wizyty zostaje w historii', async (_, zmiana, zPunktu) => {
    // Poprzednia wizyta (11 l. 6 mies., 138 cm, 29,5 kg) jest w otwartym formularzu tylko jako punkt GH.
    const x = await przebieg(p => { Object.assign(lista(p)[1], zmiana); }, null, { v1: p => { lista(p).push(punkt('gh-2', 6, '0.9')); } });
    expect(x.pytania).toEqual([[[GH, 'zmieniony', '0.9', '0.9', false]]]);
    expect(tempo(x.glowa)).toContainEqual([138, 138, 29.5]);
    expect(lista(x.glowa).map(p => [p.ageYears * 12 + p.ageMonths, p.height, p.weight])).toContainEqual(zPunktu);
    const wiersz = x.glowa.advanced.data.measurements.filter(w => w.height === 138);
    expect(wiersz).toEqual([expect.objectContaining({ ageMonths: 138, weight: 29.5, uid: expect.stringMatching(/^m-visit-/) })]);
    // Otwarty formularz dostaje ten sam wiersz.
    expect(x.wynik.przyjeteZBazy.map(w => w.gdzie).sort()).toEqual(['advanced', GH]);
  });
  const gh2 = p => { lista(p).push(punkt('gh-2', 6, '0.9')); };
  it.each([
    ['od razu', false], ['w następnej wizycie', true],
  ])('pomiar poprzedniej wizyty usunięty na drugim urządzeniu (%s): okno o tym mówi, a po przyjęciu pomiar nie wraca', async (_, nastepna) => {
    const naA = async d => {
      await d.popraw(d.a, p => { lista(p)[1].ageMonths = 3; });
      let uid = 'm-visit-' + (await d.ostatnia(d.a)).payload.visit.visitId, current = true;
      if (nastepna) {
        const n = await d.otworzNowa(d.a);
        Object.assign(n.f.visit, { clinicalDateISO: '2026-07-20' }); Object.assign(n.f.user, { measuredAtISO: '2026-07-20', ageMonths: 7, height: 138.6 });
        await n.zapisz(); current = false;
        uid = (await d.glowa(d.a)).advanced.data.measurements.find(w => w.ageMonths === 138).uid;
      }
      const dateISO = current ? '2026-06-17' : (await d.glowa(d.a)).advanced.data.measurements.find(w => w.uid === uid).dateISO || null;
      await d.a.deleteMeasurementRow(d.patientId, { key: '138|138.00|29.50', uid, dateISO, ...(current && { current }) });
      expect(tempo(await d.glowa(d.a)).filter(m => m[0] === 138)).toEqual([]);
    };
    const x = await przebieg(null, null, { v1: gh2, naUrzadzeniuA: naA });
    expect(x.d.pytania.b[0].find(i => i.usunietyPomiar)?.usunietyPomiar).toMatchObject({ ageMonths: 138, height: 138, weight: 29.5 });
    expect(tempo(x.glowa).filter(m => m[0] === 138)).toEqual([]);
    expect(x.glowa.removedMeasurements.map(t => t.step)).toEqual([1]);
    await koniec();
    // Bez odpowiedzi zostaje to, co widać w formularzu.
    expect(tempo((await przebieg(null, null, { v1: gh2, naUrzadzeniuA: naA, odp: null })).glowa)).toContainEqual([138, 138, 29.5]);
  });
  it('poprzednia wizyta bez wzrostu i masy w bazie: pusty wiersz nie powstaje', async () => {
    const x = await przebieg(p => { Object.assign(p.user, { height: null, weight: null }); lista(p)[1].dose = '1.1'; }, null, { v1: gh2 });
    expect(x.glowa.advanced.data.measurements.every(w => w.height || w.weight)).toBe(true);
  });
  const zBadaniem = p => {
    gh2(p); lista(p)[1].boneAge = 9.5;
    const c = { version: 1, current: { years: 9.5, atAgeMonths: 138, dateISO: p.visit.clinicalDateISO, source: 'measured' }, last: null };
    Object.assign(p.advanced, { boneAgeYears: 9.5, boneAgeContext: c });
    Object.assign(p.advanced.data, { boneAgeContext: JSON.parse(JSON.stringify(c)), boneAgeMonths: 114 });
  };
  const wiekKostny = boneAge => p => { lista(p)[1].boneAge = boneAge; }, na138 = p => H.tempoMeasurements(p).filter(m => m.ageMonths === 138).map(m => [m.height, m.boneAgeYears ?? null]);
  const nastepnaNaA = async d => {
    const n = await d.otworzNowa(d.a);
    Object.assign(n.f.visit, { clinicalDateISO: '2026-07-20' }); Object.assign(n.f.user, { measuredAtISO: '2026-07-20', ageMonths: 7, height: 138.6 });
    await n.zapisz();
  };
  const usunV1 = async d => {
    const w = (await d.glowa(d.a)).advanced.data.measurements.find(m => m.ageMonths === 138);
    await d.a.deleteMeasurementRow(d.patientId, { key: '138|138.00|29.50', uid: w.uid, dateISO: w.dateISO || null });
  };
  it.each([['zmieniony', 8.5], ['skasowany', null]])('wiek kostny punktu %s gdzie indziej: badanie poprzedniej wizyty zostaje przy jej pomiarze', async (_, boneAge) => {
    expect(na138((await przebieg(wiekKostny(boneAge), null, { v1: zBadaniem })).glowa)).toEqual([[138, 9.5]]);
    await koniec();
    // Po następnej wizycie na drugim urządzeniu liczy się sam punkt, tak jak przy otwarciu kolejnej wizyty.
    const x = await przebieg(null, null, { v1: zBadaniem, naUrzadzeniuA: async d => { await nastepnaNaA(d); await d.popraw(d.a, wiekKostny(boneAge)); } });
    expect(na138(x.glowa)).toEqual([[138, boneAge]]);
  });
  it.each([['poprawiony', 10], ['skasowany', null]])('wiek kostny punktu %s tutaj, a gdzie indziej tylko dawka: w historii zostaje wersja stąd', async (_, boneAge) => {
    const x = await przebieg(p => { lista(p)[1].dose = '1.4'; }, wiekKostny(boneAge), { v1: zBadaniem });
    expect([lista(x.glowa)[1].dose, lista(x.glowa)[1].boneAge]).toEqual(['1.4', boneAge]);
    expect(na138(x.glowa)).toEqual([[138, boneAge]]);
  });
  it('napis o usuniętym pomiarze jest przy punkcie, który go pokazywał; bez odpowiedzi czeka tylko ten punkt', async () => {
    const naUrzadzeniuA = async d => { await d.popraw(d.a, p => { nowaDawka(p); lista(p)[1].ageMonths = 3; }); await nastepnaNaA(d); await usunV1(d); };
    const x = await przebieg(null, null, { v1: gh2, naUrzadzeniuA });
    expect(x.d.pytania.b[0].map(i => [i.pomiar.id, !!i.usunietyPomiar, !!i.wObu])).toEqual([['gh-1', false, false], ['gh-2', true, false]]);
    await koniec();
    const bez = await przebieg(null, null, { v1: gh2, naUrzadzeniuA, odp: null });
    expect(lista(bez.glowa).map(p => [p.id, p.ageMonths, p.dose])).toEqual([['gh-1', 0, '1.1'], ['gh-2', 6, '0.9']]);
  });
  it.each([
    ['punkt nadal go pokazuje, zmienił się tylko wiek kostny', wiekKostny(8.5), null],
    ['ten sam pomiar wpisano ponownie', p => { lista(p)[1].ageMonths = 3; }, p => { p.advanced.data.measurements.push({ uid: 'm-nowy', ageMonths: 138, ageYears: 11.5, height: 138, weight: 29.5 }); }],
  ])('bez napisu o usuniętym pomiarze: %s', async (_, zmiana, ponownie) => {
    const x = await przebieg(null, null, { v1: zBadaniem, naUrzadzeniuA: async d => { await d.popraw(d.a, zmiana); await nastepnaNaA(d); await usunV1(d); if (ponownie) await d.popraw(d.a, ponownie); } });
    expect(x.d.pytania.b[0].some(i => i.usunietyPomiar)).toBe(false);
    expect(na138(x.glowa)).toHaveLength(1);
  });
  it('wzrost punktu zmieniony w obu miejscach: po przyjęciu pomiar poprzedniej wizyty zostaje', async () => {
    const x = await przebieg(p => { lista(p)[1].height = 135; }, f => { lista(f)[1].height = 138.4; }, { v1: gh2 });
    expect(tempo(x.glowa)).toContainEqual([138, 138, 29.5]);
  });
  it('sama dawka: pomiar poprzedniej wizyty nie dostaje drugiego wiersza', async () => {
    const x = await przebieg(p => { lista(p)[1].dose = '1.1'; }, null, { v1: p => { lista(p).push(punkt('gh-2', 6, '0.9')); } });
    expect(x.wynik.przyjeteZBazy.map(w => w.gdzie)).toEqual([GH]);
    expect(tempo(x.glowa).filter(m => m[0] === 138)).toEqual([[138, 138, 29.5]]);
  });
  it('kopia punktu w „Spożyciu” idzie za przyjętym punktem, a prawdziwy pomiar zostaje', async () => {
    const kopia = (h, w) => ({ ageMonths: 129, ageYears: 10.75, height: h, weight: w, ghId: 'gh-3', ghSync: true });
    const v1 = p => { lista(p).push(punkt('gh-3', 9, '0.9', { ageYears: 10, height: 133, weight: 27 })); p.intake = { ...p.intake, history: [kopia(133, 27)] }; };
    const naA = p => { Object.assign(lista(p)[1], { height: 132, weight: 25.4 }); };
    const spozycie = x => x.glowa.intake.history.filter(w => w.ageMonths === 129).map(w => [w.height, w.weight, w.ghId ?? null]);
    expect(spozycie(await przebieg(naA, null, { v1 }))).toEqual([[132, 25.4, 'gh-3']]);
    await koniec();
    const zWierszem = p => { v1(p); p.advanced.data.measurements.push({ ageMonths: 129, ageYears: 10.75, height: 133, weight: 27 }); };
    expect(spozycie(await przebieg(naA, null, { v1: zWierszem }))).toEqual([[133, 27, null]]);
  });
  // Kalkulator zapisuje dawkę ze śladem zaokrąglenia, a „Edytuj punkt” liczy ją na nowo z wpisanej liczby.
  it.each([
    ['ślad zaokrąglenia', 0.7000000000000001, 0.7000000000000001 / 28],
    ['dawny punkt z dawką na kilogram do trzech miejsc', 0.35, 0.013],
    ['dawny punkt bez dawki dobowej', undefined, 0.025, 0.7],
    ['dawny punkt z dawką dobową do czterech miejsc', 0.7004, 0.7004 / 28],
  ])('%s nie jest zmianą dawki', async (_, doseAbs, dose, dobowa = doseAbs) => {
    const v1 = p => { Object.assign(lista(p)[0], { doseAbs, dose, weight: 28 }); };
    const odNowa = (mg, pola) => p => { Object.assign(lista(p)[0], { doseAbs: mg, dose: mg / 28, ...pola }); };
    const mg = Math.round(dobowa * 100) / 100, wynik = x => [lista(x.glowa)[0].doseAbs, lista(x.glowa)[0].boneAge];
    expect((await przebieg(odNowa(mg), null, { v1 })).pytania).toEqual([]);
    await koniec();
    const x = await przebieg(odNowa(mg, { boneAge: 10 }), odNowa(0.9), { v1 });
    expect(wynik(x)).toEqual([0.9, 10]);
    expect(x.d.pytania.b[0][0].wObu).toBeUndefined();
    await koniec();
    expect(wynik(await przebieg(odNowa(0.9), odNowa(mg, { boneAge: 10 }), { v1 }))).toEqual([0.9, 10]);
  });
  it('granica: punkt usunięty gdzie indziej wraca bez pytania, jak dotąd', async () => {
    const x = await przebieg(p => { p.ghTherapyPoints = []; });
    expect(x.pytania).toEqual([]);
    expect(x.dawki).toEqual([['gh-1', '0.8']]);
  });
  it('wersja Free bez zmian', async () => {
    const x = await przebieg(nowaDawka, null, { plan: 'free' });
    expect(x.pytania).toEqual([]);
    expect(x.dawki).toEqual([['gh-1', '0.8']]);
  });
});

describe('P-GH-PUNKT-DWA-URZADZENIA • treść okna', () => {
  const src = readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
  const okno = loadBrowserScript('vilda_gh_dawka.js', loadBrowserScript('vilda_gh_dawka_dane.js', {}));
  const nazwy = ['wiekLataMianownik', 'Le', 'conflictDay', 'conflictMonths', 'conflictMeasurement', 'conflictPoint', 'conflictPointDetails', 'conflictEntry', 'conflictEntryDetails', 'conflictList', 'conflictDetails', 'conflictLines', 'Gh4', 'Gh1', 'GhBa', 'GhL'];
  const linie = new Function('i', nazwy.map(n => funkcjaZ(src, n)).join('\n') + '\nreturn conflictLines;')(okno);
  const p = punkt('gh-1', 6, 0.03, { doseAbs: 0.9 });
  it('zmieniona dawka: obie wartości i skutek obu przycisków', () => {
    expect(linie([{ gdzie: GH, rodzaj: 'zmieniony', pomiar: { ...p, dose: 0.037, doseAbs: 1.1 }, wZapisie: p }])).toEqual([
      'punkt leczenia GH zmieniony gdzie indziej:\n' +
      'W bazie: Kontynuacja leczenia, wiek 11 lat 6 mies., dawka 1,10 mg/d (0,037 mg/kg/d), Omnitrope 5 mg\n' +
      'W formularzu: Kontynuacja leczenia, wiek 11 lat 6 mies., dawka 0,90 mg/d (0,030 mg/kg/d), Omnitrope 5 mg\n' +
      'Po „Przyjmij dane z bazy” zostanie punkt z bazy.\nPo „Zapisz to, co w formularzu” zostanie punkt z formularza.']);
  });
  it('inne różnice są nazwane tylko wtedy, gdy są', () => {
    const [t] = linie([{ gdzie: GH, rodzaj: 'zmieniony', wObu: true, pomiar: { ...p, weight: 30, boneAge: 9.5 }, wZapisie: p }]);
    expect(t).toMatch(/^punkt leczenia GH zmieniony w obu miejscach:/);
    expect(t).toContain('Omnitrope 5 mg, masa 30 kg, wiek kostny 9,5 l.\n');
    expect(t).toContain('Omnitrope 5 mg, masa 29,5 kg, bez: wiek kostny\n');
    expect(t).not.toContain('wzrost');
  });
  it('gdy po przyjęciu zostają zmiany z obu miejsc, okno podaje cały wynik', () => {
    const baza = { ...p, dose: 0.037, doseAbs: 1.1 }, formularz = { ...p, boneAge: 10 };
    const [t] = linie([{ gdzie: GH, rodzaj: 'zmieniony', punktWBazie: baza, pomiar: { ...baza, boneAge: 10 }, wZapisie: formularz }]);
    expect(t.split('\n').slice(1, 4)).toEqual([
      'W bazie: Kontynuacja leczenia, wiek 11 lat 6 mies., dawka 1,10 mg/d (0,037 mg/kg/d), Omnitrope 5 mg, bez: wiek kostny',
      'W formularzu: Kontynuacja leczenia, wiek 11 lat 6 mies., dawka 0,90 mg/d (0,030 mg/kg/d), Omnitrope 5 mg, wiek kostny 10 l.',
      'Po „Przyjmij dane z bazy” zostanie: Kontynuacja leczenia, wiek 11 lat 6 mies., dawka 1,10 mg/d (0,037 mg/kg/d), Omnitrope 5 mg, wiek kostny 10 l.']);
  });
  it('sama liczba dni od dawki przy IGF-1: wersje różnią się w oknie', () => {
    const [t] = linie([{ gdzie: GH, rodzaj: 'zmieniony', pomiar: { ...p, igf1: 310, igf1Unit: 'ng/mL', igf1DaysSinceDose: 6 }, wZapisie: { ...p, igf1: 310, igf1Unit: 'ng/mL', igf1DaysSinceDose: 2 } }]);
    expect(t).toContain('IGF-1 310 ng/mL, 6 dni od dawki\nW formularzu');
    expect(t).toContain('IGF-1 310 ng/mL, 2 dni od dawki\nPo „Przyjmij');
  });
  it('strona bez modułu dawek: dawka zaokrąglona, także dobowa', () => {
    const bez = new Function('i', nazwy.map(n => funkcjaZ(src, n)).join('\n') + '\nreturn conflictLines;')({});
    expect(bez([{ gdzie: GH, rodzaj: 'dodany', pomiar: { ...p, dose: 0.7 / 28, doseAbs: 0.7 } }])[0]).toContain('dawka 0,70 mg/d (0,025 mg/kg/d)');
  });
  it('dwa punkty w jednym miesiącu: okno pokazuje oba i mówi, co stanie się z drugim', () => {
    const inny = { ...p, id: 'gh-5', dose: 0.04, doseAbs: 1.2 };
    const [t] = linie([{ gdzie: GH, rodzaj: 'dodany', wObu: true, pomiar: p, kolizja: [{ wFormularzu: inny, wBazie: null }] }]);
    expect(t).toContain('\nW formularzu w tym samym miesiącu jest inny punkt: Kontynuacja leczenia, wiek 11 lat 6 mies., dawka 1,20 mg/d');
    expect(t).toContain('ten punkt zostanie. Tamten zniknie.');
    expect(linie([{ gdzie: GH, rodzaj: 'zmieniony', wObu: true, pomiar: { ...p, dose: 0.05 }, wZapisie: p, kolizja: [{ wFormularzu: inny, wBazie: { ...inny, ageMonths: 3 } }] }])[0])
      .toContain('zostanie punkt z bazy. Tamten wróci do wersji z bazy: Kontynuacja leczenia, wiek 11 lat 3 mies.');
  });
  it('dwa inne punkty: okno mówi osobno o każdym; dodany punkt nie jest „zmieniony w obu miejscach”', () => {
    const drugi = { ...p, id: 'gh-2', ageMonths: 6 }, trzeci = { ...p, id: 'gh-5', ageMonths: 3 };
    const [t] = linie([{ gdzie: GH, rodzaj: 'dodany', wObu: true, pomiar: p, kolizja: [{ wFormularzu: drugi, wBazie: { ...drugi, ageMonths: 3 } }, { wFormularzu: trzeci, wBazie: null }] }]);
    expect(t).toMatch(/^punkt leczenia GH dodany gdzie indziej: /);
    expect(t).toContain('jest też punkt, z którym by się zbiegł: Kontynuacja leczenia, wiek 11 lat 3 mies.');
    expect(t).toMatch(/Pierwszy z nich wróci do wersji z bazy: .*wiek 11 lat 3 mies\..* Drugi zniknie\./);
  });
  it('usunięty pomiar poprzedniej wizyty jest nazwany w oknie', () => {
    const [t] = linie([{ gdzie: GH, rodzaj: 'zmieniony', wObu: true, pomiar: { ...p, ageMonths: 3 }, wZapisie: p, usunietyPomiar: { ageMonths: 138, height: 138, weight: 29.5 } }]);
    expect(t).toMatch(/\nNa innym urządzeniu usunięto pomiar poprzedniej wizyty: wiek 11 lat 6 mies\., wzrost 138.* Po „Przyjmij dane z bazy” zniknie także tutaj\.$/);
  });
  it('dawki różne dopiero na dalszym miejscu są zapisane dokładnie', () => {
    const [t] = linie([{ gdzie: GH, rodzaj: 'zmieniony', pomiar: { ...p, doseAbs: 1.302, dose: 0.0434 }, wZapisie: { ...p, doseAbs: 1.301, dose: 0.04337 } }]);
    expect(t).toMatch(/dawka 1,302 mg\/d .*\nW formularzu: .*dawka 1,301 mg\/d /);
    // Dawny punkt bez dawki dobowej ma ją policzoną z masy.
    expect(linie([{ gdzie: GH, rodzaj: 'zmieniony', pomiar: { ...p, doseAbs: 1.302, dose: 1.302 / 29.5 }, wZapisie: { ...p, doseAbs: undefined, dose: 1.301 / 29.5 } }])[0]).toMatch(/W formularzu: .*dawka 1,301 mg\/d /);
  });
  it('dodany punkt i cztery punkty z innym wiekiem: każdy ma własną linię', () => {
    expect(linie([{ gdzie: GH, rodzaj: 'dodany', pomiar: p }])[0]).toBe('punkt leczenia GH dodany gdzie indziej: Kontynuacja leczenia, wiek 11 lat 6 mies., ' +
      'dawka 0,90 mg/d (0,030 mg/kg/d), Omnitrope 5 mg, program SNP, wzrost 138 cm, masa 29,5 kg\n' +
      'Po „Przyjmij dane z bazy” ten punkt zostanie.\nPo „Zapisz to, co w formularzu” nie będzie go w zapisanej wizycie.');
    expect(linie([1, 2, 3, 4].map(n => ({ gdzie: GH, rodzaj: 'zmieniony', pomiar: { ...p, id: n, ageMonths: n }, wZapisie: { ...p, id: n, ageMonths: n + 1 } })))).toHaveLength(4);
  });
});
