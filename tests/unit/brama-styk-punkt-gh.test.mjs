import { afterEach, describe, expect, it } from 'vitest';
import { dwaUrzadzenia, klon, koniec, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';
import { wytnijFunkcje, zrodlo } from './sesja-zapisu-uprzaz.mjs';

// Styk P-GH-KOREKTA-WIZYTY z P-BRAMA-DWA-OKNA. Dane fikcyjne. Pomiar poprzedniej wizyty bywa w karcie tylko punktem leczenia GH.
// Nie może to dać cichej utraty pomiaru lub poprawki. O pomiar usunięty w drugim oknie okno nie pyta: zostaje z formularza.
afterEach(koniec);
const DZIEN = '2026-06-17', INNY = { ageMonths: 120, ageYears: 10, height: 127, weight: 24, uid: 'm-f-inny' };
const punkt = zmiany => p => {
  p.ghTherapyPoints.push({ id: 'gh-2', type: 'cont', ageYears: 11, ageMonths: 6, height: 138, weight: 29.5, boneAge: null, dose: '0.8',
    doseUnit: 'mg', drug: 'Omnitrope 5 mg', program: 'SNP', measurementUid: 'm-visit-' + p.visit.visitId, dateISO: DZIEN, ...zmiany });
};
const DAWNY = { measurementUid: undefined, dateISO: undefined };
const wiersze = p => p.advanced.data.measurements;
const widok = rows => rows.map(r => [r.ageMonths, r.height, r.weight]);
const src = zrodlo('vilda_auth_ui.js');
const linie = Function(['conflictDay', 'conflictMonths', 'conflictMeasurement', 'conflictList', 'conflictDetails', 'conflictLines', 'Gh4', 'Gh1', 'Le', 'GhBa', 'GhL']
  .map(name => wytnijFunkcje(src, name)).join('\n') +
  '\nvar wiekLataMianownik=n=>n===1?"rok":n%10>1&&n%10<5&&(n%100<12||n%100>14)?"lata":"lat";return conflictLines')();

// Urządzenie B otwiera następną wizytę, na A zmieniono poprzednią (`naA`), a z `nastepna` także zapisano tam kolejną wizytę.
async function przebieg({ v1, naA, wB, odpowiedz, nastepna }) {
  const d = await dwaUrzadzenia(v1);
  if (odpowiedz) d.odpowiadaj(odpowiedz);
  zegar(2); const nowa = await d.otworzNowa(d.b);
  zegar(3); await d.popraw(d.a, naA);
  if (nastepna) { zegar(4); await (await d.otworzNowa(d.a)).zapisz(); }
  await d.sync(d.a, d.b);
  const glowa = widok(wiersze(await d.glowa(d.b)));
  wB?.(nowa.f);
  zegar(6); await nowa.zapisz();
  // O sam punkt pyta osobna zasada: P-GH-PUNKT-DWA-URZADZENIA.
  const zapisane = await d.glowa(d.b), wszystkie = d.pytania.b.flat(), oPunkt = i => i.gdzie === 'ghTherapyPoints';
  const pytanie = wszystkie.filter(i => !oPunkt(i)), punkty = wszystkie.filter(oPunkt).map(i => [i.rodzaj, i.pomiar.id]);
  return { glowa, pytanie, punkty, zapisane, wiersze: widok(wiersze(zapisane)), pytania: pytanie.map(i => [i.rodzaj, ...widok([i.pomiar])[0]]) };
}
const DWA = [[126, 131.5, 26.5], [132, 134.9, 28]];

describe('Styk pytań o pomiar: poprzednia wizyta jako punkt leczenia GH', () => {
  // Przy otwieraniu kolejnej wizyty pomiar z punktem GH nie dostaje wiersza (P-GH-NOWY-POMIAR). Formularz B ma ten wiersz.
  it.each([
    ['z identyfikatorem', punkt()],
    ['dawny, bez identyfikatora', punkt(DAWNY)],
    ['razem z poprawką wzrostu', p => { p.user.height = 136; punkt({ height: 136 })(p); }],
    ['razem z poprawką wieku, punkt bez identyfikatora', p => { p.user.ageMonths = 5; punkt({ ageMonths: 5, ...DAWNY })(p); }]
  ])('punkt GH dodany w drugim oknie zastąpił wiersz w następnej wizycie (%s): pytanie tylko o punkt, pomiar zostaje', async (_, naA) => {
    const x = await przebieg({ naA, nastepna: true });
    expect(x.glowa).toEqual(DWA); // W bazie jest tylko punkt.
    expect(x.pytania).toEqual([]);
    expect(x.wiersze).toEqual([...DWA, [138, 138, 29.5]]);
    expect(x.punkty).toEqual([['dodany', 'gh-2']]);
    expect(x.zapisane.ghTherapyPoints.map(p => p.id)).toEqual(['gh-1', 'gh-2']);
  });

  it('pomiar usunięty obok punktu GH, który był tam już wcześniej: okno pyta (P-SLAD-USUNIECIA)', async () => {
    const obok = { ...INNY, ageMonths: 138, ageYears: 11.5, height: 137, weight: 29 };
    const x = await przebieg({ v1: p => { punkt()(p); wiersze(p).push({ ...obok }); }, naA: p => { wiersze(p).pop(); } });
    expect([x.pytania, x.wiersze]).toEqual([[['usuniety', 138, 137, 29]], DWA]);
  });

  it.each([['wzrost', p => { p.user.height = 136; }, [138, 136, 29.5]], ['wiek, wzrost i masa', p => { Object.assign(p.user, { ageMonths: 5, height: 136, weight: 31 }); }, [137, 136, 31]]])(
    'poprawiona wizyta (%s) obok wiersza z tymi samymi dawnymi wartościami: zostają oba', async (_, naA, pomiar) => {
      for (const pola of [{}, { dateISO: DZIEN }, { uid: 'm-para-fikcyjny' }]) {
        const x = await przebieg({ naA, v1: p => { punkt()(p); wiersze(p).push({ ageMonths: 138, ageYears: 11.5, height: 138, weight: 29.5, ...pola }); } });
        expect(x.pytania).toEqual([['dodany', ...pomiar]]);
        expect(x.wiersze.map(String).sort()).toEqual([...DWA, [138, 138, 29.5], pomiar].map(String).sort());
        await koniec();
      }
    });

  it('jedno okno: poprawiona wizyta z punktu GH i pomiar poprawiony w obu oknach; usunięty tam ma własną pozycję', async () => {
    const dane = { v1: p => { punkt()(p); wiersze(p).unshift({ ...INNY }); }, naA: p => { p.user.height = 136; wiersze(p).shift(); wiersze(p)[1].height = 135.4; },
      wB: f => { wiersze(f)[2].weight = 28.7; } };
    const x = await przebieg(dane), wBazie = x.pytanie.find(i => i.wBazie);
    expect([...x.pytania].sort()).toEqual([['dodany', 138, 136, 29.5], ['usuniety', 120, 127, 24], ['zmieniony', 132, 135.4, 28.7]]);
    expect(widok([wBazie.wBazie, wBazie.wZapisie])).toEqual([[132, 135.4, 28], [132, 134.9, 28.7]]);
    expect(x.wiersze).toEqual([DWA[0], [132, 135.4, 28.7], [138, 136, 29.5]]);
    expect(x.zapisane.ghTherapyPoints.at(-1)).toMatchObject({ id: 'gh-2', height: 138, weight: 29.5 });
    // Każda pozycja opisuje swój przypadek: punkt GH nie jest „dopisany”.
    const [opisGh, opisObu] = ['w punkcie leczenia GH', 'w obu miejscach'].map(tekst => linie(x.pytanie).filter(t => t.includes(tekst)));
    expect([opisGh, opisObu].map(t => t.length)).toEqual([1, 1]);
    expect(opisGh[0]).toMatch(/^poprawiony gdzie indziej: .*136 cm.* — w formularzu, w punkcie leczenia GH: .*138 cm/);
    expect(opisObu[0]).toMatch(/^poprawiony w obu miejscach /);
    await koniec();
    const wlasne = await przebieg({ ...dane, odpowiedz: 'nadpisz' });
    expect(wlasne.wiersze).toEqual([[120, 127, 24], DWA[0], [132, 134.9, 28.7]]);
    await koniec();
    // Bez odpowiedzi: poprawka wizyty dochodzi (P-GH-KOREKTA-WIZYTY), a własna masa zostaje.
    const bez = await przebieg({ ...dane, odpowiedz: 'brak odpowiedzi' });
    expect(bez.wiersze).toEqual([[120, 127, 24], DWA[0], [132, 135.4, 28.7], [138, 136, 29.5]]);
  });

  it('wiek kostny idzie za poprawioną wizytą', async () => {
    const kontekst = { version: 1, current: { years: 9.5, atAgeMonths: 138, dateISO: null, source: 'measured' }, last: null };
    const x = await przebieg({ v1: p => { punkt({ boneAge: 9.5 })(p); wiersze(p).unshift({ ...INNY });
      Object.assign(p.advanced, { boneAgeYears: 9.5, boneAgeContext: kontekst }); p.advanced.data.boneAgeContext = klon(kontekst); },
    naA: p => { p.user.ageMonths = 5; p.advanced.boneAgeContext.current.atAgeMonths = p.advanced.data.boneAgeContext.current.atAgeMonths = 137; wiersze(p).shift(); } });
    expect(x.pytania).toEqual([['dodany', 137, 138, 29.5], ['usuniety', 120, 127, 24]]);
    expect(x.zapisane.advanced.boneAgeContext.last).toMatchObject({ years: 9.5, atAgeMonths: 137 });
    expect(wiersze(x.zapisane).at(-1)).toMatchObject({ ageMonths: 137, boneAgeYears: 9.5 });
  });

  it('wiersz dawnej wizyty bez identyfikatora usunięty tam, a poprawiony tutaj: jedno pytanie o jeden pomiar', async () => {
    const x = await przebieg({ v1: p => { punkt(DAWNY)(p); wiersze(p).push({ ageMonths: 138, ageYears: 11.5, height: 138, weight: 29.5, dateISO: DZIEN }); },
      naA: p => { p.user.weight = 31; wiersze(p).pop(); }, wB: f => { wiersze(f)[2].weight = 31.5; }, odpowiedz: 'nadpisz' });
    expect(x.pytania).toEqual([['zmieniony', 138, 138, 31]]);
    expect(widok([x.pytanie[0].wZapisie])).toEqual([[138, 138, 31.5]]);
    expect(x.wiersze).toEqual([...DWA, [138, 138, 31.5]]);
  });
});
