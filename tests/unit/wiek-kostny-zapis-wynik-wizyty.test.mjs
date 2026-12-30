// P-WIEK-KOSTNY-ZAPIS: „Wiek kostny tej wizyty" (V1) zmieniony na A, a na B otwarta nowa wizyta ze starszej kopii V1.
// Pomiar V1 jest w formularzu B wierszem historii m-visit-<V1>. Prawdziwy sejf, scalanie i archiwizacja. Dane fikcyjne.
import {afterEach, expect, it} from 'vitest';
import {dwaUrzadzenia, klon, koniec, kostne, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';

afterEach(koniec);
const wynikWizyty = (p, lata) => {
  const c = {version: 1, current: lata === null ? null : {years: lata, atAgeMonths: 138, dateISO: null, source: 'measured', id: 'ba-' + lata}, last: null};
  Object.assign(p.advanced, {boneAgeYears: lata, boneAgeContext: c});
  Object.assign(p.advanced.data, {boneAgeContext: klon(c), boneAgeMonths: lata === null ? null : Math.round(lata * 12)});
};
async function przebieg({start = null, naA, odpowiedz = 'scal', wB}) {
  const d = await dwaUrzadzenia(p => { if (start !== null) wynikWizyty(p, start); });
  d.odpowiadaj(odpowiedz);
  zegar(1); const nowa = await d.otworzNowa(d.b);
  wB?.(nowa.f);
  zegar(2); await d.popraw(d.a, naA);
  await d.sync(d.a, d.b);
  zegar(3); const wynik = await nowa.zapisz();
  await d.sync(d.b, d.a);
  const g = await d.glowa(d.b);
  expect(kostne(await d.glowa(d.a))).toEqual(kostne(g));
  // Pytanie o sam punkt (dawka): P-GH-PUNKT-DWA-URZADZENIA.
  return {d, wynik, pytania: d.pytania.b.map(p => p.filter(x => x.gdzie !== 'ghTherapyPoints')).filter(p => p.length), archiwum: kostne(g)[2], ile: kostne(g).length};
}

it('A dopisuje wynik 9,5: jedno pytanie, przyjety wynik jest przy pomiarze V1 w nowej wizycie', async () => {
  const {pytania, archiwum, ile, wynik} = await przebieg({naA: p => wynikWizyty(p, 9.5)});
  expect(pytania.map(p => p.length)).toEqual([1]);
  expect(pytania[0][0]).toMatchObject({gdzie: 'advanced', rodzaj: 'zmieniony',
    pomiar: {ageMonths: 138, height: 138, weight: 29.5, boneAgeYears: 9.5}, wZapisie: {ageMonths: 138, height: 138, weight: 29.5}});
  expect(archiwum).toEqual([138, 138, 29.5, 9.5]);
  expect(ile).toBe(3);
  expect(wynik.przyjeteZBazy.map(x => x.gdzie)).toEqual(['advanced']);
});
it('A zmienia wynik 9 na 9,5: pytanie, przyjety 9,5; „Zapisz to, co w formularzu” zostawia 9', async () => {
  expect((await przebieg({start: 9, naA: p => wynikWizyty(p, 9.5)})).archiwum).toEqual([138, 138, 29.5, 9.5]);
  await koniec();
  const drugi = await przebieg({start: 9, naA: p => wynikWizyty(p, 9.5), odpowiedz: 'nadpisz'});
  expect(drugi.pytania.length).toBe(1);
  expect(drugi.archiwum).toEqual([138, 138, 29.5, 9]);
});
it('A kasuje bledny wynik 9: pytanie, po przyjeciu nie wraca', async () => {
  const {pytania, archiwum} = await przebieg({start: 9, naA: p => wynikWizyty(p, null)});
  expect(pytania.length).toBe(1);
  expect(archiwum).toEqual([138, 138, 29.5, null]);
});
it('A zmienia w V1 cos innego (dawka GH), wynik 9 bez zmian: bez pytania', async () => {
  const {pytania, archiwum} = await przebieg({start: 9, naA: p => { p.ghTherapyPoints[0].dose = '0.9'; }});
  expect(pytania).toEqual([]);
  expect(archiwum).toEqual([138, 138, 29.5, 9]);
});
// PRO pyta od P-BRAMA-DWA-OKNA (C3, decyzja wlasciciela 2026-12-24); dotad zostawalo 10 bez pytania.
it('lekarz na B sam wpisal inny wiek kostny tego pomiaru: jedno pytanie z obiema wartosciami, zostaje wybrana', async () => {
  for (const [odpowiedz, zostaje] of [['scal', 9.5], ['nadpisz', 10]]) {
    const {pytania, archiwum, ile} = await przebieg({naA: p => wynikWizyty(p, 9.5), odpowiedz,
      wB: f => { f.advanced.data.measurements.find(w => w.ageMonths === 138).boneAgeYears = 10; }});
    expect(pytania.map(p => p.length)).toEqual([1]);
    expect(pytania[0][0]).toMatchObject({rodzaj: 'zmieniony', wBazie: {boneAgeYears: 9.5}, wZapisie: {boneAgeYears: 10}});
    expect([odpowiedz, archiwum, ile]).toEqual([odpowiedz, [138, 138, 29.5, zostaje], 3]);
    await koniec();
  }
});
it('lekarz na B skasowal wiersz V1: nie wraca', async () => {
  const d = await przebieg({naA: p => wynikWizyty(p, 9.5),
    wB: f => { f.advanced.data.measurements = f.advanced.data.measurements.filter(w => w.ageMonths !== 138); }});
  expect(d.pytania).toEqual([]);
  expect(d.ile).toBe(2);
});
