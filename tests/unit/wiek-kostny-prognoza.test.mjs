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
const koniecPisania = (h, target) => h.doc.dispatchEvent({ type: 'change', target, isTrusted: true });
const zmien = (h, nr, wartosc) => {
  h.popraw(h.wiersze[nr], { '.adv-bone-age': wartosc });
  koniecPisania(h, h.wiersze[nr].querySelector('.adv-bone-age'));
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

  // ── Znaleziska niezależnej kontroli z 23.12.2026 ──
  const zatwierdz = (h, nr, pole = '.adv-bone-age') => h.doc.dispatchEvent({ type: 'change', target: h.wiersze[nr].querySelector(pole), isTrusted: true });
  const usun = (h, nr) => { h.kosc.rowRemoved(h.wiersze[nr]); h.wiersze = h.wiersze.filter((_, i) => i !== nr); };
  const bezUid = { uid: undefined };

  it.each([['z identyfikatorem', {}], ['bez identyfikatora', bezUid]])('wiek innego wiersza wpisany po drodze przez miesiąc wskazanego pomiaru (%s) nie zabiera jego badania', (_, inne) => {
    const h = otworz(DAWNA(), [wiersz(120, 9, inne), wiersz(126, 9, inne)]);
    h.kosc.confirmStudy(h.wiersze[1]);
    // 10 l. 0 mies. → 10 l. 6 mies. po drodze do 10 l. 5 mies.
    for (const mies of ['', '6', '', '5']) { h.popraw(h.wiersze[0], { '.adv-age-months': mies }); h.kosc.study(); }
    zatwierdz(h, 0, '.adv-age-months');
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9, 126], [125]]);
  });

  it('kopia z poprawionym wiekiem zostaje kopią, także po miesiącu, w którym zapisano wartość', () => {
    const h = otworz(kontekst(null, badanie(9, 126, 'legacy')), [wiersz(120, 9), wiersz(126, 9)]);
    h.kosc.study();
    h.popraw(h.wiersze[1], { '.adv-age-years': '11', '.adv-age-months': '1' });
    zatwierdz(h, 1, '.adv-age-months');
    expect([badanieKarty(h), przepisane(h)]).toEqual([null, [120, 133]]);
  });

  it('dwa wiersze jednego miesiąca: usunięcie albo wyczyszczenie jednego nie rusza wskazanego', () => {
    for (const zmiana of [h => usun(h, 1), h => zmien(h, 1, '')]) {
      const h = otworz(DAWNA(), [wiersz(126, 9), wiersz(126, 9, { uid: 'm-drugi', height: 132 })]);
      h.kosc.confirmStudy(h.wiersze[0]);
      expect([badanieKarty(h), przepisane(h)]).toEqual([[9, 126], [126]]);
      zmiana(h);
      expect([badanieKarty(h), przepisane(h), metody(h).bp]).toEqual([[9, 126], [], 164.6]);
    }
  });

  it('liczba w połowie wpisywania niczego nie zapisuje', () => {
    const h = otworz(DAWNA(), [wiersz(120, 9), wiersz(126, 10), wiersz(130, 9.2), wiersz(131)]);
    h.kosc.study();
    for (const tekst of ['9', '9.5']) h.popraw(h.wiersze[2], { '.adv-bone-age': tekst });
    zatwierdz(h, 2);
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9.5, 130], []]);
    for (const tekst of ['9', '9.6']) { h.popraw(h.wiersze[3], { '.adv-bone-age': tekst }); h.kosc.study(); }
    zatwierdz(h, 3);
    expect(h.kosc.study().przepisane).toEqual([]);
    expect(h.win.vildaBoneAgeContext.undated).toEqual([{ years: 9, atAgeMonths: 132, copies: [], named: [] }]);
  });

  it('ta liczba wpisana przy złym pomiarze i skasowana nie znika z karty', () => {
    const h = otworz(DAWNA(), [wiersz(120), wiersz(126)]), przed = (h.kosc.study(), h.napis());
    zmien(h, 0, '9');
    expect(badanieKarty(h)).toEqual([9, 120]);
    zmien(h, 0, '');
    expect([badanieKarty(h), h.kosc.study().bezCzasu, h.napis()]).toEqual([null, 9, przed]);
    zmien(h, 1, '9');
    expect(badanieKarty(h)).toEqual([9, 126]);
  });

  it('ta sama liczba wpisana ponownie w polu wizyty jest jej badaniem także po następnym', () => {
    for (const wpisy of [['9'], ['', '9']]) {
      const h = otworz(kontekst(badanie(9, TERAZ, 'legacy')), [wiersz(126, 9)]);
      wpisy.forEach(tekst => h.wpisz('advBoneAge', tekst));
      expect([badanieKarty(h), przepisane(h)]).toEqual([[9, TERAZ], [126]]);
      const nastepna = formularz({ silniki: true, pola: { age: 13, ageMonths: 0, height: 145, weight: 33 } })
        .wczytaj(kopia(h.win.vildaBoneAgeContext), [wiersz(126, 9), wiersz(TERAZ, 9)]);
      nastepna.wpisz('advBoneAge', '10');
      expect([badanieKarty(nastepna), przepisane(nastepna)]).toEqual([[10, 156], [126]]);
      expect(nastepna.kosc.study().poprzednie).toMatchObject({ lata: 9, atAgeMonths: TERAZ });
    }
  });

  it('badanie wpisane w pustym albo usunięte spomiędzy kopii nie zmienia ich odczytu', () => {
    const h = otworz(DAWNA(), [wiersz(120, 9), wiersz(126), wiersz(130, 9)]);
    h.kosc.study();
    zmien(h, 1, '9.5');
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9.5, 126], [120, 130]]);
    // 9 przed inną liczbą to osobne badanie. Zostaje nim, gdy ta liczba zniknie.
    const u = otworz(DAWNA(), [wiersz(120, 9), wiersz(126, 9.5), wiersz(130, 9)]);
    usun(u, 1);
    expect([badanieKarty(u), przepisane(u)]).toEqual([[9, 120], [130]]);
  });

  it('liczba w połowie pisania w polu wizyty niczego nie potwierdza', () => {
    const gotowe = { punkty: [punkt('g', TERAZ, 9, { measurementUid: 'm-wizyta', height: 138, weight: 29.5 })] };
    const zrodla = [[[], gotowe], [[wiersz(TERAZ, 9, { uid: 'm-wizyta', height: 138, weight: 29.5 })], {}]];
    for (const [rows, opcje] of zrodla) for (const wpisy of [['9', '9.', '9.5'], ['9.5']]) {
      const h = formularz({ silniki: true, ...opcje });
      h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-wizyta';
      h.wczytaj(kontekst(badanie(9, TERAZ, 'legacy')), rows, { restore: true });
      wpisy.forEach(tekst => h.wpisz('advBoneAge', tekst));
      koniecPisania(h, h.pola.get('advBoneAge'));
      expect([badanieKarty(h), h.kosc.study().konflikty, h.win.vildaBoneAgeContext.undated], wpisy.join()).toEqual([[9.5, TERAZ], [], undefined]);
      h.wpisz('advBoneAge', '');
      koniecPisania(h, h.pola.get('advBoneAge'));
      expect([badanieKarty(h), metody(h)]).toEqual([null, BRAK]);
    }
  });

  it('dokończona liczba potwierdza wizytę także po wcześniejszych znakach, a nowy pacjent niczego nie dziedziczy', () => {
    const h = otworz(kontekst(badanie(9, TERAZ, 'legacy')), [wiersz(126, 9)]);
    ['8', '', '9'].forEach(tekst => h.wpisz('advBoneAge', tekst));
    koniecPisania(h, h.pola.get('advBoneAge'));
    expect([badanieKarty(h), przepisane(h), metody(h).bp]).toEqual([[9, TERAZ], [126], 164.6]);
    h.wpisz('advBoneAge', '10');
    h.wczytaj(kontekst(), [], { restore: true });
    h.wpisz('advBoneAge', '10.5');
    expect(h.win.vildaBoneAgeContext).not.toHaveProperty('undated');
  });

  it('wiek poprawiony w „Szacowanym spożyciu energii”: kopia zostaje kopią, badanie badaniem', () => {
    const spozycie = (h, nr, miesiace) => {
      h.wiersze[nr].querySelector('.adv-age-months').value = miesiace;
      h.kosc.rowsEdited();
      const rzad = {};
      rzad.closest = selektor => selektor === '#intakeMeasurements .measure-row-intake' ? rzad : null;
      koniecPisania(h, rzad);
    };
    const kopie = otworz(kontekst(null, badanie(9, 126, 'legacy')), [wiersz(114, 9), wiersz(126, 9)]);
    kopie.kosc.study();
    spozycie(kopie, 1, '8');
    expect([badanieKarty(kopie), przepisane(kopie), metody(kopie)]).toEqual([null, [114, 128], BRAK]);
    const wlasne = otworz(kontekst(null, badanie(9, 126, 'legacy')), [wiersz(128, 9)]);
    expect(badanieKarty(wlasne)).toEqual([9, 128]);
    spozycie(wlasne, 0, '5');
    expect([badanieKarty(wlasne), przepisane(wlasne)]).toEqual([[9, 125], []]);
  });

  it('dawny punkt GH bez identyfikatora pomiaru zostaje kopią po poprawie jego wieku', () => {
    const h = otworz(DAWNA(), [wiersz(120, 9)], { punkty: [punkt('g', 126, 9)] });
    h.kosc.study();
    h.popraw(h.wiersze[0], { '.adv-age-months': '1' });
    koniecPisania(h, h.wiersze[0].querySelector('.adv-age-months'));
    const poprawiony = uid => { h.win.ghTherapyPoints = [punkt('g', 127, 9, uid)]; };
    poprawiony();
    expect([badanieKarty(h), przepisane(h), metody(h)]).toEqual([null, [121, 127], BRAK]);
    poprawiony({ measurementUid: 'm-nadany' });
    expect([badanieKarty(h), przepisane(h)]).toEqual([null, [121, 127]]);
  });

  it('kopia z wyczyszczonym i wpisanym ponownie wiekiem pomiaru zostaje kopią', () => {
    const h = otworz(DAWNA(), [wiersz(126, 9)]);
    h.kosc.study();
    // „Zastosuj dane” wpisuje oba pola wieku, zanim wyśle zdarzenia.
    const wiek = (lata, miesiace) => {
      h.wiersze[0].querySelector('.adv-age-years').value = lata;
      h.popraw(h.wiersze[0], { '.adv-age-months': miesiace });
      koniecPisania(h, h.wiersze[0].querySelector('.adv-age-months'));
    };
    wiek('', '');
    wiek('11', '0');
    expect([badanieKarty(h), przepisane(h), metody(h)]).toEqual([null, [132], BRAK]);
  });

  it('historia do sprawdzenia: znacznik bez spisu, a kopie rozpoznaje się po jej sprawdzeniu', () => {
    const h = formularz({ silniki: true });
    const doSprawdzenia = tak => { h.win.VildaGrowthHistory = { ...h.win.VildaGrowthHistory, pending: () => tak }; };
    doSprawdzenia(true);
    h.wczytaj(kontekst(badanie(9, TERAZ, 'legacy')), [wiersz(120, 9), wiersz(126, 9)], { restore: true });
    h.wpisz('advBoneAge', '10');
    expect(h.win.vildaBoneAgeContext).toMatchObject({ current: { years: 10 }, last: badanie(9, TERAZ, 'legacy') });
    // Następna wizyta z zapisu, którego historii nie wolno jeszcze czytać.
    const zapis = { user: { age: 11, ageMonths: 6, height: 138 }, growthHistoryReviewRequired: true,
      advanced: { boneAgeContext: kopia(h.win.vildaBoneAgeContext), data: { measurements: [wiersz(120, 9), wiersz(126, 9)] } } };
    h.kosc.load(zapis);
    expect(h.win.vildaBoneAgeContext.undated).toEqual([{ years: 9, atAgeMonths: TERAZ, named: [] }]);
    doSprawdzenia(false);
    h.tabela(wiersz(120, 9), wiersz(126, 9));
    expect([badanieKarty(h), przepisane(h)]).toEqual([[10, TERAZ], [120, 126]]);
  });

  it('karta bez dawnej wartości nie dostaje znacznika', () => {
    const h = otworz(kontekst(), [wiersz(126, 9)]);
    h.wpisz('advBoneAge', '10');
    h.licz();
    expect(h.kosc.confirmStudy(h.wiersze[0])).toBe(false);
    expect(Object.keys(h.win.vildaBoneAgeContext)).toEqual(['version', 'current', 'last']);
  });
});
