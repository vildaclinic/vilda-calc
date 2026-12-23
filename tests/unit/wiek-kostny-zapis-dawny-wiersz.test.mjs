// P-WIEK-KOSTNY-ZAPIS: dawny wiersz historii bez uid. Gabinet nadaje uid przy pierwszej poprawce (prepareMeasurements w vilda_home_growth.js),
// takze samego wieku kostnego. Drugie urzadzenie ma otwarta nowa wizyte ze starszej kopii, w ktorej ten wiersz uid nie ma. Dane fikcyjne.
import {afterEach, expect, it} from 'vitest';
import {dwaUrzadzenia, koniec, kostne, zegar} from '../support/dwa-urzadzenia-wizyta.mjs';
afterEach(koniec);
async function przebieg(zmiana, {uid = 'm-nowy-uid', odpowiedz = 'scal'} = {}) {
  const d = await dwaUrzadzenia(p => { p.advanced.data.measurements.forEach(w => { delete w.uid; }); p.ghTherapyPoints = []; });
  d.odpowiadaj(odpowiedz);
  zegar(1); const nowa = await d.otworzNowa(d.b);
  zegar(2); await d.popraw(d.a, p => { const w = p.advanced.data.measurements.find(x => x.ageMonths === 126); Object.assign(w, zmiana, uid ? {uid} : {}); });
  await d.sync(d.a, d.b);
  zegar(3); await nowa.zapisz();
  await d.sync(d.b, d.a);
  const g = await d.glowa(d.b);
  return {pytania: d.pytania.b.map(p => p.map(x => [x.rodzaj, x.pomiar.ageMonths, x.pomiar.height, x.pomiar.boneAgeYears ?? null])),
    wiersze126: g.advanced.data.measurements.filter(w => w.ageMonths === 126).map(w => [w.uid ?? null, w.height, w.boneAgeYears ?? null])};
}
it.each([
  ['uid nadany przy poprawce', {boneAgeYears: 9.5}, {}, 'm-nowy-uid'],
  ['bez nadania uid', {boneAgeYears: 9.5}, {uid: null}, null]
])('sam wiek kostny 9,5, %s: jedno pytanie i jeden wiersz z 9,5', async (_opis, zmiana, opcje, uid) => {
  const r = await przebieg(zmiana, opcje);
  expect(r.pytania).toEqual([[['zmieniony', 126, 131.5, 9.5]]]);
  expect(r.wiersze126.map(w => w.slice(1))).toEqual([[131.5, 9.5]]);
  expect([uid, null]).toContain(r.wiersze126[0][0]);
});
