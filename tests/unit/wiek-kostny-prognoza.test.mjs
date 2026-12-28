import { describe, expect, it } from 'vitest';
import { badanie, formularz, kontekst, kopia, punkt, wiersz } from '../support/formularz-wzrastania.mjs';

// Decyzje właściciela z 23.12.2026 (docs/clinical/ALGORITHMS.md, P-WIEK-KOSTNY-ODCZYT):
//   1. wiek kostny użyty do prognozy wzrostu ostatecznego nie może być starszy niż 12 miesięcy;
//   2. dawna wartość bez daty badania należy do najwcześniejszego pomiaru z tą liczbą, bez pytania lekarza. Pozostałe pomiary
//      z nią to kopie, a nie badania. Lekarz może wskazać inny pomiar.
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
// Pomiar, do którego aplikacja przypisała dawną wartość bez daty.
const pierwsze = h => h.kosc.study().kopie.filter(k => k.pierwsza).map(k => k.atAgeMonths);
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

// „Przypisz do pierwszego”: przykłady właściciela i wiersze tabel z P-WIEK-KOSTNY-ODCZYT, wyniki w cm.
describe('dawna wartość bez daty należy do pierwszego pomiaru z tą liczbą, bez pytania lekarza', () => {
  const dawna = (lata, miesiac) => badanie(lata, miesiac, 'legacy');
  const Z_9_LAT = { bp: 164.6, rwt: 168.5, reinehr: null, wynik: 166.1 }, Z_12_LAT = { bp: 150.2, rwt: 158.9, reinehr: null, wynik: 154.7 };
  const wyniki = h => { const m = metody(h); return { ...m, wynik: m.wynik && Number(m.wynik.toFixed(1)) }; };
  const stare = (lata, mies) => `Wiek kostny ${lata} lat oznaczono ${mies} mies. temu. Prognoza korzysta tylko z badania nie starszego niż 12 miesięcy.`;
  // Data jest przyjęta, więc powód mówi też, skąd ona jest i jak ją poprawić.
  const przyjete = (lata, mies, skad = 'pierwszy pomiar z tą liczbą', rada = 'wskaż go') => stare(lata, mies) +
    ` Daty badania nie zapisano, przyjęto ${skad}. Jeśli wynik jest z innego pomiaru, ${rada} w Gabinecie, w „Dane i pomiary”.`;

  it.each([
    ['9 lat przy 8 l. 6 mies., 10 l. 0 mies. i 11 l. 0 mies.', kontekst(null, dawna(9, 132)), [wiersz(102, 9), wiersz(120, 9), wiersz(132, 9)], [9, 102], BRAK, przyjete(9, 36)],
    ['9 lat tylko przy 11 l. 0 mies.', kontekst(null, dawna(9, 132)), [wiersz(102), wiersz(120), wiersz(132, 9)], [9, 132], Z_9_LAT, null],
    ['9 lat przy 10 l. 0 mies. i 10 l. 6 mies.', kontekst(null, dawna(9, 126)), [wiersz(120, 9), wiersz(126, 9)], [9, 120], BRAK, przyjete(9, 18)],
    ['9 lat w polu tej wizyty i przy 10 l. 0 mies.', kontekst(dawna(9, TERAZ)), [wiersz(120, 9)], [9, 120], BRAK, przyjete(9, 18)],
    ['12 lat w polu tej wizyty, nigdzie wcześniej', kontekst(dawna(12, TERAZ)), [wiersz(120)], [12, TERAZ], Z_12_LAT, null],
    ['12 lat z wizyty w wieku 10 l. 6 mies., przy żadnym pomiarze', kontekst(null, dawna(12, 126)), [wiersz(120)], [12, 126], Z_12_LAT, null],
    ['12 lat z wizyty w wieku 10 l. 0 mies., przy żadnym pomiarze', kontekst(null, dawna(12, 120)), [wiersz(114)], [12, 120], BRAK, przyjete(12, 18, 'wizytę, w której wpisano ten wynik', 'wpisz go przy tym pomiarze')],
    ['12 lat, nie wiadomo z której wizyty, przy żadnym pomiarze', kontekst(null, dawna(12, null)), [wiersz(120)], null, BRAK,
      'Wiek kostny 12 lat nie ma daty badania, dlatego nie wchodzi do prognozy. Gdy wiesz, z którego jest pomiaru, wpisz go przy tym pomiarze w Gabinecie, w „Dane i pomiary”.']
  ])('dawne %s', (_, ctx, rows, zPomiaru, wynik, dlaczego) => {
    const h = otworz(ctx, rows), przed = kopia(ctx);
    expect([badanieKarty(h), wyniki(h), powod(h)]).toEqual([zPomiaru, wynik, dlaczego]);
    // Przypisanie jest tylko odczytem: karta zostaje, jaka była.
    expect(h.win.vildaBoneAgeContext).toEqual(przed);
  });

  it('norma tempa: badanie sprzed 6 miesięcy daje normę ≥5, sprzed 18 miesięcy zostaje ≥4', () => {
    // 133,5 cm rok wcześniej, czyli tempo 4,5 cm/rok.
    const rok = lata => wiersz(126, lata, { height: 133.5 });
    const tempo = (ctx, rows, opcje) => otworz(ctx, rows, opcje).licz().tempo;
    const ctx = kontekst(null, dawna(9, 132)), swieze = [rok(), wiersz(132, 9, { height: 135.7 })];
    expect(tempo(ctx, swieze)).toMatchObject({ cmPerYear: 4.5, normLabel: '≥5 cm/rok — wg wieku kostnego 9 lat', slow: true });
    for (const rows of [[wiersz(120, 9), rok(9)], [wiersz(120, 9), rok(), wiersz(132, 9, { height: 135.7 })]]) {
      expect(tempo(ctx, rows)).toMatchObject({ cmPerYear: 4.5, normLabel: expect.stringMatching(/^≥4 cm\/rok/), slow: false, boneAgeOmittedReason: 'stale' });
    }
    expect(tempo(ctx, swieze, { free: true })).toMatchObject({ normLabel: expect.stringMatching(/^≥4 cm\/rok/), slow: false, boneAgeOmittedReason: 'unknown-time' });
  });

  it('po zapisie i ponownym otwarciu ten sam odczyt, prognoza i napis: bez zmian, po poprawkach i po wskazaniu pomiaru', () => {
    const rows = () => [wiersz(120, 9), wiersz(128, 9), wiersz(132, 9)];
    const zmiany = { bez: () => {}, 'inna liczba przy kopii': h => zmien(h, 2, '10'), 'skasowana przy pierwszym': h => zmien(h, 0, ''),
      wskazany: h => h.kosc.confirmStudy(h.wiersze[1]), 'nowe badanie w polu': h => h.wpisz('advBoneAge', '10') };
    const oczekiwane = { bez: [[9, 120], [120], [128, 132], null], 'inna liczba przy kopii': [[10, 132], [120], [128], 158.5], 'skasowana przy pierwszym': [null, [], [128, 132], null],
      wskazany: [[9, 128], [120], [132], 164.6], 'nowe badanie w polu': [[10, TERAZ], [120], [128, 132], 158.5] };
    for (const [nazwa, zmiana] of Object.entries(zmiany)) {
      const h = otworz(kontekst(null, dawna(9, 132)), rows());
      h.licz();
      zmiana(h);
      const odczyt = f => { const { bp } = metody(f); return [badanieKarty(f), pierwsze(f), przepisane(f), bp, f.kosc.study().bezCzasu, f.napis()]; }, przed = odczyt(h);
      expect(przed.slice(0, 4), nazwa).toEqual(oczekiwane[nazwa]);
      const advanced = h.kosc.applyToAdvanced({ data: { measurements: h.win.collectAdvancedMeasurements(true) } }, TERAZ);
      const zapis = { user: { age: 11, ageMonths: 6, height: 138, weight: 29.5 }, advanced };
      const karta = h.win.VildaTempoWzrastania.badaniaZapisu(kopia(zapis)), po = formularz({ silniki: true });
      expect([karta.badanie && [karta.badanie.lata, karta.badanie.atAgeMonths], karta.przepisane.map(r => r.ageMonths)], nazwa).toEqual([przed[0], przed[2]]);
      po.kosc.load(kopia(zapis), { restore: true });
      po.tabela(...advanced.data.measurements);
      expect(odczyt(po), nazwa).toEqual(przed);
    }
  });

  it('zastąpiona w polu nowym wynikiem nie wraca po jego skasowaniu', () => {
    const h = otworz(kontekst(dawna(9, TERAZ)), [wiersz(120)]);
    expect(wyniki(h)).toEqual(Z_9_LAT);
    h.wpisz('advBoneAge', '12');
    koniecPisania(h, h.pola.get('advBoneAge'));
    expect(wyniki(h)).toEqual(Z_12_LAT);
    h.wpisz('advBoneAge', '');
    koniecPisania(h, h.pola.get('advBoneAge'));
    expect([badanieKarty(h), wyniki(h)]).toEqual([null, BRAK]);
  });

  it('tryb Free: bez przypisania do pomiaru, bez spisu kopii, z samą granicą 12 miesięcy', () => {
    const rows = [wiersz(102, 9), wiersz(120, 9), wiersz(132, 9)], free = ctx => otworz(ctx, rows, { free: true });
    const h = free(kontekst(null, dawna(9, 132)));
    expect([h.kosc.study(), h.kosc.effective(), h.kosc.normContext()]).toEqual([null, dawna(9, 132), { baMonths: 108, atAgeMonths: null }]);
    expect([metody(h), powod(h)]).toEqual([BRAK, 'Wiek kostny 9 lat nie ma daty badania, dlatego nie wchodzi do prognozy. Jeśli to badanie z tej wizyty, wpisz wynik ponownie.']);
    expect(h.napis()).toBe('Ostatni znany wiek kostny: 9 lat (czas oznaczenia nieznany). Dlatego nie wchodzi do prognozy wzrostu ani do normy tempa. ' +
      'Jeśli to badanie z tej wizyty, wpisz wynik ponownie.');
    expect(h.kosc.measurementsForReading(h.win.collectAdvancedMeasurements(false)).map(m => m.boneAgeYears)).toEqual([9, 9, 9]);
    h.wpisz('advBoneAge', '9');
    expect([wyniki(h), Object.keys(h.win.vildaBoneAgeContext)]).toEqual([Z_9_LAT, ['version', 'current', 'last']]);
    // Badanie z datą w karcie: liczy się samo, bez wierszy historii.
    expect([126, 125].map(mies => wyniki(free(kontekst(null, badanie(9, mies)))))).toEqual([Z_9_LAT, BRAK]);
  });
});

describe('dawna wartość bez daty badania', () => {
  const DAWNA = () => kontekst(null, badanie(9, 132, 'legacy'));
  const KOPIE = () => [wiersz(120, 9), wiersz(126, 9), wiersz(132, 9)];

  it('skasowana przy pierwszym pomiarze, a zostawiona przy kopiach: nie wchodzi do prognozy ani do normy, a napis mówi, co z nią zrobić', () => {
    const h = otworz(DAWNA(), KOPIE());
    h.kosc.study();
    zmien(h, 0, '');
    expect(metody(h)).toEqual(BRAK);
    expect([badanieKarty(h), h.kosc.study().bezCzasu, przepisane(h)]).toEqual([null, 9, [126, 132]]);
    expect(h.win.advancedGrowthData.tempo.boneAgeOmittedReason).toBe('unknown-time');
    expect(h.napis()).toBe('Ostatni znany wiek kostny: 9 lat (czas oznaczenia nieznany). Dlatego nie wchodzi do prognozy wzrostu ani do normy tempa. ' +
      'Gdy wiesz, z którego jest pomiaru, potwierdź to w Gabinecie, w „Dane i pomiary”.');
    expect(powod(h)).toBe('Wiek kostny 9 lat nie ma daty badania, dlatego nie wchodzi do prognozy. Gdy wiesz, z którego jest pomiaru, potwierdź to w Gabinecie, w „Dane i pomiary”.');
  });

  it('potwierdzona przy późniejszym pomiarze jest też jego badaniem; pierwszy zostaje badaniem wcześniejszym, a reszta kopiami', () => {
    const h = otworz(DAWNA(), KOPIE());
    expect([badanieKarty(h), przepisane(h), metody(h)]).toEqual([[9, 120], [126, 132], BRAK]);
    expect(h.kosc.confirmStudy(h.wiersze[1])).toBe(true);
    expect(badanieKarty(h)).toEqual([9, 126]);
    expect([pierwsze(h), przepisane(h)]).toEqual([[120], [132]]);
    expect(metody(h).bp).toBe(164.6);
    expect(h.kosc.confirmStudy(h.wiersze[1]), 'drugi raz nic nie zmienia').toBe(false);
  });

  it('po zapisie i ponownym otwarciu jest tak samo, w każdej kolejności wierszy', () => {
    const h = otworz(DAWNA(), KOPIE());
    h.kosc.confirmStudy(h.wiersze[1]);
    const zapisany = kopia(h.win.vildaBoneAgeContext);
    for (const rows of [KOPIE(), KOPIE().reverse()]) {
      const po = otworz(zapisany, rows);
      expect([badanieKarty(po), pierwsze(po), przepisane(po)]).toEqual([[9, 126], [120], [132]]);
    }
  });

  it('można wskazać dwa pomiary, gdy to były dwa badania', () => {
    const h = otworz(DAWNA(), [wiersz(114, 9), ...KOPIE()]);
    h.kosc.confirmStudy(h.wiersze[1]);
    h.kosc.confirmStudy(h.wiersze[3]);
    expect([badanieKarty(h), pierwsze(h), przepisane(h)]).toEqual([[9, 132], [114], [126]]);
    // Drugie wskazanie nie zabiera pierwszego.
    zmien(h, 3, '');
    expect([badanieKarty(h), pierwsze(h), przepisane(h)]).toEqual([[9, 120], [114], [126]]);
  });

  it('można ją wskazać przy punkcie leczenia GH bez wiersza historii', () => {
    const h = otworz(DAWNA(), [], { punkty: [punkt('g-0', 120, 9), punkt('g-1', 126, 9)] });
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9, 120], [126]]);
    expect(h.kosc.confirmStudy({ getAttribute: nazwa => nazwa === 'data-gh-id' ? 'g-1' : null })).toBe(true);
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9, 126], []]);
  });

  it('wartość z pola dawnej wizyty można wskazać jako badanie z tej wizyty', () => {
    const h = otworz(kontekst(badanie(9, TERAZ, 'legacy')), [wiersz(120, 9), wiersz(126, 9)]);
    expect([badanieKarty(h), h.kosc.study().wizyta, metody(h)]).toEqual([[9, 120], null, BRAK]);
    expect(h.kosc.confirmStudy(null)).toBe(true);
    expect([badanieKarty(h), pierwsze(h), przepisane(h), metody(h).bp]).toEqual([[9, TERAZ], [120], [126], 164.6]);
  });

  it('ta liczba wpisana przy pomiarze, który jej nie miał, jest jego badaniem; inne kopie nie', () => {
    const h = otworz(DAWNA(), [wiersz(120), wiersz(126, 9)]);
    h.kosc.study();
    zmien(h, 0, '9');
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9, 120], [126]]);
  });

  it('sama powtórzona liczba (wyczyszczona i wpisana z powrotem) niczego nie zmienia: kopia zostaje kopią, a pierwszy pomiar badaniem', () => {
    for (const [nr, bezLiczby] of [[1, [[9, 120], []]], [0, [null, [126]]]]) {
      const h = otworz(DAWNA(), [wiersz(120, 9), wiersz(126, 9)]);
      h.kosc.study();
      zmien(h, nr, '');
      expect([badanieKarty(h), przepisane(h)], String(nr)).toEqual(bezLiczby);
      zmien(h, nr, '9');
      expect([badanieKarty(h), przepisane(h), metody(h)], String(nr)).toEqual([[9, 120], [126], BRAK]);
    }
  });

  it('potwierdzenie idzie za poprawionym wiekiem wiersza i znika z usuniętą wartością: badaniem jest wtedy znowu pierwszy pomiar', () => {
    const h = otworz(DAWNA(), KOPIE());
    h.kosc.confirmStudy(h.wiersze[1]);
    h.popraw(h.wiersze[1], { '.adv-age-months': '7' });
    expect([badanieKarty(h), przepisane(h), metody(h).bp]).toEqual([[9, 127], [132], 164.6]);
    zmien(h, 1, '');
    expect([badanieKarty(h), przepisane(h), metody(h)]).toEqual([[9, 120], [132], BRAK]);
  });

  it('nowe badanie nie zamienia dawnych kopii w badania, także na kolejnych wizytach', () => {
    const h = otworz(kontekst(null, badanie(9, 130, 'legacy')), [wiersz(120, 9), wiersz(126, 9)]);
    h.wpisz('advBoneAge', '10');
    expect([badanieKarty(h), pierwsze(h), przepisane(h)]).toEqual([[10, TERAZ], [120], [126]]);
    const nastepna = formularz({ silniki: true, pola: { age: 12, ageMonths: 0, height: 141, weight: 31 } })
      .wczytaj(kopia(h.win.vildaBoneAgeContext), [wiersz(120, 9), wiersz(126, 9), wiersz(TERAZ, 10)]);
    expect([badanieKarty(nastepna), pierwsze(nastepna), przepisane(nastepna)]).toEqual([[10, TERAZ], [120], [126]]);
  });

  it('nowe badanie zajmuje miejsce dawnej wartości z pola: karta zapisuje, które pomiary ją mają i który jest pierwszy', () => {
    const rows = [wiersz(120, 9), wiersz(126, 9)], h = otworz(kontekst(badanie(9, TERAZ, 'legacy'), badanie(8, 100)), rows);
    h.wpisz('advBoneAge', '10');
    koniecPisania(h, h.pola.get('advBoneAge'));
    const pomiar = (uid, atAgeMonths) => ({ uid, atAgeMonths });
    expect(h.win.vildaBoneAgeContext.undated).toEqual([{ years: 9, atAgeMonths: TERAZ, named: [], first: [pomiar('m-120', 120)],
      copies: [pomiar('m-120', 120), pomiar('m-126', 126), pomiar(null, TERAZ)] }]);
    const nastepna = formularz({ silniki: true, pola: { age: 12, ageMonths: 0, height: 141, weight: 31 } }).wczytaj(kopia(h.win.vildaBoneAgeContext), [...rows, wiersz(TERAZ, 10)]);
    expect([badanieKarty(nastepna), pierwsze(nastepna), przepisane(nastepna)]).toEqual([[10, TERAZ], [120], [126]]);
  });

  it('poprawienie jednej z kopii na inną liczbę nie zamienia pozostałych w badania', () => {
    for (const [nr, mies, kopie] of [[1, 126, [132]], [2, 132, [126]]]) {
      const h = otworz(DAWNA(), KOPIE()), rows = KOPIE();
      h.kosc.study();
      zmien(h, nr, '10');
      expect([badanieKarty(h), pierwsze(h), przepisane(h)]).toEqual([[10, mies], [120], kopie]);
      rows[nr] = wiersz(mies, 10);
      const po = otworz(kopia(h.win.vildaBoneAgeContext), rows);
      expect([badanieKarty(po), pierwsze(po), przepisane(po)]).toEqual([[10, mies], [120], kopie]);
    }
  });

  // ── Znaleziska niezależnej kontroli z 23.12.2026 ──
  const zatwierdz = (h, nr, pole = '.adv-bone-age') => h.doc.dispatchEvent({ type: 'change', target: h.wiersze[nr].querySelector(pole), isTrusted: true });
  const usun = (h, nr) => { h.kosc.rowRemoved(h.wiersze[nr]); h.wiersze = h.wiersze.filter((_, i) => i !== nr); };
  const bezUid = { uid: undefined };

  it.each([['z identyfikatorem', {}], ['bez identyfikatora', bezUid]])('wiek innego wiersza wpisany po drodze przez miesiąc wskazanego pomiaru (%s) nie zabiera jego badania', (_, inne) => {
    const h = otworz(DAWNA(), [wiersz(114, 9, inne), wiersz(120, 9, inne), wiersz(126, 9, inne)]);
    h.kosc.confirmStudy(h.wiersze[2]);
    // Kopia: 10 l. 0 mies. → 10 l. 6 mies. po drodze do 10 l. 5 mies.
    for (const mies of ['', '6', '', '5']) { h.popraw(h.wiersze[1], { '.adv-age-months': mies }); h.kosc.study(); }
    zatwierdz(h, 1, '.adv-age-months');
    expect([badanieKarty(h), pierwsze(h), przepisane(h)]).toEqual([[9, 126], [114], [125]]);
  });

  it('kopia z poprawionym wiekiem zostaje kopią, także po miesiącu, w którym zapisano wartość', () => {
    const h = otworz(kontekst(null, badanie(9, 126, 'legacy')), [wiersz(120, 9), wiersz(126, 9)]);
    h.kosc.study();
    h.popraw(h.wiersze[1], { '.adv-age-years': '11', '.adv-age-months': '1' });
    zatwierdz(h, 1, '.adv-age-months');
    expect([badanieKarty(h), przepisane(h), metody(h)]).toEqual([[9, 120], [133], BRAK]);
  });

  it.each([['z identyfikatorem', {}], ['bez identyfikatora', bezUid]])('poprawiony wiek pierwszego pomiaru (%s) nie zabiera mu badania, także gdy nie jest już najwcześniejszy', (_, inne) => {
    const h = otworz(DAWNA(), [wiersz(114, 9, inne), wiersz(126, 9, inne)]);
    h.kosc.study();
    h.popraw(h.wiersze[0], { '.adv-age-years': '11', '.adv-age-months': '0' });
    zatwierdz(h, 0, '.adv-age-months');
    const po = otworz(kopia(h.win.vildaBoneAgeContext), [wiersz(126, 9, inne), wiersz(132, 9, { uid: 'm-114', ...inne })]);
    for (const f of [h, po]) expect([badanieKarty(f), przepisane(f), metody(f).bp]).toEqual([[9, 132], [126], 164.6]);
  });

  it('dwa wiersze jednego miesiąca: usunięcie albo wyczyszczenie jednego nie rusza wskazanego', () => {
    for (const zmiana of [h => usun(h, 2), h => zmien(h, 2, '')]) {
      const h = otworz(DAWNA(), [wiersz(120, 9), wiersz(126, 9), wiersz(126, 9, { uid: 'm-drugi', height: 132 })]);
      h.kosc.confirmStudy(h.wiersze[1]);
      expect([badanieKarty(h), przepisane(h)]).toEqual([[9, 126], [126]]);
      zmiana(h);
      expect([badanieKarty(h), przepisane(h), metody(h).bp]).toEqual([[9, 126], [], 164.6]);
    }
  });

  it('liczba w połowie wpisywania niczego nie zapisuje', () => {
    const h = otworz(kontekst(null, badanie(9, 128, 'legacy')), [wiersz(120, 9), wiersz(126, 10), wiersz(130, 9.2), wiersz(131)]);
    h.kosc.study();
    for (const tekst of ['9', '9.5']) h.popraw(h.wiersze[2], { '.adv-bone-age': tekst });
    zatwierdz(h, 2);
    expect([badanieKarty(h), przepisane(h)]).toEqual([[9.5, 130], []]);
    for (const tekst of ['9', '9.6']) { h.popraw(h.wiersze[3], { '.adv-bone-age': tekst }); h.kosc.study(); }
    zatwierdz(h, 3);
    expect(h.kosc.study().przepisane).toEqual([]);
    // Dawnej liczby nie ma przy żadnym pomiarze, więc jej spis jest pusty: ani 9 z „9,5”, ani 9 z „9,6” do niego nie weszło.
    expect(h.win.vildaBoneAgeContext.undated).toEqual([{ years: 9, atAgeMonths: 128, named: [], copies: [], first: [] }]);
  });

  it('ta liczba wpisana przy złym pomiarze i skasowana nie znika z karty', () => {
    // Bez pomiaru z tą liczbą jest badaniem z wizyty, w której ją zapisano. Gdy tej wizyty nie znamy, zostaje bez czasu.
    for (const [mies, stan, napis] of [[132, [[9, 132], null], 'przyjęto wizytę, w której wpisano ten wynik'], [null, [null, 9], '(czas oznaczenia nieznany)']]) {
      const h = otworz(kontekst(null, badanie(9, mies, 'legacy')), [wiersz(120), wiersz(126)]);
      const odczyt = () => { h.kosc.capture(); return [badanieKarty(h), h.kosc.study().bezCzasu, h.napis()]; }, przed = odczyt();
      expect(przed).toEqual([...stan, expect.stringContaining(napis)]);
      zmien(h, 0, '9');
      expect(badanieKarty(h)).toEqual([9, 120]);
      zmien(h, 0, '');
      expect(odczyt()).toEqual(przed);
      zmien(h, 1, '9');
      expect(badanieKarty(h)).toEqual([9, 126]);
    }
  });

  it('ta sama liczba wpisana ponownie w polu wizyty jest jej badaniem także po następnym', () => {
    for (const wpisy of [['9'], ['', '9']]) {
      const h = otworz(kontekst(badanie(9, TERAZ, 'legacy')), [wiersz(120, 9), wiersz(126, 9)]);
      wpisy.forEach(tekst => h.wpisz('advBoneAge', tekst));
      expect([badanieKarty(h), przepisane(h)]).toEqual([[9, TERAZ], [126]]);
      const nastepna = formularz({ silniki: true, pola: { age: 13, ageMonths: 0, height: 145, weight: 33 } })
        .wczytaj(kopia(h.win.vildaBoneAgeContext), [wiersz(120, 9), wiersz(126, 9), wiersz(TERAZ, 9)]);
      nastepna.wpisz('advBoneAge', '10');
      expect([badanieKarty(nastepna), pierwsze(nastepna), przepisane(nastepna)]).toEqual([[10, 156], [120], [126]]);
      expect(nastepna.kosc.study().poprzednie).toMatchObject({ lata: 9, atAgeMonths: TERAZ });
    }
  });

  it('badanie wpisane w pustym albo usunięte spomiędzy kopii nie zmienia ich odczytu', () => {
    const h = otworz(DAWNA(), [wiersz(120, 9), wiersz(126), wiersz(130, 9)]);
    h.kosc.study();
    zmien(h, 1, '9.5');
    expect([badanieKarty(h), pierwsze(h), przepisane(h)]).toEqual([[9.5, 126], [120], [130]]);
    // 9 przed inną liczbą to osobne badanie, a dawna wartość jest od następnego 9. Tak samo, gdy ta liczba zniknie.
    const u = otworz(DAWNA(), [wiersz(120, 9), wiersz(126, 9.5), wiersz(130, 9), wiersz(132, 9)]);
    expect([badanieKarty(u), pierwsze(u), przepisane(u)]).toEqual([[9, 130], [130], [132]]);
    usun(u, 1);
    expect([badanieKarty(u), pierwsze(u), przepisane(u)]).toEqual([[9, 130], [130], [132]]);
  });

  it('liczba w połowie pisania w polu wizyty niczego nie potwierdza', () => {
    const gotowe = { punkty: [punkt('g', TERAZ, 9, { measurementUid: 'm-wizyta', height: 138, weight: 29.5 })] };
    const zrodla = [[[], gotowe], [[wiersz(TERAZ, 9, { uid: 'm-wizyta', height: 138, weight: 29.5 })], {}]];
    // Gdy badanie jest z 10 l. 0 mies., przy tej wizycie stoi tylko jego kopia. Bez tamtego pomiaru 9 lat jest z tej wizyty,
    // a 9,5 w polu różni się wtedy od wartości zapisanej przy tym samym pomiarze.
    const uklady = [[[wiersz(120, 9)], [], [[9, 120], null]], [[], [9.5], [[9, TERAZ], 164.6]]];
    for (const [wczesniej, sprzeczne, poSkasowaniu] of uklady) for (const [rows, opcje] of zrodla) for (const wpisy of [['9', '9.', '9.5'], ['9.5']]) {
      const h = formularz({ silniki: true, ...opcje });
      h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-wizyta';
      h.wczytaj(kontekst(badanie(9, TERAZ, 'legacy')), [...wczesniej, ...rows], { restore: true });
      wpisy.forEach(tekst => h.wpisz('advBoneAge', tekst));
      koniecPisania(h, h.pola.get('advBoneAge'));
      expect([badanieKarty(h), h.kosc.study().konflikty.map(k => k.liczona), h.win.vildaBoneAgeContext.undated], wpisy.join()).toEqual([[9.5, TERAZ], sprzeczne, undefined]);
      h.wpisz('advBoneAge', '');
      koniecPisania(h, h.pola.get('advBoneAge'));
      expect([badanieKarty(h), metody(h).bp]).toEqual(poSkasowaniu);
    }
  });

  it('dokończona liczba potwierdza wizytę także po wcześniejszych znakach, a nowy pacjent niczego nie dziedziczy', () => {
    const h = otworz(kontekst(badanie(9, TERAZ, 'legacy')), [wiersz(120, 9), wiersz(126, 9)]);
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
    expect([badanieKarty(kopie), przepisane(kopie), metody(kopie)]).toEqual([[9, 114], [128], BRAK]);
    const wlasne = otworz(kontekst(null, badanie(9, 126, 'legacy')), [wiersz(114, 9), wiersz(128, 9)]);
    expect([badanieKarty(wlasne), pierwsze(wlasne)]).toEqual([[9, 128], [114]]);
    spozycie(wlasne, 1, '5');
    expect([badanieKarty(wlasne), pierwsze(wlasne), przepisane(wlasne)]).toEqual([[9, 125], [114], []]);
  });

  it('dawny punkt GH bez identyfikatora pomiaru zostaje kopią po poprawie jego wieku', () => {
    const h = otworz(DAWNA(), [wiersz(120, 9)], { punkty: [punkt('g', 126, 9)] });
    h.kosc.study();
    h.popraw(h.wiersze[0], { '.adv-age-months': '1' });
    koniecPisania(h, h.wiersze[0].querySelector('.adv-age-months'));
    const poprawiony = uid => { h.win.ghTherapyPoints = [punkt('g', 127, 9, uid)]; };
    poprawiony();
    expect([badanieKarty(h), przepisane(h), metody(h)]).toEqual([[9, 121], [127], BRAK]);
    poprawiony({ measurementUid: 'm-nadany' });
    expect([badanieKarty(h), przepisane(h), metody(h)]).toEqual([[9, 121], [127], BRAK]);
  });

  it('kopia z wyczyszczonym i wpisanym ponownie wiekiem pomiaru zostaje kopią, a pierwszy pomiar badaniem', () => {
    for (const [nr, stan] of [[1, [[9, 114], [132], null]], [0, [[9, 132], [126], 164.6]]]) {
      const h = otworz(DAWNA(), [wiersz(114, 9), wiersz(126, 9)]);
      h.kosc.study();
      // „Zastosuj dane” wpisuje oba pola wieku, zanim wyśle zdarzenia.
      const wiek = (lata, miesiace) => {
        h.wiersze[nr].querySelector('.adv-age-years').value = lata;
        h.popraw(h.wiersze[nr], { '.adv-age-months': miesiace });
        koniecPisania(h, h.wiersze[nr].querySelector('.adv-age-months'));
      };
      wiek('', '');
      wiek('11', '0');
      expect([badanieKarty(h), przepisane(h), metody(h).bp], String(nr)).toEqual(stan);
    }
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
    expect([badanieKarty(h), pierwsze(h), przepisane(h)]).toEqual([[10, TERAZ], [120], [126]]);
  });

  it('karta bez dawnej wartości nie dostaje znacznika', () => {
    const h = otworz(kontekst(), [wiersz(126, 9)]);
    h.wpisz('advBoneAge', '10');
    h.licz();
    expect(h.kosc.confirmStudy(h.wiersze[0])).toBe(false);
    expect(Object.keys(h.win.vildaBoneAgeContext)).toEqual(['version', 'current', 'last']);
  });
});
