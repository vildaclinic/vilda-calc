// P-WIEK-KOSTNY-ODCZYT w otwartym formularzu: pole wizyty, tabela historii, punkty leczenia GH i kontekst dają jeden wynik,
// ten sam co zapisana karta. Pacjentka 11 lat 6 mies. (138 mies.), dane fikcyjne.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { badanie, formularz, kontekst, kopia, punkt, wiersz } from '../support/formularz-wzrastania.mjs';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

const tejWizyty = (id, boneAge, inne = {}) => punkt(id, 138, boneAge, { height: 138, weight: 29.5, ...inne });
const skrot = b => b && [b.lata, b.atAgeMonths, b.zrodlo];
const otwarty = (ctx, pomiary, opcje) => formularz(opcje).wczytaj(ctx, pomiary, { restore: true });

describe('które badanie liczy się w formularzu', () => {
  it('badanie wpisane tylko w wierszu historii albo w punkcie leczenia GH', () => {
    const zWiersza = otwarty(kontekst(), [wiersz(118, 8.5), wiersz(130, 10)]);
    expect(zWiersza.kosc.effective()).toMatchObject({ years: 10, atAgeMonths: 130 });
    expect(skrot(zWiersza.kosc.study().badanie)).toEqual([10, 130, 'historia']);
    expect(zWiersza.kosc.normContext()).toEqual({ baMonths: 120, atAgeMonths: 130 });

    const zPunktu = otwarty(kontekst(), [wiersz(118, 8.5)], { punkty: [punkt('g1', 130, 10)] });
    expect(zPunktu.kosc.effective()).toMatchObject({ years: 10, atAgeMonths: 130 });
    expect(skrot(zPunktu.kosc.study().badanie)).toEqual([10, 130, 'gh']);
  });

  it('nowszy wiersz historii ma pierwszeństwo przed „ostatnim znanym” z wcześniejszej wizyty', () => {
    const h = otwarty(kontekst(null, badanie(9, 123)), [wiersz(130, 10)]);
    expect(h.kosc.effective()).toMatchObject({ years: 10, atAgeMonths: 130 });
    expect(h.kosc.normContextFor(h.win.advancedGrowthData)).toEqual({ baMonths: 120, atAgeMonths: 130 });
    expect(h.napis()).toBe('Ostatni znany wiek kostny: 10 lat, oznaczony przy wieku 10 lat 10 mies. (8 mies. temu). Wynik pozostaje dostępny dla obliczeń.');
  });

  it('punkt leczenia GH tej wizyty: pusty wiek kostny w polu bierze z punktu, wpisany ma pierwszeństwo', () => {
    const h = otwarty(kontekst(null, badanie(9, 123)), [], { punkty: [tejWizyty('g', 9.5)] });
    expect(h.kosc.effective()).toMatchObject({ years: 9.5, atAgeMonths: 138 });
    expect(skrot(h.kosc.study().wizyta)).toEqual([9.5, 138, 'gh']);
    h.wpisz('advBoneAge', '10');
    expect(h.kosc.effective()).toMatchObject({ years: 10, atAgeMonths: 138, source: 'measured' });
    expect(h.kosc.study().konflikty).toMatchObject([{ gdzie: 'wizyta', liczona: 10, wPunktach: [9.5], punkty: ['g'] }]);
  });

  it('wartość, której nie da się przypisać do pomiaru ani wizyty, nie zasłania badania o znanym czasie; sama zostaje widoczna', () => {
    const bezWizyty = kontekst(null, badanie(12, null, 'legacy'));
    const h = otwarty(bezWizyty, [wiersz(96, 8)]);
    expect(h.kosc.effective()).toMatchObject({ years: 8, atAgeMonths: 96 });
    expect(h.kosc.normContext()).toEqual({ baMonths: 96, atAgeMonths: 96 });
    expect(h.napis()).toBe('Ostatni znany wiek kostny: 8 lat, oznaczony przy wieku 8 lat 0 mies. (42 mies. temu). Jest starszy niż 12 miesięcy, dlatego nie wchodzi do prognozy wzrostu ani do normy tempa.' +
      ' W karcie jest też 12 lat o nieznanym czasie oznaczenia.');

    const sama = otwarty(bezWizyty, []);
    expect(sama.kosc.effective()).toMatchObject({ years: 12, source: 'legacy' });
    expect(sama.kosc.normContext()).toEqual({ baMonths: 144, atAgeMonths: null });
    expect(sama.napis()).toBe('Ostatni znany wiek kostny: 12 lat (czas oznaczenia nieznany). Dlatego nie wchodzi do prognozy wzrostu ani do normy tempa. ' +
      'Gdy wiesz, z którego jest pomiaru, wpisz go przy tym pomiarze w Gabinecie, w „Dane i pomiary”.');
  });

  it('dawna wartość ze znanej wizyty jest jej badaniem: nowsza od wiersza liczy się, starsza ustępuje wierszowi', () => {
    const zWizyty = mies => otwarty(kontekst(null, badanie(12, mies, 'legacy')), [wiersz(130, 9)]);
    const nowsza = zWizyty(133), starsza = zWizyty(127);
    expect(nowsza.kosc.study()).toMatchObject({ badanie: { lata: 12, atAgeMonths: 133, przyjete: true }, bezCzasu: null });
    expect(nowsza.kosc.effective()).toMatchObject({ years: 12, atAgeMonths: 133 });
    expect(nowsza.kosc.normContext()).toEqual({ baMonths: 144, atAgeMonths: 133, przyjete: true });
    expect(starsza.kosc.study()).toMatchObject({ badanie: { lata: 9, atAgeMonths: 130 }, bezCzasu: null });
    expect(starsza.kosc.normContext()).toEqual({ baMonths: 108, atAgeMonths: 130 });
  });

  it('dwa różne badania jednego miesiąca bez dnia: brak wartości, także dawnej, starszej albo bez czasu, i jasny napis', () => {
    const wiersze = [wiersz(120, 8), wiersz(130, 9), wiersz(130, 10, { uid: 'm-inny', height: 131 })];
    for (const mies of [null, 127]) {
      const h = otwarty(kontekst(null, badanie(12, mies, 'legacy')), wiersze);
      expect(h.kosc.effective()).toBeNull();
      expect(h.kosc.normContext()).toBeNull();
      expect(h.kosc.study().niepewne).toBe(true);
      expect(h.napis()).toBe('Wiek 10 l. 10 mies. Dwa różne wieki kostne z tego samego miesiąca. Podaj dzień badania albo popraw wartość.');
      expect(h.pola.get('advBoneAgeLastInfo').hidden).toBe(false);
    }
    expect(skrot(otwarty(kontekst(null, badanie(12, 133, 'legacy')), wiersze).kosc.study().badanie), 'badanie nowsze niż sporny miesiąc').toEqual([12, 133, 'wczesniejsza-wizyta']);
  });

  it('niezgodne punkty leczenia tej wizyty przy pustym polu: brak wartości i napis z obiema', () => {
    const h = otwarty(kontekst(null, badanie(9, 123)), [], { punkty: [tejWizyty('a', 9.5), tejWizyty('b', 8)] });
    h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-wizyta';
    h.win.ghTherapyPoints.forEach(p => { p.measurementUid = 'm-wizyta'; });
    expect(h.kosc.effective()).toBeNull();
    expect(h.napis()).toBe('Punkty leczenia tego pomiaru mają różny wiek kostny: 9,5 l. i 8,0 l. Do czasu poprawy pomiar jest liczony bez wieku kostnego.');
  });

  it('różnica wiersza i jego punktu leczenia wskazuje wiersz tabeli, ale nie trafia do JSON', () => {
    const h = otwarty(kontekst(), [wiersz(130, 9)], { punkty: [punkt('g', 130, 9.5)] });
    const [konflikt] = h.kosc.study().konflikty;
    expect(konflikt).toMatchObject({ gdzie: 'historia', liczona: 9, wiersz: 9, wPunktach: [9.5], punkty: ['g'] });
    expect(konflikt.pomiar.rowNode).toBe(h.wiersze[0]);
    expect(Object.keys(konflikt.pomiar)).not.toContain('rowNode');
  });

  it('punkt unieważniony nie daje wieku kostnego swojemu wierszowi', () => {
    const h = otwarty(kontekst(), [wiersz(130)], { punkty: [punkt('g', 130, 9.5, { measurementUid: 'm-130', invalidatedAtISO: '2026-01-02' })] });
    expect(h.kosc.study().badanie).toBeNull();
    expect(h.win.collectAdvancedMeasurements(false)).toHaveLength(1);
    expect(h.kosc.measurementsForReading(h.win.collectAdvancedMeasurements(false))[0].boneAgeYears).toBeNull();
  });

  it('formularz i zapisana karta dają ten sam wynik na losowych układach', () => {
    let ziarno = 20261223;
    const los = n => {
      ziarno = (ziarno + 0x6D2B79F5) | 0;
      let t = Math.imul(ziarno ^ ziarno >>> 15, 1 | ziarno);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n);
    };
    const wybor = lista => lista[los(lista.length)];
    const miesiace = [120, 126, 126, 130, 138, 138, 140], lata = [null, 9, 9, 9.5, 10, 12], dni = [null, null, '2025-06-05', '2025-06-20'];
    const h = formularz();
    h.win.VildaDobAge = { measurementDayForVelocity: () => '2025-06-10' };
    h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-wizyta';
    const wynik = r => [skrot(r.wizyta), r.badanie && [r.badanie.lata, r.badanie.atAgeMonths, !!r.badanie.przyjete], r.poprzednie && r.poprzednie.lata, r.niepewne, r.bezCzasu, r.norma,
      r.przepisane.map(p => p.ageMonths).sort(), r.kopie.map(k => JSON.stringify([k.lata, k.uid, k.atAgeMonths, !!k.pierwsza])).sort(),
      r.konflikty.map(k => JSON.stringify([k.gdzie, k.atAgeMonths, k.liczona, k.wPunktach, k.punkty])).sort()];
    let niepewne = 0, konflikty = 0, przyjete = 0, kopie = 0, bezCzasu = 0;
    for (let i = 0; i < 1500; i += 1) {
      const wiersze = Array.from({ length: los(4) }, (_, j) => {
        const mies = wybor(miesiace);
        // Co jakiś czas własny wiersz wizyty albo wiersz równy jej pomiarowi, ale z innym identyfikatorem.
        const wizyty = mies === 138 ? los(3) : 0;
        return wiersz(mies, wybor(lata), { uid: wizyty === 1 && !j ? 'm-wizyta' : `m-${mies}-${j}`, dateISO: wybor(dni),
          ...(los(8) ? {} : { height: null, weight: null }), ...(wizyty ? { height: 138, weight: 29.5 } : {}) });
      });
      const zajete = new Set(), punkty = [];
      Array.from({ length: los(4) }).forEach((_, j) => {
        const mies = wybor(miesiace), rodzaj = los(3), wlasne = mies === 138 ? 'm-wizyta' : 'm-gh-' + j;
        const uid = rodzaj === 0 && wiersze.length ? wybor(wiersze).uid : rodzaj === 1 ? wlasne : null;
        if (uid && zajete.has(uid)) return;
        zajete.add(uid);
        punkty.push((mies === 138 ? tejWizyty : (id, ba, inne) => punkt(id, mies, ba, inne))('g' + j, wybor(lata),
          { dateISO: wybor(dni), ...(uid ? { measurementUid: uid } : {}), ...(los(9) ? {} : { invalidatedAtISO: '2026-01-01' }) }));
      });
      const obserwacja = mies => los(2) ? badanie(wybor([9, 10, 12]), mies, wybor(['measured', 'legacy', 'history'])) : null;
      const ostatnie = obserwacja(wybor(miesiace));
      // Czasem nie wiadomo, w której wizycie zapisano dawną wartość.
      if (ostatnie?.source === 'legacy' && los(2)) ostatnie.atAgeMonths = null;
      const zapis = { user: { age: 11, ageMonths: 6, height: 138, weight: 29.5, measuredAtISO: '2025-06-10', measurementUid: 'm-wizyta' },
        advanced: { boneAgeContext: kontekst(obserwacja(138), ostatnie), data: { measurements: wiersze } }, ghTherapyPoints: punkty };
      h.win.ghTherapyPoints = kopia(punkty);
      h.kosc.load(kopia(zapis), { restore: true });
      // Most GH dopisuje do tabeli wiersze punktów; odczyt nie liczy ich drugi raz.
      h.tabela(...wiersze, ...punkty.filter(p => los(2) && !p.invalidatedAtISO)
        .map(p => wiersz(p.ageYears * 12 + p.ageMonths, p.boneAge, { ghId: p.id, uid: p.measurementUid, height: p.height, weight: p.weight, dateISO: p.dateISO })));
      const zFormularza = h.kosc.study(), zKarty = h.win.VildaTempoWzrastania.badaniaZapisu(zapis);
      expect(wynik(zFormularza), JSON.stringify(zapis)).toEqual(wynik(zKarty));
      if (zFormularza.niepewne) niepewne += 1;
      if (zFormularza.konflikty.length) konflikty += 1;
      if (zFormularza.badanie?.przyjete) przyjete += 1;
      if (zFormularza.kopie.some(k => !k.pierwsza)) kopie += 1;
      if (zFormularza.bezCzasu != null) bezCzasu += 1;
    }
    for (const ile of [niepewne, konflikty, przyjete, kopie, bezCzasu]) expect(ile).toBeGreaterThan(30);
  });
});

describe('zapis i granice odczytu', () => {
  it('odczyt i przeliczenie nie zmieniają danych do zapisu', () => {
    const h = otwarty(kontekst(null, badanie(9, 123)), [wiersz(130, 10)], { punkty: [punkt('g', 126, 9.5)] });
    const przed = JSON.stringify([h.win.vildaBoneAgeContext, h.win.collectAdvancedMeasurements(true), h.win.ghTherapyPoints]);
    const zapis = () => { const a = { data: {} }; h.kosc.applyToAdvanced(a, 138); return kopia(a); };
    const zapisPrzed = zapis();
    h.licz(); h.kosc.study(); h.kosc.effective(); h.kosc.normContext();
    expect(JSON.stringify([h.win.vildaBoneAgeContext, h.win.collectAdvancedMeasurements(true), h.win.ghTherapyPoints])).toBe(przed);
    expect(zapis()).toEqual(zapisPrzed);
    expect(zapisPrzed.data.boneAgeMonths).toBe(108);
    expect(zapisPrzed.boneAgeContext).toEqual(kontekst(null, badanie(9, 123)));
  });

  it('zapisane dane innej wizyty czyta z ich własnego kontekstu, a nie z otwartego formularza', () => {
    const h = otwarty(kontekst(), [wiersz(130, 10)]);
    const inne = { boneAgeContext: kontekst(null, badanie(7, 90)) };
    expect(h.kosc.normContextFor(inne)).toEqual({ baMonths: 84, atAgeMonths: 90 });
    expect(h.kosc.normContextFor(kopia(h.win.advancedGrowthData))).toBeNull();
    expect(h.kosc.normContextFor(h.win.advancedGrowthData)).toEqual({ baMonths: 120, atAgeMonths: 130 });
  });

  it('tryb Free i strona bez reguły: study() to null, wartości jak dotąd z samego kontekstu', () => {
    for (const opcje of [{ free: true }, { bezReguly: true }]) {
      const h = otwarty(kontekst(null, badanie(9, 123)), [wiersz(130, 10)], opcje);
      expect(h.kosc.study()).toBeNull();
      expect(h.kosc.effective()).toEqual(badanie(9, 123));
      expect(h.kosc.normContext()).toEqual({ baMonths: 108, atAgeMonths: 123 });
      expect(h.napis()).toBe('Ostatni znany wiek kostny: 9 lat, oznaczony przy wieku 10 lat 3 mies. (15 mies. temu). ' + (opcje.bezReguly
        ? 'Wynik pozostaje dostępny dla obliczeń.' : 'Jest starszy niż 12 miesięcy, dlatego nie wchodzi do prognozy wzrostu ani do normy tempa.'));
    }
  });

  it('visitYearsFor: tylko badanie tej wizyty o znanym czasie', () => {
    const { visitYearsFor, currentYearsFor } = formularz().kosc;
    const dane = o => ({ boneAgeYears: 9, boneAgeContext: kontekst(o, badanie(8, 120)) });
    expect(visitYearsFor(dane(badanie(9, 138)), 138)).toBe(9);
    expect(visitYearsFor(dane(badanie(9, 138)), 139)).toBeNull();
    expect(visitYearsFor(dane(badanie(9, 138, 'legacy')), 138)).toBeNull();
    expect(visitYearsFor(dane(null), 120)).toBeNull();
    expect(visitYearsFor({ boneAgeYears: 9 }, 138)).toBeNull();
    expect(currentYearsFor(dane(badanie(9, 138, 'legacy')), 138)).toBe(9);
  });

  it('w trakcie wczytania i czyszczenia nie czyta wierszy ani punktów poprzedniego pacjenta', async () => {
    const h = otwarty(kontekst(), [wiersz(130, 10)], { punkty: [punkt('stary', 120, 9)] });
    expect(h.kosc.effective().years).toBe(10);
    h.win.ghTherapyPoints = [];
    h.kosc.load({ user: { age: 11, ageMonths: 6 }, advanced: { boneAgeContext: kontekst() } });
    expect(h.napis()).toBe('');
    expect(h.kosc.effective()).toBeNull();
    // Tabela nowego pacjenta powstaje w tym samym zadaniu.
    h.tabela(wiersz(126, 8));
    expect(h.kosc.effective()).toMatchObject({ years: 8, atAgeMonths: 126 });
    await Promise.resolve();
    expect(h.kosc.effective().years).toBe(8);

    h.win.ghTherapyPoints = [punkt('stary', 134, 11)];
    expect(h.kosc.effective().years).toBe(11);
    h.kosc.clear();
    expect(h.kosc.effective()).toBeNull();
    expect(h.napis()).toBe('');
  });

  it('nieprzejrzana historia pomiarów: tylko pole i kontekst', () => {
    const h = otwarty(kontekst(null, badanie(9, 123)), [wiersz(130, 10)]);
    h.win.VildaGrowthHistory = { ...h.win.VildaGrowthHistory, pending: () => true };
    expect(h.kosc.effective()).toMatchObject({ years: 9, atAgeMonths: 123 });
  });

  it('odtworzony zapis bez kontekstu: wartość bez daty jest jednym badaniem z pierwszego wiersza, a nie z ostatniego ani z tej wizyty', () => {
    const h = formularz(), wiersze = [wiersz(120, 8), wiersz(126, 12), wiersz(132, 12)];
    const zapis = { user: { age: 11, ageMonths: 6, height: 138, weight: 29.5 }, advanced: { boneAgeYears: 12, data: { measurements: wiersze } } };
    h.kosc.load(kopia(zapis), { restore: true });
    h.tabela(...wiersze);
    expect(h.kosc.effective()).toMatchObject({ years: 12, atAgeMonths: 126 });
    const wynik = { wizyta: null, badanie: { lata: 12, atAgeMonths: 126, przyjete: true }, przepisane: [{ ageMonths: 132 }], bezCzasu: null };
    expect(h.kosc.study()).toMatchObject(wynik);
    expect(h.win.VildaTempoWzrastania.badaniaZapisu(zapis)).toMatchObject(wynik);
  });

  it('zapis bez kontekstu: usunięty, unieważniony i późniejszy pomiar nie jest ostatnim znanym badaniem', () => {
    const { kosc } = formularz();
    const ostatnie = (measurements, ghTherapyPoints = []) => kosc.readPayload({ user: { age: 11, ageMonths: 6, measuredAtISO: '2026-06-17' },
      advanced: { data: { measurements } }, ghTherapyPoints }).last;
    const dobre = wiersz(120, 8);
    expect(ostatnie([dobre, wiersz(130, 9)])).toMatchObject({ years: 9, atAgeMonths: 130 });
    for (const pole of ['deletedAtISO', 'invalidatedAtISO', 'voidedAtISO']) {
      expect(ostatnie([dobre, wiersz(130, 9, { [pole]: '2026-01-01' })])).toMatchObject({ years: 8, atAgeMonths: 120 });
      expect(ostatnie([dobre], [punkt('g', 130, 9, { [pole]: '2026-01-01' })])).toMatchObject({ years: 8, atAgeMonths: 120 });
    }
    expect(ostatnie([dobre, wiersz(140, 11)])).toMatchObject({ years: 8, atAgeMonths: 120 });
    expect(ostatnie([dobre, wiersz(138, 11, { dateISO: '2026-06-20' })])).toMatchObject({ years: 8, atAgeMonths: 120 });
    expect(ostatnie([dobre, wiersz(138, 11, { dateISO: '2026-06-10' })])).toMatchObject({ years: 11, atAgeMonths: 138 });
  });
});

describe('„ostatni znany” wiek kostny po poprawce wiersza, z którego pochodzi', () => {
  const zWierszem = opcje => {
    const h = otwarty(kontekst(null, badanie(9, 126)), [wiersz(120, 8), wiersz(126, 9)], opcje);
    h.licz();
    return h;
  };
  const ostatni = h => h.kosc.capture().last;

  it('poprawiona wartość, wyczyszczona wartość, zmieniony wiek', () => {
    let h = zWierszem();
    h.popraw(h.wiersze[1], { '.adv-bone-age': '9.5' });
    expect(ostatni(h)).toEqual(badanie(9.5, 126));

    h = zWierszem();
    h.popraw(h.wiersze[1], { '.adv-bone-age': '' });
    expect(ostatni(h)).toBeNull();
    expect(h.kosc.effective()).toMatchObject({ years: 8, atAgeMonths: 120 });

    h = zWierszem();
    h.popraw(h.wiersze[1], { '.adv-age-years': '10', '.adv-age-months': '2' });
    expect(ostatni(h)).toEqual(badanie(9, 122));
    expect(skrot(h.kosc.study().badanie)).toEqual([9, 122, 'historia']);
  });

  it('okno „Dane i pomiary” wpisuje wartości i przelicza, zanim wyśle zdarzenia pól', () => {
    const h = zWierszem(), pole = h.wiersze[1].querySelector('.adv-bone-age');
    pole.value = '9.5';
    h.licz();
    expect(ostatni(h)).toEqual(badanie(9, 126));
    h.doc.dispatchEvent({ type: 'input', target: pole, isTrusted: false });
    expect(ostatni(h)).toEqual(badanie(9.5, 126));
  });

  it('wiersz, który ma miesiąc „ostatniego znanego” tylko w trakcie wpisywania wieku, nie rusza go', () => {
    // Badanie 9 lat w 132. miesiącu nie ma swojego wiersza (wizyta bez wzrostu i masy). Lekarz poprawia inny wiersz: 12 lat 0 mies. → 11 lat 10 mies.
    for (const [lata, wpisane] of [[9.5, 9.5], [9, 9]]) {
      const h = otwarty(kontekst(null, badanie(9, 132)), [wiersz(108, 8.5), wiersz(144, lata)], { pola: { age: 12 } });
      h.licz();
      h.popraw(h.wiersze[1], { '.adv-age-years': '11' });
      expect(ostatni(h)).toEqual(badanie(9, 132));
      h.licz();
      h.popraw(h.wiersze[1], { '.adv-age-months': '10' });
      expect(ostatni(h)).toEqual(badanie(9, 132));
      expect(skrot(h.kosc.study().badanie)).toEqual([wpisane, 142, 'historia']);
      h.kosc.rowRemoved(h.wiersze[1]);
      h.wiersze = [h.wiersze[0]];
      expect(skrot(h.kosc.study().badanie)).toEqual([9, 132, 'wczesniejsza-wizyta']);
    }
  });

  it('wiersz dopisany w tym formularzu nie jest źródłem wcześniejszego badania; o źródle decyduje stan przy wejściu do wiersza', () => {
    let h = otwarty(kontekst(null, badanie(9, 126)), []);
    h.licz();
    const nowy = h.tabela({ ageMonths: 0 })[0];
    h.licz();
    h.popraw(nowy, { '.adv-age-years': '10', '.adv-age-months': '6', '.adv-height': '131.5', '.adv-bone-age': '9' });
    h.kosc.rowRemoved(nowy);
    expect(ostatni(h)).toEqual(badanie(9, 126));

    // Bez wcześniejszego przeliczenia: wejście do pola zapamiętuje wiersz sprzed poprawki.
    h = otwarty(kontekst(null, badanie(9, 126)), [wiersz(126, 9)]);
    h.doc.dispatchEvent({ type: 'focusin', target: h.wiersze[0].querySelector('.adv-bone-age') });
    h.popraw(h.wiersze[0], { '.adv-bone-age': '9.5' });
    expect(ostatni(h)).toEqual(badanie(9.5, 126));
  });

  it('wiersz równy pomiarowi wizyty i dawny punkt GH bez identyfikatora: jeden pomiar, tak jak w zapisanej karcie', () => {
    const h = otwarty(kontekst(), [wiersz(138, 11, { uid: 'm-inny', height: 138, weight: 29.5 })],
      { punkty: [punkt('g', 138, 9, { height: 138, weight: 29.5 })] });
    h.licz();
    expect(h.kosc.study()).toMatchObject({ niepewne: false, badanie: { lata: 11, atAgeMonths: 138, zrodlo: 'historia' }, konflikty: [{ liczona: 11, wPunktach: [9] }] });
    // Ta sama para w odczycie tabeli i wykresów: pusty wiersz czyta wartość swojego punktu.
    const pusty = otwarty(kontekst(), [wiersz(138, undefined, { uid: 'm-inny', height: 138, weight: 29.5 })],
      { punkty: [punkt('g', 138, 9, { height: 138, weight: 29.5 })] });
    pusty.licz();
    expect(pusty.kosc.therapyReadings().get(pusty.win.document.querySelectorAll('#advMeasurements .measure-row')[0])).toMatchObject({ boneAgeYears: 9 });
  });

  it('pusty wiersz tej wizyty nie przejmuje w ostrzeżeniu wartości jej punktu GH', () => {
    const h = otwarty(kontekst(badanie(11, 138)), [wiersz(138, undefined, { uid: 'm-wizyta', height: 138, weight: 29.5 })],
      { punkty: [punkt('g', 138, 9, { height: 138, weight: 29.5, measurementUid: 'm-wizyta' })] });
    h.win.VildaDataImportExport.currentMeasurementUid = () => 'm-wizyta';
    expect(h.kosc.study()).toMatchObject({ badanie: { lata: 11, zrodlo: 'wizyta' }, konflikty: [{ gdzie: 'wizyta', liczona: 11, wiersz: null, wPunktach: [9] }] });
  });

  it('po „Przyjmij dane z bazy” bierze badanie z zapisanej karty, chyba że w formularzu jest już inne', () => {
    const wyslany = kontekst(null, badanie(9, 126)), przyjety = kontekst(null, badanie(9, 122));
    let h = zWierszem();
    h.kosc.acceptLast(wyslany, przyjety);
    expect(ostatni(h)).toEqual(badanie(9, 122));
    h.kosc.acceptLast(przyjety, kontekst());
    expect(ostatni(h)).toBeNull();

    h = zWierszem();
    h.wpisz('advBoneAge', '10');
    h.kosc.acceptLast(wyslany, kontekst());
    expect(h.kosc.capture()).toMatchObject({ current: { years: 10, atAgeMonths: 138 }, last: null });

    h = zWierszem();
    h.popraw(h.wiersze[1], { '.adv-bone-age': '9.5' });
    h.kosc.acceptLast(wyslany, kontekst());
    expect(ostatni(h)).toEqual(badanie(9.5, 126));

    h = zWierszem({ free: true });
    h.kosc.acceptLast(wyslany, kontekst());
    expect(ostatni(h)).toEqual(badanie(9, 126));
  });

  it('po zapisie otwarta wizyta bierze z karty pomiar wskazany na innym urządzeniu, a swoich danych nie zmienia', () => {
    const p = lat => [wiersz(120, lat), wiersz(132, lat)], start = () => { const h = otwarty(kontekst(null, badanie(9, 132, 'legacy')), p(9)); h.licz(); return h; };
    let h = start();
    expect(h.kosc.study().badanie).toMatchObject({ lata: 9, atAgeMonths: 120, przyjete: true });
    const zapisany = h.win.VildaTempoWzrastania.potwierdzBadanie(h.kosc.capture(), { years: 9, uid: h.kosc.study().doWskazania[0].uid, atAgeMonths: 132 }, h.kosc.study().kopie);
    h.wpisz('advBoneAge', '10');
    expect(h.kosc.keepSavedLists(kopia(zapisany))).toBe(true);
    expect(h.kosc.capture()).toMatchObject({ current: { years: 10, atAgeMonths: 138 }, last: { years: 9, atAgeMonths: 132 }, undated: zapisany.undated });
    h.wpisz('advBoneAge', '');
    expect(h.kosc.study().badanie).toMatchObject({ lata: 9, atAgeMonths: 132 });
    expect(h.kosc.study().badanie.przyjete).toBeUndefined();
    // Drugi raz nie ma czego przejąć, a karta bez spisu niczego nie zabiera.
    expect(h.kosc.keepSavedLists(kopia(zapisany))).toBe(false);
    expect(h.kosc.keepSavedLists(kontekst())).toBe(false);
    expect(h.kosc.capture().undated).toEqual(zapisany.undated);
  });

  it('usunięty wiersz zabiera swoje badanie, inny wiersz nie', () => {
    const h = zWierszem(), [starszy, zrodlo] = h.wiersze;
    h.kosc.rowRemoved(starszy);
    expect(ostatni(h)).toEqual(badanie(9, 126));
    h.kosc.rowRemoved(zrodlo);
    h.wiersze = [starszy];
    expect(ostatni(h)).toBeNull();
    expect(h.kosc.effective()).toMatchObject({ years: 8, atAgeMonths: 120 });
  });

  it('inny wiersz, wartość bez daty, odtworzenie zapisu i tryb Free nie zmieniają „ostatniego znanego”', () => {
    let h = zWierszem();
    h.popraw(h.wiersze[0], { '.adv-bone-age': '7' });
    expect(ostatni(h)).toEqual(badanie(9, 126));

    h = zWierszem();
    h.win.__vildaPersistRestoring = true;
    h.popraw(h.wiersze[1], { '.adv-bone-age': '' });
    h.kosc.rowRemoved(h.wiersze[1]);
    h.win.__vildaPersistRestoring = false;
    expect(ostatni(h)).toEqual(badanie(9, 126));

    h = otwarty(kontekst(null, badanie(9, 126, 'legacy')), [wiersz(126, 9)]);
    h.licz();
    h.popraw(h.wiersze[0], { '.adv-bone-age': '' });
    expect(ostatni(h)).toEqual(badanie(9, 126, 'legacy'));

    h = zWierszem({ free: true });
    h.popraw(h.wiersze[1], { '.adv-bone-age': '9.5' });
    expect(ostatni(h)).toEqual(badanie(9, 126));
  });
});

// Ta sama reguła co MeasurementStudyFollow w sejfie. Wiersz z 126 mies. poprawiono wcześniej z 9 na 11 lat, a kontekst nadal ma 9.
describe('„ostatni znany” wiek kostny zasłonięty inną wartością wiersza z tego samego miesiąca', () => {
  const poprawiony = (opcje, last = badanie(9, 126)) => {
    const h = otwarty(kontekst(null, last), [wiersz(120, 8), wiersz(126, 11)], opcje);
    h.licz();
    return h;
  };
  const wynik = h => [h.kosc.capture().last, h.kosc.effective()?.years ?? null, h.kosc.effective()?.atAgeMonths ?? null];

  it('nie wraca po usunięciu i wyczyszczeniu wiersza ani po zmianie jego wieku', () => {
    let h = poprawiony();
    expect(wynik(h)).toEqual([badanie(9, 126), 11, 126]);
    h.kosc.rowRemoved(h.wiersze[1]);
    h.wiersze = [h.wiersze[0]];
    expect(wynik(h)).toEqual([null, 8, 120]);

    h = poprawiony();
    h.popraw(h.wiersze[1], { '.adv-bone-age': '' });
    expect(wynik(h)).toEqual([null, 8, 120]);

    h = poprawiony();
    h.popraw(h.wiersze[1], { '.adv-age-months': '2' });
    expect(wynik(h)).toEqual([null, 11, 122]);
  });

  it('okno „Dane i pomiary” przelicza kartę, zanim wyśle zdarzenia pól', () => {
    const h = poprawiony(), pole = h.wiersze[1].querySelector('.adv-age-months');
    pole.value = '2';
    h.licz();
    h.doc.dispatchEvent({ type: 'input', target: pole, isTrusted: false });
    expect(wynik(h)).toEqual([null, 11, 122]);
  });

  it('zostaje, gdy wiersz zostaje w swoim miesiącu: liczy się wiersz', () => {
    const h = poprawiony();
    h.popraw(h.wiersze[1], { '.adv-bone-age': '11.5', '.adv-height': '132' });
    expect(wynik(h)).toEqual([badanie(9, 126), 11.5, 126]);
  });

  it('wartość bez daty, wiersz bez wieku kostnego, odtworzenie zapisu i tryb Free: bez zmian', () => {
    let h = poprawiony({}, badanie(9, 126, 'legacy'));
    h.popraw(h.wiersze[1], { '.adv-bone-age': '' });
    expect(wynik(h)[0]).toEqual(badanie(9, 126, 'legacy'));

    h = otwarty(kontekst(null, badanie(9, 126)), [wiersz(126)]);
    h.licz();
    h.popraw(h.wiersze[0], { '.adv-age-months': '2' });
    expect(wynik(h)).toEqual([badanie(9, 126), 9, 126]);

    h = poprawiony();
    h.win.__vildaPersistRestoring = true;
    h.popraw(h.wiersze[1], { '.adv-bone-age': '' });
    h.win.__vildaPersistRestoring = false;
    expect(wynik(h)[0]).toEqual(badanie(9, 126));

    h = poprawiony({ free: true });
    h.popraw(h.wiersze[1], { '.adv-bone-age': '' });
    expect(wynik(h)[0]).toEqual(badanie(9, 126));
  });
});

describe('dawna wartość przepisana do kolejnych wierszy historii', () => {
  const bezDaty = kontekst(null, badanie(12, 138, 'legacy'));
  const odczyt = (h, pomiary) => h.kosc.measurementsForReading(pomiary || h.win.collectAdvancedMeasurements(false)).map(m => [m.ageMonths, m.boneAgeYears]);

  it('odczyt do obliczeń i wykresów zostawia ją w pierwszym wierszu i pomija kopie; wiersze i dane do zapisu zostają', () => {
    const h = otwarty(bezDaty, [wiersz(114, 9), wiersz(120, 12), wiersz(126, 12)]), przed = JSON.stringify(h.win.collectAdvancedMeasurements(true));
    const dane = h.licz(), zebrane = h.win.collectAdvancedMeasurements(false);
    expect(odczyt(h, zebrane)).toEqual([[114, 9], [120, 12], [126, null]]);
    expect(zebrane.map(m => m.boneAgeYears)).toEqual([9, 12, 12]);
    // Dane karty po dopisaniu wiersza nie znają już pozycji w tabeli, a siatka na żywo dostaje ich kopię.
    expect(odczyt(h, kopia(dane.measurements).map(({ domIndex: _pozycja, ...pomiar }) => pomiar))).toEqual([[114, 9], [120, 12], [126, null]]);
    expect(dane.measurements.map(m => m.boneAgeYears)).toEqual([9, 12, 12]);
    expect(JSON.stringify(h.win.collectAdvancedMeasurements(true))).toBe(przed);
    expect(h.wiersze.map(w => w.querySelector('.adv-bone-age').value)).toEqual(['9', '12', '12']);
    expect(h.aktualne()).toBe(true);
  });

  it('kopia z punktem leczenia GH o innym wieku kostnym ma wartość punktu, a wiersz samego punktu z kopią jest bez wartości', () => {
    const h = otwarty(bezDaty, [wiersz(120, 12), wiersz(126, 12)], { punkty: [punkt('g', 126, 9.5, { measurementUid: 'm-126' }), punkt('s', 130, 12)] });
    h.tabela(wiersz(120, 12), wiersz(126, 12), wiersz(126, 9.5, { ghId: 'g', uid: 'm-126' }), wiersz(130, 12, { ghId: 's', uid: null }));
    expect(h.kosc.study()).toMatchObject({ badanie: { lata: 9.5, atAgeMonths: 126 }, bezCzasu: null });
    expect(odczyt(h)).toEqual([[120, 12], [126, 9.5], [130, null]]);
  });

  it('badania o znanym czasie i tryb Free: odczyt bez zmian', () => {
    expect(odczyt(otwarty(kontekst(null, badanie(12, 126)), [wiersz(120, 12), wiersz(126, 12)]))).toEqual([[120, 12], [126, 12]]);
    expect(odczyt(otwarty(kontekst(null, badanie(12, 138, 'legacy')), [wiersz(120, 12), wiersz(126, 11)]))).toEqual([[120, 12], [126, 11]]);
    for (const opcje of [{ free: true }, { bezReguly: true }]) {
      expect(odczyt(otwarty(bezDaty, [wiersz(120, 12), wiersz(126, 12)], opcje))).toEqual([[120, 12], [126, 12]]);
    }
  });
});

describe('badanie z wiekiem późniejszym niż wiek wizyty', () => {
  const NAPIS = 'Wiek kostny 9 lat oznaczono przy wieku 11 lat 6 mies., późniejszym niż wiek tej wizyty, dlatego nie wchodzi do obliczeń. ' +
    'Jeśli dotyczy tej wizyty, wpisz go ponownie.';
  const poPoprawieWieku = (pomiary = [], opcje) => {
    const h = otwarty(kontekst(), pomiary, opcje);
    h.wpisz('advBoneAge', '9');
    h.wpisz('ageMonths', '5');
    return h;
  };

  it('po poprawie wieku na wcześniejszy napis mówi, dlaczego się nie liczy; badanie zostaje przy swoim wieku', () => {
    const h = poPoprawieWieku();
    expect(h.napis()).toBe(NAPIS);
    expect(h.pola.get('advBoneAgeLastInfo').hidden).toBe(false);
    expect(h.kosc.effective()).toBeNull();
    expect(h.kosc.capture()).toMatchObject({ current: null, last: { years: 9, atAgeMonths: 138, source: 'measured' } });
    h.wpisz('ageMonths', '6');
    expect(h.napis()).toBe('Ostatni znany wiek kostny: 9 lat, oznaczony przy wieku 11 lat 6 mies. (0 mies. temu). Wynik pozostaje dostępny dla obliczeń.');
  });

  it('ponownie wpisane badanie i pusty wiek: bez tego napisu', () => {
    let h = poPoprawieWieku();
    h.wpisz('advBoneAge', '9');
    expect(h.napis()).toBe('');
    expect(h.kosc.effective()).toMatchObject({ years: 9, atAgeMonths: 137 });

    h = poPoprawieWieku();
    h.wpisz('age', '');
    expect(h.napis()).toBe('');
    h.wpisz('ageMonths', '');
    expect(h.napis()).not.toContain('późniejszym');
  });

  it('gdy liczy się starsze badanie, napis podaje je jak dotąd; w trybie Free napis bez zmian', () => {
    expect(poPoprawieWieku([wiersz(120, 8)]).napis())
      .toBe('Ostatni znany wiek kostny: 8 lat, oznaczony przy wieku 10 lat 0 mies. (17 mies. temu). Jest starszy niż 12 miesięcy, dlatego nie wchodzi do prognozy wzrostu ani do normy tempa.');
    expect(poPoprawieWieku([], { free: true }).napis()).toMatch(/^Ostatni znany wiek kostny: 9 lat, oznaczony przy wieku 11 lat 6 mies\./);
  });
});

describe('napis pod polem wieku kostnego', () => {
  it('sprzeczne punkty GH wcześniejszego pomiaru: powód ten sam co przy wierszu, a nie prośba o dzień badania', () => {
    const dwa = ['a', 'b'].map((id, i) => punkt(id, 130, [9, 9.5][i], { measurementUid: 'm-130' }));
    const h = otwarty(kontekst(), [wiersz(130)], { punkty: dwa });
    h.licz();
    h.kosc.capture();
    expect(h.napis()).toBe('Wiek 10 l. 10 mies. Punkty leczenia tego pomiaru mają różny wiek kostny: 9,0 l. i 9,5 l. Do czasu poprawy pomiar jest liczony bez wieku kostnego.');
  });

  it('wartość bez czasu przy badaniu tej wizyty: napis nie mówi, że jest dostępna dla obliczeń', () => {
    const napis = mies => {
      const h = otwarty(kontekst(badanie(11, 138), badanie(9, mies, 'legacy')), []);
      h.licz();
      h.kosc.capture();
      return h.napis();
    };
    expect(napis(null)).toBe('W karcie jest też 9 lat o nieznanym czasie oznaczenia.');
    // Zapisana w tej samej wizycie ustępuje jej badaniu, a z wcześniejszej jest badaniem z tamtej wizyty.
    expect(napis(138)).toBe('');
    expect(napis(132)).toContain('9 lat, oznaczony przy wieku 11 lat 0 mies. (6 mies. temu). Daty badania nie zapisano, przyjęto wizytę, w której wpisano ten wynik.');
  });
});

describe('napis pod polem: skąd aplikacja wzięła datę dawnej wartości', () => {
  const dawna = (lata, miesiac) => badanie(lata, miesiac, 'legacy');
  const PIERWSZY = 'Daty badania nie zapisano, przyjęto pierwszy pomiar z tą liczbą. ', WIZYTA = 'Daty badania nie zapisano, przyjęto wizytę, w której wpisano ten wynik. ';
  const TA_WIZYTA = 'Daty badania nie zapisano, przyjęto, że wynik 9 lat jest z tej wizyty.';
  const DOSTEPNY = 'Wynik pozostaje dostępny dla obliczeń.', STARY = 'Jest starszy niż 12 miesięcy, dlatego nie wchodzi do prognozy wzrostu ani do normy tempa.';
  const oznaczony = (lata, wiek, temu) => `Ostatni znany wiek kostny: ${lata} lat, oznaczony przy wieku ${wiek} (${temu} mies. temu). `;
  const PRZYKLADY = [
    ['pierwszy pomiar z tą liczbą', kontekst(null, dawna(9, 132)), [wiersz(120), wiersz(132, 9)], oznaczony(9, '11 lat 0 mies.', 6) + PIERWSZY + DOSTEPNY],
    ['pierwszy pomiar starszy niż 12 miesięcy, dalej kopie', kontekst(null, dawna(9, 132)), [wiersz(120, 9), wiersz(132, 9)], oznaczony(9, '10 lat 0 mies.', 18) + PIERWSZY + STARY],
    ['pierwszy pomiar to punkt leczenia GH', kontekst(null, dawna(9, 132)), [], oznaczony(9, '10 lat 10 mies.', 8) + PIERWSZY + DOSTEPNY, [punkt('g', 130, 9)]],
    ['liczba w polu jest kopią', kontekst(dawna(9, 138)), [wiersz(120, 9)], oznaczony(9, '10 lat 0 mies.', 18) + PIERWSZY + STARY],
    ['wizyta, w której ją wpisano', kontekst(null, dawna(9, 132)), [wiersz(120)], oznaczony(9, '11 lat 0 mies.', 6) + WIZYTA + DOSTEPNY],
    ['taka wizyta sprzed ponad 12 miesięcy', kontekst(null, dawna(9, 120)), [wiersz(114)], oznaczony(9, '10 lat 0 mies.', 18) + WIZYTA + STARY],
    ['ta wizyta', kontekst(dawna(9, 138)), [wiersz(120)], TA_WIZYTA],
    ['ta wizyta, a obok starsze badanie', kontekst(dawna(9, 138)), [wiersz(96, 8)], TA_WIZYTA + ' ' + oznaczony(8, '8 lat 0 mies.', 42) + STARY],
    ['wizyta późniejsza niż ta', kontekst(null, dawna(9, 141)), [],
      'Wiek kostny 9 lat oznaczono przy wieku 11 lat 9 mies., późniejszym niż wiek tej wizyty, dlatego nie wchodzi do obliczeń. Jeśli dotyczy tej wizyty, wpisz go ponownie.']
  ];

  it.each(PRZYKLADY)('%s', (_, ctx, wiersze, napis, punkty) => {
    const h = otwarty(ctx, wiersze, { punkty });
    h.kosc.capture();
    expect(h.napis()).toBe(napis);
    expect(h.pola.get('advBoneAgeLastInfo').hidden).toBe(false);
  });

  it('historia do sprawdzenia: wynik z pola zostaje bez daty, a napis mówi, jak ją potwierdzić', () => {
    const h = formularz();
    h.win.VildaGrowthHistory = { ...h.win.VildaGrowthHistory, pending: () => true };
    h.wczytaj(kontekst(dawna(9, 138)), [], { restore: true });
    h.kosc.capture();
    expect(h.napis()).toBe('Wynik z pola zapisano bez daty badania. Dlatego nie wchodzi do prognozy wzrostu ani do normy tempa. ' +
      'Jeśli to badanie z tej wizyty, potwierdź to w Gabinecie, w „Dane i pomiary”.');
  });

  it('zanim powstanie tabela wierszy, napis nie pokazuje „czas oznaczenia nieznany” ani innej daty', () => {
    const zapis = (ctx, wiersze) => ({ user: { age: 11, ageMonths: 6 }, advanced: { boneAgeContext: ctx, data: { measurements: kopia(wiersze) } } });
    for (const [nazwa, ctx, wiersze, napis, punkty] of PRZYKLADY) for (const wczytaj of [h => h.kosc.load(zapis(ctx, wiersze), { restore: true }), h => h.kosc.restoreContext(ctx)]) {
      const h = formularz({ punkty });
      wczytaj(h);
      expect([h.napis(), h.pola.get('advBoneAgeLastInfo').hidden], nazwa).toEqual(['', true]);
      h.tabela(...wiersze);
      h.licz();
      expect(h.napis(), nazwa).toBe(napis);
    }
    // Badanie z datą i tryb Free nie czekają na tabelę.
    const zData = formularz(), free = formularz({ free: true });
    zData.kosc.load(zapis(kontekst(null, badanie(9, 132)), []), { restore: true });
    free.kosc.load(zapis(kontekst(null, dawna(9, 132)), []), { restore: true });
    expect([zData.napis(), free.napis()]).toEqual([oznaczony(9, '11 lat 0 mies.', 6) + DOSTEPNY, expect.stringContaining('9 lat (czas oznaczenia nieznany)')]);
  });
});

describe('znacznik wieku kostnego bieżącego pomiaru na siatce', () => {
  it('pole wizyty, także dawna wartość bez daty, albo punkt leczenia GH tej wizyty; bez znacznika dla kopii, wartości bez czasu i starszego badania', () => {
    const znacznik = h => { h.licz(); return h.kosc.chartBoneAgeMonths(h.win.advancedGrowthData, 138); };
    expect(znacznik(otwarty(kontekst(badanie(9, 138))))).toBe(108);
    expect(znacznik(otwarty(kontekst(), [], { punkty: [tejWizyty('g', 9.5)] }))).toBe(114);
    expect(znacznik(otwarty(kontekst(badanie(9, 138, 'legacy'))))).toBe(108);
    expect(znacznik(otwarty(kontekst(badanie(9, 138, 'legacy')), [wiersz(130, 9)])), 'kopia').toBeNull();
    const doSprawdzenia = otwarty(kontekst(badanie(9, 138, 'legacy')));
    doSprawdzenia.win.VildaGrowthHistory = { ...doSprawdzenia.win.VildaGrowthHistory, pending: () => true };
    expect(znacznik(doSprawdzenia), 'wartość bez czasu').toBeNull();
    expect(znacznik(otwarty(kontekst(), [wiersz(130, 9)]))).toBeNull();
    const { kosc } = formularz();
    expect(kosc.chartBoneAgeMonths({ boneAgeContext: kontekst(badanie(9, 138, 'legacy')) }, 138)).toBeNull();
    expect(kosc.chartBoneAgeMonths({ boneAgeMonths: 108 }, 138)).toBeNull();
    expect(formularz({ free: true }).kosc.chartBoneAgeMonths({ boneAgeMonths: 108 }, 138)).toBe(108);
  });

  it('migawka siatki bierze wiek kostny z otwartego formularza, a rysowanie czyta tylko migawkę', () => {
    const kod = plik => readFileSync(new URL(`../../vilda_centile_live_${plik}.js`, import.meta.url), 'utf8');
    const h = otwarty(kontekst(), [wiersz(126, 8)], { punkty: [tejWizyty('g', 9.5)] });
    const boneAgeForChart = new Function('w', `return ${funkcjaZ(kod('data'), 'boneAgeForChart')}`)(h.win);
    // Okno rysowania: moduł wieku kostnego jest, a odczyt żywych danych pacjenta przerywa test.
    const w = { VildaBoneAge: h.win.VildaBoneAge, get advancedGrowthData() { throw new Error('odczyt żywych danych'); } };
    const boneAgeItems = new Function('w', 'finite', 'positive', 'mappedPoint', `return ${funkcjaZ(kod('render'), 'boneAgeItems')}`)(
      w, Number.isFinite, n => n > 0, (_wykres, x, y) => [x, y]);
    h.licz();
    const migawka = () => ({ boneAgeMonths: boneAgeForChart(138), advanced: kopia(h.win.advancedGrowthData) });
    const znaczniki = (m = migawka()) => boneAgeItems(m, m.advanced, { userAgeMonths: 138, userVal: 138 }, { ageMin: 0, ageMax: 216, minY: 0, maxY: 200 })
      .map(z => [z.bone, z.calendar]);
    expect(znaczniki()).toEqual([[[114, 138], [138, 138]], [[96, 131.5], [126, 131.5]]]);
    const wczesniejsza = migawka();
    h.win.ghTherapyPoints = [];
    h.licz();
    expect(znaczniki(wczesniejsza), 'późniejsza zmiana formularza nie zmienia gotowej migawki').toHaveLength(2);
    expect(znaczniki()).toEqual([[[96, 131.5], [126, 131.5]]]);
  });
});

// P-WIEK-PO-ZMIANIE-DATY: poprawiona data urodzenia zmienia wiek wizyty, a nie wizytę.
describe('wiek kostny po zmianie daty urodzenia', () => {
  const nowyWiek = (h, lata, mies) => { h.wpisz('age', lata); h.wpisz('ageMonths', mies); };
  const badanieWizyty = (current, last = null) => otwarty(kontekst(current, last), []);

  it('badanie wizyty zostaje przy niej w nowym wieku, także z „ostatnim znanym”; pośredni wiek go nie archiwizuje', () => {
    const h = badanieWizyty(badanie(11, 138), badanie(9, 123));
    h.kosc.visitReaged(() => nowyWiek(h, 12, 8));
    expect(h.pola.get('advBoneAge').value).toBe('11');
    expect(h.kosc.capture()).toEqual({ version: 1, current: badanie(11, 152), last: badanie(9, 123) });
    expect(h.kosc.captureReadOnly()).toEqual(h.kosc.capture());
    h.kosc.visitReaged(() => nowyWiek(h, 11, 6));
    expect(h.kosc.capture()).toEqual({ version: 1, current: badanie(11, 138), last: badanie(9, 123) });
  });

  it('dawna wartość bez daty zostaje w polu wizyty', () => {
    const h = badanieWizyty(badanie(11, 138, 'legacy'));
    h.kosc.visitReaged(() => nowyWiek(h, 12, 6));
    expect(h.kosc.capture()).toMatchObject({ current: { years: 11, atAgeMonths: 150, source: 'legacy' }, last: null });
  });

  it('każda inna zmiana wieku archiwizuje badanie jak dotąd, także po zmianie daty', () => {
    const h = badanieWizyty(badanie(11, 138));
    h.kosc.visitReaged(() => nowyWiek(h, 12, 6));
    nowyWiek(h, 12, 7);
    expect(h.pola.get('advBoneAge').value).toBe('');
    expect(h.kosc.capture()).toMatchObject({ current: null, last: { years: 11, atAgeMonths: 150 } });
  });

  it('ręczna poprawka wieku, o którą prosi aplikacja: badanie zostaje, a następna zmiana wieku je archiwizuje', () => {
    const h = badanieWizyty(badanie(11, 138), badanie(9, 123));
    let taSama = true;
    h.kosc.correctVisitAge(() => taSama);
    nowyWiek(h, 1, 6);
    nowyWiek(h, 12, 8);
    h.kosc.settleVisitAge();
    expect(h.pola.get('advBoneAge').value).toBe('11');
    expect(h.kosc.capture()).toEqual({ version: 1, current: badanie(11, 152), last: badanie(9, 123) });
    nowyWiek(h, 12, 9);
    expect(h.kosc.capture().current).toEqual(badanie(11, 153));
    taSama = false;
    nowyWiek(h, 12, 10);
    expect(h.pola.get('advBoneAge').value).toBe('');
    expect(h.kosc.capture()).toMatchObject({ current: null, last: { years: 11, atAgeMonths: 153 } });
  });

  it('ręczna poprawka wieku nie przechodzi na dane innej osoby', () => {
    const h = badanieWizyty(badanie(11, 138));
    h.kosc.correctVisitAge(() => true);
    h.kosc.clear();
    h.wpisz('advBoneAge', 9);
    nowyWiek(h, 12, 8);
    expect(h.kosc.capture()).toMatchObject({ current: null, last: { years: 9, atAgeMonths: 138 } });
  });
});
