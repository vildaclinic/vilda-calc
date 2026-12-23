import {describe, expect, it} from 'vitest';
import {loadBrowserScript} from '../support/load-browser-script.mjs';

// P-WIEK-KOSTNY-ODCZYT: jedna reguła, które badanie wieku kostnego się liczy. Prawdziwy sejf (pary punkt–wiersz)
// i prawdziwy silnik tempa. Dane wyłącznie fikcyjne.
const win = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:{pro:() => true, free:() => false, pending:() => false}});
loadBrowserScript('vilda_tempo_wzrastania.js', win);
const {badaniaZapisu, badaniaKostne, ocen} = win.VildaTempoWzrastania;

const VID = '11111111-2222-4333-8444-555555555555', UID = 'm-visit-' + VID;
const ctx = (current, last = null) => ({version:1, current, last});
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
      expect(badaniaZapisu(karta({...opis, context:ctx(null, legacy(12, 110))})).norma).toBe(null);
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

describe('Dawna wartość bez czasu oznaczenia', () => {
  it('nie zasłania badania o znanym czasie i sama nie dostaje czasu', () => {
    expect(badanie({rows:[row(130, 10)], context:ctx(null, legacy(12, 133))})).toEqual([10, 130, 'historia']);
    expect(badanie({rows:[row(130, 9)], context:null, skalar:12})).toEqual([9, 130, 'historia']);
    expect(badanie({rows:[row(96, 8)], context:ctx(null, legacy(12, 133))})).toEqual([8, 96, 'historia']);
    for (const opis of [{context:null, skalar:12}, {context:ctx(legacy(12, 138))}, {context:ctx(null, legacy(12, 133))}]) {
      expect(badaniaZapisu(karta(opis))).toMatchObject({badanie:null, bezCzasu:12, norma:{baMonths:144, atAgeMonths:null}});
    }
  });
  it('przepisana do kolejnych wierszy nadal nie jest badaniem', () => {
    const rows = [120, 126, 132].map(m => row(m, 9));
    for (const opis of [{rows, context:ctx(null, legacy(9, 132))}, {rows, context:null, skalar:9}]) {
      expect(badaniaZapisu(karta(opis))).toMatchObject({badanie:null, bezCzasu:9, norma:{baMonths:108, atAgeMonths:null}});
      expect(wolne(opis)).toBe(false);
    }
    expect(wolne({rows})).toBe(true);
    // Ciąg kończy się na pierwszej innej wartości, a wiersz po miesiącu dawnej wartości to osobne badanie.
    expect(badanie({rows:[row(114, 8), row(120, 9), row(126, 9)], context:ctx(null, legacy(9, 126))})).toEqual([8, 114, 'historia']);
    expect(badanie({rows:[row(126, 9), row(134, 9)], context:ctx(null, legacy(9, 126))})).toEqual([9, 134, 'historia']);
  });
  it('kopia odczytana kiedyś z przepisanego wiersza nie wraca jako badanie', () => {
    // Taki kontekst zapisywała wersja bez tej reguły przy pierwszym zapisie starej karty.
    const zapisana = ctx(legacy(9, 138), st(9, 132, 'history'));
    for (const rows of [[row(126, 9), row(132, 9)], [row(126, 9)], []]) {
      expect(badaniaZapisu(karta({rows, context:zapisana}))).toMatchObject({badanie:null, bezCzasu:9, norma:{baMonths:108, atAgeMonths:null}});
      expect(wolne({rows, context:zapisana})).toBe(false);
    }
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
    const wynik = badaniaZapisu(karta({rows:[row(120, 8), row(126, 12), row(132, 12)], context:ctx(st(12.5, 138), legacy(12, 132))}));
    expect([skrot(wynik.badanie), skrot(wynik.poprzednie), wynik.przepisane.map(r => r.ageMonths)]).toEqual([[12.5, 138, 'wizyta'], [8, 120, 'historia'], [126, 132]]);
  });
  it('przepisana do wiersza ustępuje wartości z jego punktu GH', () => {
    const opis = {rows:[row(132, 12)], points:[gh('a', 132, 9.5, {measurementUid:'m-132'})], context:ctx(null, legacy(12, 132))};
    const wynik = badaniaZapisu(karta(opis));
    expect(skrot(wynik.badanie)).toEqual([9.5, 132, 'historia']);
    expect(wynik.konflikty).toMatchObject([{gdzie:'historia', liczona:9.5, wiersz:12, wPunktach:[9.5]}]);
  });
  it('przepisana do punktu GH tej wizyty nie staje się badaniem tej wizyty', () => {
    expect(badanie({points:[gh('n', 138, 12, WIZYTY)], context:ctx(legacy(12, 138))})).toBe(null);
    expect(badanie({points:[gh('n', 138, 9.5, WIZYTY)], context:ctx(legacy(12, 138))})).toEqual([9.5, 138, 'gh']);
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
    expect(badanie({rows, context:ctx(legacy(9, 138))})).toBe(null);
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

  it('wiersz tej wizyty z przepisaną wartością bez czasu jest na liście przepisanych', () => {
    const wlasny = {...row(138, 12), uid:UID};
    expect(badaniaZapisu(karta({rows:[row(126, 11), wlasny], context:ctx(null, legacy(12, 138))})))
      .toMatchObject({badanie:{lata:11, atAgeMonths:126}, przepisane:[wlasny]});
  });

  it('ciąg przepisanych wartości nie zależy od ocenianego pomiaru', () => {
    // 138 = 13 przerywa ciąg liczb 12, więc 126 = 12 jest badaniem także wtedy, gdy oceniamy pomiar z 126 miesiąca.
    const zapis = karta({rows:[row(126, 12), row(138, 13)], context:null, skalar:12, user:{age:12, ageMonths:6}});
    expect(badaniaZapisu(zapis).przepisane).toEqual([]);
    expect(skrot(badaniaZapisu(zapis, {ageMonths:126}).badanie)).toEqual([12, 126, 'historia']);
    const ciag = karta({rows:[row(126, 12), row(138, 12)], context:null, skalar:12, user:{age:12, ageMonths:6}});
    expect(badaniaZapisu(ciag, {ageMonths:126})).toMatchObject({badanie:null, przepisane:[{uid:'m-126'}]});
  });

  it.each([
    ['nowe badanie w polu wizyty', {rows:[row(120, 8), row(126, 12), row(132, 12)], context:ctx(st(10.5, 138), legacy(12, 138))}],
    ['punkt GH wizyty z inną wartością', {rows:[row(120, 8), row(126, 12), row(132, 12)], points:[gh('n', 138, 10.5, WIZYTY)], context:ctx(legacy(12, 138))}],
    ['dawny punkt GH bez identyfikatora', {rows:[row(120, 8), row(126, 12), row(132, 12)], points:[gh('n', 138, 10.5, {height:138, weight:29.5})],
      context:ctx(null, legacy(12, 138))}],
    ['zapis bez kontekstu', {rows:[row(120, 8), row(126, 12), row(132, 12)], points:[gh('n', 138, 10.5, WIZYTY)], context:null, skalar:12}],
  ])('ocena wcześniejszego pomiaru nie robi badań z przepisanych wartości: %s', (_, opis) => {
    const zapis = karta(opis);
    expect(badaniaZapisu(zapis)).toMatchObject({badanie:{lata:10.5, atAgeMonths:138}, przepisane:[{uid:'m-126'}, {uid:'m-132'}]});
    for (const m of [126, 132]) expect(skrot(badaniaZapisu(zapis, {ageMonths:m}).badanie)).toEqual([8, 120, 'historia']);
    expect(skrot(badaniaZapisu(zapis, {ageMonths:144}).badanie)).toEqual([10.5, 138, 'historia']);
  });

  it('ocena późniejszego pomiaru: pole wizyty liczy się raz, także z dawnym punktem GH o innej wartości', () => {
    const zapis = karta({rows:[row(144)], points:[gh('n', 138, 9.5, {height:138, weight:29.5})], context:ctx(st(11, 138))});
    expect(badaniaZapisu(zapis)).toMatchObject({badanie:{lata:11}, konflikty:[{gdzie:'wizyta', liczona:11, wPunktach:[9.5]}]});
    expect(badaniaZapisu(zapis, {ageMonths:144})).toMatchObject({niepewne:false, badanie:{lata:11, atAgeMonths:138}});
  });

  it('własny wiersz wizyty z innego miesiąca jest zwykłym pomiarem: przepisana wartość nie wraca, a badanie się liczy', () => {
    const wlasny = {...row(134, 9), uid:UID}, przepisany = karta({rows:[row(130), wlasny, row(144)], context:ctx(null, legacy(9, 138))});
    expect(badaniaZapisu(przepisany)).toMatchObject({badanie:null, przepisane:[{uid:UID, ageMonths:134}]});
    expect(badaniaZapisu(przepisany, {ageMonths:144})).toMatchObject({badanie:null, przepisane:[{uid:UID, ageMonths:134}]});
    const zapis = karta({rows:[wlasny, row(144)]});
    expect(skrot(badaniaZapisu(zapis).badanie)).toEqual([9, 134, 'historia']);
    expect(skrot(badaniaZapisu(zapis, {ageMonths:144}).badanie)).toEqual([9, 134, 'historia']);
  });

  it('własny wiersz wizyty: ta sama liczba co wartość bez czasu z wcześniejszej wizyty jest osobnym badaniem', () => {
    const wlasny = {...row(138, 9), uid:UID};
    expect(badanie({rows:[wlasny], context:ctx(null, legacy(9, 126))})).toEqual([9, 138, 'historia']);
    expect(badanie({rows:[wlasny], context:ctx(null, legacy(9, 138))})).toBeNull();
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

  it.each([
    ['ze znanymi dniami', '2025-06-05', '2025-06-20', [12, 126, 'historia']],
    ['bez dni', null, null, [12, 126, 'historia']],
  ])('ciąg przepisanych wartości nie zależy od kolejności wierszy jednego miesiąca: %s', (_, wczesniej, pozniej, wynik) => {
    const a = {...row(126, 12), uid:'m-a', dateISO:wczesniej}, b = {...row(126, 9), uid:'m-b', height:131.4, dateISO:pozniej};
    for (const rows of [[a, b], [b, a]]) {
      const zapis = karta({rows:[row(120, 9), ...rows], context:ctx(null, legacy(9, 138))});
      expect(badaniaZapisu(zapis)).toMatchObject({niepewne:false, przepisane:[{uid:'m-b'}]});
      expect(skrot(badaniaZapisu(zapis).badanie)).toEqual(wynik);
    }
  });

  it('dwie różne wartości bez czasu: każda ma własny ciąg', () => {
    expect(badanie({rows:[row(126, 9), row(132, 12)], context:ctx(legacy(12, 138), legacy(9, 138))})).toEqual([9, 126, 'historia']);
  });

  it('wizyta bez wzrostu i masy: jej pole i jej własny wiersz to jeden pomiar', () => {
    const zapis = karta({rows:[{...row(138, 9), uid:UID}, row(144)], context:ctx(st(10, 138)), user:{height:null, weight:null}});
    expect(badaniaZapisu(zapis, {ageMonths:144})).toMatchObject({niepewne:false, badanie:{lata:10, atAgeMonths:138}});
  });

  it('losowe karty: wartość przepisana nie jest badaniem przy żadnym ocenianym pomiarze', () => {
    let ziarno = 7;
    const los = n => { ziarno = (ziarno * 48271) % 2147483647; return Math.floor(ziarno / 2147483647 * n); }, wybor = lista => lista[los(lista.length)];
    let przepisanych = 0;
    for (let i = 0; i < 1500; i += 1) {
      const rows = [120, 126, 132].filter(() => los(4)).map(m => row(m, wybor([null, 8, 12, 12, 12])));
      const points = [126, 132, 138].filter(() => !los(3)).map(m => gh('g' + m, m, wybor([null, 9.5, 10.5, 12]), {
        ...(m === 138 ? {height:138, weight:29.5} : {}), ...(los(2) ? {measurementUid:m === 138 ? UID : 'm-' + m} : {})}));
      const context = wybor([ctx(null, legacy(12, 138)), ctx(legacy(12, 138)), ctx(st(10.5, 138), legacy(12, 138)), ctx(st(10.5, 138), legacy(12, 132))]);
      const zapis = karta({rows, points, context}), {przepisane} = badaniaZapisu(zapis);
      for (const p of przepisane) {
        przepisanych += 1;
        const {badanie} = badaniaZapisu(zapis, p);
        expect(badanie && badanie.atAgeMonths === p.ageMonths && badanie.lata === 12, JSON.stringify([p.ageMonths, rows, points, context])).toBeFalsy();
      }
    }
    expect(przepisanych).toBeGreaterThan(500);
  });

  it('wskazuje sprzeczne punkty GH, które odebrały wynik, a nie te sprzed nowszego badania', () => {
    const dwa = (m, a, b) => [gh('a' + m, m, a, {measurementUid:'m-' + m}), gh('b' + m, m, b, {measurementUid:'m-' + m})];
    expect(badaniaZapisu(karta({rows:[row(130)], points:dwa(130, 9, 9.5)}))).toMatchObject({miesiacSporu:130, sporny:{gdzie:'historia', atAgeMonths:130, wPunktach:[9, 9.5]}});
    expect(badaniaZapisu(karta({points:[gh('n', 138, 9, WIZYTY), gh('m', 138, 9.5, WIZYTY)]})).sporny).toMatchObject({gdzie:'wizyta', wPunktach:[9, 9.5]});
    expect(badaniaZapisu(karta({rows:[row(120), row(130, 9)], points:dwa(120, 8, 8.5)}))).toMatchObject({niepewne:false, sporny:null, badanie:{lata:9}});
    const dwaPomiary = [row(130, 9), row(130, 10, {uid:'m-x', height:131})];
    expect(badaniaZapisu(karta({rows:[row(120), ...dwaPomiary], points:dwa(120, 8, 8.5)}))).toMatchObject({niepewne:true, sporny:null, miesiacSporu:130});
    // Wiersz z przepisaną liczbą 12 i dwa punkty z innymi wartościami: też niepewne, a nie starsze badanie.
    expect(badaniaZapisu(karta({rows:[row(120, 8), row(130, 12)], points:dwa(130, 9, 9.5), context:ctx(null, legacy(12, 138))})))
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
    const opis = karta({rows:[row(132, 12), row(126)], points:[gh('a', 126, 9)], context:ctx(null, legacy(12, 132))}), przed = JSON.stringify(opis);
    badaniaZapisu(opis);
    expect(JSON.stringify(opis)).toBe(przed);
    for (const p of [null, {}, {user:{}, advanced:null}]) expect(badaniaZapisu(p)).toMatchObject({badanie:null, norma:null, niepewne:false, konflikty:[]});
    expect(badaniaKostne()).toMatchObject({badanie:null, wizyta:null, poprzednie:null, bezCzasu:null});
  });
});
