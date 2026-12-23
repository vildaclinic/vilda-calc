import { describe, expect, it } from 'vitest';
import { badanie, formularz, kontekst, kopia, punkt, wiersz } from '../support/formularz-wzrastania.mjs';

// Decyzje właściciela z 23.12.2026 (docs/clinical/ALGORITHMS.md, P-WIEK-KOSTNY-ODCZYT):
//   1. wiek kostny użyty do prognozy wzrostu ostatecznego nie może być starszy niż 12 miesięcy;
//   2. dawna wartość bez daty badania zostaje bez daty, dopóki lekarz nie wskaże, z którego jest pomiaru.
// Produkcyjne vilda_tempo_wzrastania.js, vilda_bone_age.js, vilda_advanced_growth.js i vilda_growth_card_c.js.
// Dziewczynka fikcyjna: 11 lat 6 mies. (138 mies.), 138 cm.
const TERAZ = 138;
const otworz = (ctx, rows, opcje = {}) => formularz({ silniki: true, ...opcje }).wczytaj(ctx, rows, { restore: true });
function metody(h) {
  const d = h.licz();
  return { bp: d.bayleyPinneau?.predictedAdultHeightCm ?? null, rwt: d.rwt?.predictedAdultHeightCm ?? null, reinehr: d.reinehr?.predictedAdultHeightCm ?? null,
    wynik: d.finalHeightPrediction?.cm ?? null };
}
const powod = h => (h.html.match(/data-bone-age-excluded>([^<]*)/) || [])[1] ?? null;
const BRAK = { bp: null, rwt: null, reinehr: null, wynik: null };
const przepisane = h => h.kosc.study().przepisane.map(r => r.ageMonths);
const badanieKarty = h => { const b = h.kosc.study().badanie; return b && [b.lata, b.atAgeMonths]; };
const zmien = (h, nr, wartosc) => {
  h.popraw(h.wiersze[nr], { '.adv-bone-age': wartosc });
  h.doc.dispatchEvent({ type: 'change', target: h.wiersze[nr].querySelector('.adv-bone-age'), isTrusted: true });
};

describe('prognoza tylko z badania nie starszego niż 12 miesięcy', () => {
  it('badanie z tej wizyty i sprzed 12 miesięcy wchodzi, sprzed 13 i 42 już nie', () => {
    const swieze = metody(otworz(kontekst(badanie(9, TERAZ)), []));
    expect(swieze).toMatchObject({ bp: 164.6, rwt: 168.5 });
    expect(metody(otworz(kontekst(), [wiersz(126, 9)]))).toEqual(swieze);
    for (const miesiac of [125, 96]) expect(metody(otworz(kontekst(), [wiersz(miesiac, 9)])), String(miesiac)).toEqual(BRAK);
  });

  it('granica jest ta sama dla wiersza historii, punktu GH i „ostatniego znanego” badania', () => {
    const zrodla = m => [[kontekst(), [wiersz(m, 9)]], [kontekst(null, badanie(9, m)), []], [kontekst(), [], { punkty: [punkt('g', m, 9)] }]];
    for (const [ctx, rows, opcje] of zrodla(126)) expect(metody(otworz(ctx, rows, opcje)).bp).toBe(164.6);
    for (const [ctx, rows, opcje] of zrodla(125)) expect(metody(otworz(ctx, rows, opcje))).toEqual(BRAK);
  });

  it('nowe badanie przywraca prognozę, a stare zostaje przy swoim pomiarze', () => {
    const h = otworz(kontekst(), [wiersz(96, 8)]);
    expect(metody(h)).toEqual(BRAK);
    h.wpisz('advBoneAge', '9');
    expect(metody(h).bp).toBe(164.6);
    expect(powod(h)).toBeNull();
  });

  it('karta prognozy mówi, dlaczego nie ma metod z wieku kostnego, zamiast prosić o jego uzupełnienie', () => {
    const h = otworz(kontekst(), [wiersz(96, 8)]);
    h.licz();
    expect(powod(h)).toBe('Wiek kostny 8 lat oznaczono 42 mies. temu. Prognoza korzysta tylko z badania nie starszego niż 12 miesięcy.');
    expect(h.html).not.toContain('wymaga wieku kostnego');
    expect(h.napis()).toBe('Ostatni znany wiek kostny: 8 lat, oznaczony przy wieku 8 lat 0 mies. (42 mies. temu). ' +
      'Jest starszy niż 12 miesięcy, dlatego nie wchodzi do prognozy wzrostu ani do normy tempa.');
    const bez = otworz(kontekst(), []);
    bez.licz();
    expect(powod(bez)).toBeNull();
  });

  it('za stare badanie nadal widać w wynikach, z wiekiem oznaczenia', () => {
    const d = otworz(kontekst(), [wiersz(96, 8)]).licz();
    expect(d.boneAgeMonths).toBe(96);
  });

  it('tryb Free ma tę samą granicę', () => {
    const free = last => metody(otworz(kontekst(null, last), [], { free: true })).bp;
    expect([free(badanie(9, 126)), free(badanie(9, 125))]).toEqual([164.6, null]);
  });
});

describe('dawna wartość bez daty badania', () => {
  const DAWNA = () => kontekst(null, badanie(9, 132, 'legacy'));
  const KOPIE = () => [wiersz(120, 9), wiersz(126, 9), wiersz(132, 9)];

  it('nie wchodzi do prognozy ani do normy, a napis mówi, co z nią zrobić', () => {
    const h = otworz(DAWNA(), KOPIE());
    expect(metody(h)).toEqual(BRAK);
    expect(przepisane(h)).toEqual([120, 126, 132]);
    expect(h.napis()).toBe('Ostatni znany wiek kostny: 9 lat (czas oznaczenia nieznany). Dlatego nie wchodzi do prognozy wzrostu ani do normy tempa. ' +
      'Gdy wiesz, z którego jest pomiaru, potwierdź to w Gabinecie, w „Dane i pomiary”.');
    expect(powod(h)).toBe('Wiek kostny 9 lat nie ma daty badania, dlatego nie wchodzi do prognozy. Gdy wiesz, z którego jest pomiaru, potwierdź to w Gabinecie, w „Dane i pomiary”.');
  });

  it('potwierdzona przy jednym pomiarze jest jego badaniem, a pozostałe kopie zostają bez daty', () => {
    const h = otworz(DAWNA(), KOPIE());
    expect(h.kosc.confirmStudy(h.wiersze[1])).toBe(true);
    expect(badanieKarty(h)).toEqual([9, 126]);
    expect(przepisane(h)).toEqual([120, 132]);
    expect(metody(h).bp).toBe(164.6);
    expect(h.kosc.confirmStudy(h.wiersze[1]), 'drugi raz nic nie zmienia').toBe(false);
  });

  it('po zapisie i ponownym otwarciu jest tak samo, w każdej kolejności wierszy', () => {
    const h = otworz(DAWNA(), KOPIE());
    h.kosc.confirmStudy(h.wiersze[1]);
    const zapisany = kopia(h.win.vildaBoneAgeContext);
    for (const rows of [KOPIE(), KOPIE().reverse()]) {
      const po = otworz(zapisany, rows);
      expect([badanieKarty(po), przepisane(po).sort()]).toEqual([[9, 126], [120, 132]]);
    }
  });

  it('można wskazać dwa pomiary, gdy to były dwa badania', () => {
    const h = otworz(DAWNA(), KOPIE());
    h.kosc.confirmStudy(h.wiersze[0]);
    h.kosc.confirmStudy(h.wiersze[2]);
    expect(badanieKarty(h)).toEqual([9, 132]);
    expect(przepisane(h)).toEqual([126]);
  });

  it('można ją wskazać przy punkcie leczenia GH bez wiersza historii', () => {
    const h = otworz(DAWNA(), [], { punkty: [punkt('g-1', 126, 9)] });
    expect(przepisane(h)).toEqual([126]);
    expect(h.kosc.confirmStudy({ getAttribute: nazwa => nazwa === 'data-gh-id' ? 'g-1' : null })).toBe(true);
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9, 126], []]);
  });

  it('wartość z pola dawnej wizyty można wskazać jako badanie z tej wizyty', () => {
    const h = otworz(kontekst(badanie(9, TERAZ, 'legacy')), [wiersz(126, 9)]);
    expect(metody(h)).toEqual(BRAK);
    expect(h.kosc.confirmStudy(null)).toBe(true);
    expect([badanieKarty(h), przepisane(h), metody(h).bp]).toEqual([[9, TERAZ], [126], 164.6]);
  });

  it('ta liczba wpisana przy pomiarze, który jej nie miał, jest jego badaniem; inne kopie nie', () => {
    const h = otworz(DAWNA(), [wiersz(120), wiersz(126, 9)]);
    h.kosc.study();
    zmien(h, 0, '9');
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9, 120], [126]]);
  });

  it('sama powtórzona kopia (wyczyszczona i wpisana z powrotem) nie dostaje daty', () => {
    const h = otworz(DAWNA(), [wiersz(120, 9), wiersz(126, 9)]);
    h.kosc.study();
    zmien(h, 0, '');
    zmien(h, 0, '9');
    expect([badanieKarty(h), przepisane(h)]).toEqual([null, [120, 126]]);
  });

  it('potwierdzenie idzie za poprawionym wiekiem wiersza i znika z usuniętą wartością', () => {
    const h = otworz(DAWNA(), KOPIE());
    h.kosc.confirmStudy(h.wiersze[1]);
    h.popraw(h.wiersze[1], { '.adv-age-months': '7' });
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9, 127], [120, 132]]);
    zmien(h, 1, '');
    expect([badanieKarty(h), przepisane(h)]).toEqual([null, [120, 132]]);
  });

  it('nowe badanie nie zamienia dawnych kopii w badania, także na kolejnych wizytach', () => {
    const h = otworz(kontekst(null, badanie(9, 130, 'legacy')), [wiersz(120, 9), wiersz(126, 9)]);
    h.wpisz('advBoneAge', '10');
    expect([badanieKarty(h), przepisane(h)]).toEqual([[10, TERAZ], [120, 126]]);
    const nastepna = formularz({ silniki: true, pola: { age: 12, ageMonths: 0, height: 141, weight: 31 } })
      .wczytaj(kopia(h.win.vildaBoneAgeContext), [wiersz(120, 9), wiersz(126, 9), wiersz(TERAZ, 10)]);
    expect([badanieKarty(nastepna), przepisane(nastepna)]).toEqual([[10, TERAZ], [120, 126]]);
  });

  it('poprawienie jednej z kopii na inną liczbę nie zamienia wcześniejszych w badania', () => {
    const h = otworz(DAWNA(), KOPIE());
    h.kosc.study();
    zmien(h, 1, '10');
    expect([badanieKarty(h), przepisane(h)]).toEqual([[10, 126], [120, 132]]);
    const po = otworz(kopia(h.win.vildaBoneAgeContext), [wiersz(120, 9), wiersz(126, 10), wiersz(132, 9)]);
    expect([badanieKarty(po), przepisane(po)]).toEqual([[10, 126], [120, 132]]);
  });

  it('karta bez dawnej wartości nie dostaje znacznika', () => {
    const h = otworz(kontekst(), [wiersz(126, 9)]);
    h.wpisz('advBoneAge', '10');
    h.licz();
    expect(h.kosc.confirmStudy(h.wiersze[0])).toBe(false);
    expect(Object.keys(h.win.vildaBoneAgeContext)).toEqual(['version', 'current', 'last']);
  });
});
