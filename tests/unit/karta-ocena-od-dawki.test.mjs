import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';

// P-OCENA-OD-DAWKI (Z32, przyjęte przez właściciela 2026-12-23): Karta i okno „+ Kontynuacja” liczą okno oceny wg ChPL od dawki
// podtrzymującej wpisanej w polu „Dawka”, a nie od założonego czasu zwiększania dawki. Stany i daty liczy obesity_response_criteria.js
// (tests/unit/otylosc-ocena-od-dawki.test.mjs); tu sprawdzamy, co widzi lekarz: tytuł, pigułkę, zdania, „Przegląd” i kafelki.
//
// Test woła PRAWDZIWE Kl_leczenie wycięte z vilda_auth_ui.js (jak karta-leczenie.test.mjs) z prawdziwym modułem cykli i kryteriów.
// „Dziś” jest argumentem, więc wynik nie zależy od dnia uruchomienia. Dane wyłącznie FIKCYJNE.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUTH = fs.readFileSync(path.join(korzen, 'vilda_auth_ui.js'), 'utf8');
function fragment(od, doTekstu) {
  const i = AUTH.indexOf(od);
  expect(i, `vilda_auth_ui.js: nie znaleziono ${od}`).toBeGreaterThan(-1);
  const j = AUTH.indexOf(doTekstu, i + od.length);
  expect(j, `vilda_auth_ui.js: nie znaleziono końca po ${od}`).toBeGreaterThan(i);
  return AUTH.slice(i, j);
}
const KOD = [
  fragment('function e(t,a,n){', 'function un('),
  fragment('function Tt(', 'function Pl('),
  fragment('function Pl(', '/* P-GH-DO-KARTY 5a (decyzja E5 9'),
  fragment('function bi(', 'function ro('),
].join('\n');

function srodowisko(nad = {}) {
  const doc = atrapaDokumentu(), proto = Object.getPrototypeOf(doc.createElement('div'));
  if (!Object.getOwnPropertyDescriptor(proto, 'firstElementChild')) Object.defineProperty(proto, 'firstElementChild', { get() { return this.children[0] || null; } });
  if (!Object.getOwnPropertyDescriptor(proto, 'childNodes')) Object.defineProperty(proto, 'childNodes', { get() { return this.children; } });
  doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
  doc.head = doc.documentElement;
  // Atrapa nie zna pustej wartości pól, a okno „+ Kontynuacja” ją czyta.
  const utworz = doc.createElement;
  doc.createElement = (tag) => { const n = utworz(tag); if (/^(input|textarea)$/i.test(tag)) n.value = ''; return n; };
  const w = { document: doc, ...nad };
  loadBrowserScript('vilda_cykle_leczenia.js', w); // + obesity_response_criteria.js (zależność)
  loadBrowserScript('vilda_ds_source.js', w); // populacja BMI-SDS z rekordu pacjenta Karty
  const bledy = [];
  const { Kl_leczenie, Ko_dawkaOd, Ob_okno } = new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn { Kl_leczenie, Ko_dawkaOd, Ob_okno };`)(
    w, () => null, (gdzie, blad) => bledy.push(`${gdzie}: ${blad && blad.message}`), () => {});
  return { w, doc, bledy, Kl_leczenie, Ko_dawkaOd, Ob_okno };
}
const WSPOLNE = srodowisko();
const tekst = (el) => (el ? el.textContent : null);

/** Karta z punktów cyklu na dzień `dzis`; opis pola oceny bez powtarzanego zdania o progu (ma własny test). */
function karta(punkty, dzis = '2026-10-12', S = WSPOLNE) {
  S.bledy.length = 0;
  const r = S.Kl_leczenie({ patientId: 'pacjent-fikcyjny', populacja: 'OGOLNA', rekord: { obesityTherapyPoints: punkty }, plec: 'F', zaawansowane: {}, siatka: null, notatki: [], user: {}, zakladka: '<span></span>', dzis });
  expect(S.bledy, 'Karta nie zgłasza błędów rysunku').toEqual([]);
  const kafel = (nazwa) => {
    const k = r.tresc.querySelectorAll('.vilda-gha-k').find((x) => x.textContent === nazwa);
    return k ? [tekst(k.parentNode.querySelector('.vilda-gha-v')), tekst(k.parentNode.querySelector('.vilda-gha-sub'))] : null;
  };
  const opis = tekst(r.tresc.querySelector('.vilda-oba-vd')) || '', prog = / Próg \([^)]+\): .*$/.exec(opis);
  return {
    r,
    tytul: tekst(r.tresc.querySelector('.vilda-oba-vt')),
    pigulka: tekst(r.paski.children[0].querySelector('.vilda-kl-pigulka')),
    opis: opis.replace(/ Próg \([^)]+\): .*?(?= ChPL nie zaleca|$)/, ''),
    prog: prog && prog[0].trim(),
    linia: (tekst(r.tresc.querySelector('.vilda-ko-werdykt')) || '').replace(/Szczegóły oceny$/, ''),
    dawka: tekst(r.tresc.querySelector('.vilda-ko-kafel')).replace(/^Aktualna dawka/, ''),
    wzrost: kafel('Wzrost do oceny'),
    calosc: r.tresc.textContent,
  };
}

const LEKI = { wegovy: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', saxenda: 'Saxenda (liraglutyd) – s.c. 1×/dobę', mysimba: 'Mysimba (naltrekson/bupropion) – p.o.', mounjaro: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.' };
let nr = 0;
/** Punkt cyklu; wiek liczony od 1.01.2026 (`lata`), a dla wpisu bez daty z `mies`. */
const punkt = (lek, lata) => (type, dateISO, dose, weight, nad = {}) => {
  const m = nad.mies ?? (dateISO ? (Number(dateISO.slice(0, 4)) - 2026) * 12 + Number(dateISO.slice(5, 7)) - 1 : 0);
  return { id: `f-${++nr}`, type, dateISO, ageYears: lata + Math.floor(m / 12), ageMonths: m % 12, weight, height: 'height' in nad ? nad.height : lata >= 18 ? 170 : 165, drug: LEKI[lek], substance: '', dose, comment: '' };
};
const W = punkt('wegovy', 14), D = punkt('saxenda', 14), S = punkt('saxenda', 40), M = punkt('mysimba', 40);

const NIZSZA_WEGOVY = 'Jeśli to maksymalna dawka tolerowana, ChPL każe przerwać leczenie i poddać je ocenie, gdy BMI nie spadło o co najmniej 5%.';
const NIZSZA_SAXENDA = 'Jeśli to maksymalna dawka tolerowana, ChPL każe przerwać leczenie i poddać je ocenie, gdy ani BMI, ani Z-score BMI nie spadły o co najmniej 4%.';
const ZLA_TOLERANCJA = 'ChPL: jeśli po zwiększeniu dawki lek jest źle tolerowany przez kolejne 2 tygodnie, należy rozważyć zakończenie leczenia.';
const PROG_SAX = 'Próg (Saxenda dorośli): redukcja początkowej masy ciała ≥5% po 12 tyg. stosowania dawki 3,0 mg/dobę — inaczej leczenie należy przerwać.';
// 2,4 mg od 22.06.2026, ostatni wpis z 20.07.2026: pełne 12 tyg. mija 14.09.2026.
const CZTERY_TYG = [W('start', '2026-01-05', '0,25 mg', 90), W('continue', '2026-05-11', '1,7 mg', 88), W('continue', '2026-06-22', '2,4 mg', 87.5), W('continue', '2026-07-20', '2,4 mg', 87.3)];
const SAX_START = S('start', '2026-01-05', '0,6 mg', 112);
// Poprawki po kontroli Z32 (2026-12-24, litery A–I jak w ustaleniach). Zmienione oczekiwania mają powód przy sobie.
const JAK_WPISAC = 'Wpisz samą dawkę z „mg”, bez dopisków; przerwę w leczeniu jako „0 mg”.';
const NIE_WIECEJ = 'ChPL nie zaleca u młodzieży dawek większych niż 2,4 mg na tydzień.';
// 2,4 mg od 27.04.2026: pełne 12 tyg. minęło 20.07.2026, dawkę zmniejszono 03.08.2026.
const PELNY = [CZTERY_TYG[0], W('continue', '2026-04-27', '2,4 mg', 88), W('continue', '2026-07-20', '2,4 mg', 87.3), W('continue', '2026-08-03', '1,7 mg', 87)];
const PELNY_ZDANIE = 'Pełne 12 tyg. dawki 2,4 mg minęło 20.07.2026. BMI −3,3% (wpis z 03.08.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie i poddać je ocenie.';
const SAX_PELNY = [SAX_START, S('continue', '2026-02-02', '3,0 mg', 111), S('continue', '2026-05-25', '2,4 mg', 109)];
const SAX_PELNY_ZDANIE = 'Pełne 12 tyg. dawki 3,0 mg minęło 27.04.2026. Masa ciała −2,7% (wpis z 25.05.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie.';
// Od trzeciej rundy poprawek (2026-12-24) „0 mg” po pełnych 12 tygodniach to w Karcie przerwa w leczeniu, a nie zmniejszenie dawki.
const PRZERWA = 'Leczenie przerwano po pełnych 12 tyg. — ocenia lekarz', PRZERWA_PIGULKA = '⚖️ przerwa — ocenia lekarz';
// P-OTYLOSC-PRZERWA: próg osiągnięty, a ostatnia dawka to „0 mg” (kierunek przyjęty przez właściciela 2026-12-24).
const PROG_PRZERWA = 'Próg osiągnięty, leczenie przerwane — ocenia lekarz';
const SAX_BEZ_ZMIAN = [SAX_START, S('continue', '2026-02-02', '3,0 mg', 111), S('continue', '2026-03-16', 'bez zmian', 110)];

describe('P-OCENA-OD-DAWKI: trwający cykl — wpisy → tytuł, pigułka i zdania', () => {
  it.each([
    // [przypadek, wpisy, dziś, tytuł, pigułka, opis bez progu]
    ['pełna dawka od 4 tyg.', CZTERY_TYG, '2026-07-21', 'Za wcześnie na ocenę — oceń od 14.09.2026', '⏳ oceń od 14.09.2026',
      'Dawka 2,4 mg we wpisach od 22.06.2026 (4 tyg.). Ocena po 12 tyg. tej dawki.'],
    ['pełna dawka od tej wizyty: bez „(0 tyg.)”', CZTERY_TYG.slice(0, 3), '2026-06-22', 'Za wcześnie na ocenę — oceń od 14.09.2026', '⏳ oceń od 14.09.2026',
      'Dawka 2,4 mg we wpisach od 22.06.2026. Ocena po 12 tyg. tej dawki.'],
    ['zmiana 2,4 mg na 7,2 mg nie zaczyna liczenia od nowa', [CZTERY_TYG[0], CZTERY_TYG[2], W('continue', '2026-08-03', '7,2 mg', 87)], '2026-08-04',
      'Za wcześnie na ocenę — oceń od 14.09.2026', '⏳ oceń od 14.09.2026', // F: 7,2 mg nie jest u młodzieży dawką podtrzymującą, a „tej dawki” przy dwóch dawkach było niejasne.
      `Dawka 2,4 mg, potem 7,2 mg, we wpisach od 22.06.2026 (6 tyg.). Ocena po 12 tyg. od tego wpisu. ${NIE_WIECEJ}`],
    ['nastolatek od początku na 7,2 mg', [CZTERY_TYG[0], W('continue', '2026-06-22', '7,2 mg', 87.5)], '2026-06-23',
      'Za wcześnie na ocenę — oceń od 14.09.2026', '⏳ oceń od 14.09.2026', `Dawka 7,2 mg we wpisach od 22.06.2026. Ocena po 12 tyg. tej dawki. ${NIE_WIECEJ}`],
    ['pełna dawka od Włączenia: nie wcześniej niż w 16. tyg.', [S('start', '2026-01-05', '3,0 mg', 112), S('continue', '2026-03-30', '3,0 mg', 110)], '2026-03-31',
      'Za wcześnie na ocenę — oceń od 27.04.2026', '⏳ oceń od 27.04.2026',
      'Dawka 3,0 mg we wpisach od 05.01.2026 (12 tyg.). Ocena nie wcześniej niż w 16. tydz. leczenia (4 tyg. zwiększania dawki wg ChPL + 12 tyg.).'],
    ['zwiększanie dawki w 3. tygodniu: bez zdania o złej tolerancji', [SAX_START, S('continue', '2026-01-26', '1,8 mg', 110)], '2026-01-27', 'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę',
      'Ostatnia dawka: 1,8 mg. Ocena po 12 tyg. stosowania dawki 3,0 mg.'],
    ['1,2 mg w 14. tygodniu', [SAX_START, S('continue', '2026-04-13', '1,2 mg', 110)], '2026-04-14', 'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę',
      `Ostatnia dawka: 1,2 mg. Ocena po 12 tyg. stosowania dawki 3,0 mg. ${ZLA_TOLERANCJA}`],
    ['dorosły w 20. tygodniu na 2,4 mg — nie „odstawić” (dotąd tak)', [SAX_START, S('continue', '2026-05-25', '2,4 mg / dobę', 108)], '2026-05-26', 'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę',
      `We wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg). Ocena po 12 tyg. stosowania dawki 3,0 mg. ${ZLA_TOLERANCJA}`],
    ['dorosły, dawka zmniejszona', [SAX_START, S('continue', '2026-02-02', '3,0 mg', 110), S('continue', '2026-04-06', '1,8 mg', 109), S('continue', '2026-05-25', '1,8 mg', 108)], '2026-05-26',
      'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę', `Dawkę 3,0 mg zmniejszono (ostatnia: 1,8 mg). 12 tyg. liczy się od powrotu do dawki 3,0 mg. ${ZLA_TOLERANCJA}`],
    ['puste dawki', [S('start', '2026-01-05', '', 112), S('continue', '2026-05-25', '', 108)], '2026-05-26', 'Za mało danych do oceny', '⏳ uzupełnij dawkę',
      'We wpisach nie ma dawki, więc nie wiadomo, od kiedy pacjent stosuje 3,0 mg. Uzupełnij dawkę we wpisach.'],
    ['dawka tylko przy Włączeniu', [SAX_START, S('continue', '2026-05-25', '', 108)], '2026-05-26', 'Za mało danych do oceny', '⏳ uzupełnij dawkę',
      'We wpisach po Włączeniu nie ma dawki, więc nie wiadomo, od kiedy pacjent stosuje 3,0 mg. Uzupełnij dawkę we wpisach.'],
    ['dawka tylko przy Włączeniu, 4. tydzień: zwiększanie dawki jeszcze trwa', [SAX_START, S('continue', '2026-02-02', '', 110)], '2026-02-03', 'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę',
      'Ostatnia dawka: 0,6 mg. Ocena po 12 tyg. stosowania dawki 3,0 mg.'],
    ['dawka nieczytelna', [SAX_START, S('continue', '2026-05-25', 'bez zmian', 108)], '2026-05-26', 'Za mało danych do oceny', '⏳ popraw dawkę',
      // C: bez liczby w przykładzie — czytała się jak podpowiedź dawki, której pacjent nie bierze.
      `Nie odczytano dawki „bez zmian” z wpisu 25.05.2026. ${JAK_WPISAC}`],
    // Nieczytelna dawka w środku pełnego okresu, po którym dawkę zmniejszono: „za wcześnie” mogłoby być nieprawdą.
    ['dorosły: „bez zmian” między 3,0 mg a zmniejszeniem dawki po 20 tyg.', [SAX_START, S('continue', '2026-02-02', '3,0 mg', 111), S('continue', '2026-03-16', 'bez zmian', 110), S('continue', '2026-06-22', '2,4 mg', 109), S('continue', '2026-07-20', '2,4 mg', 109)], '2026-07-21',
      'Za mało danych do oceny', '⏳ popraw dawkę', `Nie odczytano dawki „bez zmian” z wpisu 16.03.2026. ${JAK_WPISAC}`],
    ['dorosły: jak wyżej, już na wizycie, na której dawkę zmniejszono', [...SAX_BEZ_ZMIAN, S('continue', '2026-06-22', '2,4 mg', 109)], '2026-06-23',
      'Za mało danych do oceny', '⏳ popraw dawkę', `Nie odczytano dawki „bez zmian” z wpisu 16.03.2026. ${JAK_WPISAC}`],
    ['3,0 mg bez daty, potem zmniejszenie: z wieku 2–4 miesiące', [SAX_START, S('continue', '', '3,0 mg', 111, { mies: 3 }), S('continue', '2026-07-20', '2,4 mg', 109)], '2026-07-21',
      'Za mało danych do oceny', '⏳ uzupełnij datę', 'Wpis z dawką „3,0 mg” nie ma daty, więc nie wiadomo, od kiedy liczyć ocenę. Uzupełnij ją w monitorze DocPro.'],
    ['bez daty jest wpis, na którym dawkę zmniejszono', [SAX_START, S('continue', '2026-03-02', '3,0 mg', 111), S('continue', '', '2,4 mg', 109, { mies: 5 })], '2026-07-21',
      'Za mało danych do oceny', '⏳ uzupełnij datę', 'Ostatni wpis nie ma daty, więc nie wiadomo, od kiedy liczyć ocenę. Uzupełnij ją w monitorze DocPro.'],
    // „30 mg” to pomyłka w liczbie: rada „wpisz samą dawkę z mg” nic tu nie pomoże.
    ['dawka, której nie ma w ChPL', [SAX_START, S('continue', '2026-05-25', '30 mg', 108)], '2026-05-26', 'Za mało danych do oceny', '⏳ popraw dawkę',
      'Dawki „30 mg” z wpisu 25.05.2026 nie ma w ChPL. Sprawdź liczbę.'],
    ['jak wyżej, „24 mg / tydz.” u nastolatka i wpis bez daty', [CZTERY_TYG[0], W('continue', '', '24 mg / tydz.', 88, { mies: 6 })], '2026-07-21', 'Za mało danych do oceny', '⏳ popraw dawkę',
      'Dawki „24 mg / tydz.” z wpisu bez daty nie ma w ChPL. Sprawdź liczbę.'],
    ['nastolatek: to samo, 1,7 mg od 4 tyg.', [CZTERY_TYG[0], PELNY[1], W('continue', '2026-06-08', 'jw.', 88), W('continue', '2026-07-20', '1,7 mg', 87.3), W('continue', '2026-08-17', '1,7 mg', 87)], '2026-08-18',
      'Za mało danych do oceny', '⏳ popraw dawkę', `Nie odczytano dawki „jw.” z wpisu 08.06.2026. ${JAK_WPISAC}`],
    ['jak wyżej, od 1,7 mg minęło 12 tyg. bez wizyty: termin przed poprawianiem zapisu', [CZTERY_TYG[0], PELNY[1], W('continue', '2026-06-08', 'jw.', 88), W('continue', '2026-07-20', '1,7 mg', 87.3)], '2026-10-12',
      'Czas na ocenę wg ChPL — dodaj wpis z pomiarem', '⏳ oceń teraz', 'Dawka 1,7 mg we wpisach od 20.07.2026, ostatni wpis jest z 20.07.2026. Wpisz masę, wzrost i obecną dawkę.'],
    ['jak wyżej, wizyta po 12 tyg. na 1,7 mg: ocenia lekarz', [CZTERY_TYG[0], PELNY[1], W('continue', '2026-06-08', 'jw.', 88), W('continue', '2026-07-20', '1,7 mg', 87.3), W('continue', '2026-10-12', '1,7 mg', 87.3)], '2026-10-13',
      'Dawkę 2,4 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `Dawka 1,7 mg we wpisach od 20.07.2026 (12 tyg.), BMI −3,0%. ${NIZSZA_WEGOVY}`],
    ['nieczytelna dawka po pełnych 12 tyg.: wynik okresu zostaje', [SAX_START, S('continue', '2026-02-02', '3,0 mg', 111), S('continue', '2026-05-25', 'bez zmian', 109), S('continue', '2026-06-22', '2,4 mg', 109)], '2026-06-23',
      'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `${SAX_PELNY_ZDANIE} Ostatnia dawka: 2,4 mg.`],
    ['nieczytelna dawka, ale 12 tyg. nie minęło w żadnym odczycie', [SAX_START, S('continue', '2026-02-02', '3,0 mg', 111), S('continue', '2026-03-16', 'bez zmian', 110), S('continue', '2026-04-26', '2,4 mg', 109), S('continue', '2026-05-25', '2,4 mg', 109)], '2026-05-26',
      'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę', `Dawkę 3,0 mg zmniejszono (ostatnia: 2,4 mg). 12 tyg. liczy się od powrotu do dawki 3,0 mg. ${ZLA_TOLERANCJA}`],
    ['nastolatek od razu na 7,2 mg, potem 1,7 mg: tytuł z dawką z wpisów', [CZTERY_TYG[0], W('continue', '2026-04-27', '7,2 mg', 88), W('continue', '2026-07-20', '1,7 mg', 87.3), W('continue', '2026-08-17', '1,7 mg', 87)], '2026-08-18',
      'Dawkę 7,2 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', 'Pełne 12 tyg. dawki 7,2 mg minęło 20.07.2026. BMI −3,0% (wpis z 20.07.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie i poddać je ocenie. Ostatnia dawka: 1,7 mg.'],
    // Pełna dawka z dopiskiem: „We wpisach nie ma dawki 3,0 mg” i „Dawki 2,4 mg nie osiągnięto” byłoby nieprawdą.
    ['dorosły, 3,0 mg z dopiskiem przez 8 tyg., potem 2,4 mg', [SAX_START, S('continue', '2026-02-02', '3,0 mg, nudności', 111), S('continue', '2026-03-30', '2,4 mg', 110), S('continue', '2026-04-27', '2,4 mg', 109)], '2026-04-28',
      'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę', `Nie odczytano dawki „3,0 mg, nudności” z wpisu 02.02.2026. Ostatnia dawka: 2,4 mg. Ocena po 12 tyg. stosowania dawki 3,0 mg. ${ZLA_TOLERANCJA}`],
    ['nastolatek, 2,4 mg z dopiskiem, potem 12 tyg. na 1,7 mg', [CZTERY_TYG[0], W('continue', '2026-04-27', '2,4 mg (źle toleruje)', 88), W('continue', '2026-07-27', '1,7 mg', 87.3), W('continue', '2026-10-19', '1,7 mg', 87.3)], '2026-10-20',
      'Niższa dawka — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `Dawka 1,7 mg we wpisach od 27.07.2026 (12 tyg.), BMI −3,0%. ${NIZSZA_WEGOVY} Nie odczytano dawki „2,4 mg (źle toleruje)” z wpisu 27.04.2026.`],
    // Jeden zapis nie pozwala wykluczyć pełnych 12 tygodni: prośba o niego zamiast „za wcześnie”, także na następnych wizytach.
    ['nastolatek na 1,7 mg od 20 tyg., w środku „jw.”', [CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('continue', '2026-07-20', 'jw.', 87.5), W('continue', '2026-08-17', '1,7 mg', 87.3)], '2026-11-08',
      'Za mało danych do oceny', '⏳ popraw dawkę', 'Nie odczytano dawki „jw.” z wpisu 20.07.2026. Wpisz samą dawkę z „mg”, bez dopisków; przerwę w leczeniu jako „0 mg”.'],
    ['Włączenie bez daty, 12 tyg. pełnej dawki z datami, potem zmniejszenie', [S('start', '', '0,6 mg', 112, { mies: 0 }), S('continue', '2026-02-02', '3,0 mg', 111, { mies: 0 }), S('continue', '2026-04-28', '2,4 mg', 109, { mies: 3 }), S('continue', '2026-05-26', '2,4 mg', 109, { mies: 4 })], '2026-05-27',
      'Za mało danych do oceny', '⏳ uzupełnij datę', 'Włączenie nie ma daty, więc nie wiadomo, od kiedy liczyć ocenę. Uzupełnij ją w monitorze DocPro.'],
    ['wpis z dawką bez daty', [SAX_START, S('continue', '', '3,0 mg', 110, { mies: 2 }), S('continue', '2026-04-06', '3,0 mg', 108)], '2026-04-07', 'Za mało danych do oceny', '⏳ uzupełnij datę',
      'Wpis z dawką 3,0 mg nie ma daty, więc nie wiadomo, od kiedy liczyć ocenę. Uzupełnij ją w monitorze DocPro.'],
    ['Włączenie bez daty', [S('start', '', '0,6 mg', 112), S('continue', '2026-02-06', '3,0 mg', 110), S('continue', '2026-04-06', '3,0 mg', 108)], '2026-04-07', 'Za mało danych do oceny', '⏳ uzupełnij datę',
      'Włączenie nie ma daty, więc nie wiadomo, od kiedy liczyć ocenę. Uzupełnij ją w monitorze DocPro.'],
    ['daty nie po kolei, bo wpis z tego samego miesiąca nie ma daty', [SAX_START, S('continue', '', '1,2 mg', 111, { mies: 2 }), S('continue', '2026-03-20', '3,0 mg', 110), S('continue', '2026-03-06', '3,0 mg', 109)], '2026-03-21', 'Za mało danych do oceny', '⏳ sprawdź daty',
      'Daty wpisów nie są w kolejności, więc nie wiadomo, od kiedy liczyć ocenę. Sprawdź datę wpisu z 20.03.2026 w monitorze DocPro.'],
    ['samo Włączenie: bez pigułki, nie ma czego poprawiać', [CZTERY_TYG[0]], '2026-01-06', 'Za mało danych do oceny', null,
      'Po Włączeniu nie ma jeszcze wpisu kontrolnego. Ocena po 12 tyg. stosowania dawki 2,4 mg.'],
    ['nastolatek od 28 tyg. na 1,7 mg', [CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('continue', '2026-10-12', '1,7 mg', 87.3)], '2026-10-13',
      'Dawki 2,4 mg nie osiągnięto — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `Dawka 1,7 mg we wpisach od 30.03.2026 (28 tyg.), BMI −3,0%. ${NIZSZA_WEGOVY}`],
    ['nastolatek miał 2,4 mg, od 20 tyg. 1,7 mg: tytuł nie mówi „nie osiągnięto”', [CZTERY_TYG[0], W('continue', '2026-04-27', '2,4 mg', 88), W('continue', '2026-05-25', '1,7 mg', 88), W('continue', '2026-10-12', '1,7 mg', 87.3)],
      '2026-10-13', 'Dawkę 2,4 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `Dawka 1,7 mg we wpisach od 25.05.2026 (20 tyg.), BMI −3,0%. ${NIZSZA_WEGOVY}`],
    ['Saxenda 12–17 l. od 28 tyg. na 2,4 mg', [D('start', '2026-01-05', '0,6 mg', 90), D('continue', '2026-03-30', '2,4 mg', 88), D('continue', '2026-10-12', '2,4 mg', 87.3)], '2026-10-13',
      'Dawki 3,0 mg nie osiągnięto — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `Dawka 2,4 mg we wpisach od 30.03.2026 (28 tyg.), BMI −3,0%, zmiany bmiSDS nie policzono. ${NIZSZA_SAXENDA}`],
    // B: dawka wpisana dawno, a potem same puste pola — nie wiadomo, co pacjent bierze.
    ['nastolatek, 0,5 mg w 4. tyg., potem puste pola', [CZTERY_TYG[0], W('continue', '2026-02-02', '0,5 mg', 89), W('continue', '2026-08-03', '', 87.3)], '2026-08-04',
      'Za mało danych do oceny', '⏳ uzupełnij dawkę', 'Ostatnia dawka we wpisach: 0,5 mg z 02.02.2026. Uzupełnij dawkę w późniejszych wpisach.'],
    ['dorosły, 1,2 mg w 1. tyg., potem puste pole', [SAX_START, S('continue', '2026-01-12', '1,2 mg', 111), S('continue', '2026-05-25', '', 109)], '2026-05-26',
      'Za mało danych do oceny', '⏳ uzupełnij dawkę', 'Ostatnia dawka we wpisach: 1,2 mg z 12.01.2026. Uzupełnij dawkę w późniejszych wpisach.'],
    ['dorosły, puste pole 4 tyg. po ostatniej dawce: „ostatnia” z datą', [SAX_START, S('continue', '2026-04-27', '2,4 mg', 109), S('continue', '2026-05-25', '', 109)], '2026-05-26',
      'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę', `We wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg z 27.04.2026). Ocena po 12 tyg. stosowania dawki 3,0 mg. ${ZLA_TOLERANCJA}`],
    ['drugi wpis z tego samego dnia bez dawki: bez daty przy „ostatnia”', [SAX_START, S('continue', '2026-05-25', '2,4 mg', 109), S('continue', '2026-05-25', '', 109)], '2026-05-26',
      'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę', `We wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg). Ocena po 12 tyg. stosowania dawki 3,0 mg. ${ZLA_TOLERANCJA}`],
    // A: pełne 12 tygodni minęło, potem dawkę zmniejszono. Dotąd następny wpis zamieniał „odstawić” na „za wcześnie”.
    ['nastolatek, dzień po zmniejszeniu masa od rodzica bez dawki', [...PELNY, W('continue', '2026-08-04', '', 87.3, { height: null })], '2026-08-05',
      'Dawkę 2,4 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `${PELNY_ZDANIE} Ostatnia dawka: 1,7 mg z 03.08.2026.`],
    ['nastolatek, wpis ze zmianą dawki bez wzrostu: wynik z wcześniejszego wpisu', [...PELNY.slice(0, 3), W('continue', '2026-08-03', '1,7 mg', 87, { height: null }), W('continue', '2026-08-31', '1,7 mg', 87.3)], '2026-09-01',
      'Dawkę 2,4 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `${PELNY_ZDANIE.replace('−3,3% (wpis z 03.08.2026)', '−3,0% (wpis z 20.07.2026)')} Ostatnia dawka: 1,7 mg.`],
    ['nastolatek bez wzrostu po upływie 12 tygodni', [...PELNY.slice(0, 2), W('continue', '2026-08-03', '1,7 mg', 87, { height: null }), W('continue', '2026-08-31', '1,7 mg', 87.3)], '2026-09-01',
      'Dawkę 2,4 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
      'Pełne 12 tyg. dawki 2,4 mg minęło 20.07.2026, ale brak pomiaru wzrostu z tego czasu, więc wyniku nie da się policzyć. Ostatnia dawka: 1,7 mg.'],
    ['nastolatek, Włączenie bez wzrostu', [{ ...PELNY[0], height: null }, ...PELNY.slice(1), W('continue', '2026-08-31', '1,7 mg', 87.3)], '2026-09-01',
      'Dawkę 2,4 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
      'Pełne 12 tyg. dawki 2,4 mg minęło 20.07.2026; zmiany BMI nie da się policzyć, bo „Włączenie” nie ma wzrostu. Ostatnia dawka: 1,7 mg.'],
    ['dorosły na Saxendzie', [...SAX_PELNY, S('continue', '2026-06-22', '2,4 mg', 110)], '2026-06-23', 'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `${SAX_PELNY_ZDANIE} Ostatnia dawka: 2,4 mg.`],
    ['dorosły, Włączenie bez masy', [{ ...SAX_PELNY[0], weight: null }, ...SAX_PELNY.slice(1), S('continue', '2026-06-22', '2,4 mg', 110)], '2026-06-23', 'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
      'Pełne 12 tyg. dawki 3,0 mg minęło 27.04.2026; zmiany masy ciała nie da się policzyć, bo „Włączenie” nie ma masy. Ostatnia dawka: 2,4 mg.'],
    ['dorosły, po zmniejszeniu pół roku pustych pól: nie prosimy o dawkę', [...SAX_PELNY, S('continue', '2026-12-07', '', 110)], '2026-12-08', 'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
      `${SAX_PELNY_ZDANIE} Ostatnia dawka: 2,4 mg z 25.05.2026.`],
    ['dorosły, próg był wtedy osiągnięty: zdanie nie każe przerywać', [...SAX_PELNY.slice(0, 2), S('continue', '2026-05-25', '2,4 mg', 105), S('continue', '2026-06-22', '2,4 mg', 110)], '2026-06-23',
      'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', 'Pełne 12 tyg. dawki 3,0 mg minęło 27.04.2026. Masa ciała −6,3% (wpis z 25.05.2026), próg 5% osiągnięty. Ostatnia dawka: 2,4 mg.'],
    // Tytuł i pigułka: do trzeciej rundy „Dawkę 3,0 mg zmniejszono” i „niższa dawka”, a pacjent nie bierze leku wcale. Opis bez zmian.
    ['przerwa w leczeniu po pełnym okresie: „0 mg” (H: nie „0,0 mg”)', [...SAX_PELNY.slice(0, 2), S('continue', '2026-05-25', '0 mg', 109), S('continue', '2026-06-22', '0 mg', 110)], '2026-06-23',
      PRZERWA, PRZERWA_PIGULKA, `${SAX_PELNY_ZDANIE} Ostatnia dawka: 0 mg.`],
    ['najpierw zmniejszenie, potem przerwa', [...SAX_PELNY, S('continue', '2026-06-22', '0 mg', 110), S('continue', '2026-07-20', '', 110)], '2026-07-21',
      PRZERWA, PRZERWA_PIGULKA, `${SAX_PELNY_ZDANIE} Ostatnia dawka: 0 mg z 22.06.2026.`],
    ['po przerwie znów lek, ale mniej niż 3,0 mg: to już zmniejszona dawka', [...SAX_PELNY.slice(0, 2), S('continue', '2026-05-25', '0 mg', 109), S('continue', '2026-06-22', '0,6 mg', 110)], '2026-06-23',
      'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `${SAX_PELNY_ZDANIE} Ostatnia dawka: 0,6 mg.`],
    ['przerwa, wpisy bez dat', [S('start', '', '0,6 mg', 112, { mies: 0 }), S('continue', '', '3,0 mg', 111, { mies: 1 }), S('continue', '', '0 mg', 109, { mies: 7 }), S('continue', '', '0 mg', 110, { mies: 8 })], '2026-12-01',
      PRZERWA, PRZERWA_PIGULKA, 'Pełne 12 tyg. dawki 3,0 mg minęło przed przerwą w leczeniu. Masa ciała −2,7% (wpis bez daty), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie. Ostatnia dawka: 0 mg.'],
    ['przerwa przed upływem 12 tygodni', [SAX_START, S('continue', '2026-02-02', '3,0 mg', 110), S('continue', '2026-04-06', '0 mg', 109), S('continue', '2026-05-25', '0 mg', 108)], '2026-05-26',
      'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę', `Leczenie przerwano (ostatnia dawka: 0 mg). 12 tyg. liczy się od powrotu do dawki 3,0 mg. ${ZLA_TOLERANCJA}`],
    ['nastolatek: 14 tyg. na 1,7 mg po pełnym okresie, na tej wizycie przerwa', [...PELNY, W('continue', '2026-11-09', '0 mg', 87.3)], '2026-11-10',
      PRZERWA, PRZERWA_PIGULKA, `${PELNY_ZDANIE} Dawka 1,7 mg we wpisach od 03.08.2026 (14 tyg.), BMI −3,0%. ${NIZSZA_WEGOVY}`],
    // Pełne 12 tygodni minęło, choć dawkę zmniejszono przed terminem wg schematu ChPL (27.04.2026). Do trzeciej rundy „za wcześnie”.
    ['3,0 mg od Włączenia, zmniejszone w 13. tyg.', [S('start', '2026-01-05', '3,0 mg', 112), S('continue', '2026-04-06', '2,4 mg', 109), S('continue', '2026-05-11', '2,4 mg', 110)], '2026-05-12',
      'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
      `${SAX_PELNY_ZDANIE.replace('27.04.2026', '30.03.2026').replace('25.05.2026', '06.04.2026')} Ostatnia dawka: 2,4 mg.`],
    ['3,0 mg od Włączenia: termin wyznaczył schemat', [S('start', '2026-01-05', '3,0 mg', 112), S('continue', '2026-05-25', '2,4 mg', 109), S('continue', '2026-06-22', '2,4 mg', 110)], '2026-06-23',
      'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
      `${SAX_PELNY_ZDANIE.replace('Pełne 12 tyg. dawki 3,0 mg', '16 tyg. leczenia (4 tyg. zwiększania dawki wg ChPL + 12 tyg. dawki 3,0 mg)')} Ostatnia dawka: 2,4 mg.`],
    ['wpisy bez dat, pełne 12 tygodni wynika z wieku', [S('start', '', '0,6 mg', 112, { mies: 0 }), S('continue', '', '3,0 mg', 111, { mies: 1 }), S('continue', '', '2,4 mg', 109, { mies: 7 }), S('continue', '', '2,4 mg', 110, { mies: 8 })], '2026-12-01',
      'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
      'Pełne 12 tyg. dawki 3,0 mg minęło przed zmniejszeniem dawki. Masa ciała −2,7% (wpis bez daty), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie. Ostatnia dawka: 2,4 mg.'],
    ['nastolatek po zmianie 2,4 na 7,2 mg, potem 1,7 mg', [CZTERY_TYG[0], PELNY[1], W('continue', '2026-06-22', '7,2 mg', 87.5), PELNY[3], W('continue', '2026-08-31', '1,7 mg', 87.3)], '2026-09-01',
      'Dawkę 2,4 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', `${PELNY_ZDANIE.replace('dawki 2,4', 'dawki co najmniej 2,4')} Ostatnia dawka: 1,7 mg.`],
  ])('%s', (_nazwa, punkty, dzis, tytul, pigulka, opis) => {
    const k = karta(punkty, dzis);
    expect([k.tytul, k.pigulka, k.opis]).toEqual([tytul, pigulka, opis]);
    expect(k.linia.replace(/^\S+?(?=\p{Lu})/u, ''), '„Przegląd”: ten sam tytuł, potem początek opisu').toMatch(tytul);
    expect(opis.startsWith(k.linia.slice(k.linia.indexOf(tytul) + tytul.length))).toBe(true);
    expect(k.calosc).not.toMatch(/undefined|NaN|null|Infinity/);
  });

  it('próg podaje się tam, gdzie ocena dopiero będzie; przy prośbie o uzupełnienie — nie', () => {
    expect(karta([SAX_START, S('continue', '2026-04-13', '1,2 mg', 110)]).prog).toBe(PROG_SAX);
    expect(karta(CZTERY_TYG, '2026-07-21').prog).toMatch(/^Próg \(Wegovy 12–17 l\.\): redukcja BMI ≥5%/);
    // I: dotąd „ChPL dopuszcza też kryterium BMI z-score — bez progu bezwzględnego”, choć ChPL 4.1 podaje 4% także dla Z-score.
    expect(karta([D('start', '2026-01-05', '0,6 mg', 90), D('continue', '2026-04-13', '1,2 mg', 88)]).prog)
      .toBe('Próg (Saxenda 12–17 l.): redukcja BMI lub Z-score BMI o ≥4% po 12 tyg. dawki 3,0 mg/d (lub maks. tolerowanej) — inaczej odstawić i ponownie ocenić.');
    expect(karta([S('start', '2026-01-05', '', 112), S('continue', '2026-05-25', '', 108)]).prog).toBeNull();
  });

  it('A: 12 tygodni niższej dawki po pełnym okresie — oba okresy w „Analizie”, w „Przeglądzie” wynik pełnego', () => {
    const k = karta([...PELNY, W('continue', '2026-11-09', '1,7 mg', 86)]);
    expect([k.tytul, k.pigulka]).toEqual(['Dawkę 2,4 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz']);
    expect(k.opis).toBe(`${PELNY_ZDANIE} Dawka 1,7 mg we wpisach od 03.08.2026 (14 tyg.), BMI −4,4%. ${NIZSZA_WEGOVY}`);
    expect(k.linia).toBe(`⚖️${k.tytul}${PELNY_ZDANIE}`);
    // Próg osiągnięty teraz — „kontynuować” jak dotąd; powrót do pełnej dawki — 12 tygodni od nowa.
    expect(karta([...PELNY, W('continue', '2026-11-09', '1,7 mg', 85)]).tytul).toBe('Odpowiedź wystarczająca — kontynuować leczenie');
    expect(karta([...PELNY, W('continue', '2026-08-31', '2,4 mg', 87)], '2026-09-01').tytul).toBe('Za wcześnie na ocenę — oceń od 23.11.2026');
  });

  it('„Przegląd” pokazuje oba zdania, gdy samo pierwsze nie mówi, co dalej', () => {
    expect(karta([SAX_START, S('continue', '2026-04-13', '1,2 mg', 110)]).linia).toBe('⏳Za wcześnie na ocenęOstatnia dawka: 1,2 mg. Ocena po 12 tyg. stosowania dawki 3,0 mg.');
    expect(karta([SAX_START, S('continue', '2026-05-25', 'bez zmian', 108)]).linia).toBe(`⏳Za mało danych do ocenyNie odczytano dawki „bez zmian” z wpisu 25.05.2026. ${JAK_WPISAC}`);
    expect(karta([CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('continue', '2026-10-12', '1,7 mg', 87.3)]).linia)
      .toBe(`⚖️Dawki 2,4 mg nie osiągnięto — ocenia lekarzDawka 1,7 mg we wpisach od 30.03.2026 (28 tyg.), BMI −3,0%. ${NIZSZA_WEGOVY}`);
    expect(karta(CZTERY_TYG, '2026-07-21').linia, 'data jest już w tytule').toBe('⏳Za wcześnie na ocenę — oceń od 14.09.2026Dawka 2,4 mg we wpisach od 22.06.2026 (4 tyg.).');
  });
});

describe('P-OCENA-OD-DAWKI: termin oceny minął bez wpisu („dziś” podane w teście)', () => {
  const POTEM = 'Dawka 2,4 mg we wpisach od 22.06.2026, a 12 tyg. od tego wpisu minęło 14.09.2026. Ostatni wpis jest z 20.07.2026. Do oceny potrzebne są masa i wzrost.';
  it.each([
    ['dzień wcześniej', '2026-09-13', 'Za wcześnie na ocenę — oceń od 14.09.2026', '⏳ oceń od 14.09.2026', 'Dawka 2,4 mg we wpisach od 22.06.2026 (4 tyg.). Ocena po 12 tyg. tej dawki.'],
    ['w tym dniu', '2026-09-14', 'Czas na ocenę wg ChPL — dodaj wpis z pomiarem', '⏳ oceń teraz (od 14.09.2026)', POTEM],
    ['trzy miesiące później', '2026-12-23', 'Czas na ocenę wg ChPL — dodaj wpis z pomiarem', '⏳ oceń teraz (od 14.09.2026)', POTEM],
  ])('%s', (_nazwa, dzis, tytul, pigulka, opis) => {
    const k = karta(CZTERY_TYG, dzis);
    expect([k.tytul, k.pigulka, k.opis]).toEqual([tytul, pigulka, opis]);
  });

  // E: dziecko na niższej dawce. 1,7 mg od 25.05.2026: 84. dzień to 17.08.2026.
  it('dziecko na niższej dawce: od 84. dnia tej dawki prosi o wpis, dzień wcześniej jeszcze nie', () => {
    const niska = [CZTERY_TYG[0], W('continue', '2026-05-25', '1,7 mg', 88), W('continue', '2026-08-03', '1,7 mg', 87.5)];
    const przed = karta(niska, '2026-08-16'), po = karta(niska, '2026-08-17');
    expect([przed.tytul, przed.pigulka]).toEqual(['Za wcześnie na ocenę', '⏳ za wcześnie na ocenę']);
    const ZDANIE = 'Dawka 1,7 mg we wpisach od 25.05.2026, ostatni wpis jest z 03.08.2026. Wpisz masę, wzrost i obecną dawkę.';
    expect([po.tytul, po.pigulka, po.opis]).toEqual(['Czas na ocenę wg ChPL — dodaj wpis z pomiarem', '⏳ oceń teraz', ZDANIE]);
    expect(po.linia).toBe(`⏳Czas na ocenę wg ChPL — dodaj wpis z pomiarem${ZDANIE}`);
    expect(po.prog).toMatch(/^Próg \(Wegovy 12–17 l\.\): redukcja BMI ≥5% po 12 tyg\./);
    // Dorosły i zakończony cykl — bez prośby.
    expect(karta([SAX_START, S('continue', '2026-05-25', '1,8 mg', 110), S('continue', '2026-08-03', '1,8 mg', 109)], '2026-12-01').tytul).toBe('Za wcześnie na ocenę');
    expect(karta([...niska.slice(0, 2), W('end', '2026-08-03', '1,7 mg', 87.5)], '2026-12-01').tytul).toBe('Cykl zakończony — bez oceny wg ChPL');
  });

  it('bez podanego „dziś” liczy się bieżąca data (tak woła Karta)', () => {
    const daleko = CZTERY_TYG.map((p) => ({ ...p, dateISO: p.dateISO.replace('2026', '2096') }));
    expect(karta(daleko, undefined).tytul).toMatch(/^Za wcześnie na ocenę — oceń od \d\d\.09\.2096$/);
    const S2 = srodowisko();
    const r = S2.Kl_leczenie({ patientId: 'pacjent-fikcyjny', populacja: 'OGOLNA', rekord: { obesityTherapyPoints: CZTERY_TYG.map((p) => ({ ...p, dateISO: p.dateISO.replace('2026', '2016') })) }, plec: 'F', zaawansowane: {}, siatka: null, notatki: [], user: {}, zakladka: '<span></span>' });
    expect(tekst(r.tresc.querySelector('.vilda-oba-vt'))).toBe('Czas na ocenę wg ChPL — dodaj wpis z pomiarem');
  });

  it('termin ze schematu i dorosły: zdanie nazywa tygodnie leczenia i prosi tylko o masę', () => {
    expect(karta([S('start', '2026-01-05', '3,0 mg', 112), S('continue', '2026-03-30', '3,0 mg', 110)], '2026-05-01').opis)
      .toBe('Dawka 3,0 mg we wpisach od 05.01.2026, a 16 tyg. leczenia (4 tyg. zwiększania dawki wg ChPL + 12 tyg.) minęło 27.04.2026. Ostatni wpis jest z 30.03.2026. Do oceny potrzebna jest masa ciała.');
  });

  it('cykl zakończony nigdy nie prosi o ocenę teraz', () => {
    const k = karta([...CZTERY_TYG.slice(0, 3), W('end', '2026-07-20', '', 87.3)], '2026-12-23');
    expect([k.tytul, k.pigulka]).toEqual(['Cykl zakończony przed oknem oceny', null]);
  });
});

describe('P-OCENA-OD-DAWKI: ocena zapada', () => {
  it('12 pełnych tygodni dawki i próg nieosiągnięty — „odstawić”, z rzeczywistą liczbą tygodni na dawce', () => {
    const wizyta = (dateISO, dose = '2,4 mg') => karta([CZTERY_TYG[0], W('continue', '2026-04-27', '2,4 mg', 88), W('continue', dateISO, dose, 87.3)], dateISO);
    const k = wizyta('2026-08-10');
    expect([k.tytul, k.pigulka]).toEqual(['Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić', '✗ wg ChPL odstawić i ponownie ocenić']);
    expect(k.opis).toMatch(/^Osiągnięto −3,0% \(BMI\) po 15 tyg\. stosowania dawki podtrzymującej · próg ChPL: /);
    // Dawka zmniejszona dopiero na tej wizycie nie cofa oceny z 15 tygodni pełnej dawki.
    expect(wizyta('2026-08-10', '1,7 mg').tytul).toBe(k.tytul);
    expect(wizyta('2026-07-19').tytul, '83 dni').toBe('Za wcześnie na ocenę — oceń od 20.07.2026');
    expect(wizyta('2026-07-20').tytul, '84 dni').toBe(k.tytul);
  });

  it('F: nastolatek na 7,2 mg — wynik jak dotąd, liczba zamiast „dawki podtrzymującej” i zdanie z ChPL', () => {
    const wizyta = (d1, d2, masa = 87.3) => karta([CZTERY_TYG[0], W('continue', '2026-04-27', d1, 88), W('continue', '2026-08-10', d2, masa)]);
    for (const [d1, d2, tekstDawki] of [['2,4 mg', '7,2 mg', 'co najmniej 2,4 mg'], ['7,2 mg', '7,2 mg', '7,2 mg']]) {
      const k = wizyta(d1, d2);
      expect(k.tytul).toBe('Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić');
      expect(k.opis).toMatch(new RegExp(`^Osiągnięto −3,0% \\(BMI\\) po 15 tyg\\. stosowania dawki ${tekstDawki} · próg ChPL: .* ${NIE_WIECEJ}$`));
    }
    expect(wizyta('2,4 mg', '7,2 mg', 85).opis).toMatch(new RegExp(` ${NIE_WIECEJ}$`));
    // Ostatnia dawka nie jest większa niż 2,4 mg, cykl zakończony albo dorosły (ta sama Wegovy): bez tego zdania.
    for (const k of [wizyta('2,4 mg', '2,4 mg'), wizyta('7,2 mg', '1,7 mg'), karta([CZTERY_TYG[0], W('continue', '2026-04-27', '7,2 mg', 88), W('end', '2026-08-10', '7,2 mg', 87.3)])]) expect(k.opis).not.toContain('ChPL nie zaleca');
    const A = punkt('wegovy', 40);
    expect(karta([A('start', '2026-01-05', '2,4 mg', 112), A('continue', '2026-07-20', '7,2 mg', 110)]).opis).not.toContain('ChPL nie zaleca');
  });

  it('próg osiągnięty wcześniej — „kontynuować” jak dotąd, a zdanie liczy tygodnie leczenia', () => {
    const k = karta([SAX_START, S('continue', '2026-04-27', '2,4 mg', 105)], '2026-04-28');
    expect([k.tytul, k.pigulka]).toEqual(['Odpowiedź wystarczająca — kontynuować leczenie', '✓ kontynuować leczenie']);
    expect(k.opis).toMatch(/^Osiągnięto −6,3% \(masa ciała\) po 16 tyg\. leczenia · próg ChPL: /);
    const pelna = karta([SAX_START, S('continue', '2026-02-02', '3,0 mg', 109), S('continue', '2026-05-25', '3,0 mg', 105)], '2026-05-26');
    expect(pelna.opis).toMatch(/^Osiągnięto −6,3% \(masa ciała\) po 16 tyg\. stosowania dawki podtrzymującej · próg ChPL: /);
  });

  // Fikcyjny, liniowy Z-score: sama funkcja jest sprawdzana gdzie indziej, tu liczy się zdanie.
  it('Saxenda 6–17 l., BMI bez 4%, ale Z-score spada: zdanie z ChPL i decyzja lekarza', () => {
    const Z = srodowisko({ VildaBmi: { policz: ({ bmi, wiekMies }) => ({ sds: (bmi - 17 - 0.4 * (wiekMies / 12 - 6)) / 3 }) } });
    const k = karta([D('start', '2026-01-05', '0,6 mg', 90), D('continue', '2026-02-02', '3,0 mg', 89), D('continue', '2026-08-10', '3,0 mg', 88)], '2026-08-11', Z);
    expect(k.tytul).toBe('Próg BMI (%) nieosiągnięty, ale bmiSDS spada — ocena kliniczna (ChPL: „BMI lub BMI z-score”)');
    expect(k.opis).toContain('ChPL: BMI lub Z-score BMI o ≥ 4%. Procent Z-score jest mylący przy wartościach bliskich zera, więc aplikacja go nie rozstrzyga — decyzja lekarza.');
    expect(k.opis).toContain('po 27 tyg. stosowania dawki podtrzymującej');
    expect(k.opis).not.toContain('nie podaje bezwzględnego progu');
    // Ten sam pacjent na niższej dawce: obie zmiany w zdaniu, bez rozstrzygania.
    const niska = karta([D('start', '2026-01-05', '0,6 mg', 90), D('continue', '2026-02-02', '2,4 mg', 89), D('continue', '2026-08-10', '2,4 mg', 88)], '2026-08-11', Z);
    expect(niska.tytul).toBe('Dawki 3,0 mg nie osiągnięto — ocenia lekarz');
    expect(niska.opis).toMatch(/^Dawka 2,4 mg we wpisach od 02\.02\.2026 \(27 tyg\.\), BMI −2,2%, ΔbmiSDS −0,\d\d\. Jeśli to maksymalna/);
    // A: pełne 12 tygodni 3,0 mg i zmniejszenie dawki — aplikacja też nie rozstrzyga ramienia Z-score i nie każe przerywać.
    const zmniejszona = (masa) => karta([D('start', '2026-01-05', '0,6 mg', 90), D('continue', '2026-02-02', '3,0 mg', 89), D('continue', '2026-05-25', '2,4 mg', masa), D('continue', '2026-06-22', '2,4 mg', 88.5)], '2026-06-23', Z).opis;
    expect(zmniejszona(88)).toMatch(/^Pełne 12 tyg\. dawki 3,0 mg minęło 27\.04\.2026\. BMI −2,2%, ΔbmiSDS −0,\d\d \(wpis z 25\.05\.2026\), próg 4% BMI nieosiągnięty, ale bmiSDS spadł\. ChPL: BMI lub Z-score BMI o ≥ 4%\. Procent Z-score jest mylący przy wartościach bliskich zera, więc aplikacja go nie rozstrzyga — decyzja lekarza\. Ostatnia dawka: 2,4 mg\.$/);
    expect(zmniejszona(86)).toMatch(/ BMI −4,4% \(wpis z 25\.05\.2026\), próg 4% osiągnięty\. Ostatnia dawka: 2,4 mg\.$/);
    expect(zmniejszona(91)).toMatch(/ BMI \+1,1% \(wpis z 25\.05\.2026\), próg 4% nieosiągnięty — ChPL każe wtedy przerwać leczenie i poddać je ocenie\. Ostatnia dawka: 2,4 mg\.$/);
    // Dawkę zmniejszono po 18. urodzinach: Karta nie liczy już bmiSDS, a samo BMI nie rozstrzyga progu ChPL dla 12–17 lat.
    const D17 = punkt('saxenda', 17), po18 = karta([D17('start', '2026-01-05', '0,6 mg', 90, { mies: 8 }), D17('continue', '2026-02-02', '3,0 mg', 89, { mies: 8 }),
      D17('continue', '2026-05-20', '2,4 mg', 88, { mies: 12 }), D17('continue', '2026-06-22', '2,4 mg', 88, { mies: 13 })], '2026-06-23', Z);
    expect(po18.opis).toBe('Pełne 12 tyg. dawki 3,0 mg minęło 27.04.2026. BMI −2,2% (wpis z 20.05.2026), próg 4% BMI nieosiągnięty, a zmiany bmiSDS nie policzono. ' +
      'ChPL: BMI lub Z-score BMI o ≥ 4%. Procent Z-score jest mylący przy wartościach bliskich zera, więc aplikacja go nie rozstrzyga — decyzja lekarza. Ostatnia dawka: 2,4 mg.');
  });
});

// B (2026-12-24): Zakończenie z pustą dawką nie mówi, co pacjent wtedy brał. „(ostatnia: …)” dostaje więc datę, a niższa dawka
// dziecka, której nic później nie potwierdza, nie jest już opisywana jako „28 tyg.”.
// P-OTYLOSC-PRZERWA: „kontynuować leczenie” przy leku, którego pacjent nie bierze. Zmienia się tylko to, co Karta pisze; próg, okno
// i liczby są te same. Tabela PR-1–PR-23: docs/clinical/ALGORITHMS.md.
describe('P-OTYLOSC-PRZERWA: próg osiągnięty, a ostatnia dawka to „0 mg”', () => {
  const D8 = punkt('saxenda', 8), KONTYNUOWAC = 'Odpowiedź wystarczająca — kontynuować leczenie', KON_PIGULKA = '✓ kontynuować leczenie';
  const SAX = [S('start', '2026-01-05', '0,6 mg', 120), S('continue', '2026-02-02', '3,0 mg', 118)], CIAG = [...SAX, S('continue', '2026-04-27', '3,0 mg', 112.8)];
  const WEG = [W('start', '2026-01-05', '0,25 mg', 90), W('continue', '2026-04-27', '2,4 mg', 87)];
  const DZIECKO = (P, ile) => [P('start', '2026-01-05', '0,6 mg', ile), P('continue', '2026-02-02', '3,0 mg', ile * 0.98), P('continue', '2026-05-25', '0 mg', ile * 0.94), P('continue', '2026-06-22', '0 mg', ile * 0.94)];
  const MYS = (dawka) => [M('start', '2026-01-05', '1 tabl.', 110), M('continue', '2026-02-02', '4 tabl.', 108), M('continue', '2026-05-25', dawka, 103.4), M('continue', '2026-06-22', dawka, 103.4)];
  const od = (data) => ` Dawka 0 mg we wpisach od ${data}.`;
  const sax0 = (...wpisy) => [...CIAG, S('continue', '2026-06-22', '0 mg', 112.8), ...wpisy];

  it.each([
    // [przypadek, wpisy, tytuł, początek opisu, koniec opisu]
    ['PR-1 „0 mg” na samej wizycie oceny', [...SAX, S('continue', '2026-04-27', '0 mg', 112.8)], PROG_PRZERWA, 'Osiągnięto −6,0% (masa ciała) po 12 tyg. stosowania dawki podtrzymującej · ', od('27.04.2026')],
    ['PR-2 następna wizyta w przerwie', sax0(S('continue', '2026-07-20', '0 mg', 112.8)), PROG_PRZERWA, 'Osiągnięto −6,0% (masa ciała) po 28 tyg. od Włączenia · ', od('22.06.2026')],
    ['PR-3 puste pole nie kończy przerwy', sax0(S('continue', '2026-07-20', '', 112.8)), PROG_PRZERWA, 'Osiągnięto −6,0% (masa ciała) po 28 tyg. od Włączenia · ', od('22.06.2026')],
    ['PR-4 powrót do 3,0 mg', sax0(S('continue', '2026-07-20', '3,0 mg', 112.8)), KONTYNUOWAC, 'Osiągnięto −6,0% (masa ciała) po 28 tyg. leczenia · ', ''],
    ...[''].map((d) => [`PR-6 ostatnia dawka „${d}” to nie zero`, [...CIAG, S('continue', '2026-06-22', d, 112.8)], KONTYNUOWAC, 'Osiągnięto −6,0% (masa ciała) po 20 tyg. stosowania dawki podtrzymującej · ', '']),
    ...['0', '0,0 mg', '0 mg / dobę', 'odstawiono', 'Odstawiony.', '0 tabl.'].map((d) => [`PR-7 ostatnia dawka „${d}” to zero`, [...CIAG, S('continue', '2026-06-22', d, 112.8)], PROG_PRZERWA, 'Osiągnięto −6,0% (masa ciała) po 20 tyg. stosowania dawki podtrzymującej · ', od('22.06.2026')]),
    ['PR-9 nastolatek na Wegovy', [...WEG, W('continue', '2026-07-20', '0 mg', 84.6), W('continue', '2026-08-17', '0 mg', 84.6)], PROG_PRZERWA, 'Osiągnięto −6,0% (BMI) po 32 tyg. od Włączenia · ', od('20.07.2026')],
    ['PR-10 ocena z wpisu ze wzrostem, przerwa wpisana później', [...WEG, W('continue', '2026-07-20', '2,4 mg', 84.6), W('continue', '2026-08-17', '0 mg', 84.6, { height: null })], PROG_PRZERWA,
      'Osiągnięto −6,0% (BMI) po 12 tyg. stosowania dawki podtrzymującej · ', `${od('17.08.2026')} Ocena z wpisu 20.07.2026 — ostatniego ze wzrostem; nowsze wpisy nie mają wzrostu.`],
    ['PR-11 Saxenda, 14 lat', DZIECKO(D, 90), PROG_PRZERWA, 'Osiągnięto −6,0% (BMI) po 24 tyg. od Włączenia · ', od('25.05.2026')],
    ['PR-11 Saxenda, 8 lat', DZIECKO(D8, 60), PROG_PRZERWA, 'Osiągnięto −6,0% (BMI) po 24 tyg. od Włączenia · ', od('25.05.2026')],
    ['PR-12 Mysimba', MYS('0 mg'), PROG_PRZERWA, 'Osiągnięto −6,0% (masa ciała) po 24 tyg. · ', od('25.05.2026')],
    ...['0 tabl.', '0 tabl./dobę', 'odstawiono'].map((d) => [`PR-13 Mysimba, „${d}” jak „0 mg”`, MYS(d), PROG_PRZERWA, 'Osiągnięto −6,0% (masa ciała) po 24 tyg. · ', od('25.05.2026')]),
    ['PR-15 próg dopiero w przerwie: po pełnych 12 tygodniach było −4,0%', [...SAX, S('continue', '2026-04-27', '0 mg', 115.2), S('continue', '2026-06-22', '0 mg', 113.4)], PROG_PRZERWA, 'Osiągnięto −5,5% (masa ciała) po 24 tyg. od Włączenia · ', od('27.04.2026')],
    ['PR-16 dawki 3,0 mg nigdy nie było', [SAX[0], S('continue', '2026-02-02', '1,8 mg', 118), S('continue', '2026-04-27', '0 mg', 116.4), S('continue', '2026-06-22', '0 mg', 112.8)], PROG_PRZERWA, 'Osiągnięto −6,0% (masa ciała) po 24 tyg. od Włączenia · ', od('27.04.2026')],
    ['PR-17 „odstawiono” wpisane po „0 mg” — ta sama przerwa', sax0(S('continue', '2026-07-20', 'odstawiono', 112.8)), PROG_PRZERWA, 'Osiągnięto −6,0% (masa ciała) po 28 tyg. od Włączenia · ', od('22.06.2026')],
    ['wpisy bez dat', [S('start', '', '0,6 mg', 120, { mies: 0 }), S('continue', '', '3,0 mg', 118, { mies: 1 }), S('continue', '', '0 mg', 112.8, { mies: 7 }), S('continue', '', '0 mg', 112.8, { mies: 8 })], PROG_PRZERWA,
      'Osiągnięto −6,0% (masa ciała) po 35 tyg. od Włączenia (z delty wieku, dokładność ~mies.) · ', ' Ostatnia dawka: 0 mg.'],
    ['jednego dnia „0 mg”, potem 3,0 mg: liczy się ostatnia', sax0(S('continue', '2026-06-22', '3,0 mg', 112.8)), KONTYNUOWAC, 'Osiągnięto −6,0% (masa ciała) po 20 tyg. stosowania dawki podtrzymującej · ', ''],
    ['„0 mg” tylko przy Włączeniu', [M('start', '2026-01-05', '0 mg', 110), M('continue', '2026-05-25', '', 103.4)], KONTYNUOWAC, 'Osiągnięto −6,0% (masa ciała) po 20 tyg. · ', ''],
  ])('%s', (_nazwa, wpisy, tytul, poczatek, koniec) => {
    const k = karta(wpisy, wpisy[wpisy.length - 1].dateISO || '2026-10-12'), przerwa = tytul === PROG_PRZERWA;
    expect([k.tytul, k.pigulka]).toEqual([tytul, przerwa ? PRZERWA_PIGULKA : KON_PIGULKA]);
    expect(k.opis.startsWith(`${poczatek}próg ChPL: `), k.opis).toBe(true);
    if (przerwa) expect(k.opis.endsWith(`.${koniec}`), k.opis).toBe(true);
    else expect(k.opis).not.toMatch(/0 mg we wpisach|Ostatnia dawka/);
    // „Przegląd”: ten sam tytuł i pierwsze zdanie; datę przerwy pokazuje obok kafelek „Aktualna dawka”.
    expect(k.linia.startsWith(`${przerwa ? '⚖️' : '✓'}${tytul}${poczatek}próg ChPL: `), k.linia).toBe(true);
    if (przerwa) expect(k.calosc).not.toMatch(/kontynuować leczenie|Odpowiedź wystarczająca/);
    expect(k.r.tresc.querySelector('.vilda-oba-verdict').className).toBe(`vilda-oba-verdict ${przerwa ? 'wait' : 'good'}`);
  });

  // Kafelek „Aktualna dawka” pokazuje wtedy „—”, więc bez tego zdania „Przegląd” nie mówiłby, skąd wiadomo o przerwie.
  it('PR-3: puste pole po „0 mg” — zdanie o „0 mg” jest też w „Przeglądzie”', () => {
    const pusta = karta(sax0(S('continue', '2026-07-20', '', 112.8)), '2026-07-20'), zero = karta(sax0(S('continue', '2026-07-20', '0 mg', 112.8)), '2026-07-20');
    expect([pusta.dawka, pusta.linia]).toEqual(['—', `⚖️${PROG_PRZERWA}${pusta.opis}`]);
    expect(pusta.linia).toMatch(/ — inaczej leczenie należy przerwać\. Dawka 0 mg we wpisach od 22\.06\.2026\.$/);
    expect(zero.dawka).toBe('0 mg1×/dobę · od 22.06.2026');
    expect(zero.linia).toMatch(/ — inaczej leczenie należy przerwać\.$/);
  });

  it('PR-19: kafelek „Aktualna dawka” podaje ten sam początek przerwy co zdanie oceny, także przy leku bez okna od dawki', () => {
    // Mysimba: puste pole i „0” w środku przerwy nie zaczynają jej od nowa (dotąd w kafelku „od 17.08.2026”).
    const przerwa = (P, dawka) => [P('start', '2026-01-05', dawka, 110), P('continue', '2026-02-02', dawka, 108), P('continue', '2026-05-25', '0 mg', 103.4), P('continue', '2026-06-22', '0', 103.4),
      P('continue', '2026-07-20', '', 103.4), P('continue', '2026-08-17', '0 mg', 103.4)];
    const mysimba = karta(przerwa(M, '4 tabl.'), '2026-08-17');
    expect(mysimba.opis.endsWith(od('25.05.2026')), mysimba.opis).toBe(true);
    expect(mysimba.dawka).toBe('0 mgod 25.05.2026');
    expect(karta(przerwa(punkt('mounjaro', 40), '5 mg'), '2026-08-17').dawka).toBe('0 mg1×/tydz. · od 25.05.2026');
    // Inna dawka przerywa ciąg jak dotąd, a ostatni wpis z pustym polem to dalej „—”.
    expect(karta([...przerwa(M, '4 tabl.'), M('continue', '2026-09-14', '4 tabl.', 103.4)], '2026-09-14').dawka).toBe('4 tabl.od 14.09.2026');
    expect(karta(przerwa(M, '4 tabl.').slice(0, 5), '2026-07-20').dawka).toBe('—');
  });

  // Kontrola 2026-12-28: na ostatniej wizycie najpierw dawka, potem „0 mg” (poprawka). Dotąd zdanie podawało dzień poprawki.
  it('PR-23: dawka poprawiona tego samego dnia na „0 mg” nie zaczyna przerwy od nowa — zdanie i kafelek podają tę samą datę', () => {
    const cykl = (P, d1, d2, ostatnie, kg = 112) => [P('start', '2026-01-05', d1, 120), P('continue', '2026-02-02', d2, 118), P('continue', '2026-06-22', '0 mg', kg), ...ostatnie.map(([data, d]) => P('continue', data, d, kg))];
    for (const [P, d1, d2, czestosc] of [[S, '0,6 mg', '3,0 mg', '1×/dobę · '], [D, '0,6 mg', '3,0 mg', '1×/dobę · '], [W, '0,25 mg', '2,4 mg', '1×/tydz. · '], [M, '1 tabl.', '4 tabl.', '']]) {
      for (const dawka of [d2, d1, '0 mg (przerwa)']) {
        const k = karta(cykl(P, d1, d2, [['2026-07-20', dawka], ['2026-07-20', '0 mg']]), '2026-07-20'), opis = `${d2}, ${dawka}`;
        expect([k.tytul, k.pigulka], opis).toEqual([PROG_PRZERWA, PRZERWA_PIGULKA]);
        expect(k.opis.endsWith(od('22.06.2026')), k.opis).toBe(true);
        expect(k.dawka, opis).toBe(`0 mg${czestosc}od 22.06.2026`);
      }
      // Dawka z innego dnia kończy przerwę, a poprawka w drugą stronę (najpierw „0 mg”, potem dawka) — też.
      const inny = karta(cykl(P, d1, d2, [['2026-07-19', d2], ['2026-07-20', '0 mg']]), '2026-07-20');
      expect(inny.opis.endsWith(od('20.07.2026')), inny.opis).toBe(true);
      expect(inny.dawka).toBe(`0 mg${czestosc}od 20.07.2026`);
      expect(karta(cykl(P, d1, d2, [['2026-07-20', '0 mg'], ['2026-07-20', d2]]), '2026-07-20').tytul).toBe(KONTYNUOWAC);
      // Puste pole tego samego dnia dawki nie poprawia.
      expect(karta(cykl(P, d1, d2, [['2026-07-20', d2], ['2026-07-20', '']]), '2026-07-20').tytul).toBe(KONTYNUOWAC);
    }
    // Mysimba z progiem nieosiągniętym: ten sam początek przerwy.
    const nie = karta(cykl(M, '1 tabl.', '4 tabl.', [['2026-07-20', '4 tabl.'], ['2026-07-20', '0 mg']], 117), '2026-07-20');
    expect(nie.tytul).toBe('Próg nieosiągnięty, leczenie przerwane — ocenia lekarz');
    expect(nie.opis.endsWith(od('22.06.2026')), nie.opis).toBe(true);
  });

  it('PR-5: po Zakończeniu tytuł zostaje, także gdy „0 mg” było już wcześniej', () => {
    for (const wpisy of [sax0(S('end', '2026-07-20', '0 mg', 112.8)), [...CIAG, S('end', '2026-06-22', '0 mg', 112.8)]]) {
      const k = karta(wpisy);
      expect([k.tytul, k.pigulka]).toEqual(['Cykl zakończony — odpowiedź była wystarczająca wg ChPL', null]);
      expect(k.opis).not.toMatch(/przerwan|0 mg we wpisach|od Włączenia/);
    }
  });

  it('PR-8 i PR-14: próg nieosiągnięty (Z32) i leki bez progu ChPL — tytuł jak dotąd', () => {
    const nie = karta([S('start', '2026-01-05', '0,6 mg', 120), S('continue', '2026-02-02', '3,0 mg', 118.8), S('continue', '2026-06-22', '0 mg', 116.4), S('continue', '2026-07-20', '0 mg', 116.4)]);
    expect([nie.tytul, nie.pigulka]).toEqual([PRZERWA, PRZERWA_PIGULKA]);
    for (const lek of ['mounjaro', 'wegovy']) {
      const P = punkt(lek, 40), k = karta([P('start', '2026-01-05', '2,4 mg', 110), P('continue', '2026-07-20', '0 mg', 99)]);
      expect([k.tytul, k.pigulka]).toEqual(['Ocena kliniczna — brak twardego progu SmPC', null]);
    }
  });

  // Mysimba po 17 tygodniach −6,0%, potem przerwa i masa wróciła do −3,0%. Tytuł przyjęty przez właściciela 2026-12-28.
  it('PR-18: Mysimba w przerwie, próg nieosiągnięty — „ocenia lekarz” zamiast „odstawić”; bez przerwy jak dotąd, zapis złożony nieodczytany', () => {
    const PROG_NIE = 'Próg nieosiągnięty, leczenie przerwane — ocenia lekarz', ODSTAWIC = ['Odpowiedź niewystarczająca — wg ChPL odstawić', '✗ wg ChPL odstawić'];
    const mys = (...dawki) => karta([M('start', '2026-01-05', '1 tabl.', 120), M('continue', '2026-02-02', '4 tabl.', 118), M('continue', '2026-05-04', '4 tabl.', 112.8),
      M('continue', '2026-06-22', dawki[0], 114), M(dawki[2] || 'continue', '2026-09-14', dawki[1], 116.4)], '2026-09-14');
    for (const [d1, d2, data] of [['0 mg', '0 mg', '22.06.2026'], ['odstawiono', 'odstawiono', '22.06.2026'], ['0 tabl.', '0 mg', '22.06.2026'], ['0 mg', '', '22.06.2026'], ['4 tabl.', '0 tabl.', '14.09.2026']]) {
      const k = mys(d1, d2), opis = `${d1}, ${d2}`;
      expect([k.tytul, k.pigulka], opis).toEqual([PROG_NIE, PRZERWA_PIGULKA]);
      expect(k.opis, opis).toMatch(/^Osiągnięto −3,0% \(masa ciała\) po 36 tyg\. · próg ChPL: /);
      expect(k.opis.endsWith(`.${od(data)}`), k.opis).toBe(true);
      expect(k.linia.startsWith(`⚖️${PROG_NIE}Osiągnięto −3,0%`), k.linia).toBe(true);
      expect(k.linia.endsWith(od(data)), 'zdanie w „Przeglądzie” tylko przy pustym polu').toBe(d2 === '');
      expect(k.tytul + k.pigulka + k.opis, opis).not.toMatch(/wg ChPL odstawić|Odpowiedź niewystarczająca/);
      expect(k.r.tresc.querySelector('.vilda-oba-verdict').className).toBe('vilda-oba-verdict wait');
    }
    for (const [d1, d2] of [['4 tabl.', '4 tabl.'], ['0 mg', '4 tabl.']]) {
      const k = mys(d1, d2);
      expect([k.tytul, k.pigulka], `${d1}, ${d2}`).toEqual(ODSTAWIC);
      expect(k.opis).not.toMatch(/0 mg we wpisach/);
    }
    expect(mys('0 mg', '0 mg', 'end').tytul).toBe('Cykl zakończony — odpowiedź była niewystarczająca wg ChPL');
    // Zapis złożony po „0 mg” (P-OTYLOSC-OCENIA-LEKARZ, OL-9).
    const zlozony = mys('0 mg', '0 mg (przerwa)');
    expect([zlozony.tytul, zlozony.pigulka]).toEqual(['Nie odczytano dawki — ocenia lekarz', '⚖️ ocenia lekarz']);
    // PR-15, pierwsza wizyta: Saxenda, „0 mg” dopiero na wizycie oceny (P-OTYLOSC-OCENIA-LEKARZ; do 2026-12-30 „odstawić”).
    const sax = karta([...SAX, S('continue', '2026-04-27', '0 mg', 115.2)]);
    expect([sax.tytul, sax.pigulka]).toEqual([PROG_NIE, PRZERWA_PIGULKA]);
    expect(sax.opis.endsWith(od('27.04.2026')), sax.opis).toBe(true);
  });

  // PR-21 i PR-22. Ten sam cykl z „0 mg” i z innym zapisem przerwy: tytuł, pigułka, zdania i wykres takie same. Kafelek pokazuje zapis lekarza i tę samą datę.
  it('PR-21, PR-22: „odstawiono” i „0 tabl.” działają jak „0 mg” przy każdym leku i w każdym stanie oceny', () => {
    const stany = new Set();
    let ziarno = 28122026;
    const los = (n) => { ziarno = (ziarno * 1103515245 + 12345) % 2147483648; return Math.floor((ziarno / 2147483648) * n); };
    const LEKI = [[S, ['0,6 mg', '3,0 mg', '2,4 mg', '3,0 mg']], [D, ['0,6 mg', '3,0 mg', '2,4 mg', '3,0 mg']], [D8, ['0,6 mg', '3,0 mg', '1,8 mg', '3,0 mg']], [W, ['0,25 mg', '2,4 mg', '1,7 mg', '2,4 mg']],
      [M, ['1 tabl.', '4 tabl.', '3 tabl.', '4 tabl.']], [punkt('mounjaro', 40), ['2,5 mg', '5 mg', '10 mg', '5 mg']]];
    const rysunek = (k) => { const svg = k.r.tresc.querySelectorAll('svg').find((x) => /^Dawka leku/.test(x.getAttribute('aria-label') || '')); return svg ? [svg.querySelectorAll('path')[0].getAttribute('d'), svg.querySelectorAll('text').map((t) => t.textContent)] : null; };
    for (let i = 0; i < 600; i++) {
      const [P, dawki] = LEKI[i % LEKI.length], masa0 = P === D8 ? 60 : 100, wpisy = [P('start', '2026-01-05', dawki[0], masa0)];
      let dzien = 0, masa = masa0;
      for (let n = 2 + los(4), j = 0; j < n; j++) {
        dzien += 21 + los(80);
        masa *= 0.955 + los(60) / 1000;
        const typ = j === n - 1 && !los(4) ? 'end' : 'continue';
        wpisy.push(P(typ, new Date(Date.UTC(2026, 0, 5) + dzien * 864e5).toISOString().slice(0, 10), j && !los(5) ? '' : j && los(2) ? '0 mg' : dawki[1 + los(3)], Math.round(masa * 10) / 10, { mies: Math.floor(dzien / 30.44) }));
      }
      if (!wpisy.some((p) => p.dose === '0 mg')) continue;
      const dzis = wpisy[wpisy.length - 1].dateISO, zero = karta(wpisy, dzis);
      stany.add(zero.tytul.replace(/\d[\d.,]*/g, '#'));
      for (const zapis of ['odstawiono', 'Odstawione', '0 tabl.', '0 tabl./dobę']) {
        const k = karta(wpisy.map((p) => (p.dose === '0 mg' ? { ...p, dose: zapis } : p)), dzis), opis = `${zapis}: ${JSON.stringify(wpisy.map((p) => [p.type, p.dateISO, p.dose, p.weight]))}`;
        expect([k.tytul, k.pigulka, k.opis, k.linia, k.prog], opis).toEqual([zero.tytul, zero.pigulka, zero.opis, zero.linia, zero.prog]);
        expect(rysunek(k), opis).toEqual(rysunek(zero));
        expect(k.dawka.match(/od [\d.]+$/)?.[0], opis).toBe(zero.dawka.match(/od [\d.]+$/)?.[0]);
      }
    }
    for (const t of [PROG_PRZERWA, PRZERWA, 'Próg nieosiągnięty, leczenie przerwane — ocenia lekarz', 'Za wcześnie na ocenę', 'Cykl zakończony — leczenie przerwano po pełnych # tyg.', 'Ocena kliniczna — brak twardego progu SmPC'])
      expect([...stany], 'zestaw zawiera ten stan').toContain(t.replace(/\d[\d.,]*/g, '#'));
  }, 60_000);
});

// Wykres „Dawka a przebieg leczenia” w „Analizie”. Rysunek ma 620 × 266: oś pozioma biegnie od x = 56 do 564 (wiek w pełnych miesiącach), a zero
// dawki leży na dolnej osi, y = 222.
describe('P-OTYLOSC-PRZERWA: „0 mg” na wykresie dawki', () => {
  const POCZATEK = [S('start', '2026-01-05', '0,6 mg', 120), S('continue', '2026-02-02', '3,0 mg', 118), S('continue', '2026-04-27', '3,0 mg', 112.8)];
  const wykres = (wpisy) => {
    const svg = karta(wpisy).r.tresc.querySelectorAll('svg').find((x) => /^Dawka leku/.test(x.getAttribute('aria-label') || ''));
    if (!svg) return null;
    const teksty = svg.querySelectorAll('text').map((t) => ({ t: t.textContent, x: +t.getAttribute('x'), y: +t.getAttribute('y'), strona: t.getAttribute('text-anchor'), styl: t.getAttribute('paint-order') }));
    const elementy = [...svg.children], poLinii = elementy.slice(elementy.indexOf(svg.querySelectorAll('path')[0]) + 1).filter((x) => x.tagName.toLowerCase() === 'text').map((x) => x.textContent);
    const linia = [...svg.querySelectorAll('path')[0].getAttribute('d').matchAll(/([\d.]+) ([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
    return { teksty, poLinii, dawki: teksty.filter((t) => / mg$/.test(t.t)), linia, sciezka: svg.querySelectorAll('path')[0].getAttribute('d') };
  };
  const OS = 222;

  it('przerwa w środku: linia schodzi do zera w dniu „0 mg” i wraca przy powrocie do dawki', () => {
    const w = wykres([...POCZATEK, S('continue', '2026-06-22', '0 mg', 113), S('continue', '2026-08-24', '3,0 mg', 111)]);
    expect(w.dawki.map((d) => d.t)).toEqual(['0,6 mg', '3 mg', '3 mg', '0 mg', '3 mg']);
    const zero = w.linia.filter(([, y]) => y === OS), pelna = w.linia[2][1];
    const [zejscie, powrot] = [56 + 5 / 7 * 508, 564];
    expect(zero.map(([x]) => x)).toEqual([+zejscie.toFixed(1), powrot]);
    const j = w.linia.findIndex(([, y]) => y === OS);
    expect(w.linia[j - 1], 'pionowo w dół, bez skosu').toEqual([zero[0][0], pelna]);
    expect(w.linia[w.linia.length - 1], 'pionowo w górę').toEqual([powrot, pelna]);
    // Podpis „0 mg” stoi obok pionu, nad osią (podpisy wieku są pod nią).
    const [podpis] = w.dawki.filter((d) => d.t === '0 mg');
    expect(podpis).toMatchObject({ strona: 'end', y: OS - 4.6 - 6 });
    expect(podpis.x).toBeLessThan(zero[0][0]);
  });

  it('przerwa na końcu: zero trwa do ostatniego wpisu „0 mg”; puste pole linii nie przedłuża', () => {
    const wpisy = [...POCZATEK, S('continue', '2026-06-22', '0 mg', 113), S('continue', '2026-07-20', '0 mg', 113)], w = wykres(wpisy);
    expect(w.linia[w.linia.length - 1]).toEqual([564, OS]);
    expect(w.dawki.filter((d) => d.t === '0 mg')).toHaveLength(2);
    const pusta = wykres([...wpisy.slice(0, 4), { ...wpisy[4], dose: '' }]);
    expect(pusta.linia[pusta.linia.length - 1]).toEqual([w.linia.find(([, y]) => y === OS)[0], OS]);
  });

  it('„0”, „0,0 mg”, „odstawiono” i „0 tabl.” to też zero; wystarczy jedna dawka i jedno „0 mg”; samych zer wykres nie rysuje', () => {
    for (const d of ['0', '0,0 mg', 'odstawiono', '0 tabl.']) expect(wykres([...POCZATEK, S('continue', '2026-06-22', d, 113)]).dawki.map((x) => x.t)).toEqual(['0,6 mg', '3 mg', '3 mg', '0 mg']);
    expect(wykres([S('start', '2026-01-05', '3,0 mg', 120), S('continue', '2026-04-27', '0 mg', 113)]).sciezka).toMatch(/^M 56\.0 ([\d.]+) L 564\.0 \1 L 564\.0 222\.0$/);
    expect(wykres([S('start', '2026-01-05', '0 mg', 120), S('continue', '2026-04-27', '0 mg', 113)])).toBeNull();
  });

  it('jeden dzień: liczy się ostatnia dawka', () => {
    const dzien = (a, b) => wykres([...POCZATEK, S('continue', '2026-06-22', a, 113), S('continue', '2026-06-22', b, 113)]);
    expect(dzien('0 mg', '3,0 mg').dawki.map((d) => d.t)).toEqual(['0,6 mg', '3 mg', '3 mg', '3 mg']);
    expect(dzien('3,0 mg', '0 mg').linia.slice(-2)).toEqual([[564, dzien('3,0 mg', '0 mg').linia[2][1]], [564, OS]]);
  });

  // Współrzędne z wersji sprzed zmiany (vilda_auth_ui.js 639): bez „0 mg” w trwającym leczeniu rysunek jest ten sam co do piksela.
  it.each([
    ['puste pole', S('continue', '2026-06-22', '', 113)], ['„odstawiono” przy Zakończeniu', S('end', '2026-06-22', 'odstawiono', 113)],
    ['zapis nieczytelny', S('continue', '2026-06-22', '0 mg (przerwa)', 113)], ['„0 mg” przy Zakończeniu', S('end', '2026-06-22', '0 mg', 113)],
  ])('%s: linia dawki kończy się jak dotąd, bez „0 mg”', (_nazwa, ostatni) => {
    const w = wykres([...POCZATEK, ostatni]);
    expect(w.sciezka).toBe('M 56.0 192.8 L 157.6 192.8 L 157.6 75.8 L 360.8 75.8 L 360.8 75.8');
    expect(w.dawki.map((d) => [d.t, d.x, d.y, d.strona])).toEqual([['0,6 mg', 56, 182.2, 'middle'], ['3 mg', 157.6, 65.2, 'middle'], ['3 mg', 360.8, 65.2, 'middle']]);
    expect(w.teksty.filter((t) => t.styl)).toEqual([]);
  });

  it('podpis masy nie zachodzi na „0 mg” ani na inną dawkę, choć pion przerwy przechodzi przez punkt masy', () => {
    for (const [masa, dalej] of [[112.8, 113.5], [112.5, 112.5], [111, 114]]) {
      const w = wykres([...POCZATEK.slice(0, 2), S('continue', '2026-04-27', '3,0 mg', 114), S('continue', '2026-06-22', '0 mg', masa), S('continue', '2026-08-24', '0 mg', dalej)]);
      const masy = w.teksty.filter((t) => t.styl);
      expect(masy).toHaveLength(5);
      // Podpisy masy są w rysunku za linią dawki, czyli nad nią: inaczej pion przerwy przekreślałby liczbę.
      expect(w.poLinii.filter((t) => !/ mg$/.test(t))).toEqual(masy.map((m) => m.t));
      for (const m of masy) for (const d of w.dawki) expect(Math.abs(m.x - d.x) > 40 || Math.abs(m.y - d.y) >= 13, `${m.t} i ${d.t}`).toBe(true);
    }
  });
});

describe('P-OCENA-OD-DAWKI: cykl zakończony — powód, bez rad na przyszłość', () => {
  const BEZ = 'Cykl zakończony — bez oceny wg ChPL', ZA_WCZESNIE = 'Cykl zakończony przed oknem oceny';
  const koniec = (d) => ` Cykl zakończony ${d} — bez zaleceń na dziś.`;
  it.each([
    ['2,4 mg przez 4 tyg.', [CZTERY_TYG[0], CZTERY_TYG[2], W('end', '2026-07-20', '', 87.3)], ZA_WCZESNIE, `Dawka 2,4 mg we wpisach od 22.06.2026 (4 tyg.), a ChPL ocenia po 12 tyg. tej dawki.${koniec('20.07.2026')}`],
    ['3,0 mg od Włączenia, 12 tyg.', [S('start', '2026-01-05', '3,0 mg', 112), S('end', '2026-03-30', '', 110)], ZA_WCZESNIE,
      `Dawka 3,0 mg we wpisach od 05.01.2026 (12 tyg.), a ChPL ocenia nie wcześniej niż w 16. tydz. leczenia (4 tyg. zwiększania dawki wg ChPL + 12 tyg.).${koniec('30.03.2026')}`],
    ['puste dawki przez 40 tyg.', [S('start', '2026-01-05', '', 112), S('end', '2026-10-12', '', 109)], BEZ, `We wpisach nie ma dawki, więc nie wiadomo, jak długo pacjent stosował 3,0 mg.${koniec('12.10.2026')}`],
    ['nie osiągnięto 3,0 mg', [SAX_START, S('continue', '2026-04-12', '2,4 mg', 110), S('end', '2026-10-12', '', 109)], BEZ, `We wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg z 12.04.2026).${koniec('12.10.2026')}`],
    ['koniec w 9. tygodniu na 1,2 mg', [SAX_START, S('continue', '2026-02-02', '1,2 mg', 110), S('end', '2026-03-09', '', 109)], BEZ, `We wpisach nie ma dawki 3,0 mg (ostatnia: 1,2 mg z 02.02.2026).${koniec('09.03.2026')}`],
    ['3,0 mg zmniejszono', [SAX_START, S('continue', '2026-02-02', '3,0 mg', 110), S('continue', '2026-03-02', '1,8 mg', 110), S('end', '2026-10-12', '', 109)], BEZ, `Dawkę 3,0 mg zmniejszono (ostatnia: 1,8 mg z 02.03.2026).${koniec('12.10.2026')}`],
    ['3,0 mg zmniejszono dopiero przy Zakończeniu, po 8 tyg.', [SAX_START, S('continue', '2026-02-02', '3,0 mg', 110), S('end', '2026-03-30', '1,8 mg', 109)], ZA_WCZESNIE, `Dawka 3,0 mg we wpisach od 02.02.2026 (8 tyg.), a ChPL ocenia po 12 tyg. tej dawki.${koniec('30.03.2026')}`],
    ['nastolatek na 1,7 mg', [CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('end', '2026-10-12', '1,7 mg', 87.3)], BEZ,
      `Dawki 2,4 mg nie osiągnięto; dawka 1,7 mg we wpisach od 30.03.2026 (28 tyg.), BMI −3,0%.${koniec('12.10.2026')}`],
    ['nastolatek, 2,4 mg z dopiskiem, potem 1,7 mg: bez „nie osiągnięto”', [CZTERY_TYG[0], W('continue', '2026-04-27', '2,4 mg (źle toleruje)', 88), W('continue', '2026-07-27', '1,7 mg', 87.3), W('end', '2026-10-19', '1,7 mg', 87.3)], BEZ,
      `Dawka 1,7 mg we wpisach od 27.07.2026 (12 tyg.), BMI −3,0%. Nie odczytano dawki „2,4 mg (źle toleruje)” z wpisu 27.04.2026.${koniec('19.10.2026')}`],
    ['nastolatek na 1,7 mg, Zakończenie bez dawki', [CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('end', '2026-10-12', '', 87.3)], BEZ, `We wpisach nie ma dawki 2,4 mg (ostatnia: 1,7 mg z 30.03.2026).${koniec('12.10.2026')}`],
    ['nastolatek po zmniejszeniu 2,4 mg na 1,7 mg', [CZTERY_TYG[0], W('continue', '2026-04-27', '2,4 mg', 88), W('continue', '2026-05-25', '1,7 mg', 88), W('end', '2026-10-12', '1,7 mg', 87.3)], BEZ,
      `Dawki 2,4 mg nie utrzymano; dawka 1,7 mg we wpisach od 25.05.2026 (20 tyg.), BMI −3,0%.${koniec('12.10.2026')}`],
    ['dawka nieczytelna', [SAX_START, S('continue', '2026-04-12', 'bez zmian', 110), S('end', '2026-10-12', '', 109)], BEZ, `Nie odczytano dawki „bez zmian” z wpisu 12.04.2026.${koniec('12.10.2026')}`],
    ['dawka, której nie ma w ChPL', [SAX_START, S('continue', '2026-04-12', '30 mg', 110), S('end', '2026-10-12', '', 109)], BEZ, `Dawki „30 mg” z wpisu 12.04.2026 nie ma w ChPL.${koniec('12.10.2026')}`],
    ['„bez zmian” przed zmniejszeniem dawki po 20 tyg.: nie wiadomo, czy było pełnych 12 tyg.', [...SAX_BEZ_ZMIAN, S('continue', '2026-06-22', '2,4 mg', 109), S('end', '2026-07-20', '', 109)], BEZ,
      `Nie odczytano dawki „bez zmian” z wpisu 16.03.2026.${koniec('20.07.2026')}`],
    ['przerwa przed upływem 12 tygodni, potem Zakończenie', [SAX_START, S('continue', '2026-02-02', '3,0 mg', 110), S('continue', '2026-03-02', '0 mg', 110), S('end', '2026-10-12', '', 109)], BEZ,
      `Leczenie przerwano (ostatnia dawka: 0 mg z 02.03.2026).${koniec('12.10.2026')}`],
    // A: pełne 12 tygodni minęło przed zmniejszeniem dawki — „bez oceny” i „za wcześnie” byłoby nieprawdą.
    ['nastolatek po pełnym okresie, Zakończenie na następnej wizycie', [...PELNY, W('end', '2026-08-31', '', 87.3)], 'Cykl zakończony — dawkę 2,4 mg zmniejszono po pełnych 12 tyg.', PELNY_ZDANIE + koniec('31.08.2026')],
    ['jak wyżej, 1,7 mg do Zakończenia przez 14 tyg.', [...PELNY, W('end', '2026-11-09', '1,7 mg', 87.3)], 'Cykl zakończony — dawkę 2,4 mg zmniejszono po pełnych 12 tyg.', PELNY_ZDANIE + koniec('09.11.2026')],
    ['dorosły po pełnym okresie', [...SAX_PELNY, S('end', '2026-06-22', '', 110)], 'Cykl zakończony — dawkę 3,0 mg zmniejszono po pełnych 12 tyg.', SAX_PELNY_ZDANIE + koniec('22.06.2026')],
    // „0 mg” dopiero przy Zakończeniu to koniec leczenia; o przerwie mówi „0 mg” na wcześniejszej wizycie.
    ['jak wyżej, przy Zakończeniu „0 mg”', [...SAX_PELNY, S('end', '2026-06-22', '0 mg', 110)], 'Cykl zakończony — dawkę 3,0 mg zmniejszono po pełnych 12 tyg.', SAX_PELNY_ZDANIE + koniec('22.06.2026')],
    ...['', '0 mg'].map((d) => [`dorosły, po pełnym okresie przerwa, Zakończenie z dawką „${d}”`, [...SAX_PELNY.slice(0, 2), S('continue', '2026-05-25', '0 mg', 109), S('end', '2026-06-22', d, 110)],
      'Cykl zakończony — leczenie przerwano po pełnych 12 tyg.', SAX_PELNY_ZDANIE + koniec('22.06.2026')]),
    ['nastolatek od razu na 7,2 mg: tytuł z dawką z wpisów', [PELNY[0], W('continue', '2026-04-27', '7,2 mg', 88), PELNY[3], W('end', '2026-08-31', '', 87.3)],
      'Cykl zakończony — dawkę 7,2 mg zmniejszono po pełnych 12 tyg.', PELNY_ZDANIE.replace('dawki 2,4', 'dawki 7,2') + koniec('31.08.2026')],
    ['nastolatek po zmianie 2,4 na 7,2 mg: w tytule 2,4 mg', [PELNY[0], PELNY[1], W('continue', '2026-06-22', '7,2 mg', 87.5), PELNY[3], W('end', '2026-08-31', '', 87.3)],
      'Cykl zakończony — dawkę 2,4 mg zmniejszono po pełnych 12 tyg.', PELNY_ZDANIE.replace('dawki 2,4', 'dawki co najmniej 2,4') + koniec('31.08.2026')],
  ])('%s', (_nazwa, punkty, tytul, opis) => {
    const k = karta(punkty, '2026-12-23');
    expect([k.tytul, k.pigulka, k.opis, k.prog]).toEqual([tytul, null, opis, null]);
    expect(k.linia.replace(/^[^C]+/, ''), 'w „Przeglądzie” tytuł i powód').toBe(tytul + opis.slice(0, opis.indexOf(' Cykl zakończony')));
  });

  it('„0 mg” przy Zakończeniu nie kasuje 20 tygodni pełnej dawki — ocena na dzień Zakończenia jak dotąd', () => {
    const k = karta([SAX_START, S('continue', '2026-02-02', '3,0 mg', 110), S('end', '2026-06-22', '0 mg', 109)]);
    expect(k.tytul).toBe('Cykl zakończony — odpowiedź była niewystarczająca wg ChPL');
    expect(k.opis).toMatch(/^Cykl zakończony 22\.06\.2026 — ocena na dzień Zakończenia, bez zaleceń na dziś\. Osiągnięto −2,7% \(masa ciała\) po 20 tyg\. stosowania dawki podtrzymującej · /);
  });
});

describe('P-OCENA-OD-DAWKI: wzrost i kafelki', () => {
  it('niższa dawka bez wzrostu w ostatnim wpisie i bez wzrostu Włączenia: zdanie mówi, czego brakuje', () => {
    const niska = (h0, h2) => karta([W('start', '2026-01-05', '0,25 mg', 90, { height: h0 }), W('continue', '2026-03-30', '1,7 mg', 88), W('continue', '2026-10-12', '1,7 mg', 87.3, { height: h2 })]);
    expect(niska(165, null).opis).toBe(`Dawka 1,7 mg we wpisach od 30.03.2026 (28 tyg.); zmiany BMI nie da się policzyć, bo ostatni wpis nie ma wzrostu. ${NIZSZA_WEGOVY} Poproś pacjenta o pomiar wzrostu albo umów wizytę i dopisz wzrost w monitorze DocPro.`);
    expect(niska(165, null).wzrost).toEqual(['—', 'wpis bez wzrostu z 12.10.2026']);
    expect(niska(null, 165).opis).toBe(`Dawka 1,7 mg we wpisach od 30.03.2026 (28 tyg.); zmiany BMI nie da się policzyć, bo „Włączenie” nie ma wzrostu. ${NIZSZA_WEGOVY} Uzupełnij wzrost Włączenia w monitorze DocPro (ołówek przy wizycie), jeśli był zmierzony.`);
    expect(niska(165, 165).wzrost).toEqual(['165 cm', 'pomiar z 12.10.2026']);
  });

  it('niższa dawka, wzrost we wcześniejszym wpisie tej dawki: ocena z niego, jak przy pełnej dawce', () => {
    const k = karta([CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('continue', '2026-09-14', '1,7 mg', 87.6), W('continue', '2026-10-12', '1,7 mg', 87.3, { height: null })]);
    expect(k.opis).toBe(`Dawka 1,7 mg we wpisach od 30.03.2026 (24 tyg.), BMI −2,7%. ${NIZSZA_WEGOVY} Ocena z wpisu 14.09.2026 — ostatniego ze wzrostem; nowsze wpisy nie mają wzrostu.`);
    expect(k.wzrost).toEqual(['165 cm', 'pomiar z 14.09.2026 · ostatni wpis bez wzrostu']);
  });

  it('„Potrzebny pomiar wzrostu” dopiero w oknie; nawias mówi, od czego liczy się data', () => {
    const wpisy = (dawka0, dateISO) => [W('start', '2026-01-05', dawka0, 90), W('continue', '2026-06-22', '2,4 mg', 88), W('continue', dateISO, '2,4 mg', 87.3, { height: null })];
    expect(karta(wpisy('0,25 mg', '2026-09-13'), '2026-09-13').tytul).toBe('Za wcześnie na ocenę — oceń od 14.09.2026');
    const k = karta(wpisy('0,25 mg', '2026-09-14'), '2026-09-14');
    expect(k.tytul).toBe('Potrzebny pomiar wzrostu do oceny ChPL');
    expect(k.opis).toContain(' Okno oceny trwa od 14.09.2026 (12 tyg. stosowania dawki 2,4 mg). Ostatni wzrost: 165 cm z 22.06.2026 — przed oknem.');
    expect(k.wzrost).toEqual(['—', 'brak pomiaru w oknie oceny']);
    // Po zmianie 2,4 na 7,2 mg nawias obejmuje obie dawki.
    expect(karta([...wpisy('0,25 mg', '2026-09-14').slice(0, 2), W('continue', '2026-08-03', '7,2 mg', 87.5, { height: null }), W('continue', '2026-09-14', '7,2 mg', 87.3, { height: null })], '2026-09-14').opis)
      .toContain(' Okno oceny trwa od 14.09.2026 (12 tyg. stosowania dawki co najmniej 2,4 mg). ');
    expect(karta(wpisy('2,4 mg', '2026-09-14'), '2026-09-14').opis).toContain(' Okno oceny trwa od 20.07.2026 — 28. tydz. leczenia (16 tyg. zwiększania dawki wg ChPL + 12 tyg.). ');
  });

  // Późniejszy pomiar pokaże już wynik innej dawki, więc Karta o niego nie prosi — i nie zachęca do dopisania go pod dawną datą.
  it('bez wzrostu na wizycie, na której dawkę zmniejszono: wynik tylko ze wzrostu zmierzonego najpóźniej tego dnia', () => {
    const zmiana = (dawka, nad = {}, typ = 'continue') => karta([...PELNY.slice(0, 2), W(typ, 'dateISO' in nad ? nad.dateISO : '2026-08-03', dawka, 87, { height: null, ...nad })], '2026-08-04');
    const POCZATEK = 'Wegovy 12–17 l. ocenia odpowiedź z BMI. Okno oceny trwa od 20.07.2026 (12 tyg. stosowania dawki 2,4 mg). Ostatni wzrost: 165 cm z 27.04.2026 — przed oknem.';
    const TYLKO = 'więc wynik 12 tyg. dawki 2,4 mg da się policzyć tylko ze wzrostu zmierzonego najpóźniej tego dnia. Jeśli był zmierzony na tej wizycie, dopisz go w monitorze DocPro.';
    expect(zmiana('1,7 mg').tytul).toBe('Potrzebny pomiar wzrostu do oceny ChPL');
    expect(zmiana('1,7 mg').opis).toContain(`${POCZATEK} Na wizycie 03.08.2026 zmniejszono dawkę, ${TYLKO} Masa od włączenia: `);
    expect(zmiana('0 mg').opis).toContain(`${POCZATEK} Na wizycie 03.08.2026 przerwano leczenie, ${TYLKO} Masa od włączenia: `);
    expect(zmiana('1,7 mg', { dateISO: '', mies: 9 }).opis).toContain(` Na ostatniej wizycie zmniejszono dawkę, ${TYLKO} Masa od włączenia: `);
    for (const k of [zmiana('1,7 mg'), zmiana('0 mg')]) expect(k.opis).not.toMatch(/Poproś|umów wizytę/);
    // Ta sama dawka albo puste pole: pomiar z następnej wizyty jeszcze się nadaje. Cykl zakończony — bez rad.
    for (const d of ['2,4 mg', '']) expect(zmiana(d).opis).toContain(`${POCZATEK} Poproś pacjenta o pomiar wzrostu albo umów wizytę i dopisz wzrost w monitorze DocPro. Masa od włączenia: `);
    expect(zmiana('1,7 mg', {}, 'end').opis).not.toMatch(/Na wizycie|Poproś|dopisz/);
  });

  it('kafelek „Aktualna dawka” ma tę samą datę co zdanie oceny', () => {
    const dobowa = [SAX_START, S('continue', '2026-02-02', '3,0 mg', 110), S('continue', '2026-02-16', '', 109.5), S('continue', '2026-03-02', '3,0 mg / dobę', 109)];
    const k = karta(dobowa, '2026-03-03');
    expect(k.opis).toMatch(/^Dawka 3,0 mg we wpisach od 02\.02\.2026 \(4 tyg\.\)\./);
    expect(k.dawka).toBe('3,0 mg / dobę1×/dobę · od 02.02.2026'); // dotąd „od 02.03.2026”: inny zapis i pusta dawka zrywały ciąg
    // Po zmianie na inną dawkę podtrzymującą kafelek mówi o obecnej, a zdanie o całym okresie.
    expect(karta([CZTERY_TYG[0], CZTERY_TYG[2], W('continue', '2026-08-03', '7,2 mg', 87)], '2026-08-04').dawka).toBe('7,2 mg1×/tydz. · od 03.08.2026');
    // Niższa dawka też (2026-12-24): inny zapis i puste pole nie zrywają ciągu, bo obok stoi „Dawka 1,7 mg we wpisach od …”.
    const niska = karta([CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('continue', '2026-07-06', '', 87.6), W('continue', '2026-10-12', '1,7 mg / tydz.', 87.3)]);
    expect(niska.opis).toMatch(/^Dawka 1,7 mg we wpisach od 30\.03\.2026 /);
    expect(niska.dawka).toBe('1,7 mg / tydz.1×/tydz. · od 30.03.2026');
    // Po zmniejszeniu kafelek liczy od zmniejszenia; Zakończenie bez dawki — „—”.
    expect(karta([...PELNY, W('continue', '2026-08-31', '1,7 mg', 87.3)]).dawka).toBe('1,7 mg1×/tydz. · od 03.08.2026');
    expect(karta([...PELNY, W('end', '2026-08-31', '', 87.3)]).dawka).toBe('—');
    // Zwykła niższa dawka i ostatni wpis bez dawki — jak dotąd.
    expect(karta([SAX_START, S('continue', '2026-02-02', '1,8 mg', 110), S('continue', '2026-02-16', '1,8 mg', 109)], '2026-02-17').dawka).toBe('1,8 mg1×/dobę · od 02.02.2026');
    const pusta = [...dobowa, S('continue', '2026-03-16', '', 108)];
    expect(karta(pusta, '2026-03-17').dawka).toBe('—');
    const okno = WSPOLNE.Ob_okno({ pts: pusta, start: pusta[0], bad: [] });
    expect([okno.ostatniaDawka.odISO, WSPOLNE.Ko_dawkaOd(pusta, okno)], 'silnik zna datę, ale ostatni wpis nie ma dawki').toEqual(['2026-02-02', '']);
  });
});

describe('P-OCENA-OD-DAWKI: grupy bez okna od dawki podtrzymującej — bez zmian', () => {
  it('Mysimba: 16 tygodni od Włączenia', () => {
    // „Dziś” było 23.12.2026, czyli długo po terminie; od trzeciej rundy poprawek Karta prosi wtedy o wpis (test niżej), więc tu jest
    // dzień po wizycie. Tak samo przy wpisie ze 111. dnia, który brał domyślne 12.10.2026.
    const przed = karta([M('start', '2026-01-05', '1 tabl.', 112), M('continue', '2026-03-02', '2 tabl.', 110)], '2026-03-03');
    expect([przed.tytul, przed.pigulka, przed.opis]).toEqual(['Przed oknem oceny — oceń po 16 tyg.', '⏳ oceń po 16 tyg.', 'Obecnie 8. tydz.']);
    const po = karta([M('start', '2026-01-05', '1 tabl.', 112), M('continue', '2026-04-27', '2 tabl.', 110)]);
    expect(po.tytul).toBe('Odpowiedź niewystarczająca — wg ChPL odstawić');
    expect(po.opis).toMatch(/^Osiągnięto −1,8% \(masa ciała\) po 16 tyg\. · próg ChPL: /);
    // 111. dzień: kafelek „Czas leczenia” zaokrągla do 16 tyg., więc zdanie podaje dzień, w którym mija pełne 16.
    const brzeg = karta([M('start', '2026-01-05', '1 tabl.', 112), M('continue', '2026-04-26', '2 tabl.', 110)], '2026-04-26');
    expect([brzeg.tytul, brzeg.pigulka, brzeg.opis]).toEqual(['Przed oknem oceny — oceń po 16 tyg.', '⏳ oceń po 16 tyg.', 'Obecnie 15. tydz. Pełne 16 tyg. od Włączenia: 27.04.2026.']);
    expect(karta([M('start', '2026-01-05', '1 tabl.', 112), M('continue', '2026-04-26', '2 tabl.', 106)]).tytul).toBe('Odpowiedź wystarczająca — kontynuować leczenie');
    const zakBrzeg = karta([M('start', '2026-01-05', '1 tabl.', 112), M('end', '2026-04-26', '2 tabl.', 110)]);
    expect([zakBrzeg.tytul, zakBrzeg.opis]).toEqual(['Cykl zakończony przed oknem oceny', 'Cykl zakończony 26.04.2026 — ocena na dzień Zakończenia, bez zaleceń na dziś. Obecnie 15. tydz.']);
    const zak = karta([M('start', '2026-01-05', '1 tabl.', 112), M('end', '2026-03-02', '2 tabl.', 110)]);
    expect([zak.tytul, zak.opis]).toEqual(['Cykl zakończony przed oknem oceny', 'Cykl zakończony 02.03.2026 — ocena na dzień Zakończenia, bez zaleceń na dziś. Obecnie 8. tydz.']);
  });

  it('Mysimba: pełnych 112 dni minęło, a wpisu z tego czasu nie ma — Karta o niego prosi', () => {
    const punkty = [M('start', '2026-01-05', '1 tabl.', 112), M('continue', '2026-03-02', '2 tabl.', 110)], CZAS = 'Czas na ocenę wg ChPL — dodaj wpis z pomiarem';
    expect(karta(punkty, '2026-04-26').tytul, '111. dzień').toBe('Przed oknem oceny — oceń po 16 tyg.');
    const po = karta(punkty, '2026-04-27'), brzeg = karta([punkty[0], M('continue', '2026-04-26', '2 tabl.', 110)], '2026-04-28');
    expect([po.tytul, po.pigulka, po.opis]).toEqual([CZAS, '⏳ oceń teraz (od 27.04.2026)', 'Pełne 16 tyg. od Włączenia minęło 27.04.2026. Ostatni wpis jest z 02.03.2026. Do oceny potrzebna jest masa ciała.']);
    expect(po.prog).toMatch(/^Próg \(Mysimba dorośli\): redukcja początkowej masy ciała ≥5% po 16 tyg\. — /);
    expect([brzeg.tytul, brzeg.opis], 'ostatni wpis ze 111. dnia').toEqual([CZAS, 'Pełne 16 tyg. od Włączenia minęło 27.04.2026. Ostatni wpis jest z 26.04.2026. Do oceny potrzebna jest masa ciała.']);
    // Ostatni wpis bez daty, z wieku 3 miesiące leczenia: zdanie nie urywa się na dacie, której nie ma.
    const bezDaty = karta([punkty[0], M('continue', '', '2 tabl.', 110, { mies: 3 })], '2026-05-01');
    expect([bezDaty.tytul, bezDaty.opis]).toEqual([CZAS, 'Pełne 16 tyg. od Włączenia minęło 27.04.2026. Ostatni wpis nie ma daty. Do oceny potrzebna jest masa ciała.']);
    // Wpis z tego czasu już jest, próg osiągnięty albo cykl zakończony: bez prośby.
    expect(karta([...punkty, M('continue', '2026-04-27', '2 tabl.', 110)], '2026-12-23').tytul).toBe('Odpowiedź niewystarczająca — wg ChPL odstawić');
    expect(karta([punkty[0], M('end', '2026-03-02', '2 tabl.', 110)], '2026-12-23').tytul).toBe('Cykl zakończony przed oknem oceny');
  });

  it('Mysimba bez dat: 4 miesiące różnicy wieku to 13 albo 21 tygodni — prośba o datę zamiast „przed oknem”', () => {
    const start = M('start', '2026-01-05', '1 tabl.', 112), wpis = (mies, typ = 'continue') => M(typ, '', '2 tabl.', 110, { mies });
    const NIE_WIADOMO = 'a z wieku pacjenta wynika co najmniej 13 tyg. leczenia, więc nie wiadomo, czy minęło pełne 16 tyg.';
    const k = karta([start, wpis(4)], '2026-05-10');
    expect([k.tytul, k.pigulka, k.opis, k.prog]).toEqual(['Za mało danych do oceny', '⏳ uzupełnij datę', `Ostatni wpis nie ma daty, ${NIE_WIADOMO} Uzupełnij daty w monitorze DocPro.`, null]);
    const bezStartu = karta([{ ...start, dateISO: '' }, M('continue', '2026-05-10', '2 tabl.', 110)], '2026-05-10');
    expect([bezStartu.tytul, bezStartu.pigulka, bezStartu.opis]).toEqual(['Za mało danych do oceny', '⏳ uzupełnij datę', `Włączenie nie ma daty, ${NIE_WIADOMO} Uzupełnij daty w monitorze DocPro.`]);
    const koniec = karta([{ ...start, dateISO: '' }, M('end', '2026-05-10', '2 tabl.', 110)], '2026-12-23');
    expect([koniec.tytul, koniec.pigulka, koniec.opis]).toEqual(['Cykl zakończony — bez oceny wg ChPL', null, `Włączenie nie ma daty, ${NIE_WIADOMO} Cykl zakończony 10.05.2026 — bez zaleceń na dziś.`]);
    // 5 miesięcy różnicy to na pewno pełnych 16 tygodni; próg osiągnięty — jak dotąd.
    expect(karta([start, wpis(5)], '2026-06-10').tytul).toBe('Odpowiedź niewystarczająca — wg ChPL odstawić');
    expect(karta([start, { ...wpis(4), weight: 104 }], '2026-05-10').tytul).toBe('Odpowiedź wystarczająca — kontynuować leczenie');
  });

  it.each([['Wegovy u dorosłego', 'wegovy'], ['Mounjaro', 'mounjaro']])('%s: ocena kliniczna, także bez dawek', (_nazwa, lek) => {
    const P = punkt(lek, 40);
    expect(karta([P('start', '2026-01-05', '', 112), P('continue', '2026-07-20', '', 110)]).tytul).toBe('Ocena kliniczna — brak twardego progu SmPC');
  });
});

describe('P-OCENA-OD-DAWKI: losowe cykle — Karta mówi to, co policzył silnik', () => {
  // Stałe ziarno: ten sam zestaw przy każdym uruchomieniu.
  let ziarno = 20261223;
  const los = () => { ziarno = (ziarno + 0x6D2B79F5) | 0; let q = Math.imul(ziarno ^ (ziarno >>> 15), 1 | ziarno); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
  const z = (l) => l[Math.floor(los() * l.length)];
  const DAWKI = { wegovy: ['0,25 mg', '1 mg', '1,7 mg', '2,4 mg', '2.4 mg / tydz.', '7,2 mg', '', 'bez zmian'], saxenda: ['0,6 mg', '1.8 mg', '2,4 mg', '3,0 mg', '3 mg / dobę', '', '0 mg', '30 mg'] };
  function cykl() {
    const [lek, lata] = z([['saxenda', 40], ['saxenda', 8], ['saxenda', 14], ['wegovy', 13]]), P = punkt(lek, lata), n = 1 + Math.floor(los() * 5);
    const pts = [];
    let dzien = 0, masa = 90;
    for (let k = 0; k < n; k++) {
      if (k) dzien += Math.floor(los() * 110);
      const data = new Date(Date.UTC(2026, 0, 5) + dzien * 864e5).toISOString().slice(0, 10);
      masa = Math.round(masa * (0.955 + los() * 0.05) * 10) / 10;
      pts.push(P(k === 0 ? 'start' : k === n - 1 && los() < 0.3 ? 'end' : 'continue', los() < 0.05 ? '' : data, k && los() < 0.5 ? pts[k - 1].dose : z(DAWKI[lek]), masa,
        { mies: Math.floor(dzien / 30.44), height: lata < 18 && los() < 0.2 ? null : lata < 18 ? 150 : 170 }));
    }
    // Część cykli: pełna dawka, a potem niższa — sam los rzadko daje pełne 12 tygodni przed zmniejszeniem.
    // Co czwarty taki cykl kończy się przerwą („0 mg”), a nie niższą dawką.
    const niska = los() < 0.25 ? '0 mg' : lek === 'saxenda' ? '2,4 mg' : '1,7 mg';
    if (n >= 4 && los() < 0.6) pts.slice(1).forEach((p, k) => { if (p.dose) p.dose = k < 2 ? (lek === 'saxenda' ? '3,0 mg' : '2,4 mg') : niska; });
    return pts;
  }
  it('„odstawić” tylko przy fail-stop, każdy inny stan ma swój tytuł, a zakończony cykl nie dostaje rad', () => {
    const K = WSPOLNE.w.ObesityResponseCriteria, licz = {};
    for (let i = 0; i < 4000; i++) {
      const pts = cykl(), k = karta(pts, '2026-08-01'), opis = JSON.stringify(pts.map((p) => [p.type, p.dateISO, p.dose, p.weight, p.height]));
      const kryt = K.getCriterion(pts[0].drug, '', pts[0].ageYears), r = K.punktOceny(kryt, pts), zakonczony = pts[pts.length - 1].type === 'end';
      const bmi = (p) => (p && p.height > 0 ? p.weight / (p.height / 100) ** 2 : null), zm = (a, b) => (a > 0 && b > 0 ? (b / a - 1) * 100 : null);
      const status = r.punkt ? K.evaluate(kryt, { weeks: r.tygodnie, okno: r.okno, massPct: zm(pts[0].weight, r.punkt.weight), bmiPct: zm(bmi(pts[0]), bmi(r.punkt)) }).status : 'wzrost';
      licz[status] = (licz[status] || 0) + 1;
      const zDawka = pts.slice(1).filter((p) => p.dose).pop(), wPrzerwie = !zakonczony && !!zDawka && zDawka.dose === '0 mg';
      const nieodczytana = !zakonczony && !!zDawka && zDawka.dose === 'bez zmian' && (status === 'pass' || status === 'fail-stop');
      // P-OTYLOSC-OCENIA-LEKARZ: w czasie przerwy i przy Saxendzie 6–17 l. bez zmiany bmiSDS (tu nie ma silnika BMI) nie ma „odstawić”.
      const bezSds = status === 'fail-stop' && kryt.group.metric === 'bmiPctOrZscore', odstawic = status === 'fail-stop' && !wPrzerwie && !bezSds && !nieodczytana;
      expect(/wg ChPL odstawić|była niewystarczająca/.test(k.tytul), opis).toBe(odstawic);
      if (bezSds) expect(k.tytul, opis).toBe('Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz');
      else if (nieodczytana) { licz.nieodczytana = (licz.nieodczytana || 0) + 1; expect(k.tytul, opis).toBe('Nie odczytano dawki — ocenia lekarz'); }
      else if (status === 'fail-stop' && wPrzerwie) { licz.failPrzerwa = (licz.failPrzerwa || 0) + 1; expect(k.tytul, opis).toBe('Próg nieosiągnięty, leczenie przerwane — ocenia lekarz'); }
      // Z38: „i ponownie ocenić” tylko u dzieci i młodzieży.
      if (odstawic && !zakonczony) {
        const dorosly = pts[0].ageYears >= 18, co = dorosly ? 'odstawicDorosly' : 'odstawicDziecko';
        licz[co] = (licz[co] || 0) + 1;
        expect(k.tytul, opis).toBe(`Odpowiedź niewystarczająca — wg ChPL odstawić${dorosly ? '' : ' i ponownie ocenić'}`);
      }
      // P-OTYLOSC-PRZERWA: przy osiągniętym progu i trwającej przerwie („0 mg” jako ostatnia dawka) tytuł mówi o przerwie, a nie „kontynuować”.
      if (status === 'pass' && wPrzerwie) licz.passPrzerwa = (licz.passPrzerwa || 0) + 1;
      expect(/kontynuować leczenie|była wystarczająca/.test(k.tytul), opis).toBe(status === 'pass' && !wPrzerwie && !nieodczytana);
      expect(k.tytul === PROG_PRZERWA, opis).toBe(status === 'pass' && wPrzerwie);
      if (status === 'fail-stop') expect(r.okno.tygodnieNaDawce, opis).toBeGreaterThanOrEqual(12);
      if (r.okno.pelnyOkres && status === 'lower-dose') {
        // „0 mg” jako ostatnia dawka: od trzeciej rundy poprawek tytuł mówi o przerwie, a nie o zmniejszeniu.
        const przerwa = r.okno.ostatniaDawka.mg === 0, co = przerwa ? 'przerwa' : 'pelny';
        licz[co] = (licz[co] || 0) + 1;
        if (przerwa) expect(k.tytul, opis).toBe(zakonczony ? 'Cykl zakończony — leczenie przerwano po pełnych 12 tyg.' : PRZERWA);
        else expect(k.tytul, opis).toMatch(zakonczony ? /^Cykl zakończony — dawkę .* zmniejszono po pełnych 12 tyg\.$/ : /^Dawkę .* zmniejszono — ocenia lekarz$/);
        expect(k.opis, opis).toMatch(/^(Pełne 12 tyg\. dawki|(16|28) tyg\. leczenia \() ?.* minęło /);
      }
      if (zakonczony && status !== 'wzrost') {
        // Bez zmiany bmiSDS tytuł jest ten sam co w trwającym cyklu (P-OTYLOSC-SAXENDA-18, reguła 3).
        if (!bezSds) expect(k.tytul, opis).toMatch(/^Cykl zakończony/);
        expect(k.opis, opis).not.toMatch(/Uzupełnij|Otwórz|Popraw|Poproś|Wpisz|Ocena po |Ocena nie wcześniej|liczy się od powrotu|ChPL nie zaleca/);
      } else if (!zakonczony) expect(k.tytul, opis).not.toMatch(/^Cykl zakończony/);
      expect(k.calosc, opis).not.toMatch(/undefined|NaN|null|Infinity/);
    }
    // Zestaw musi naprawdę zawierać każdy stan, inaczej ten test nic nie sprawdza.
    for (const s of ['pass', 'fail-stop', 'before-window', 'insufficient-data', 'lower-dose', 'wzrost', 'pelny', 'przerwa', 'passPrzerwa', 'failPrzerwa', 'odstawicDorosly', 'odstawicDziecko']) expect(licz[s] || 0, s).toBeGreaterThan(10);
    // Rzadkie w losowych cyklach („bez zmian” jako ostatnia dawka Wegovy); wszystkie zapisy i leki sprawdza OL-8 w otylosc-ocenia-lekarz.test.mjs.
    expect(licz.nieodczytana || 0, 'nieodczytana').toBeGreaterThan(0);
  }, 60_000);
});

// „Postępy” (tylko dorośli) stoją w Karcie obok pola oceny: ta sama data i ten sam powód, także na kartce do dokumentacji.
describe('P-OCENA-OD-DAWKI: Karta i „Postępy” mówią to samo', () => {
  const w = {};
  loadBrowserScript('vilda_postepy_doroslego.js', w);
  function postepy(punkty) {
    const ser = w.VildaPostepyDoroslego.scalSerie({ pomiary: [], punktyLeczenia: punkty });
    return w.VildaPostepyDoroslego.analizuj({ wiekMies: 40 * 12 + 11, punktyLeczenia: punkty, pomiary: ser.pomiary.map((c) => ({ ageMonthsTotal: c.wiekMies, weight: c.masa, height: c.wzrost, dateISO: c.dateISO })) }).punktDecyzyjny;
  }
  const pl = (iso) => iso.split('-').reverse().join('.'), zWielkiej = (t) => t[0].toUpperCase() + t.slice(1);
  it('1500 fikcyjnych cykli Saxendy: data i powód', () => {
    let ziarno = 20261224;
    const los = (n) => { ziarno = (ziarno * 1103515245 + 12345) % 2147483648; return Math.floor((ziarno / 2147483648) * n); };
    const DAWKI = ['', '', '0,6 mg', '1,8 mg', '2,4 mg', '3,0 mg', '3,0 mg / dobę', '3,0 mg', 'bez zmian', '30 mg', '0 mg'], licz = {};
    for (let i = 0; i < 1500; i++) {
      let dzien = 0;
      const wpisy = [[0, DAWKI[los(5)]]];
      for (let k = 1 + los(5); k > 0; k--) wpisy.push([dzien += 7 + los(80), los(3) ? wpisy[wpisy.length - 1][1] : DAWKI[los(DAWKI.length)]]);
      const koniec = los(4) === 0;
      const punkty = wpisy.map(([d, dose], k) => S(k === 0 ? 'start' : koniec && k === wpisy.length - 1 ? 'end' : 'continue', new Date(Date.UTC(2026, 0, 5) + d * 864e5).toISOString().slice(0, 10), dose, 100 - k * 0.5));
      const k = karta(punkty, punkty[punkty.length - 1].dateISO), pd = postepy(punkty), opis = JSON.stringify(wpisy) + (koniec ? ' koniec' : '');
      const zdanie = zWielkiej(pd.zdanieOceny.replace('Punktu oceny wg ChPL nie postawiono: ', '')), bezZakonczenia = k.opis.replace(/ Cykl zakończony .*$/, '');
      if (/^(Odpowiedź|Cykl zakończony — odpowiedź)/.test(k.tytul)) { expect(pd.dataISO, opis).not.toBeNull(); licz.ocena = (licz.ocena || 0) + 1; continue; }
      // „bez zmian” albo „0 mg” na wizycie oceny: Karta ma wynik, ale nie pisze „kontynuować” ani „odstawić”. „Postępy” znają termin.
      if (/^(Nie odczytano dawki|Próg (nie)?osiągnięty, leczenie przerwane)/.test(k.tytul)) { expect(pd.dataISO, opis).not.toBeNull(); licz.lekarz = (licz.lekarz || 0) + 1; continue; }
      const co = pd.nominalna ? 'najwczesniej' : pd.dataISO ? 'data' : pd.bezOsi;
      licz[co] = (licz[co] || 0) + 1;
      if (co === 'najwczesniej') expect(k.tytul, opis).toMatch(/^(Za wcześnie na ocenę|Za mało danych do oceny)$/);
      else if (co === 'data') expect(`${k.tytul} ${k.opis}`, opis).toContain(pl(pd.dataISO));
      else if (co === 'zakonczony-przed-oknem') expect(k.tytul, opis).toBe('Cykl zakończony przed oknem oceny');
      // Karta: „Dawkę 3,0 mg zmniejszono (ostatnia: …)”, „Postępy” po Zakończeniu: „… zmniejszono przed zakończeniem leczenia (ostatnia: …)”.
      else if (co === 'dawka-zmniejszona') expect(bezZakonczenia.startsWith(zdanie.replace(' przed zakończeniem leczenia', '')), `${opis}\n${bezZakonczenia}\n${zdanie}`).toBe(true);
      else if (co === 'dawka-nieczytelna') expect(bezZakonczenia, opis).toBe(zdanie);
      else if (co === 'dawka-nieaktualna') expect(bezZakonczenia, opis).toBe(zdanie.replace('we wpisach to', 'we wpisach:'));
      else if (co === 'dawka-nieosiagnieta') expect(bezZakonczenia.startsWith(zdanie) || bezZakonczenia.startsWith('Ostatnia dawka: '), `${opis}\n${bezZakonczenia}\n${zdanie}`).toBe(true);
      else expect([co, /^We wpisach( po Włączeniu)? nie ma dawki, /.test(bezZakonczenia)], opis).toEqual(['bez-dawek', true]);
    }
    for (const co of ['ocena', 'najwczesniej', 'data', 'zakonczony-przed-oknem', 'dawka-zmniejszona', 'dawka-nieczytelna', 'dawka-nieaktualna', 'dawka-nieosiagnieta', 'bez-dawek']) expect(licz[co] || 0, `${co}: ${JSON.stringify(licz)}`).toBeGreaterThan(8);
  }, 60_000);
});

describe('P-OCENA-OD-DAWKI: okno „+ Kontynuacja”', () => {
  /** Otwarte okno nowego wpisu z Karty: pola i podpowiedź pod wzrostem; `wpisz` zmienia pole jak lekarz. */
  function kontynuacja(punkty) {
    const K = srodowisko(), k = karta(punkty, '2026-10-12', K);
    k.r.tresc.querySelector('.vdo-add').click();
    const okno = K.doc.body.querySelector('.vdo-dialog'), pole = (id) => okno.querySelector(`#${id}`), info = pole('vdoHInfo');
    return {
      pole, podpowiedz: () => (info.hidden ? null : info.textContent),
      wpisz: (pola, zdarzenie = 'input') => Object.entries(pola).forEach(([id, v]) => { pole(id).value = v; pole(id).dispatch(zdarzenie); }),
    };
  }
  const MASA = { vdoW: '87,0' };

  it('okno trwa od 12 tygodni dawki z wpisów: przed tą datą nie prosi o wzrost, od niej — tak', () => {
    const o = kontynuacja(CZTERY_TYG);
    expect(o.pole('vdoDose').value).toBe('2,4 mg');
    o.wpisz({ ...MASA, vdoDate: '2026-09-13' });
    expect(o.podpowiedz()).toBeNull();
    o.wpisz({ vdoDate: '2026-09-14' });
    expect(o.podpowiedz()).toBe('Trwa okno oceny ChPL (od 14.09.2026). Ostatni wzrost: 165 cm z 20.07.2026 — przed oknem. Wpisz wzrost, jeśli pacjent go zmierzył; bez niego ocena odpowiedzi poczeka.');
    o.wpisz({ vdoH: '165,5' });
    expect(o.podpowiedz(), 'wzrost wpisany').toBeNull();
  });

  it('podpowiedź odświeża się po samej zmianie dawki (dotąd dopiero po dacie, masie albo wzroście)', () => {
    const o = kontynuacja([CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('continue', '2026-08-17', '1,7 mg', 87.5)]);
    // B: niższą dawkę potwierdza wpis z dawką, dlatego środkowa wizyta ma tu 1,7 mg, a nie puste pole (do 2026-12-24).
    expect(o.pole('vdoDose').value).toBe('1,7 mg');
    o.wpisz({ ...MASA, vdoDate: '2026-10-12' });
    const NISKA = 'Dawka 1,7 mg we wpisach od 30.03.2026 — odpowiedź ocenia lekarz. Zmiana BMI liczy się z wpisu 17.08.2026 (ostatni ze wzrostem). Wpisz wzrost, jeśli pacjent go zmierzył.';
    const przed = o.podpowiedz();
    o.wpisz({ vdoDose: '2,4 mg' });
    expect(o.podpowiedz(), 'pierwszy wpis z pełną dawką — ocena dopiero za 12 tyg.').toBeNull();
    o.wpisz({ vdoDose: '1,7 mg' }, 'change');
    expect([o.podpowiedz(), przed]).toEqual([NISKA, NISKA]);
  });

  it('niższej dawki nic nie potwierdza: bez podpowiedzi, dopóki lekarz nie wpisze dawki', () => {
    const o = kontynuacja([CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('continue', '2026-08-17', '', 87.5)]);
    o.wpisz({ ...MASA, vdoDate: '2026-10-12' });
    expect(o.podpowiedz()).toBeNull();
    o.wpisz({ vdoDose: '1,7 mg' });
    expect(o.podpowiedz()).toMatch(/^Dawka 1,7 mg we wpisach od 30\.03\.2026 — odpowiedź ocenia lekarz\. /);
  });

  it('niższa dawka bez wzrostu, z którego da się liczyć: prosi o wzrost i mówi, po co', () => {
    const PO = 'Wpisz wzrost, jeśli pacjent go zmierzył; bez niego nie da się policzyć obecnej zmiany BMI.';
    const zWzrostem = (height) => {
      const o = kontynuacja([CZTERY_TYG[0], W('continue', '2026-06-22', '1,7 mg', 88, { height })]);
      o.wpisz({ ...MASA, vdoDate: '2026-10-12' });
      return o.podpowiedz();
    };
    expect(zWzrostem(null)).toBe(`Dawka 1,7 mg we wpisach od 22.06.2026 — odpowiedź ocenia lekarz. Po Włączeniu nie zapisano wzrostu. ${PO}`);
    expect(zWzrostem(165), 'wzrost z początku tej dawki').toBe(`Dawka 1,7 mg we wpisach od 22.06.2026 — odpowiedź ocenia lekarz. Ostatni wzrost: 165 cm z 22.06.2026. ${PO}`);
  });

  // Próg osiągnięty: Karta pisze „kontynuować leczenie”, więc okno nie może mówić „odpowiedź ocenia lekarz”.
  it('niższa dawka i próg już osiągnięty: podpowiedź mówi o ocenie wg ChPL, a nie o niższej dawce', () => {
    const wpisy = (masa) => [CZTERY_TYG[0], W('continue', '2026-03-30', '1,7 mg', 88), W('continue', '2026-08-17', '1,7 mg', masa)];
    const podpowiedz = (masa) => { const o = kontynuacja(wpisy(masa)); o.wpisz({ ...MASA, vdoDate: '2026-10-12' }); return o.podpowiedz(); };
    expect(podpowiedz(84.6), 'BMI −6%').toBe('Ocena odpowiedzi wg ChPL liczy się z wpisu 17.08.2026 (ostatni ze wzrostem). Wpisz wzrost, jeśli pacjent go zmierzył.');
    expect(podpowiedz(87.3), 'BMI −3%').toBe('Dawka 1,7 mg we wpisach od 30.03.2026 — odpowiedź ocenia lekarz. Zmiana BMI liczy się z wpisu 17.08.2026 (ostatni ze wzrostem). Wpisz wzrost, jeśli pacjent go zmierzył.');
    const poZapisie = (masa) => karta([...wpisy(masa), W('continue', '2026-10-12', '1,7 mg', 87, { height: null })], '2026-10-12').tytul;
    expect([poZapisie(84.6), poZapisie(87.3)]).toEqual(['Odpowiedź wystarczająca — kontynuować leczenie', 'Dawki 2,4 mg nie osiągnięto — ocenia lekarz']);
  });

  it('dawka zmniejszana na tej wizycie, bez wzrostu z okna: podpowiedź mówi, czego bez niego zabraknie', () => {
    const o = kontynuacja(PELNY.slice(0, 2)), OKNO = 'Trwa okno oceny ChPL (od 20.07.2026). Ostatni wzrost: 165 cm z 27.04.2026 — przed oknem. Wpisz wzrost, jeśli pacjent go zmierzył; bez niego ';
    o.wpisz({ ...MASA, vdoDate: '2026-08-03' });
    expect(o.podpowiedz()).toBe(`${OKNO}ocena odpowiedzi poczeka.`);
    o.wpisz({ vdoDose: '1,7 mg' });
    expect(o.podpowiedz()).toBe(`${OKNO}nie da się policzyć wyniku 12 tyg. dawki 2,4 mg.`);
  });

  it('dorosły na Saxendzie: ocena z masy, bez podpowiedzi o wzroście', () => {
    const o = kontynuacja([SAX_START, S('continue', '2026-02-02', '3,0 mg', 110)]);
    o.wpisz({ ...MASA, vdoDate: '2026-06-22' });
    expect(o.podpowiedz()).toBeNull();
  });
});
