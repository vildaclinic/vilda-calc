import { afterEach, describe, expect, it } from 'vitest';
import { dwaUrzadzenia, klon, koniec, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';

// P-SLAD-USUNIECIA (docs/clinical/ALGORITHMS.md): co się dzieje ze śladem usunięcia, gdy pomiar wraca, wizyta jest zapisywana dalej,
// karty są scalane albo zapisuje starsza aplikacja. Dwa prawdziwe sejfy PRO z synchronizacją, dane fikcyjne.
afterEach(koniec);
const lista = p => p.advanced.data.measurements, slady = p => p.removedMeasurements || [];
const miesiace = p => lista(p).map(r => r.ageMonths).sort((a, b) => a - b);
const usun = (d, v = d.a) => v.deleteMeasurementRow(d.patientId, { key: '132|134.90|28.00', uid: 'm-f-132', dateISO: null });
// Pytania o usunięcie; inne zmiany mają własne reguły.
const rodzaje = d => d.pytania.b.flat().filter(item => item.rodzaj === 'usuniety').map(item => [item.rodzaj, item.pomiar.ageMonths]);

describe('P-SLAD-USUNIECIA • ślad w rekordzie', () => {
  it('ma identyfikator, jeśli pomiar go ma, miesiąc, wymiary i licznik', async () => {
    let d = await dwaUrzadzenia();
    zegar(5); await usun(d);
    expect(slady(await d.glowa(d.a))).toEqual([{ uid: 'm-f-132', ageMonths: 132, height: 134.9, weight: 28, step: 1 }]);
    await koniec();
    d = await dwaUrzadzenia(p => { delete lista(p)[1].uid; });
    zegar(5); await d.a.deleteMeasurementRow(d.patientId, { key: '132|134.90|28.00', uid: null, dateISO: null });
    expect(slady(await d.glowa(d.a))).toEqual([{ ageMonths: 132, height: 134.9, weight: 28, step: 1 }]);
  });

  it('przechodzi na drugie urządzenie i do kolejnych wizyt', async () => {
    const d = await dwaUrzadzenia();
    zegar(1); const stary = await d.otworzNowa(d.b);
    zegar(2); await usun(d);
    for (const [m, dzien, mies] of [[3, '2026-07-20', 7], [4, '2026-08-20', 8]]) {
      zegar(m); const n = await d.otworzNowa(d.a);
      n.f.visit.clinicalDateISO = n.f.user.measuredAtISO = dzien; n.f.user.ageMonths = mies; await n.zapisz();
    }
    await d.sync(d.a, d.b);
    expect(slady(await d.glowa(d.b)).map(t => t.uid)).toEqual(['m-f-132']);
    zegar(6); await stary.zapisz();
    expect(rodzaje(d)).toEqual([['usuniety', 132]]);
    expect(miesiace(await d.glowa(d.b))).not.toContain(132);
  });

  it('zwykły zapis, poprawka pomiaru i nowy pomiar nie zostawiają śladu', async () => {
    const d = await dwaUrzadzenia(p => { delete lista(p)[1].uid; });
    zegar(1); await d.popraw(d.a, p => { p.user.notatka = 'fikcyjna'; });
    zegar(2); await d.popraw(d.a, p => { Object.assign(lista(p)[1], { ageMonths: 131, ageYears: 131 / 12 }); });
    zegar(2); await d.popraw(d.a, p => { lista(p)[1].weight = 28.4; });
    zegar(2); await d.popraw(d.a, p => { lista(p)[1].uid = 'm-f-dopisany'; });
    zegar(3); await d.popraw(d.a, p => { lista(p)[0].weight = 26.7; lista(p).push({ ageMonths: 120, ageYears: 10, height: 127, weight: 24 }); });
    zegar(4); await (await d.otworzNowa(d.a)).zapisz();
    expect(slady(await d.glowa(d.a))).toEqual([]);
  });
});

describe('P-SLAD-USUNIECIA • pomiar, który wrócił', () => {
  it('zostawiony przez „Zapisz to, co w formularzu” nie jest potem uznany za usunięty', async () => {
    const d = await dwaUrzadzenia(); d.odpowiadaj('nadpisz');
    zegar(1); const n = await d.otworzNowa(d.b);
    zegar(2); await usun(d); await d.sync(d.a, d.b);
    zegar(3); await n.zapisz();
    expect(slady(await d.glowa(d.b))).toMatchObject([{ uid: 'm-f-132', step: 2 }]);
    // A otwiera następną wizytę, a B w tym czasie poprawia co innego.
    await d.sync(d.b, d.a);
    zegar(4); const dalej = await d.otworzNowa(d.a);
    zegar(5); await d.popraw(d.b, p => { p.user.notatka = 'fikcyjna'; }); await d.sync(d.b, d.a);
    zegar(6); await dalej.zapisz();
    expect(d.pytania.a).toEqual([]);
    expect(miesiace(await d.glowa(d.a))).toContain(132);
  });

  it('usunięty po raz drugi daje pytanie', async () => {
    const d = await dwaUrzadzenia(); const wiersz = klon(lista(await d.glowa(d.a))[1]);
    zegar(1); await usun(d);
    zegar(2); await d.popraw(d.a, p => { lista(p).push(wiersz); }); await d.sync(d.a, d.b);
    zegar(3); const n = await d.otworzNowa(d.b);
    zegar(4); await usun(d); await d.sync(d.a, d.b);
    expect(slady(await d.glowa(d.b))).toMatchObject([{ uid: 'm-f-132', step: 3 }]);
    zegar(5); await n.zapisz();
    expect(rodzaje(d)).toEqual([['usuniety', 132]]);
  });

  it('„Przywróć tę wersję” sprzed usunięcia: pomiar jest w rekordzie, więc nikt o niego nie pyta', async () => {
    const d = await dwaUrzadzenia();
    zegar(1); const w2 = await d.otworzNowa(d.a); w2.f.visit.clinicalDateISO = '2026-07-20'; await w2.zapisz(); await d.sync(d.a, d.b);
    zegar(2); await usun(d); await d.sync(d.a, d.b);
    zegar(3); await d.a.restoreSnapshotAsNew(d.patientId, d.snapshotId); await d.sync(d.a, d.b);
    expect(miesiace(await d.glowa(d.a))).toContain(132);
    expect(slady(await d.glowa(d.a)).every(t => t.step === 2)).toBe(true);
    zegar(4); const n = await d.otworzNowa(d.b);
    zegar(5); await d.popraw(d.a, p => { p.user.notatka = 'fikcyjna'; }); await d.sync(d.a, d.b);
    zegar(6); await n.zapisz();
    expect(rodzaje(d)).toEqual([]);
    expect(miesiace(await d.glowa(d.b))).toContain(132);
  });
});

describe('P-SLAD-USUNIECIA • scalanie kart i starsza aplikacja', () => {
  it('„Scal pacjentów”: pomiar z drugiej karty wraca do karty docelowej i zostaje', async () => {
    const d = await dwaUrzadzenia();
    const druga = klon((await d.ostatnia(d.a)).payload);
    delete druga._visitCorrection; delete druga.user.measurementUid; delete druga.patientId; delete druga.visit.patientId;
    druga.visit.visitId = crypto.randomUUID();
    zegar(1); const { patientId } = await d.a.savePatient(druga, { dedup: false, forceNew: true });
    zegar(2); await usun(d);
    zegar(3); await d.a.mergePatients(patientId, d.patientId); await d.sync(d.a, d.b);
    expect(miesiace(await d.glowa(d.a))).toContain(132);
    zegar(4); const n = await d.otworzNowa(d.b);
    zegar(5); await d.popraw(d.a, p => { p.user.notatka = 'fikcyjna'; }); await d.sync(d.a, d.b);
    zegar(6); await n.zapisz();
    expect(rodzaje(d)).toEqual([]);
    expect(miesiace(await d.glowa(d.b))).toContain(132);
  });

  // Starsza aplikacja zapisuje rekord bez śladu. Usunięty pomiar wraca wtedy bez pytania, jak przed tą regułą.
  it('zapis bez śladu: bez pytania i nic nie znika', async () => {
    const d = await dwaUrzadzenia();
    zegar(1); const n = await d.otworzNowa(d.b);
    zegar(2); await usun(d);
    zegar(3); const row = (await d.a.getPatient(d.patientId)).snapshots[0], bez = klon(row.payload); delete bez.removedMeasurements;
    await d.a.updateSnapshotPayload(d.patientId, row.snapshotId, bez, { preserveSavedAt: true }); await d.sync(d.a, d.b);
    expect(slady(await d.glowa(d.b))).toEqual([]);
    zegar(4); await n.zapisz();
    expect(rodzaje(d)).toEqual([]);
    expect(miesiace(await d.glowa(d.b))).toContain(132);
  });
});

describe('P-SLAD-USUNIECIA • wiek kostny i ponowny zapis', () => {
  const ostatni = p => p.advanced.boneAgeContext.last;
  it.each([['scal', null], ['nadpisz', 10.5]])('ostatnie badanie usuniętego pomiaru, „%s”', async (odpowiedz, lata) => {
    const d = await dwaUrzadzenia(p => {
      lista(p)[1].boneAgeYears = 10.5;
      const last = { years: 10.5, atAgeMonths: 132, dateISO: null, source: 'measured' };
      for (const miejsce of [p.advanced, p.advanced.data]) miejsce.boneAgeContext = { version: 1, current: null, last: { ...last } };
      p.advanced.data.boneAgeMonths = 126;
    });
    d.odpowiadaj(odpowiedz);
    zegar(1); const n = await d.otworzNowa(d.b); expect(ostatni(n.f).years).toBe(10.5);
    zegar(2); await usun(d); await d.sync(d.a, d.b);
    zegar(3); await n.zapisz();
    expect(ostatni(await d.glowa(d.b))?.years ?? null).toBe(lata);
  });

  // Formularz, który nie mógł przejąć odpowiedzi, wysyła usunięty pomiar jeszcze raz.
  it('przyjęte usunięcie nie wraca i nie daje drugiego pytania, a zmieniony tu pomiar zostaje', async () => {
    for (const masa of [28, 28.4]) {
      const d = await dwaUrzadzenia(), formularz = [];
      zegar(1); const n = await d.otworzNowa(d.b); formularz.push(...klon(lista(n.f)));
      zegar(2); await usun(d); await d.sync(d.a, d.b);
      zegar(3); const wynik = await n.zapisz();
      expect(wynik.przyjeteZBazy).toMatchObject([{ gdzie: 'advanced', usuniety: true }]);
      const baza = klon(await d.glowa(d.b)), dalej = klon(baza); delete dalej._visitCorrection; delete dalej.removedMeasurements;
      lista(dalej).splice(0, lista(dalej).length, ...klon(formularz)); lista(dalej).find(r => r.ageMonths === 132).weight = masa;
      zegar(4); await d.b.savePatient(dalej, { patientId: d.patientId, dedup: false, baselinePayload: baza, przyjeteZBazy: { patientId: d.patientId, wiersze: wynik.przyjeteZBazy } });
      expect(d.pytania.b).toHaveLength(1);
      expect(miesiace(await d.glowa(d.b)).includes(132)).toBe(masa !== 28);
      await koniec();
    }
  });
});
