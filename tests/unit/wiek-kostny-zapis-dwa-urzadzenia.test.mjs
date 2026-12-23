// P-WIEK-KOSTNY-ZAPIS: dwa urządzenia jednego konta, PRO, prawdziwe scalanie. Dane fikcyjne.
import {afterEach, describe, expect, it} from 'vitest';
import {dwaUrzadzenia, klon, koniec, kostne, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';

afterEach(koniec);
const wiersz126 = p => p.advanced.data.measurements.find(w => w.ageMonths === 126);

describe('wiersz historii', () => {
  it('A dopisuje wiek kostny w wierszu zapisanej wizyty, B zapisuje nowa wizyte z formularza otwartego wczesniej', async () => {
    const d = await dwaUrzadzenia();
    zegar(1);
    const nowa = await d.otworzNowa(d.b);                       // B: formularz nowej wizyty otwarty
    zegar(2);
    await d.popraw(d.a, p => { wiersz126(p).boneAgeYears = 9.5; }); // A: sam wiek kostny
    await d.sync(d.a, d.b);                                      // B dostaje poprawke w tle
    expect(kostne(await d.glowa(d.b))[0]).toEqual([126, 131.5, 26.5, 9.5]);
    zegar(3);
    const wynik = await nowa.zapisz();
    const poZapisie = kostne(await d.glowa(d.b));
    await d.sync(d.b, d.a);
    expect({pytania: d.pytania.b.map(p => p.length), b: poZapisie[0], a: kostne(await d.glowa(d.a))[0], przyjete: wynik.przyjeteZBazy.length})
      .toEqual({pytania: [1], b: [126, 131.5, 26.5, 9.5], a: [126, 131.5, 26.5, 9.5], przyjete: 1});
    // nic poza tym jednym wierszem: zarchiwizowany pomiar V1 i drugi wiersz bez zmian
    expect(poZapisie.slice(1)).toEqual([[132, 134.9, 28, null], [138, 138, 29.5, null]]);
  });

  it('A w swojej nowej wizycie zmienia 9 na 9,5, B zapisuje druga nowa wizyte ze starej kopii', async () => {
    const d = await dwaUrzadzenia(p => { p.advanced.data.measurements[0].boneAgeYears = 9; });
    zegar(1);
    const naB = await d.otworzNowa(d.b), naA = await d.otworzNowa(d.a);
    wiersz126(naA.f).boneAgeYears = 9.5;
    zegar(2); await naA.zapisz();
    expect(d.pytania.a).toEqual([]);
    await d.sync(d.a, d.b);
    zegar(3); await naB.zapisz();
    const g = await d.glowa(d.b);
    expect(wiersz126(g).boneAgeYears).toBe(9.5);
  });
});

describe('ta sama wizyta poprawiona na dwoch urzadzeniach: nic nie ginie (dziala juz dzis)', () => {
  it('stary formularz „Edytuj wizyte” po synchronizacji: odmowa z komunikatem, bez zapisu', async () => {
    const d = await dwaUrzadzenia();
    const stary = klon(await d.ostatnia(d.b));
    zegar(1);
    await d.popraw(d.a, p => { wiersz126(p).boneAgeYears = 9.5; });
    await d.sync(d.a, d.b);
    await expect(d.popraw(d.b, p => { p.user.weight = 29.7; }, stary)).rejects.toMatchObject({code: 'VISIT_REVISION_CHANGED',
      message: 'Wizyta uległa zmianie. Otwórz ją ponownie z historii.'});
    expect(wiersz126(await d.glowa(d.b)).boneAgeYears).toBe(9.5);
  });

  it.each([
    ['wiersz historii', p => { wiersz126(p).boneAgeYears = 9.5; }, p => wiersz126(p).boneAgeYears ?? null],
    ['punkt GH', p => { p.ghTherapyPoints[0].boneAge = 9.5; }, p => p.ghTherapyPoints[0].boneAge],
    ['wynik wizyty', p => { const c = {version: 1, current: {years: 9.5, atAgeMonths: 138, dateISO: null, source: 'measured', id: 'x'}, last: null};
      Object.assign(p.advanced, {boneAgeYears: 9.5, boneAgeContext: c}); Object.assign(p.advanced.data, {boneAgeContext: klon(c), boneAgeMonths: 114}); }, p => p.advanced.boneAgeYears]
  ])('%s: A bez sieci zmienia sam wiek kostny, B mase tej samej wizyty: „Konflikt korekt”, obie wersje', async (_n, zmien, czytaj) => {
    const d = await dwaUrzadzenia();
    zegar(1); await d.popraw(d.a, zmien);
    zegar(2); await d.popraw(d.b, p => { p.user.weight = 29.7; });
    await d.sync(d.a, d.b); await d.sync(d.b, d.a);
    for (const v of [d.a, d.b]) {
      const {payload} = await d.ostatnia(v), wersje = [payload, ...payload._visitCorrection.alternatives.map(x => x.payload)];
      expect(wersje.map(p => [p.user.weight, czytaj(p)]).sort((x, y) => x[0] - y[0])).toEqual([[29.5, 9.5], [29.7, null]]);
    }
  });
});
