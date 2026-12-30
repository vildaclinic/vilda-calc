import { afterEach, describe, expect, it } from 'vitest';
import { dwaUrzadzenia, klon, koniec, tryb, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-KOREKTA-WIZYTY. Dane fikcyjne. Urządzenie B otworzyło następną wizytę, a na A poprawiono poprzednią. Jej pomiar
// w formularzu pokazuje tylko punkt leczenia GH, więc brama nie miała czego porównać i poprawka znikała bez pytania.
// Wzorcem jest jedno urządzenie: ta sama poprawka zapisana przed otwarciem następnej wizyty.
const { VildaGrowthHistory: H } = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: tryb('pro'), crypto: globalThis.crypto });
afterEach(koniec);

const punkt = zmiany => p => {
  p.ghTherapyPoints.push({ id: 'gh-2', type: 'cont', ageYears: 11, ageMonths: 6, height: 138, weight: 29.5, boneAge: null,
    dose: '0.8', doseUnit: 'mg', drug: 'Omnitrope 5 mg', program: 'SNP', measurementUid: 'm-visit-' + p.visit.visitId, dateISO: '2026-06-17', ...zmiany });
};
const DAWNY = { measurementUid: undefined, dateISO: undefined };
const kostny = (p, lata, miesiac = 138) => {
  const kontekst = { version: 1, current: lata && { years: lata, atAgeMonths: miesiac, dateISO: null, source: 'measured' }, last: null };
  Object.assign(p.advanced, { boneAgeYears: lata, boneAgeContext: kontekst });
  Object.assign(p.advanced.data, { boneAgeContext: klon(kontekst), boneAgeMonths: lata ? lata * 12 : null });
};
// Dawna wartość bez daty badania: poprawka pomiaru niczego nie potwierdza.
const bezDaty = (p, miesiac) => {
  kostny(p, 9.5, miesiac);
  p.advanced.boneAgeContext.current.source = p.advanced.data.boneAgeContext.current.source = 'legacy';
};
const dawny = p => { punkt()(p); bezDaty(p, 138); };
const zBadaniem = p => { punkt({ boneAge: 9.5 })(p); kostny(p, 9.5); };

async function przebieg({ v1, naA, wB, odpowiedz, wczesniej = false, zasada = true }) {
  const d = await dwaUrzadzenia(v1);
  if (zasada) for (const win of [d.A.win, d.B.win, d.okno]) loadBrowserScript('vilda_tempo_wzrastania.js', win);
  if (odpowiedz) d.odpowiadaj(odpowiedz);
  const popraw = async () => { await d.popraw(d.a, naA); await d.sync(d.a, d.b); };
  zegar(1); if (wczesniej) await popraw();
  zegar(2); const nowa = await d.otworzNowa(d.b);
  zegar(3); if (!wczesniej) await popraw();
  wB?.(nowa.f);
  zegar(4); await nowa.zapisz();
  const glowa = await d.glowa(d.b), punkty = glowa.ghTherapyPoints;
  const wiersze = glowa.advanced.data.measurements.slice(2)
    .map(({ ageMonths, height, weight, boneAgeYears = null, dateISO = null, arrowComment }) =>
      [ageMonths, height, weight, boneAgeYears, dateISO, ...(arrowComment ? [arrowComment] : [])]);
  const tempo = H.tempoMeasurements(glowa).map(p => [p.ageMonths, p.height, p.weight]);
  const ostatni = glowa.advanced.boneAgeContext?.last;
  const b = zasada && d.B.win.VildaTempoWzrastania.badaniaZapisu(glowa)?.badanie;
  const badanie = b ? [b.lata, b.atAgeMonths, !!b.przyjete] : null;
  return { d, nowa, badanie, wiersze, tempo, punkty, // Wartość bez daty zostaje w `last` bez zmian. O jej pomiarze mówi spis, więc porównuje ją `badanie`.
    ostatni: ostatni ? [ostatni.years, ostatni.source === 'legacy' ? 'bez daty' : ostatni.atAgeMonths] : null,
    pytania: d.pytania.b.map(p => p.filter(({ gdzie }) => gdzie !== 'ghTherapyPoints').map(({ rodzaj, pomiar }) => [rodzaj, pomiar.ageMonths, pomiar.height, pomiar.weight])) };
}
const wynik = ({ wiersze, tempo, ostatni, badanie }) => ({ wiersze, tempo, ostatni, badanie });
const DZIEN = '2026-06-17';

describe('P-GH-KOREKTA-WIZYTY • poprawka wizyty, której pomiar jest punktem GH', () => {
  it.each([
    ['wzrost', p => { p.user.height = 136; }, [138, 136, 29.5]],
    ['masa', p => { p.user.weight = 31; }, [138, 138, 31]],
    ['wiek', p => { p.user.ageMonths = 5; }, [137, 138, 29.5]],
    ['wzrost, także w punkcie', p => { p.user.height = 136; p.ghTherapyPoints.at(-1).height = 136; }, [138, 136, 29.5]]
  ])('%s: okno pyta, po przyjęciu liczy się jeden pomiar', async (_, naA, pomiar) => {
    const x = await przebieg({ v1: punkt(), naA });
    expect(x.pytania).toEqual([[['dodany', ...pomiar]]]);
    expect(x.d.pytania.b[0][0].punktWFormularzu).toEqual({ ageMonths: 138, height: 138, weight: 29.5, boneAgeYears: null, dateISO: DZIEN });
    expect(x.wiersze).toEqual([[...pomiar, null, DZIEN]]);
    expect(x.tempo).toEqual([[126, 131.5, 26.5], [132, 134.9, 28], pomiar]);
    // Punkt poprawiony razem z wizytą przychodzi z bazy (P-GH-PUNKT-DWA-URZADZENIA), inaczej zostaje bez zmian.
    expect(x.punkty.map(p => [p.id, p.height, p.weight])).toEqual([['gh-1', 134.9, 28], ['gh-2', _.includes('w punkcie') ? 136 : 138, 29.5]]);
  });

  it.each([
    ['wzrost', punkt(), p => { p.user.height = 136; }],
    ['wiek', punkt(), p => { p.user.ageMonths = 5; }],
    ['wzrost, dawny punkt bez identyfikatora', punkt(DAWNY), p => { p.user.height = 136; }],
    ['wzrost, pomiar z wiekiem kostnym', zBadaniem, p => { p.user.height = 136; }],
    ['wiek, pomiar z wiekiem kostnym', zBadaniem, p => { p.user.ageMonths = 5; kostny(p, 9.5, 137); }],
    ['wzrost i wiek kostny', zBadaniem, p => { p.user.height = 136; kostny(p, 10); }],
    ['wzrost i usunięty wiek kostny', zBadaniem, p => { p.user.height = 136; kostny(p, null); }],
    ['wzrost, dawny wiek kostny bez daty', dawny, p => { p.user.height = 136; }],
    ['wiek, dawny wiek kostny bez daty', dawny, p => { p.user.ageMonths = 5; bezDaty(p, 137); }],
    ['wzrost i dopisany wiek kostny', punkt(), p => { p.user.height = 136; kostny(p, 10); }],
    ['sam dopisany wiek kostny', punkt(), p => { kostny(p, 10); }],
    ['wzrost, pomiar z komentarzem', p => { punkt()(p); Object.assign(p.advanced.data, { currentArrowEnabled: true, currentArrowComment: ' fikcyjny ' }); },
      p => { p.user.height = 136; }],
    ['wzrost, punkty bez id', p => { punkt()(p); p.ghTherapyPoints.forEach(q => { delete q.id; }); }, p => { p.user.height = 136; }],
    ['wzrost, punkt z liczbami jako tekst', punkt({ height: '138', weight: '29.5' }), p => { p.user.height = 136; }],
    ['wizyta bez wymiarów, dopisane później', p => { p.user.height = p.user.weight = null; }, p => { Object.assign(p.user, { height: 136, weight: 29 }); }]
  ])('%s: ten sam wynik co na jednym urządzeniu', async (_, v1, naA) => {
    const jedno = await przebieg({ v1, naA, wczesniej: true });
    expect(jedno.pytania).toEqual([]);
    const wzor = wynik(jedno); await koniec();
    const dwa = await przebieg({ v1, naA });
    expect(dwa.pytania).toHaveLength(1);
    expect(wynik(dwa)).toEqual(wzor);
  });

  it('wiek kostny idzie za pomiarem także na stronie bez wspólnej zasady', async () => {
    const x = await przebieg({ v1: zBadaniem, naA: p => { p.user.height = 136; kostny(p, 10); }, zasada: false });
    expect([x.wiersze, x.ostatni]).toEqual([[[138, 136, 29.5, 10, DZIEN]], [10, 138]]);
  });

  it('formularz bez historii pomiarów: wraca cała historia z bazy, bez pytania', async () => {
    const x = await przebieg({ v1: punkt(), naA: p => { p.user.height = 136; }, wB: f => { delete f.advanced; } });
    expect(x.pytania).toEqual([]);
    expect(x.tempo.map(p => p[0])).toEqual([126, 132, 138]);
  });

  it('„Zapisz to, co w formularzu”: nic nie dochodzi', async () => {
    const x = await przebieg({ v1: punkt(), naA: p => { p.user.height = 136; }, odpowiedz: 'nadpisz' });
    expect(x.pytania).toHaveLength(1);
    expect(x.wiersze).toEqual([]);
    expect(x.tempo.at(-1)).toEqual([138, 138, 29.5]);
  });

  it('ponowny zapis tego samego formularza nie pyta drugi raz i nie dubluje pomiaru', async () => {
    const x = await przebieg({ v1: punkt(), naA: p => { p.user.height = 136; } }), { d, nowa } = x;
    zegar(5); const druga = await d.otworzNowa(d.b);
    zegar(6); await druga.zapisz();
    expect(d.pytania.b).toHaveLength(1);
    const glowa = await d.glowa(d.b), miesiac = glowa.advanced.data.measurements.filter(w => w.ageMonths === 138);
    expect(miesiac.map(w => w.height)).toEqual([136]);
    expect(nowa.f.visit.visitId).not.toBe(druga.f.visit.visitId);
  });

  it.each([
    ['nic nie poprawiono', p => { p.user.notatka = 'fikcyjna'; }],
    ['sam dzień: punkt nadal pokazuje ten pomiar', p => { p.user.measuredAtISO = '2026-06-10'; }],
    ['różnica mniejsza niż próg punktu', p => { p.user.height = 138.05; }],
    ['różnica mniejsza niż próg punktu z liczbami jako tekst', p => { p.user.height = 138.05; }, undefined, { height: '138', weight: '29.5' }],
    ['lista punktów w nieznanym kształcie', () => {}, f => { f.ghTherapyPoints = {}; }],
    ['punkt zmieniony w formularzu to własna decyzja lekarza', p => { p.user.height = 136; }, f => { f.ghTherapyPoints.at(-1).height = 137; }],
    ['ten pomiar jest już wpisany ręcznie', p => { p.user.height = 136; }, f => { f.advanced.data.measurements.push({ ageMonths: 138, ageYears: 11.5, height: 136, weight: 29.5 }); }]
  ])('bez pytania: %s', async (_, naA, wB, zmiany) => {
    const x = await przebieg({ v1: punkt(zmiany), naA, wB });
    expect(x.pytania).toEqual([]);
    expect(x.wiersze.filter(w => w[4])).toEqual([]);
  });
});
