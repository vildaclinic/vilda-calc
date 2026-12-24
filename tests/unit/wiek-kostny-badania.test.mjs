import {describe, expect, it} from 'vitest';
import {loadBrowserScript} from '../support/load-browser-script.mjs';

// P-WIEK-KOSTNY-ODCZYT: jedna reguła, które badanie wieku kostnego się liczy. Prawdziwy sejf (pary punkt–wiersz)
// i prawdziwy silnik tempa. Dane wyłącznie fikcyjne.
const win = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:{pro:() => true, free:() => false, pending:() => false}});
loadBrowserScript('vilda_tempo_wzrastania.js', win);
const {badaniaZapisu, badaniaKostne, ocen, zapamietajKopie, poprawionyPomiar, potwierdzBadanie, zachowajBezDaty, znacznikiBezDaty} = win.VildaTempoWzrastania;

const VID = '11111111-2222-4333-8444-555555555555', UID = 'm-visit-' + VID;
const ctx = (current, last = null) => ({version:1, current, last});
const DO_SPRAWDZENIA = {payload:{growthHistoryReviewRequired:true}};
const st = (years, atAgeMonths, source = 'measured') => ({years, atAgeMonths, dateISO:null, source});
const legacy = (years, atAgeMonths) => st(years, atAgeMonths, 'legacy');
const row = (ageMonths, ba, e = {}) => ({uid:'m-' + ageMonths, ageMonths, height:100 + ageMonths / 4, weight:26.5,
  ...(ba == null ? {} : {boneAgeYears:ba}), ...e});
const gh = (id, m, boneAge, e = {}) => ({id, type:'continue', ageYears:Math.floor(m / 12), ageMonths:m % 12,
  height:100 + m / 4, weight:26.5, boneAge, ...e});
const WIZYTY = {height:138, weight:29.5, measurementUid:UID};
// Wizyta: dziewczynka 11 lat 6 mies. (138 mies.), 138 cm, 29,5 kg, 17.06.2026.
const karta = ({rows = [], points = [], context = ctx(null), user = {}, skalar, payload = {}} = {}) => ({
  visit:{version:1, visitId:VID, patientId:null, clinicalDateISO:'2026-06-17', createdAtISO:'2026-06-17T08:00:00.000Z', origin:'explicit'},
  user:{sex:'F', age:11, ageMonths:6, height:138, weight:29.5, measuredAtISO:'2026-06-17', ...user},
  advanced:{...(context ? {boneAgeContext:context} : {}), ...(skalar == null ? {} : {boneAgeYears:skalar}), data:{measurements:rows}},
  ghTherapyPoints:points, ...payload,
});
const skrot = b => b && [b.lata, b.atAgeMonths, b.zrodlo];
const badanie = opis => skrot(badaniaZapisu(karta(opis)).badanie);
const norma = opis => badaniaZapisu(karta(opis)).norma;
// Tempo 4,5 cm/rok: norma „≥5 cm/rok” przy wieku kostnym poniżej 10 lat daje „do oceny”, norma ogólna „≥4” nie.
const wolne = opis => ocen(4.5, 138, 'F', {boneAge:norma(opis)}, true).slow;

describe('Najnowsze badanie o znanym czasie', () => {
  it.each([
    ['tylko punkt GH', {points:[gh('a', 130, 10)]}, [10, 130, 'gh']],
    ['punkt GH zapisany tekstem', {points:[gh('a', 130, '9,5')]}, [9.5, 130, 'gh']],
    ['tylko wiersz historii', {rows:[row(130, 10)]}, [10, 130, 'historia']],
    ['wiersz nowszy niż ostatni znany', {rows:[row(130, 9)], context:ctx(null, st(8.5, 120))}, [9, 130, 'historia']],
    ['ostatni znany nowszy niż wiersz', {rows:[row(120, 8.5)], context:ctx(null, st(9, 130))}, [9, 130, 'wczesniejsza-wizyta']],
    ['poprawiony wiersz zamiast kopii w kontekście', {rows:[row(126, 10.5)], context:ctx(null, st(9, 126))}, [10.5, 126, 'historia']],
    ['pole tej wizyty', {rows:[row(130, 9)], context:ctx(st(9.5, 138), st(9, 130))}, [9.5, 138, 'wizyta']],
    ['pole tej wizyty przed punktem GH', {points:[gh('n', 138, 9.5, WIZYTY)], context:ctx(st(11, 138))}, [11, 138, 'wizyta']],
    ['punkt GH tej wizyty', {rows:[row(130, 9)], points:[gh('n', 138, 9.5, WIZYTY)]}, [9.5, 138, 'gh']],
    ['dawny punkt GH równy pomiarowi wizyty', {points:[gh('o', 138, 9.5, {height:138, weight:29.5})]}, [9.5, 138, 'gh']],
    ['punkt GH tej wizyty po korekcie wzrostu', {points:[gh('n', 138, 9.5, WIZYTY)], user:{height:138.4}}, [9.5, 138, 'gh']],
    ['punkt GH tej wizyty z samym wiekiem kostnym', {points:[gh('n', 138, 9, {height:null, weight:null, measurementUid:UID})]}, [9, 138, 'gh']],
    ['wiersz bez wzrostu i masy', {rows:[row(120, 8.5), {uid:'m-130', ageMonths:130, boneAgeYears:9}]}, [9, 130, 'historia']],
    ['punkt GH bez wzrostu i masy', {rows:[row(120, 8.5)], points:[gh('a', 130, 9, {height:null, weight:null})]}, [9, 130, 'gh']],
    ['dwa punkty jednego wiersza z tą samą wartością', {rows:[row(130)], points:['a', 'b'].map(id => gh(id, 130, 9, {measurementUid:'m-130'}))}, [9, 130, 'historia']],
    ['dwa dni jednego miesiąca', {rows:[row(126, 9, {dateISO:'2025-06-05'}), row(126, 10, {uid:'m-x', height:131, dateISO:'2025-06-20'})]}, [10, 126, 'historia']],
  ])('%s', (_, opis, wynik) => expect(badanie(opis)).toEqual(wynik));

  it.each([
    ['wiersz z późniejszego miesiąca', {rows:[row(120, 8.5), row(144, 11)]}, [8.5, 120, 'historia']],
    ['wiersz z późniejszego dnia tego samego miesiąca', {rows:[row(130, 8.5), row(138, 11, {dateISO:'2026-06-20'})]}, [8.5, 130, 'historia']],
    ['późniejsze „ostatnie znane”', {rows:[row(130, 8.5)], context:ctx(null, st(11, 144))}, [8.5, 130, 'historia']],
    ['wartość spoza zakresu', {rows:[row(120, 8.5)], points:[gh('a', 130, 114)]}, [8.5, 120, 'historia']],
    ['unieważniony punkt GH', {rows:[row(120, 8.5)], points:[gh('a', 130, 9, {invalidatedAtISO:'2026-06-01'})]}, [8.5, 120, 'historia']],
    ['usunięty wiersz', {rows:[row(120, 8.5), row(130, 9, {deletedAtISO:'2026-06-01'})]}, [8.5, 120, 'historia']],
    ['wiersz innego pacjenta', {rows:[row(120, 8.5), row(130, 9, {patientId:'p-obcy'})], payload:{visit:{version:1, visitId:VID, patientId:'p-fikc'}}}, [8.5, 120, 'historia']],
  ])('pomija: %s', (_, opis, wynik) => expect(badanie(opis)).toEqual(wynik));

  it('kolejność wierszy i punktów nie ma znaczenia', () => {
    const rows = [row(120, 8.5), row(126), row(130, 9)], points = [gh('a', 126, 8.7), gh('b', 132, 9.2), gh('n', 138, 9.5, WIZYTY)];
    const wynik = badaniaZapisu(karta({rows, points}));
    expect(badaniaZapisu(karta({rows:[...rows].reverse(), points:[...points].reverse()}))).toEqual(wynik);
    expect([skrot(wynik.badanie), skrot(wynik.poprzednie)]).toEqual([[9.5, 138, 'gh'], [9.2, 132, 'gh']]);
  });

  it('nowsze badanie zmienia ocenę tempa, a badanie starsze niż 12 miesięcy nie wchodzi do normy', () => {
    expect(wolne({context:ctx(null, st(8.5, 120))})).toBe(false);
    expect(wolne({rows:[row(130, 9)], context:ctx(null, st(8.5, 120))})).toBe(true);
    expect([126, 125].map(m => wolne({rows:[row(m, 9)]}))).toEqual([true, false]);
    expect(norma({rows:[row(125, 9)]})).toEqual({baMonths:108, atAgeMonths:125});
  });
});

describe('Dwie różne wartości jednego pomiaru', () => {
  const konflikty = opis => badaniaZapisu(karta(opis)).konflikty.map(k => [k.gdzie, k.atAgeMonths, k.liczona, k.wPunktach]);
  it('wiersz historii i punkt GH: liczy się wiersz, różnica jest zgłoszona', () => {
    const opis = {rows:[row(126, 9)], points:[gh('a', 126, 9.5, {measurementUid:'m-126'})]};
    expect([badanie(opis), konflikty(opis)]).toEqual([[9, 126, 'historia'], [['historia', 126, 9, [9.5]]]]);
    expect(konflikty({...opis, points:[gh('a', 126, 9.5)]})).toEqual([['historia', 126, 9, [9.5]]]);
    expect(konflikty({...opis, points:[gh('a', 126, '9,0')]})).toEqual([]);
    expect(konflikty({...opis, points:[gh('a', 126, null)]})).toEqual([]);
  });
  it('pole wizyty i punkt GH tej wizyty: liczy się pole', () => {
    const opis = {points:[gh('n', 138, 9.5, WIZYTY)], context:ctx(st(11, 138))};
    expect([badanie(opis), konflikty(opis)]).toEqual([[11, 138, 'wizyta'], [['wizyta', 138, 11, [9.5]]]]);
  });
  it('najnowszy pomiar jest sporny: brak wartości, a nie starsze badanie', () => {
    const wiersz = {rows:[row(120, 8.5), row(130)], points:[9, 11].map((ba, i) => gh('p' + i, 130, ba, {measurementUid:'m-130'}))};
    const wizyta = {rows:[row(130, 8.5)], points:[9, 11].map((ba, i) => gh('p' + i, 138, ba, WIZYTY))};
    for (const opis of [wiersz, wizyta]) {
      expect(badaniaZapisu(karta(opis))).toMatchObject({badanie:null, norma:null, niepewne:true});
      expect(wolne(opis)).toBe(false);
      // Nie wraca też dawna wartość, ani przypisana do wcześniejszej wizyty, ani bez czasu.
      for (const m of [110, null]) expect(badaniaZapisu(karta({...opis, context:ctx(null, legacy(12, m))}))).toMatchObject({badanie:null, norma:null, doPrognozy:null});
    }
    expect(konflikty(wiersz)).toEqual([['historia', 130, null, [9, 11]]]);
    expect(konflikty(wizyta)).toEqual([['wizyta', 138, null, [9, 11]]]);
    expect(badanie({...wiersz, rows:[...wiersz.rows, row(134, 9.2)]})).toEqual([9.2, 134, 'historia']);
    expect(badanie({...wiersz, context:ctx(st(9.5, 138))})).toEqual([9.5, 138, 'wizyta']);
  });
  it('dwa pomiary jednego miesiąca bez dnia i z różnym wynikiem: brak wartości', () => {
    const drugi = ba => row(126, ba, {uid:'m-x', height:131});
    expect(badaniaZapisu(karta({rows:[row(126, 9), drugi(10)]}))).toMatchObject({badanie:null, niepewne:true, konflikty:[]});
    expect(badanie({rows:[row(126, 9), drugi(9)]})).toEqual([9, 126, 'historia']);
    expect(badanie({rows:[row(126, 9, {dateISO:'2025-06-05'}), drugi(10)]})).toBe(null);
  });
});

describe('Dawna wartość bez daty badania', () => {
  it.each([
    ['nowsza niż wiersz', {rows:[row(130, 10)], context:ctx(null, legacy(12, 133))}, [12, 133, 'wczesniejsza-wizyta'], true],
    ['starsza niż wiersz', {rows:[row(136, 10)], context:ctx(null, legacy(12, 133))}, [10, 136, 'historia']],
    ['ustępuje badaniu z tego samego miesiąca', {rows:[row(133, 10)], context:ctx(null, legacy(12, 133))}, [10, 133, 'historia']],
    ['zapisana przy tej wizycie, bez kontekstu', {rows:[row(130, 9)], context:null, skalar:12}, [12, 138, 'wizyta'], true],
    ['w polu tej wizyty', {rows:[row(130, 9)], context:ctx(legacy(12, 138))}, [12, 138, 'wizyta'], true],
  ])('której nie ma przy żadnym pomiarze, jest badaniem z wizyty, w której ją zapisano: %s', (_, opis, wynik, przyjete) => {
    const w = badaniaZapisu(karta(opis));
    expect([skrot(w.badanie), w.badanie.przyjete, w.norma.przyjete, w.bezCzasu]).toEqual([wynik, przyjete, przyjete, null]);
  });
  it('której nie da się przypisać, nie zasłania badania o znanym czasie i sama nie dostaje czasu', () => {
    const nieznana = ctx(null, legacy(12, null));
    expect(badanie({rows:[row(130, 10)], context:nieznana})).toEqual([10, 130, 'historia']);
    expect(badanie({rows:[row(96, 8)], context:nieznana})).toEqual([8, 96, 'historia']);
    for (const opis of [{context:nieznana}, ...[{context:null, skalar:12}, {context:ctx(legacy(12, 138))}, {context:ctx(null, legacy(12, 133))}].map(o => ({...o, ...DO_SPRAWDZENIA}))]) {
      expect(badaniaZapisu(karta(opis))).toMatchObject({badanie:null, bezCzasu:12, doPrognozy:null, norma:{baMonths:144, atAgeMonths:null}});
    }
    expect(wolne({context:ctx(null, legacy(9, null))})).toBe(false);
  });
  it('przepisana do kolejnych wierszy jest badaniem tylko przy pierwszym z nich', () => {
    const rows = [120, 126, 132].map(m => row(m, 9));
    for (const opis of [{rows, context:ctx(null, legacy(9, 132))}, {rows, context:null, skalar:9}]) {
      expect(badaniaZapisu(karta(opis))).toMatchObject({badanie:{lata:9, atAgeMonths:120, przyjete:true}, przepisane:[{uid:'m-126'}, {uid:'m-132'}],
        bezCzasu:null, doPrognozy:null, norma:{baMonths:108, atAgeMonths:120, przyjete:true}});
      expect(wolne(opis)).toBe(false);
    }
    expect(wolne({rows})).toBe(true);
    // Ciąg kończy się na pierwszej innej wartości, a wiersz po miesiącu dawnej wartości to osobne badanie.
    expect(badanie({rows:[row(114, 8), row(120, 9), row(126, 9)], context:ctx(null, legacy(9, 126))})).toEqual([9, 120, 'historia']);
    expect(badanie({rows:[row(120, 9), row(126, 9), row(134, 9)], context:ctx(null, legacy(9, 126))})).toEqual([9, 134, 'historia']);
  });
  it('kopia odczytana kiedyś z przepisanego wiersza nie wraca jako badanie', () => {
    // Taki kontekst zapisywała wersja bez tej reguły przy pierwszym zapisie starej karty.
    const zapisana = ctx(legacy(9, 138), st(9, 132, 'history'));
    for (const rows of [[row(120, 9), row(132, 9)], [row(120, 9)]]) {
      expect(badaniaZapisu(karta({rows, context:zapisana}))).toMatchObject({badanie:{lata:9, atAgeMonths:120, przyjete:true}, wizyta:null, doPrognozy:null});
      expect(wolne({rows, context:zapisana})).toBe(false);
    }
    expect(badaniaZapisu(karta({context:zapisana}))).toMatchObject({badanie:{lata:9, atAgeMonths:138, zrodlo:'wizyta', przyjete:true}, poprzednie:null});
    // Badanie wpisane przez lekarza w polu wcześniejszej wizyty zostaje badaniem, choć liczba jest ta sama.
    expect(badanie({rows:[row(126, 9), row(132, 9)], context:ctx(legacy(9, 138), st(9, 132))})).toEqual([9, 132, 'historia']);
  });
  it('kopia z historii nie zastępuje poprawionego albo usuniętego oryginału', () => {
    const context = ctx(null, st(9, 126, 'history'));
    expect(badanie({context, rows:[row(126, 9)]})).toEqual([9, 126, 'historia']);
    expect(badanie({context, rows:[row(126, 11)]})).toEqual([11, 126, 'historia']);
    expect(badanie({context, points:[gh('a', 118, 9)]})).toEqual([9, 118, 'gh']);
    expect(badanie({context, rows:[row(126)]})).toBe(null);
    // Dopóki historia czeka na sprawdzenie, jej wierszy nie czytamy i zostaje sam kontekst.
    const sprawdzana = {...karta({context, rows:[row(126, 9)]}), growthHistoryReviewRequired:true};
    expect(skrot(badaniaZapisu(sprawdzana).badanie)).toEqual([9, 126, 'wczesniejsza-wizyta']);
  });
  it('wskazuje wiersze, które nie wchodzą do przyrostu wieku kostnego', () => {
    const wynik = badaniaZapisu(karta({rows:[row(120, 8), row(126, 12), row(129, 12), row(132, 12)], context:ctx(st(12.5, 138), legacy(12, 132))}));
    expect([skrot(wynik.badanie), skrot(wynik.poprzednie), wynik.przepisane.map(r => r.ageMonths)]).toEqual([[12.5, 138, 'wizyta'], [12, 126, 'historia'], [129, 132]]);
  });
  it('przepisana do wiersza ustępuje wartości z jego punktu GH, a przy pierwszym pomiarze liczy się wiersz', () => {
    const points = [gh('a', 132, 9.5, {measurementUid:'m-132'})], context = ctx(null, legacy(12, 132));
    const kopia = badaniaZapisu(karta({rows:[row(120, 12), row(132, 12)], points, context})), pierwszy = badaniaZapisu(karta({rows:[row(120), row(132, 12)], points, context}));
    expect([skrot(kopia.badanie), skrot(pierwszy.badanie)]).toEqual([[9.5, 132, 'historia'], [12, 132, 'historia']]);
    expect(kopia.konflikty).toMatchObject([{gdzie:'historia', liczona:9.5, wiersz:12, wPunktach:[9.5]}]);
    expect(pierwszy.konflikty).toMatchObject([{gdzie:'historia', liczona:12, wiersz:12, wPunktach:[9.5]}]);
  });
  it('przepisana do punktu GH tej wizyty nie staje się badaniem tej wizyty', () => {
    const rows = [row(120, 12)], context = ctx(legacy(12, 138)), punkt = ba => [gh('n', 138, ba, WIZYTY)];
    expect(badaniaZapisu(karta({rows, points:punkt(12), context}))).toMatchObject({wizyta:null, badanie:{lata:12, atAgeMonths:120}});
    expect(badanie({rows, points:punkt(9.5), context})).toEqual([9.5, 138, 'gh']);
    // Nigdzie wcześniej: ta wizyta jest pierwszym pomiarem z tą liczbą.
    expect(badanie({points:punkt(12), context})).toEqual([12, 138, 'wizyta']);
  });
});

// Decyzja właściciela z 23.12.2026: „Przypisz do pierwszego”.
describe('Dawna wartość należy do pierwszego pomiaru z tą liczbą', () => {
  const D9 = ctx(null, legacy(9, 132)), dziewiec = (...miesiace) => miesiace.map(m => row(m, 9));
  const stan = (opis, oceniany) => { const w = badaniaZapisu(karta(opis), oceniany); return [skrot(w.badanie), w.przepisane.map(r => r.uid || 'gh-' + r.ghId), w.bezCzasu]; };

  it.each([
    ['przy 102, 120 i 132 mies.: z 102, za stare do prognozy i normy', {rows:dziewiec(102, 120, 132), context:D9}, [[9, 102, 'historia'], ['m-120', 'm-132'], null], false],
    ['to samo z liczbą w polu tej wizyty', {rows:dziewiec(102, 120, 132), context:ctx(legacy(9, 138))}, [[9, 102, 'historia'], ['m-120', 'm-132'], null], false],
    ['tylko przy 132 mies.: sprzed 6 miesięcy, wchodzi do prognozy i normy', {rows:[row(102), row(120), row(132, 9)], context:D9}, [[9, 132, 'historia'], [], null], true],
    ['przy żadnym pomiarze: z wizyty, w której ją zapisano', {rows:[row(102), row(120), row(132)], context:D9}, [[9, 132, 'wczesniejsza-wizyta'], [], null], true],
  ])('dziewczynka 11 l. 6 mies., dawne 9 lat %s', (_, opis, wynik, swieze) => {
    const w = badaniaZapisu(karta(opis));
    expect(stan(opis)).toEqual(wynik);
    expect(w.badanie.przyjete).toBe(true);
    expect(w.doPrognozy).toBe(swieze ? w.badanie : null);
    expect(w.norma).toEqual({baMonths:108, atAgeMonths:w.badanie.atAgeMonths, przyjete:true});
    expect(wolne(opis)).toBe(swieze);
  });
  it('przy żadnym pomiarze i z nieznanej wizyty: bez czasu, bez prognozy i normy', () => {
    const opis = {rows:[row(102), row(120), row(132)], context:ctx(null, legacy(9, null))};
    expect(stan(opis)).toEqual([null, [], 9]);
    expect(badaniaZapisu(karta(opis))).toMatchObject({doPrognozy:null, wizyta:null, norma:{atAgeMonths:null}});
    expect(wolne(opis)).toBe(false);
    // Wizyta nieznana, ale liczba stoi przy pomiarach: pierwszy z nich.
    expect(stan({...opis, rows:dziewiec(120, 132)})).toEqual([[9, 120, 'historia'], ['m-132'], null]);
  });

  it('9; 8,5; 9; 9 to dwa badania: pierwsze 9 i dawna wartość od drugiego 9', () => {
    const opis = {rows:[row(102, 9), row(114, 8.5), row(120, 9), row(132, 9)], context:D9};
    expect(stan(opis)).toEqual([[9, 120, 'historia'], ['m-132'], null]);
    expect([102, 114, 120, 132].map(m => stan(opis, {ageMonths:m})[0])).toEqual([[9, 102, 'historia'], [8.5, 114, 'historia'], [9, 120, 'historia'], [9, 120, 'historia']]);
    // Przyjęta jest tylko data dawnej wartości.
    expect([102, 132].map(m => badaniaZapisu(karta(opis), {ageMonths:m}).badanie.przyjete)).toEqual([undefined, true]);
  });

  it.each([
    ['bez dni: pierwsze razem', null, null, ['m-a', 'm-b'], ['m-132']],
    ['znany tylko jeden dzień: pierwsze razem', '2024-12-20', null, ['m-a', 'm-b'], ['m-132']],
    ['ze znanymi dniami: wcześniejszy dzień', '2024-12-20', '2024-12-05', ['m-b'], ['m-a', 'm-132']],
  ])('kilka pomiarów jednego miesiąca z tą liczbą, %s', (_, dzienA, dzienB, pierwsze, przepisane) => {
    const a = row(120, 9, {uid:'m-a', dateISO:dzienA}), b = row(120, 9, {uid:'m-b', height:130.6, dateISO:dzienB});
    for (const rows of [[a, b], [b, a]]) {
      const opis = {rows:[...rows, row(132, 9)], context:D9}, w = badaniaZapisu(karta(opis));
      expect([skrot(w.badanie), w.niepewne, w.przepisane.map(r => r.uid)]).toEqual([[9, 120, 'historia'], false, przepisane]);
      expect(w.kopie.filter(k => k.pierwsza).map(k => k.uid).sort()).toEqual(pierwsze);
      // Przy ocenie każdego z nich liczy się pomiar pierwszy, a nie kopia z późniejszego dnia.
      expect([a, b].map(r => pierwsze.includes(badaniaZapisu(karta(opis), r).badanie.uid))).toEqual([true, true]);
    }
  });

  it('wcześniejsze badanie z datą i tą samą liczbą jest źródłem: żaden pomiar z dawną wartością nie jest badaniem', () => {
    const opis = {rows:dziewiec(120, 132), points:[gh('n', 138, 9, WIZYTY)], context:ctx(legacy(9, 138), st(9, 114))};
    expect(stan(opis)).toEqual([[9, 114, 'wczesniejsza-wizyta'], ['m-120', 'm-132'], null]);
    expect(badaniaZapisu(karta(opis))).toMatchObject({wizyta:null, doPrognozy:null});
    expect(badaniaZapisu(karta(opis)).badanie.przyjete).toBeUndefined();
    for (const m of [120, 132, 144]) expect(stan(opis, {ageMonths:m})[0]).toEqual([9, 114, 'wczesniejsza-wizyta']);
    // Badanie późniejsze albo z inną liczbą źródłem nie jest.
    for (const inne of [st(9, 135), st(8, 114)]) expect(badaniaZapisu(karta({...opis, context:ctx(legacy(9, 138), inne)})).kopie.filter(k => k.pierwsza).map(k => k.uid)).toEqual(['m-120']);
  });

  it('historia do sprawdzenia: bez przypisania, a po decyzji lekarza czyta się jak zwykle', () => {
    const opis = {rows:dziewiec(120, 132), context:D9}, czeka = {...opis, ...DO_SPRAWDZENIA}, w = badaniaZapisu(karta(czeka));
    expect([stan(czeka), w.doPrognozy, w.kopie]).toEqual([[null, [], 9], null, null]);
    const context = zapamietajKopie(D9, w.kopie);
    expect(context.undated).toEqual([{years:9, atAgeMonths:132, named:[]}]);
    expect(stan({...opis, context})).toEqual([[9, 120, 'historia'], ['m-132'], null]);
  });

  it('punkt GH z inną wartością niż przepisana liczy się, a z tą samą jest kopią albo pierwszym pomiarem', () => {
    const rows = [row(120, 9), row(126, 9), row(132)], context = ctx(legacy(9, 138));
    const inna = {rows, context, points:[gh('a', 126, 9.5, {measurementUid:'m-126'}), gh('b', 129, 9)]};
    expect(stan(inna)).toEqual([[9.5, 126, 'historia'], ['gh-b'], null]);
    expect(badaniaZapisu(karta(inna))).toMatchObject({doPrognozy:{lata:9.5}, wpisyKopii:[{uid:'m-126'}, {ghId:'b'}], konflikty:[{liczona:9.5, wiersz:9}]});
    // Sam punkt GH, bez wiersza, też może być pierwszym pomiarem z tą liczbą.
    expect(stan({rows, context, points:[gh('c', 114, 9, {measurementUid:'m-gh'})]})).toEqual([[9, 114, 'gh'], ['m-120', 'm-126'], null]);
    // Punkt GH tej wizyty z inną wartością: liczy się on, a pole jest kopią.
    expect(stan({rows, context, points:[gh('n', 138, 9.7, WIZYTY)]})).toEqual([[9.7, 138, 'gh'], ['m-126'], null]);
  });

  it('ocena innego pomiaru daje to samo przypisanie', () => {
    const wiersze = {rows:[...dziewiec(120, 126, 132), row(144)], context:ctx(legacy(9, 138))};
    expect([120, 126, 132, 144].map(m => stan(wiersze, {ageMonths:m}))).toEqual([[], ['m-126'], ['m-126', 'm-132'], ['m-126', 'm-132']].map(k => [[9, 120, 'historia'], k, null]));
    // Pierwsza jest ta wizyta albo dawna wizyta bez wiersza: wcześniejszy pomiar jeszcze jej nie zna.
    for (const [context, wynik] of [[ctx(legacy(9, 138)), [9, 138, 'historia']], [D9, [9, 132, 'wczesniejsza-wizyta']]]) {
      const opis = {rows:[row(120), row(144)], context};
      expect([stan(opis, {ageMonths:120}), stan(opis, {ageMonths:144})]).toEqual([[null, [], null], [wynik, [], null]]);
      expect(badaniaZapisu(karta(opis), {ageMonths:144}).badanie.przyjete).toBe(true);
    }
  });

  describe('spis pomiarów (undated)', () => {
    const punkt = r => r && {years:r.boneAgeYears ?? null, uid:r.uid, atAgeMonths:r.ageMonths};
    // Poprawka wiersza przez lekarza, tak jak zapisują ją sejf i tabela: najpierw spis pomiarów z tą liczbą, potem zmiana (null: wiersz usunięty).
    // `badanie`: lekarz wpisał tę liczbę przy pomiarze albo nacisnął „To badanie jest z tego pomiaru”.
    const popraw = (opis, uid, zmiana, badanie = false) => {
      const przed = opis.rows.find(r => r.uid === uid), po = zmiana && {...przed, ...zmiana}, {kopie} = badaniaZapisu(karta(opis));
      const context = poprawionyPomiar(zapamietajKopie(opis.context, kopie), punkt(przed), punkt(po), kopie);
      return {...opis, rows:opis.rows.map(r => r === przed ? po : r).filter(Boolean), context:badanie ? potwierdzBadanie(context, punkt(po), kopie) : context};
    };
    const KARTA = {rows:[row(108), ...dziewiec(120, 126, 132)], context:D9}, PRZED = [[9, 120, 'historia'], ['m-126', 'm-132'], null];
    it('punkt wyjścia: pierwszy jest pomiar ze 120 mies.', () => expect(stan(KARTA)).toEqual(PRZED));

    it.each([
      ['skasowana liczba: bez czasu, a nie z następnego pomiaru', {boneAgeYears:null}, null, 9],
      ['usunięty wiersz: tak samo', null, null, 9],
      ['inna liczba: badaniem jest ona', {boneAgeYears:8.5}, [8.5, 120, 'historia'], 9],
      ['poprawiony wiek', {ageMonths:118}, [9, 118, 'historia'], null],
      ['poprawiony wiek, już nie najwcześniejszy', {ageMonths:134}, [9, 134, 'historia'], null],
    ])('zmiana pierwszego pomiaru nie robi badania z kopii: %s', (_, zmiana, wynik, bezCzasu) => {
      const po = popraw(KARTA, 'm-120', zmiana);
      expect(stan(po)).toEqual([wynik, ['m-126', 'm-132'], bezCzasu]);
      if (!wynik) expect(badaniaZapisu(karta(po))).toMatchObject({doPrognozy:null, norma:{atAgeMonths:null}});
      // Poprawka kopii po tej zmianie też jej nie zamienia w badanie.
      expect(stan(popraw(po, 'm-126', {ageMonths:127}))).toEqual([wynik, ['m-126', 'm-132'], bezCzasu]);
    });

    it('wskazany późniejszy pomiar jest nowszym badaniem, a po wycofaniu zostaje pierwszy', () => {
      const wskazany = popraw(KARTA, 'm-132', {}, true);
      expect([stan(wskazany), stan(wskazany, {ageMonths:130})]).toEqual([[[9, 132, 'historia'], ['m-126'], null], [[9, 120, 'historia'], ['m-126'], null]]);
      expect(badaniaZapisu(karta(wskazany)).badanie.przyjete).toBeUndefined();
      for (const zmiana of [{boneAgeYears:null}, null]) expect(stan(popraw(wskazany, 'm-132', zmiana))).toEqual([[9, 120, 'historia'], ['m-126'], null]);
      const inna = popraw(wskazany, 'm-132', {boneAgeYears:10});
      expect([stan(inna)[0], stan(inna, {ageMonths:130})[0]]).toEqual([[10, 132, 'historia'], [9, 120, 'historia']]);
    });

    it('liczba wpisana przy wcześniejszym pomiarze jest jej źródłem, a po skasowaniu badaniem jest znowu pierwszy', () => {
      const wskazany = popraw(KARTA, 'm-108', {boneAgeYears:9}, true);
      expect(stan(wskazany)).toEqual([[9, 108, 'historia'], ['m-120', 'm-126', 'm-132'], null]);
      for (const zmiana of [{boneAgeYears:null}, null]) expect(stan(popraw(wskazany, 'm-108', zmiana))).toEqual(PRZED);
    });
    it('liczba wpisana przy wcześniejszym pomiarze i zmieniona na inną: badaniem jest znowu pierwszy pomiar', () => {
      const wskazany = popraw(KARTA, 'm-108', {boneAgeYears:9}, true);
      expect(stan(popraw(wskazany, 'm-108', {boneAgeYears:8}))).toEqual(PRZED);
    });
    it('pomyłkowa zmiana 10 na 9 i powrót do 10 nie zabiera badania tej wizycie', () => {
      const opis = {rows:[row(132, 10)], context:ctx(legacy(9, 138))}, pomylka = popraw(opis, 'm-132', {boneAgeYears:9}, true);
      expect([opis, popraw(pomylka, 'm-132', {boneAgeYears:10})].map(o => stan(o)[0])).toEqual([[9, 138, 'wizyta'], [9, 138, 'wizyta']]);
    });

    it('spisy z dwóch urządzeń łączą się tak samo w każdej kolejności', () => {
      const uporzadkowane = context => znacznikiBezDaty(context).map(z => ({...z, ...Object.fromEntries(['copies', 'first', 'named'].map(n => [n, z[n].map(p => p.uid).sort()]))}));
      const razem = (a, b, rows, wynik, pierwszy) => {
        const suma = [zachowajBezDaty(a, b), zachowajBezDaty(b, a)];
        for (const context of suma) expect([stan({rows, context}), stan({rows, context}, {ageMonths:130})[0]]).toEqual([wynik, pierwszy]);
        expect(uporzadkowane(suma[0])).toEqual(uporzadkowane(suma[1]));
        return uporzadkowane(suma[0])[0];
      };
      // Jedno urządzenie wskazało pomiar ze 132 mies., drugie wpisało liczbę przy 108.
      const a = popraw(KARTA, 'm-132', {}, true), b = popraw(KARTA, 'm-108', {boneAgeYears:9}, true);
      expect(razem(a.context, b.context, b.rows, [[9, 132, 'historia'], ['m-120', 'm-126'], null], [9, 108, 'historia'])).toMatchObject({first:['m-120'], named:['m-108', 'm-132']});
      // Jedno urządzenie nie miało jeszcze wiersza ze 114 mies.: pierwszy jest najwcześniejszy z obu spisów.
      const rows = dziewiec(114, 120, 126, 132), spis = r => zapamietajKopie(D9, badaniaZapisu(karta({rows:r, context:D9})).kopie);
      expect(razem(spis(rows.slice(1)), spis(rows), rows, [[9, 114, 'historia'], ['m-120', 'm-126', 'm-132'], null], [9, 114, 'historia'])).toMatchObject({first:['m-114'], named:[]});
    });

    it('liczba skasowana przy wszystkich pomiarach nie wraca', () => {
      for (const kolejnosc of [['m-120', 'm-126', 'm-132'], ['m-132', 'm-126', 'm-120']]) {
        const po = kolejnosc.reduce((opis, uid) => popraw(opis, uid, {boneAgeYears:null}), KARTA);
        expect(po.context.last).toEqual(legacy(9, 132));
        for (const oceniany of [undefined, {ageMonths:132}, {ageMonths:144}]) {
          expect(badaniaZapisu(karta(po), oceniany)).toMatchObject({badanie:null, poprzednie:null, bezCzasu:null, norma:null, doPrognozy:null, przepisane:[]});
        }
      }
    });
  });
});

describe('Odczyt zapisanej karty', () => {
  it('ocena innego pomiaru niż wizyta bierze badania nie późniejsze niż ten pomiar', () => {
    const wsteczna = karta({user:{age:10, ageMonths:6, height:131.5, measuredAtISO:'2025-06-17'}, context:ctx(st(9, 126)),
      rows:[row(138, 11, {dateISO:'2026-06-17'})], points:[]});
    expect(skrot(badaniaZapisu(wsteczna).badanie)).toEqual([9, 126, 'wizyta']);
    expect(skrot(badaniaZapisu(wsteczna, {ageMonths:138, dateISO:'2026-06-17', uid:'m-138'}).badanie)).toEqual([11, 138, 'historia']);
    const bezWlasnego = {...wsteczna, advanced:{...wsteczna.advanced, data:{measurements:[row(138, null, {dateISO:'2026-06-17'})]}}};
    expect(badaniaZapisu(bezWlasnego, {ageMonths:138, dateISO:'2026-06-17'}).badanie).toMatchObject({lata:9, atAgeMonths:126});
    const zPunktu = karta({user:{age:10, ageMonths:6, height:131.5, measuredAtISO:'2025-06-17'},
      points:[gh('n', 126, 9.5, {height:131.5, measurementUid:UID})], rows:[row(138, null, {dateISO:'2026-06-17'})]});
    expect(badaniaZapisu(zPunktu, {ageMonths:138, dateISO:'2026-06-17'}).badanie).toMatchObject({lata:9.5, atAgeMonths:126});
  });
  it('historia do sprawdzenia: liczy się tylko zapisany kontekst', () => {
    const opis = {rows:[row(130, 9)], points:[gh('n', 138, 9.5, WIZYTY)], context:ctx(null, st(8.5, 120)), payload:{growthHistoryReviewRequired:true}};
    expect(badaniaZapisu(karta(opis))).toMatchObject({badanie:{lata:8.5, atAgeMonths:120}, wizyta:null, konflikty:[]});
  });
  it('ocena późniejszego pomiaru: sporny pomiar wizyty nie cofa się do starszego badania', () => {
    const wsteczna = (points, rows = [row(126, 9), row(138)]) => karta({user:{age:10, ageMonths:10, height:135, weight:27, measuredAtISO:'2025-10-17'},
      rows, points:points.map((ba, i) => gh('p' + i, 130, ba, {height:135, weight:27, measurementUid:UID}))});
    const oceniany = {ageMonths:138, dateISO:'2026-06-17'};
    expect(badaniaZapisu(wsteczna([9.5, 11]), oceniany)).toMatchObject({badanie:null, niepewne:true, norma:null});
    expect(badaniaZapisu(wsteczna([9.5, 9.5]), oceniany).badanie).toMatchObject({lata:9.5, atAgeMonths:130});
    expect(badaniaZapisu(wsteczna([9.5, 11], [row(134, 10), row(138)]), oceniany).badanie).toMatchObject({lata:10, atAgeMonths:134});
  });
  it('dwa punkty GH jednego pomiaru bez wiersza: liczą się oba, w każdej kolejności', () => {
    const para = lata => lata.map((ba, i) => gh('p' + i, 130, ba, {measurementUid:'m-gh'}));
    for (const lata of [[9, 11], [11, 9]]) {
      expect(badaniaZapisu(karta({points:para(lata), rows:[row(120, 8.5)]}))).toMatchObject({badanie:null, niepewne:true, norma:null,
        konflikty:[{gdzie:'historia', atAgeMonths:130, liczona:null}]});
    }
    for (const lata of [[null, 9], [9, null], [9, '9,0']]) {
      const wynik = badaniaZapisu(karta({points:para(lata)}));
      expect([skrot(wynik.badanie), wynik.konflikty]).toEqual([[9, 130, 'gh'], []]);
    }
  });
  it('punkt GH bez wzrostu i masy z identyfikatorem wiersza to ten sam pomiar', () => {
    const punkt = ba => [gh('a', 126, ba, {height:null, weight:null, measurementUid:'m-126'})];
    const wynik = badaniaZapisu(karta({rows:[row(126, 9)], points:punkt(11)}));
    expect([skrot(wynik.badanie), wynik.niepewne]).toEqual([[9, 126, 'historia'], false]);
    expect(wynik.konflikty).toMatchObject([{gdzie:'historia', liczona:9, wPunktach:[11]}]);
    expect(badanie({rows:[row(126)], points:punkt(11)})).toEqual([11, 126, 'historia']);
  });
  it('wiersz z identyfikatorem pomiaru wizyty daje wiek kostny tej wizyty, gdy pole jest puste', () => {
    const rows = [row(138, 9, {uid:UID, height:138, weight:29.5})];
    expect(badanie({rows})).toEqual([9, 138, 'historia']);
    expect(badanie({rows, context:ctx(st(9.5, 138))})).toEqual([9.5, 138, 'wizyta']);
    // Dawna wartość w polu i w tym wierszu: badanie tej wizyty, a gdy stoi też wcześniej, tylko kopia.
    expect(badanie({rows, context:ctx(legacy(9, 138))})).toEqual([9, 138, 'wizyta']);
    expect(badaniaZapisu(karta({rows:[row(120, 9), ...rows], context:ctx(legacy(9, 138))}))).toMatchObject({wizyta:null, badanie:{lata:9, atAgeMonths:120}});
  });
  it('pole wizyty i jej własny wiersz historii z inną wartością: liczy się pole, a różnica jest zgłoszona', () => {
    const wlasny = [row(130, 8.5), {...row(138, 9), uid:UID}], odczyt = badaniaZapisu(karta({rows:wlasny, context:ctx(st(11, 138))}));
    expect(skrot(odczyt.badanie)).toEqual([11, 138, 'wizyta']);
    expect(odczyt.konflikty).toMatchObject([{gdzie:'wizyta', liczona:11, wiersz:9, wPunktach:[], punkty:[]}]);
    expect(badaniaZapisu(karta({rows:wlasny, context:ctx(st(9, 138))})).konflikty).toEqual([]);
    // Ocena późniejszego pomiaru: wartość pola, a nie dwa sprzeczne badania jednego miesiąca.
    const pozniej = badaniaZapisu(karta({rows:[...wlasny, row(144)], context:ctx(st(11, 138))}), {ageMonths:144});
    expect([skrot(pozniej.badanie), pozniej.niepewne]).toEqual([[11, 138, 'historia'], false]);
  });

  it('wiersz tej wizyty z przepisaną dawną wartością jest na liście przepisanych', () => {
    const wlasny = {...row(138, 12), uid:UID};
    expect(badaniaZapisu(karta({rows:[row(120, 11), row(126, 12), wlasny], context:ctx(null, legacy(12, 138))})))
      .toMatchObject({wizyta:null, badanie:{lata:12, atAgeMonths:126}, przepisane:[wlasny]});
  });

  it('ciąg przepisanych wartości nie zależy od ocenianego pomiaru', () => {
    // 138 = 13 przerywa ciąg liczb 12, więc 126 = 12 jest badaniem także wtedy, gdy oceniamy pomiar z 126 miesiąca.
    const zapis = karta({rows:[row(126, 12), row(138, 13)], context:null, skalar:12, user:{age:12, ageMonths:6}});
    expect(badaniaZapisu(zapis).przepisane).toEqual([]);
    expect(skrot(badaniaZapisu(zapis, {ageMonths:126}).badanie)).toEqual([12, 126, 'historia']);
    const ciag = karta({rows:[row(126, 12), row(138, 12)], context:null, skalar:12, user:{age:12, ageMonths:6}});
    for (const [oceniany, przepisane] of [[126, []], [138, [{uid:'m-138'}]], [144, [{uid:'m-138'}]]]) {
      expect(badaniaZapisu(ciag, {ageMonths:oceniany})).toMatchObject({badanie:{lata:12, atAgeMonths:126, przyjete:true}, przepisane});
    }
  });

  it.each([
    ['nowe badanie w polu wizyty', {rows:[row(120, 8), row(126, 12), row(129, 12), row(132, 12)], context:ctx(st(10.5, 138), legacy(12, 138))}],
    ['punkt GH wizyty z inną wartością', {rows:[row(120, 8), row(126, 12), row(129, 12), row(132, 12)], points:[gh('n', 138, 10.5, WIZYTY)], context:ctx(legacy(12, 138))}],
    ['dawny punkt GH bez identyfikatora', {rows:[row(120, 8), row(126, 12), row(129, 12), row(132, 12)], points:[gh('n', 138, 10.5, {height:138, weight:29.5})],
      context:ctx(null, legacy(12, 138))}],
    ['zapis bez kontekstu', {rows:[row(120, 8), row(126, 12), row(129, 12), row(132, 12)], points:[gh('n', 138, 10.5, WIZYTY)], context:null, skalar:12}],
  ])('ocena wcześniejszego pomiaru nie robi badań z przepisanych wartości: %s', (_, opis) => {
    const zapis = karta(opis);
    expect(badaniaZapisu(zapis)).toMatchObject({badanie:{lata:10.5, atAgeMonths:138}, przepisane:[{uid:'m-129'}, {uid:'m-132'}]});
    for (const m of [126, 129, 132]) expect(skrot(badaniaZapisu(zapis, {ageMonths:m}).badanie)).toEqual([12, 126, 'historia']);
    expect(skrot(badaniaZapisu(zapis, {ageMonths:144}).badanie)).toEqual([10.5, 138, 'historia']);
  });

  it('ocena późniejszego pomiaru: pole wizyty liczy się raz, także z dawnym punktem GH o innej wartości', () => {
    const zapis = karta({rows:[row(144)], points:[gh('n', 138, 9.5, {height:138, weight:29.5})], context:ctx(st(11, 138))});
    expect(badaniaZapisu(zapis)).toMatchObject({badanie:{lata:11}, konflikty:[{gdzie:'wizyta', liczona:11, wPunktach:[9.5]}]});
    expect(badaniaZapisu(zapis, {ageMonths:144})).toMatchObject({niepewne:false, badanie:{lata:11, atAgeMonths:138}});
  });

  it('własny wiersz wizyty z innego miesiąca jest zwykłym pomiarem: przepisana wartość nie wraca, a badanie się liczy', () => {
    const wlasny = {...row(134, 9), uid:UID}, przepisany = karta({rows:[row(130, 9), wlasny, row(144)], context:ctx(null, legacy(9, 138))});
    for (const oceniany of [undefined, {ageMonths:144}]) {
      expect(badaniaZapisu(przepisany, oceniany)).toMatchObject({badanie:{lata:9, atAgeMonths:130, uid:'m-130'}, przepisane:[{uid:UID, ageMonths:134}]});
    }
    const zapis = karta({rows:[wlasny, row(144)]});
    expect(skrot(badaniaZapisu(zapis).badanie)).toEqual([9, 134, 'historia']);
    expect(skrot(badaniaZapisu(zapis, {ageMonths:144}).badanie)).toEqual([9, 134, 'historia']);
  });

  it('własny wiersz wizyty: ta sama liczba co dawna wartość z wcześniejszej wizyty jest osobnym badaniem', () => {
    const rows = [row(120, 9), {...row(138, 9), uid:UID}];
    expect(badanie({rows, context:ctx(null, legacy(9, 126))})).toEqual([9, 138, 'historia']);
    expect(badanie({rows, context:ctx(null, legacy(9, 138))})).toEqual([9, 120, 'historia']);
  });

  it('inny pomiar z miesiąca wizyty ma swoje badanie, a nie wartość z jej pola', () => {
    const inny = (dateISO, ba) => ({uid:'m-inny', ageMonths:138, height:136, weight:28, dateISO, boneAgeYears:ba});
    const ocena = (dateISO, ba) => skrot(badaniaZapisu(karta({rows:[inny(dateISO, ba)], context:ctx(st(11, 138))}), inny(dateISO, ba)).badanie);
    expect(ocena('2026-06-25', 9)).toEqual([9, 138, 'historia']);
    expect(ocena('2026-06-10', 9)).toEqual([9, 138, 'historia']);
    // Bez własnego badania: wcześniejszy dzień nie zna badania wizyty, a późniejszy je zna.
    expect(ocena('2026-06-10', null)).toBeNull();
    expect(ocena('2026-06-25', null)).toEqual([11, 138, 'historia']);
  });

  // W miesiącu 126 stoją 12 (m-a) i 9 (m-b). Źródło: badanie z tą samą liczbą, z datą z wcześniejszej wizyty.
  const BEZ_ZRODLA = ctx(null, legacy(9, 138)), ZE_ZRODLEM = ctx(legacy(9, 138), st(9, 114));
  it.each([
    ['ze znanymi dniami, 9 później', '2025-06-05', '2025-06-20', BEZ_ZRODLA, [9, 126, 'historia'], ['m-132']],
    ['ze znanymi dniami, 9 wcześniej', '2025-06-20', '2025-06-05', BEZ_ZRODLA, [9, 132, 'historia'], []],
    ['bez dni: nie wiadomo, które badanie jest późniejsze', null, null, BEZ_ZRODLA, null, ['m-132']],
    ['ze znanymi dniami i ze źródłem', '2025-06-05', '2025-06-20', ZE_ZRODLEM, [12, 126, 'historia'], ['m-b', 'm-132']],
    ['bez dni i ze źródłem', null, null, ZE_ZRODLEM, [12, 126, 'historia'], ['m-b', 'm-132']],
  ])('ciąg przepisanych wartości nie zależy od kolejności wierszy jednego miesiąca: %s', (_, dzienA, dzienB, context, wynik, przepisane) => {
    const a = {...row(126, 12), uid:'m-a', dateISO:dzienA}, b = {...row(126, 9), uid:'m-b', height:131.4, dateISO:dzienB};
    for (const rows of [[a, b], [b, a]]) {
      const odczyt = badaniaZapisu(karta({rows:[row(120, 9), ...rows, row(132, 9)], context}));
      expect([skrot(odczyt.badanie), odczyt.niepewne, odczyt.przepisane.map(r => r.uid)]).toEqual([wynik, !wynik, przepisane]);
    }
  });

  it('dwie różne wartości bez daty: każda ma własny ciąg', () => {
    const w = badaniaZapisu(karta({rows:[row(114, 9), row(120, 9), row(126, 12), row(132, 12)], context:ctx(legacy(12, 138), legacy(9, 120))}));
    expect([skrot(w.badanie), w.przepisane.map(r => r.ageMonths)]).toEqual([[12, 126, 'historia'], [120, 132]]);
    expect(w.kopie.filter(k => k.pierwsza).map(k => [k.lata, k.atAgeMonths])).toEqual([[9, 114], [12, 126]]);
  });
  it('dwie różne wartości bez daty z jednej wizyty: w jej polu stoi 12, a 9 tylko przy wcześniejszym pomiarze', () => {
    expect(badanie({rows:[row(126, 9), row(132, 12)], context:ctx(legacy(12, 138), legacy(9, 138))})).toEqual([12, 132, 'historia']);
  });

  it('wizyta bez wzrostu i masy: jej pole i jej własny wiersz to jeden pomiar', () => {
    const zapis = karta({rows:[{...row(138, 9), uid:UID}, row(144)], context:ctx(st(10, 138)), user:{height:null, weight:null}});
    expect(badaniaZapisu(zapis, {ageMonths:144})).toMatchObject({niepewne:false, badanie:{lata:10, atAgeMonths:138}});
  });

  it('losowe karty: jeden pierwszy pomiar, żadna kopia nie jest badaniem, a kolejność i spis niczego nie zmieniają', () => {
    let ziarno = 7;
    const los = n => { ziarno = (ziarno * 48271) % 2147483647; return Math.floor(ziarno / 2147483647 * n); }, wybor = lista => lista[los(lista.length)];
    const DNI = {120:['2024-12-05', '2024-12-20'], 126:['2025-06-05', '2025-06-20'], 132:['2025-12-05', '2025-12-20']};
    // Dwa pomiary jednego miesiąca z tą samą liczbą i bez dni dają to samo badanie, więc nie porównujemy, który z nich je podaje.
    const widok = w => ({badania:[w.badanie, w.poprzednie, w.wizyta, w.doPrognozy].map(b => b && [...skrot(b), b.przyjete]), norma:w.norma, bezCzasu:w.bezCzasu, niepewne:w.niepewne,
      przepisane:w.przepisane.map(r => r.uid || r.ghId).sort(), kopie:w.kopie && w.kopie.map(k => [k.lata, k.uid, k.atAgeMonths, !!k.pierwsza].join()).sort()});
    let przepisanych = 0, pierwszych = 0, razem = 0;
    for (let i = 0; i < 1500; i += 1) {
      const rows = [120, 126, 132].flatMap(m => [0, 1].filter(nr => (nr ? !los(4) : los(4))).map(nr => row(m, wybor([null, 8, 12, 12, 12]),
        {...(nr ? {uid:'m-' + m + 'b', height:100.8 + m / 4} : {}), ...(los(2) ? {dateISO:DNI[m][los(2)]} : {})})));
      const points = [126, 132, 138].filter(() => !los(3)).map(m => gh('g' + m, m, wybor([null, 9.5, 10.5, 12]), {
        ...(m === 138 ? {height:138, weight:29.5} : {}), ...(los(2) ? {measurementUid:m === 138 ? UID : 'm-' + m} : {})}));
      const context = wybor([ctx(null, legacy(12, 138)), ctx(legacy(12, 138)), ctx(st(10.5, 138), legacy(12, 138)), ctx(st(10.5, 138), legacy(12, 132)),
        ctx(null, legacy(12, 126)), ctx(null, legacy(12, null)), ctx(legacy(12, 138), st(12, 114))]);
      const zapis = karta({rows, points, context}), wynik = badaniaZapisu(zapis), {przepisane, kopie} = wynik, opis = JSON.stringify([rows, points, context]);
      const pierwsze = kopie.filter(k => k.pierwsza), poSpisie = karta({rows, points, context:zapamietajKopie(context, kopie)});
      expect(new Set(pierwsze.map(k => k.atAgeMonths)).size, opis).toBeLessThanOrEqual(1);
      expect(kopie.some(k => !k.pierwsza && k.atAgeMonths < pierwsze[0]?.atAgeMonths), opis).toBe(false);
      pierwszych += pierwsze.length > 0; razem += pierwsze.length > 1;
      expect(widok(badaniaZapisu(karta({rows:[...rows].reverse(), points:[...points].reverse(), context}))), opis).toEqual(widok(wynik));
      expect(widok(badaniaZapisu(poSpisie)), opis).toEqual(widok(wynik));
      for (const p of przepisane) {
        przepisanych += 1;
        const [badanie, poSpisieKopii] = [zapis, poSpisie].map(k => badaniaZapisu(k, p).badanie);
        expect(badanie && badanie.lata === 12 && (p.uid ? badanie.uid === p.uid : badanie.zrodlo === 'gh' && badanie.atAgeMonths === p.ageMonths), opis).toBeFalsy();
        expect(skrot(poSpisieKopii), opis).toEqual(skrot(badanie));
      }
    }
    expect([przepisanych > 500, pierwszych > 700, razem > 50]).toEqual([true, true, true]);
  });

  it('wskazuje sprzeczne punkty GH, które odebrały wynik, a nie te sprzed nowszego badania', () => {
    const dwa = (m, a, b) => [gh('a' + m, m, a, {measurementUid:'m-' + m}), gh('b' + m, m, b, {measurementUid:'m-' + m})];
    expect(badaniaZapisu(karta({rows:[row(130)], points:dwa(130, 9, 9.5)}))).toMatchObject({miesiacSporu:130, sporny:{gdzie:'historia', atAgeMonths:130, wPunktach:[9, 9.5]}});
    expect(badaniaZapisu(karta({points:[gh('n', 138, 9, WIZYTY), gh('m', 138, 9.5, WIZYTY)]})).sporny).toMatchObject({gdzie:'wizyta', wPunktach:[9, 9.5]});
    expect(badaniaZapisu(karta({rows:[row(120), row(130, 9)], points:dwa(120, 8, 8.5)}))).toMatchObject({niepewne:false, sporny:null, badanie:{lata:9}});
    const dwaPomiary = [row(130, 9), row(130, 10, {uid:'m-x', height:131})];
    expect(badaniaZapisu(karta({rows:[row(120), ...dwaPomiary], points:dwa(120, 8, 8.5)}))).toMatchObject({niepewne:true, sporny:null, miesiacSporu:130});
    // Wiersz z przepisaną liczbą 12 i dwa punkty z innymi wartościami: też niepewne, a nie starsze badanie.
    expect(badaniaZapisu(karta({rows:[row(120, 12), row(130, 12)], points:dwa(130, 9, 9.5), context:ctx(null, legacy(12, 138))})))
      .toMatchObject({niepewne:true, badanie:null, sporny:{atAgeMonths:130}});
  });

  it('jeden identyfikator w dwóch miesiącach nie łączy punktów GH', () => {
    const punkty = [gh('a', 134, null, {measurementUid:'m-ten-sam'}), gh('b', 126, 9.5, {measurementUid:'m-ten-sam'})];
    const pomiary = punkty.map(p => ({ghId:p.id, uid:p.measurementUid, ageMonths:p.ageYears * 12 + p.ageMonths, height:p.height, weight:p.weight, boneAgeYears:p.boneAge}));
    for (const lista of [pomiary, pomiary.slice().reverse()]) {
      expect(skrot(badaniaKostne({wizyta:{ageMonths:138}, pomiary:lista, punkty}).badanie)).toEqual([9.5, 126, 'gh']);
    }
  });

  it('unieważniony punkt w parze z wierszem nie daje ostrzeżenia', () => {
    const pomiar = row(126, 9), punkt = gh('a', 126, 9.5, {invalidatedAtISO:'2026-06-01'});
    expect(badaniaKostne({wizyta:{ageMonths:138}, pomiary:[pomiar], punkty:[punkt], pary:[{punkt, pomiar}]}).konflikty).toEqual([]);
  });
  it('nie zmienia zapisu i przyjmuje puste dane', () => {
    const opis = karta({rows:[row(132, 12), row(126), row(120, 12)], points:[gh('a', 126, 9)], context:ctx(null, legacy(12, 132))}), przed = JSON.stringify(opis);
    badaniaZapisu(opis);
    badaniaZapisu(opis, {ageMonths:132});
    expect(JSON.stringify(opis)).toBe(przed);
    for (const p of [null, {}, {user:{}, advanced:null}]) expect(badaniaZapisu(p)).toMatchObject({badanie:null, norma:null, niepewne:false, konflikty:[]});
    expect(badaniaKostne()).toMatchObject({badanie:null, wizyta:null, poprzednie:null, bezCzasu:null});
  });
});
