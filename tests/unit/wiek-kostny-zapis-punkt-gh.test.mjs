// P-WIEK-KOSTNY-ZAPIS: pomiar poprzedniej wizyty, ktory formularz pokazuje tylko przez punkt GH, i wynik dopisany
// tej wizycie na innym urzadzeniu. Dane fikcyjne.
import {afterEach, expect, it} from 'vitest';
import {dwaUrzadzenia, klon, koniec, kostne, tryb, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';

const historia = loadBrowserScript('vilda_vault.js', {VildaGrowthMode: tryb('pro'), crypto: globalThis.crypto}).VildaGrowthHistory;
afterEach(koniec);
const wynikWizyty = (p, lata, source = 'measured') => {
  const c = {version: 1, current: lata === null ? null : {years: lata, atAgeMonths: 138, dateISO: null, source, ...(source === 'measured' ? {id: 'ba-' + lata} : {})}, last: null};
  Object.assign(p.advanced, {boneAgeYears: lata, boneAgeContext: c});
  Object.assign(p.advanced.data, {boneAgeContext: klon(c), boneAgeMonths: lata === null ? null : Math.round(lata * 12)});
};
const punktV1 = (p, reszta) => p.ghTherapyPoints.push({id: 'gh-2', type: 'cont', ageYears: 11, ageMonths: 6, height: 138, weight: 29.5, boneAge: null,
  dose: '0.8', doseUnit: 'mg', drug: 'Omnitrope 5 mg', program: 'SNP', ...reszta});
async function przebieg({punkt = {}, start, naA, odpowiedz = 'scal', wB}) {
  const d = await dwaUrzadzenia(p => { start?.(p); if (punkt) punktV1(p, {measurementUid: 'm-visit-' + p.visit.visitId, dateISO: '2026-06-17', ...punkt}); });
  d.odpowiadaj(odpowiedz);
  zegar(1); const nowa = await d.otworzNowa(d.b);
  wB?.(nowa.f);
  zegar(2); await d.popraw(d.a, naA);
  await d.sync(d.a, d.b);
  zegar(3); await nowa.zapisz();
  await d.sync(d.b, d.a);
  const g = await d.glowa(d.b);
  expect(kostne(await d.glowa(d.a))).toEqual(kostne(g));
  // Pytanie o sam punkt (dawka): P-GH-PUNKT-DWA-URZADZENIA.
  return {d, pytania: d.pytania.b.map(p => p.filter(x => x.gdzie !== 'ghTherapyPoints')).filter(p => p.length).map(p => p.map(x => [x.rodzaj, x.pomiar.ageMonths, x.pomiar.boneAgeYears ?? null])), wiersze: kostne(g).map(r => r[0] + '/' + (r[3] ?? '')), g};
}
it('wynik dopisany gdzie indziej: jedno pytanie „dopisany”, wiersz z uid wizyty; punkt GH bez zmian', async () => {
  const r = await przebieg({naA: p => wynikWizyty(p, 9.5)});
  expect(r.pytania).toEqual([[['dodany', 138, 9.5]]]);
  expect(r.wiersze).toEqual(['126/', '132/', '138/9.5']);
  expect(r.g.advanced.data.measurements[2]).toMatchObject({uid: r.g.ghTherapyPoints[1].measurementUid, dateISO: '2026-06-17', height: 138, weight: 29.5});
  expect(r.g.ghTherapyPoints[1].boneAge).toBe(null);
});
it('ten sam wynik jest juz w punkcie formularza: bez pytania', async () => {
  const r = await przebieg({punkt: {boneAge: 9.5}, naA: p => wynikWizyty(p, 9.5)});
  expect([r.pytania, r.wiersze]).toEqual([[], ['126/', '132/']]);
});
it('„Zapisz to, co w formularzu”: bez wiersza, poprzednia wizyta zachowuje 9,5', async () => {
  const r = await przebieg({naA: p => wynikWizyty(p, 9.5), odpowiedz: 'nadpisz'});
  expect([r.pytania.length, r.wiersze]).toEqual([1, ['126/', '132/']]);
  expect((await r.d.wiersze(r.d.b))[1].payload.advanced.boneAgeContext.current.years).toBe(9.5);
});
const DAWNY = {measurementUid: undefined, dateISO: undefined}, rowny = zmiany => ({ageMonths: 138, ageYears: 11.5, height: 138, weight: 29.5, ...zmiany});
it('dawny punkt i rowny wiersz bez uid: wynik dopisany gdzie indziej trafia do tego wiersza, pomiar zostaje jeden', async () => {
  const r = await przebieg({punkt: DAWNY, start: p => p.advanced.data.measurements.push(rowny()), naA: p => wynikWizyty(p, 9.5)});
  expect(r.pytania).toEqual([[['zmieniony', 138, 9.5]]]);
  expect(r.wiersze).toEqual(['126/', '132/', '138/9.5']);
  expect(historia.tempoMeasurements(r.g).filter(q => q.ageMonths === 138).map(q => q.boneAgeYears)).toEqual([9.5]);
});
it('punkt z identyfikatorem innego pomiaru: brama nie dodaje wiersza, ktorego nie da sie z nim sparowac', async () => {
  const r = await przebieg({punkt: {measurementUid: 'm-inny', dateISO: undefined}, naA: p => wynikWizyty(p, 9.5)});
  expect([r.pytania, r.wiersze]).toEqual([[], ['126/', '132/']]);
});
it('dawna wartosc bez czasu badania nie jest przypisywana (zasada 4): zmiana dawki na A, bez pytania', async () => {
  const r = await przebieg({start: p => wynikWizyty(p, 9, 'legacy'), naA: p => { p.ghTherapyPoints[0].dose = '0.9'; }});
  expect([r.pytania, r.wiersze]).toEqual([[], ['126/', '132/']]);
});
it('zmiana czegos innego na A, wynik znany przy otwarciu: bez pytania, wiersz z G10 zostaje', async () => {
  const r = await przebieg({start: p => wynikWizyty(p, 9), naA: p => { p.ghTherapyPoints[0].dose = '0.9'; }});
  expect([r.pytania, r.wiersze]).toEqual([[], ['126/', '132/', '138/9']]);
});
it('lekarz na B usunal wiersz z wynikiem: nie wraca', async () => {
  const r = await przebieg({start: p => wynikWizyty(p, 9), naA: p => wynikWizyty(p, 9.5), wB: f => { f.advanced.data.measurements = f.advanced.data.measurements.filter(w => w.ageMonths !== 138); }});
  expect([r.pytania, r.wiersze]).toEqual([[], ['126/', '132/']]);
});
it('bez punktu GH w formularzu (inny miesiac): jak dotad, bez pytania', async () => {
  const r = await przebieg({punkt: {ageMonths: 5}, naA: p => wynikWizyty(p, 9.5)});
  // V1 bez pasujacego punktu ma w formularzu wlasny wiersz, wiec to zwykle „zmieniony”.
  expect([r.pytania, r.wiersze]).toEqual([[[['zmieniony', 138, 9.5]]], ['126/', '132/', '138/9.5']]);
});
it('nastepna wizyta po przyjeciu: jeden wiersz V1, bez pytan', async () => {
  const r = await przebieg({naA: p => wynikWizyty(p, 9.5)}), d = r.d;
  zegar(4); const v3 = await d.otworzNowa(d.b);
  // otworzNowa ma staly wiek 11 l. 9 mies.; tu liczy sie tylko historia
  expect(kostne(v3.f).filter(w => w[0] === 138)).toEqual([[138, 138, 29.5, 9.5]]);
});
it.each([[true, null], [true, 9], [false, null], [false, 9]])('odczyt po przyjeciu (punkt z uid: %s, wynik przy otwarciu: %s): jeden pomiar V1 z 9,5', async (uid, start) => {
  const r = await przebieg({punkt: uid ? {} : {measurementUid: undefined, dateISO: undefined},
    start: start === null ? undefined : p => wynikWizyty(p, start), naA: p => wynikWizyty(p, 9.5)});
  expect(historia.tempoMeasurements(r.g).filter(q => q.ageMonths === 138).map(q => q.boneAgeYears)).toEqual([9.5]);
});
