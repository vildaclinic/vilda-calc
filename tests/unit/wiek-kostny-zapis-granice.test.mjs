// P-WIEK-KOSTNY-ZAPIS, granice: czego brama zapisu nie porownuje dla ZADNEGO pola. Wiek kostny ginie tam tak samo jak
// wzrost i dawka. Testy opisuja stan przed poprawka i po niej (bez roznicy). Dane fikcyjne.
import {afterEach, expect, it} from 'vitest';
import {dwaUrzadzenia, koniec, kostne, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';

afterEach(koniec);
const wiersz126 = p => p.advanced.data.measurements.find(w => w.ageMonths === 126);

it('wzrost poprzedniej wizyty: A poprawia 138 na 138,6; zapis nowej wizyty na B pyta i przyjmuje 138,6 (P-BRAMA-WIEK-DZIEN)', async () => {
  const d = await dwaUrzadzenia();
  zegar(1); const nowa = await d.otworzNowa(d.b);
  zegar(2); await d.popraw(d.a, p => { p.user.height = 138.6; });
  await d.sync(d.a, d.b);
  zegar(3); await nowa.zapisz();
  expect(d.pytania.b).toHaveLength(1);
  expect(kostne(await d.glowa(d.b))[2]).toEqual([138, 138.6, 29.5, null]);
  expect((await d.wiersze(d.b))[1].payload.user.height).toBe(138.6);
});

it('punkt GH: A zmienia dawke 0,8 na 0,9, dopisuje wiek kostny punktu i nowy punkt; B zapisuje nowa wizyte: okno pyta o oba (P-GH-PUNKT-DWA-URZADZENIA)', async () => {
  const d = await dwaUrzadzenia();
  zegar(1); const nowa = await d.otworzNowa(d.b);
  zegar(2); await d.popraw(d.a, p => {
    Object.assign(p.ghTherapyPoints[0], {dose: '0.9', boneAge: 9.5});
    p.ghTherapyPoints.push({...p.ghTherapyPoints[0], id: 'gh-2', type: 'continuation', ageMonths: 6, height: 138, weight: 29.5, boneAge: null});
  });
  await d.sync(d.a, d.b);
  zegar(3); await nowa.zapisz();
  const punkty = p => p.ghTherapyPoints.map(x => [x.id, x.dose, x.boneAge]);
  expect(d.pytania.b.map(p => p.map(x => [x.gdzie, x.rodzaj, x.pomiar.id]))).toEqual([[['ghTherapyPoints', 'zmieniony', 'gh-1'], ['ghTherapyPoints', 'dodany', 'gh-2']]]);
  expect(punkty(await d.glowa(d.b))).toEqual([['gh-1', '0.9', 9.5], ['gh-2', '0.9', null]]);
  expect(punkty((await d.wiersze(d.b))[1].payload)).toEqual([['gh-1', '0.9', 9.5], ['gh-2', '0.9', null]]);
});

it('bez sieci: B zapisuje nowa wizyte, zanim dostanie poprawke A; ginie tak samo wzrost i wiek kostny wiersza', async () => {
  const d = await dwaUrzadzenia();
  zegar(1); await d.popraw(d.a, p => { Object.assign(wiersz126(p), {height: 131.9, boneAgeYears: 9.5}); });
  zegar(2); const nowa = await d.otworzNowa(d.b); await nowa.zapisz();
  await d.sync(d.a, d.b); await d.sync(d.b, d.a);
  for (const v of [d.a, d.b]) {
    const g = await d.glowa(v), wizyty = await d.wiersze(v);
    expect(kostne(g)[0]).toEqual([126, 131.5, 26.5, null]);
    expect(kostne(wizyty[1].payload)[0]).toEqual([126, 131.9, 26.5, 9.5]);
  }
  expect(d.pytania).toEqual({a: [], b: []});
});
