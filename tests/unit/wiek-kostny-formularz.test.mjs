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

  it('wartość bez daty nie zasłania badania o znanym czasie; sama nadal się liczy', () => {
    const h = otwarty(kontekst(null, badanie(12, 133, 'legacy')), [wiersz(96, 8)]);
    expect(h.kosc.effective()).toMatchObject({ years: 8, atAgeMonths: 96 });
    expect(h.kosc.normContext()).toEqual({ baMonths: 96, atAgeMonths: 96 });
    expect(h.napis()).toBe('Ostatni znany wiek kostny: 8 lat, oznaczony przy wieku 8 lat 0 mies. (42 mies. temu). Wynik pozostaje dostępny dla obliczeń.' +
      ' W karcie jest też 12 lat o nieznanym czasie oznaczenia.');

    const sama = otwarty(kontekst(null, badanie(12, 133, 'legacy')), []);
    expect(sama.kosc.effective()).toMatchObject({ years: 12, source: 'legacy' });
    expect(sama.kosc.normContext()).toEqual({ baMonths: 144, atAgeMonths: null });
    expect(sama.napis()).toBe('Ostatni znany wiek kostny: 12 lat (czas oznaczenia nieznany). Wynik pozostaje dostępny dla obliczeń.');
  });

  it('dwa różne badania jednego miesiąca bez dnia: brak wartości, także tej bez daty, i jasny napis', () => {
    const h = otwarty(kontekst(null, badanie(12, 133, 'legacy')), [wiersz(120, 8), wiersz(130, 9), wiersz(130, 10, { uid: 'm-inny', height: 131 })]);
    expect(h.kosc.effective()).toBeNull();
    expect(h.kosc.normContext()).toBeNull();
    expect(h.kosc.study().niepewne).toBe(true);
    expect(h.napis()).toBe('Dwa różne wieki kostne z tego samego miesiąca. Podaj dzień badania albo popraw wartość.');
    expect(h.pola.get('advBoneAgeLastInfo').hidden).toBe(false);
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
    const wynik = r => [skrot(r.wizyta), r.badanie && [r.badanie.lata, r.badanie.atAgeMonths], r.poprzednie && r.poprzednie.lata, r.niepewne, r.bezCzasu, r.norma,
      r.konflikty.map(k => JSON.stringify([k.gdzie, k.atAgeMonths, k.liczona, k.wPunktach, k.punkty])).sort()];
    let niepewne = 0, konflikty = 0;
    for (let i = 0; i < 1500; i += 1) {
      const wiersze = Array.from({ length: los(4) }, (_, j) => {
        const mies = wybor(miesiace);
        return wiersz(mies, wybor(lata), { uid: `m-${mies}-${j}`, dateISO: wybor(dni), ...(los(8) ? {} : { height: null, weight: null }) });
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
      const zapis = { user: { age: 11, ageMonths: 6, height: 138, weight: 29.5, measuredAtISO: '2025-06-10', measurementUid: 'm-wizyta' },
        advanced: { boneAgeContext: kontekst(obserwacja(138), obserwacja(wybor(miesiace))), data: { measurements: wiersze } }, ghTherapyPoints: punkty };
      h.win.ghTherapyPoints = kopia(punkty);
      h.kosc.load(kopia(zapis), { restore: true });
      // Most GH dopisuje do tabeli wiersze punktów; odczyt nie liczy ich drugi raz.
      h.tabela(...wiersze, ...punkty.filter(p => los(2) && !p.invalidatedAtISO)
        .map(p => wiersz(p.ageYears * 12 + p.ageMonths, p.boneAge, { ghId: p.id, uid: p.measurementUid, height: p.height, weight: p.weight, dateISO: p.dateISO })));
      const zFormularza = h.kosc.study(), zKarty = h.win.VildaTempoWzrastania.badaniaZapisu(zapis);
      expect(wynik(zFormularza), JSON.stringify(zapis)).toEqual(wynik(zKarty));
      if (zFormularza.niepewne) niepewne += 1;
      if (zFormularza.konflikty.length) konflikty += 1;
    }
    expect(niepewne).toBeGreaterThan(30);
    expect(konflikty).toBeGreaterThan(30);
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
      expect(h.napis()).toBe('Ostatni znany wiek kostny: 9 lat, oznaczony przy wieku 10 lat 3 mies. (15 mies. temu). Wynik pozostaje dostępny dla obliczeń.');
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

  it('odtworzony zapis bez kontekstu: wartość bez daty przepisana do wierszy historii nie staje się datowanym badaniem', () => {
    const h = formularz(), wiersze = [wiersz(120, 8), wiersz(126, 12), wiersz(132, 12)];
    const zapis = { user: { age: 11, ageMonths: 6, height: 138, weight: 29.5 }, advanced: { boneAgeYears: 12, data: { measurements: wiersze } } };
    h.kosc.load(kopia(zapis), { restore: true });
    h.tabela(...wiersze);
    expect(h.kosc.effective()).toMatchObject({ years: 8, atAgeMonths: 120 });
    expect(h.kosc.study()).toMatchObject({ bezCzasu: 12, badanie: { lata: 8 } });
    expect(h.win.VildaTempoWzrastania.badaniaZapisu(zapis)).toMatchObject({ bezCzasu: 12, badanie: { lata: 8 } });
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

describe('znacznik wieku kostnego bieżącego pomiaru na siatce', () => {
  it('pole wizyty albo punkt leczenia GH tej wizyty; bez znacznika dla wartości bez daty i starszego badania', () => {
    const znacznik = h => { h.licz(); return h.kosc.chartBoneAgeMonths(h.win.advancedGrowthData, 138); };
    expect(znacznik(otwarty(kontekst(badanie(9, 138))))).toBe(108);
    expect(znacznik(otwarty(kontekst(), [], { punkty: [tejWizyty('g', 9.5)] }))).toBe(114);
    expect(znacznik(otwarty(kontekst(badanie(9, 138, 'legacy'))))).toBeNull();
    expect(znacznik(otwarty(kontekst(), [wiersz(130, 9)]))).toBeNull();
    const { kosc } = formularz();
    expect(kosc.chartBoneAgeMonths({ boneAgeContext: kontekst(badanie(9, 138, 'legacy')) }, 138)).toBeNull();
    expect(kosc.chartBoneAgeMonths({ boneAgeMonths: 108 }, 138)).toBeNull();
    expect(formularz({ free: true }).kosc.chartBoneAgeMonths({ boneAgeMonths: 108 }, 138)).toBe(108);
  });

  it('siatka na żywo dostaje kopię danych, a znacznik czyta z otwartego formularza', () => {
    const zrodlo = readFileSync(new URL('../../vilda_centile_live_render.js', import.meta.url), 'utf8');
    const h = otwarty(kontekst(), [wiersz(126, 8)], { punkty: [tejWizyty('g', 9.5)] });
    const boneAgeItems = new Function('w', 'finite', 'positive', 'mappedPoint', `return ${funkcjaZ(zrodlo, 'boneAgeItems')}`)(
      h.win, Number.isFinite, n => n > 0, (_wykres, x, y) => [x, y]);
    h.licz();
    const znaczniki = () => boneAgeItems(kopia(h.win.advancedGrowthData), { userAgeMonths: 138, userVal: 138 }, { ageMin: 0, ageMax: 216, minY: 0, maxY: 200 })
      .map(z => [z.bone, z.calendar]);
    expect(znaczniki()).toEqual([[[114, 138], [138, 138]], [[96, 131.5], [126, 131.5]]]);
    h.win.ghTherapyPoints = [];
    h.licz();
    expect(znaczniki()).toEqual([[[96, 131.5], [126, 131.5]]]);
  });
});
