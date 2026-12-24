import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OCENA-OD-DAWKI (Z32, przyjęte przez właściciela 2026-12-23) — część „Postępy” dorosłego i kartka do dokumentacji.
// Do Z32 znacznik oceny wg ChPL stał u każdego pacjenta na Saxendzie w 16. tygodniu, z dopiskiem o „nominalnym czasie
// zwiększania dawki”. Teraz stoi w dniu z `oknoOceny` (obesity_response_criteria.js) — tym samym, który podaje Karta —
// a gdy tego dnia nie ma, panel i kartka mówią jednym zdaniem dlaczego. Kartka dla pacjenta nie mówi o ocenie nic.
//
// Testy wołają prawdziwe `scalSerie` → `analizuj`, `buildHtml`, `legendaMasy` i `buildDokument`. Dane wyłącznie FIKCYJNE.

const okno = loadBrowserScript('vilda_postepy_doroslego_wydruk.js', {});
const { VildaPostepyDoroslego: P, VildaPostepyDoroslegoUI: U, VildaPostepyDoroslegoWydruk: W, ObesityResponseCriteria: K } = okno;

const START = '2026-01-05';
const SAXENDA = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)' };
const MYSIMBA = { drug: 'Mysimba (naltrekson/bupropion) – tabl.', substance: 'Naltrekson/bupropion' };
const dzien = (n) => new Date(Date.parse(`${START}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const pl = (iso) => iso.split('-').reverse().join('.');

/** Cykl z wpisów [dzień leczenia, dawka, masa, typ?]. Wiek w konwencji monitora: lata + reszta miesięcy. */
function cykl(wpisy, lek = SAXENDA) {
  return wpisy.map(([d, dose, weight, type], i) => ({
    id: `p${i}`, type: type || (i ? 'continue' : 'start'), dateISO: d == null ? '' : dzien(d),
    ageYears: 40, ageMonths: d == null ? i * 3 : Math.floor(d / 30.4375), weight, height: 170, dose, ...lek,
  }));
}
/** To samo wywołanie co panel „Postępy” Karty (vilda_auth_ui.js): scalona seria + surowe punkty leczenia. */
function postepy(punkty) {
  const ser = P.scalSerie({ pomiary: [], punktyLeczenia: punkty });
  return P.analizuj({
    wiekMies: 40 * 12 + 11,
    pomiary: ser.pomiary.map((c) => ({ ageMonthsTotal: c.wiekMies, weight: c.masa, height: c.wzrost, dateISO: c.dateISO })),
    punktyLeczenia: punkty,
  });
}
const kryterium = K.getCriterion(SAXENDA.drug, SAXENDA.substance, 40);

/** Cały tekst dokumentu pdfmake, niezależnie od zagnieżdżenia. */
function tekstem(w) {
  if (w == null) return '';
  if (typeof w !== 'object') return String(w);
  const czesci = Array.isArray(w) ? w : [w.text, w.stack, w.columns, w.content, w.table && w.table.body];
  return czesci.map(tekstem).join(' ').replace(/\s+/g, ' ');
}
function svgi(w, out = []) {
  if (Array.isArray(w)) w.forEach((x) => svgi(x, out));
  else if (w && typeof w === 'object') { if (typeof w.svg === 'string') out.push(w.svg); Object.values(w).forEach((x) => typeof x === 'object' && svgi(x, out)); }
  return out;
}
const kartka = (m, wariant) => W.buildDokument(m, { wariant, pacjent: 'Fikcyjna Osoba', wiekLat: 40, dataWydruku: '2026-12-23' });
const panel = (m) => U.buildHtml(m).replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const legenda = (m) => U.legendaMasy(m).map((l) => l.tekst).filter((t) => /ocena wg ChPL|zwiększanie dawki/.test(t));
const kamien = (m) => m.kamienie.filter((k) => k.typ === 'punkt-chpl').map((k) => [k.tydzien, k.dateISO, k.opis]);
const ZNACZNIK = 'stroke-dasharray="2 3"';
const xZnacznika = (svg) => Number(/<line x1="([\d.]+)"[^>]*stroke-dasharray="2 3"/.exec(svg)?.[1] ?? NaN);
const xWizyt = (svg) => [...svg.matchAll(/<circle cx="([\d.]+)" cy="[\d.]+" r="[\d.]+" fill="[^"]+" stroke="#fff"/g)].map((m) => Number(m[1]));

describe('Znacznik oceny stoi w dniu z oknoOceny', () => {
  // [opis, wpisy, dzień oceny, tydzień w podpisach, koniec pasa w tygodniach, zdanie, legenda]
  it.each([
    ['schemat ChPL: 3,0 mg od 4. tygodnia — jak dotąd 16. tydzień',
      [[0, '0,6 mg', 100], [28, '3,0 mg / dobę', 98], [112, '3,0 mg / dobę', 96]], 112, 16, 4,
      'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (02.02.2026).',
      ['zwiększanie dawki (0–4 tydz.)', 'ocena wg ChPL od 27.04.2026 (16. tydz.)']],
    ['dawkę zwiększano 12 tygodni (dotąd znacznik w 16. tygodniu)',
      [[0, '0,6 mg', 100], [28, '1,8 mg', 98], [84, '3,0 mg', 97], [112, '3,0 mg', 96]], 168, 24, 12,
      'Punkt oceny wg ChPL: 22.06.2026, 24. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (30.03.2026).',
      ['zwiększanie dawki (0–12 tydz.)', 'ocena wg ChPL od 22.06.2026 (24. tydz.)']],
    ['3,0 mg od 31. dnia: dzień 115., a nie zaokrąglony tydzień',
      [[0, '0,6 mg', 100], [31, '3,0 mg', 98], [115, '3,0 mg', 96]], 115, 16, 31 / 7,
      'Punkt oceny wg ChPL: 30.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (05.02.2026).',
      ['zwiększanie dawki (0–4 tydz.)', 'ocena wg ChPL od 30.04.2026 (16. tydz.)']],
    ['3,0 mg już przy Włączeniu: termin wyznacza schemat, pasa nie ma',
      [[0, '3,0 mg', 100], [56, '3,0 mg', 97]], 112, 16, null,
      'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia (4 tyg. zwiększania dawki wg ChPL + 12 tyg.).',
      ['ocena wg ChPL od 27.04.2026 (16. tydz.)']],
    ['3,0 mg od 2. tygodnia: termin wyznacza schemat, pas do 2. tygodnia',
      [[0, '0,6 mg', 100], [14, '3,0 mg', 99], [56, '3,0 mg', 97]], 112, 16, 2,
      'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia (4 tyg. zwiększania dawki wg ChPL + 12 tyg.).',
      ['zwiększanie dawki (0–2 tydz.)', 'ocena wg ChPL od 27.04.2026 (16. tydz.)']],
    ['powrót do 3,0 mg: liczy się od powrotu, a okres przed nim nie jest „zwiększaniem dawki”',
      [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [56, '2,4 mg', 97], [84, '3,0 mg', 96], [112, '3,0 mg', 96]], 168, 24, null,
      'Punkt oceny wg ChPL: 22.06.2026, 24. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (30.03.2026).',
      ['ocena wg ChPL od 22.06.2026 (24. tydz.)']],
    ['dawka zmniejszona na wizycie oceny: znacznik zostaje, bo 12 tygodni minęło przed nią',
      [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [168, '2,4 mg', 95]], 112, 16, 4,
      'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (02.02.2026).',
      ['zwiększanie dawki (0–4 tydz.)', 'ocena wg ChPL od 27.04.2026 (16. tydz.)']],
    // A (kontrola z 2026-12-24): na wpisie po zmniejszeniu znacznik znikał, choć 12 tygodni minęło 27.04.2026.
    ['dawka zmniejszona po pełnych 12 tygodniach, kolejna wizyta: znacznik zostaje w tym samym dniu',
      [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [168, '2,4 mg', 95], [196, '2,4 mg', 95]], 112, 16, 4,
      'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (02.02.2026).',
      ['zwiększanie dawki (0–4 tydz.)', 'ocena wg ChPL od 27.04.2026 (16. tydz.)']],
    ['zakończono po zmniejszeniu dawki z pełnych 12 tygodni',
      [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [140, '2,4 mg', 97], [168, '2,4 mg', 97, 'end']], 112, 16, 4,
      'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (02.02.2026).',
      ['zwiększanie dawki (0–4 tydz.)', 'ocena wg ChPL od 27.04.2026 (16. tydz.)']],
    ['3,0 mg od Włączenia, zmniejszone po terminie ze schematu',
      [[0, '3,0 mg', 100], [140, '0 mg', 97], [168, '', 97]], 112, 16, null,
      'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia (4 tyg. zwiększania dawki wg ChPL + 12 tyg.).',
      ['ocena wg ChPL od 27.04.2026 (16. tydz.)']],
    // Pełnych 12 tygodni minęło, choć dawkę zmniejszono przed 16. tygodniem: ten sam dzień podaje Karta (trzecia runda poprawek, 2026-12-24).
    ['3,0 mg od Włączenia, zmniejszone w 13. tygodniu, przed terminem ze schematu',
      [[0, '3,0 mg', 100], [91, '2,4 mg', 97], [126, '2,4 mg', 97]], 84, 12, null,
      'Punkt oceny wg ChPL: 30.03.2026, 12. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (05.01.2026).',
      ['ocena wg ChPL od 30.03.2026 (12. tydz.)']],
    ['Zakończenie z „0 mg” po oknie oceny',
      [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [168, '0 mg', 97, 'end']], 112, 16, 4,
      'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (02.02.2026).',
      ['zwiększanie dawki (0–4 tydz.)', 'ocena wg ChPL od 27.04.2026 (16. tydz.)']],
  ])('%s', (_opis, wpisy, dzienOceny, tydzien, pas, zdanie, leg) => {
    const punkty = cykl(wpisy), m = postepy(punkty), pd = m.punktDecyzyjny;
    expect(pd.dataISO).toBe(dzien(dzienOceny));
    expect(pd.dataISO, 'ta sama data co w Karcie').toBe(K.punktOceny(kryterium, punkty).okno.oknoOdISO);
    expect(pd.tydzienDokladny * 7).toBeCloseTo(dzienOceny, 9);
    expect(pd.tydzienOdOdniesienia).toBe(tydzien);
    expect(pd.nominalna).toBe(false);
    expect(pd.bezOsi).toBeUndefined();
    if (pas == null) expect(pd.zwiekszanieTyg).toBeNull(); else expect(pd.zwiekszanieTyg).toBeCloseTo(pas, 9);
    expect(pd.zdanieOceny).toBe(zdanie);
    expect(legenda(m)).toEqual(leg);
    expect(kamien(m)).toEqual([[tydzien, dzien(dzienOceny), 'Punkt oceny odpowiedzi wg ChPL.']]);
    expect(panel(m)).toContain(zdanie);
    expect(U.wykresMasy(m, {}).includes('zwiększanie dawki'), 'pas na wykresie').toBe(pas != null);
    const druk = tekstem(kartka(m, 'kliniczny').content);
    expect(druk).toContain(zdanie);
    expect(druk).toContain(`${tydzien}. tydz. · ${pl(dzien(dzienOceny))} Punkt oceny odpowiedzi wg ChPL.`);
  });

  it('pierwsze 4 tygodnie leczenia: najwcześniejszy termin wg schematu, nazwany „najwcześniej”', () => {
    const zdanie = 'Punkt oceny wg ChPL: najwcześniej 27.04.2026, 16. tydzień leczenia — po 12 tyg. stosowania dawki 3,0 mg.';
    for (const drugi of [[14, '1,2 mg', 99], [28, '2,4 mg', 99]]) {
      const m = postepy(cykl([[0, '0,6 mg', 100], drugi])), pd = m.punktDecyzyjny;
      expect(pd).toMatchObject({ tydzienOdOdniesienia: 16, tydzienDokladny: 16, dataISO: '2026-04-27', nominalna: true, zwiekszanieTyg: 4, zdanieOceny: zdanie });
      expect(legenda(m)).toEqual(['zwiększanie dawki wg ChPL (0–4 tydz.)', 'ocena wg ChPL najwcześniej 27.04.2026 (16. tydz.)']);
      expect(kamien(m)).toEqual([[16, '2026-04-27', 'Punkt oceny odpowiedzi wg ChPL (najwcześniej).']]);
      expect(panel(m)).toContain(zdanie);
      expect(tekstem(kartka(m, 'kliniczny').content)).toContain(zdanie);
    }
    // dzień później (5. tydzień) bez 3,0 mg — termin nie jest już znany
    expect(postepy(cykl([[0, '0,6 mg', 100], [29, '2,4 mg', 99]])).punktDecyzyjny).toMatchObject({ tydzienOdOdniesienia: null, bezOsi: 'dawka-nieosiagnieta' });
  });

  it('wizyta z dnia oceny stoi na wykresie dokładnie przy znaczniku, a dzień wcześniejsza — przed nim', () => {
    const wDniu = postepy(cykl([[0, '0,6 mg', 100], [31, '3,0 mg', 98], [115, '3,0 mg', 96]]));
    const przed = postepy(cykl([[0, '0,6 mg', 100], [31, '3,0 mg', 98], [114, '3,0 mg', 96]]));
    for (const wariant of ['szeroki', 'waski']) {
      const a = U.wykresMasy(wDniu, { wariant }), b = U.wykresMasy(przed, { wariant });
      expect(xWizyt(a)[2]).toBe(xZnacznika(a));
      expect(xWizyt(b)[2]).toBeLessThan(xZnacznika(b));
    }
    // kartka pacjenta nie ma znacznika, więc wizyty zostają w pełnych tygodniach: 0, 4, 16
    const x = xWizyt(svgi(kartka(wDniu, 'pacjent').content)[0]);
    expect((x[1] - x[0]) / (x[2] - x[0])).toBeCloseTo(4 / 16, 3);
  });
});

describe('Bez znacznika: jedno zdanie na każdy powód', () => {
  const BEZ = 'Punktu oceny wg ChPL nie postawiono: ';
  it.each([
    ['dawki 3,0 mg nie osiągnięto (przypadek 4)', 'dawka-nieosiagnieta',
      [[0, '0,6 mg', 100], [28, '1,2 mg', 98], [70, '1,8 mg', 97.5], [112, '2,4 mg / dobę', 96]],
      'we wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg). Ocena po 12 tyg. stosowania dawki 3,0 mg.'],
    ['3,0 mg z dopiskiem przez 8 tygodni, potem 2,4 mg: bez „nie ma dawki 3,0 mg”', 'dawka-nieosiagnieta',
      [[0, '0,6 mg', 100], [28, '3,0 mg, nudności', 99], [84, '2,4 mg', 98], [112, '2,4 mg', 97]],
      'nie odczytano dawki „3,0 mg, nudności” z wpisu 02.02.2026. Ostatnia dawka: 2,4 mg. Ocena po 12 tyg. stosowania dawki 3,0 mg.'],
    // Do 2026-12-24 przykład miał 20 tygodni pełnej dawki; taki cykl zachowuje teraz znacznik (tabela wyżej), więc tu jest 8 tygodni.
    ['dawkę zmniejszono przed upływem 12 tygodni', 'dawka-zmniejszona',
      [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [84, '2,4 mg', 95], [196, '2,4 mg', 95]],
      'dawkę 3,0 mg zmniejszono (ostatnia: 2,4 mg). 12 tyg. liczy się od powrotu do dawki 3,0 mg.'],
    ['puste dawki', 'bez-dawek', [[0, '', 100], [56, '', 97]],
      'we wpisach nie ma dawki. Uzupełnij dawkę we wpisach leczenia.'],
    ['dawkę ma tylko Włączenie', 'bez-dawek', [[0, '0,6 mg', 100], [140, '', 97]],
      'we wpisach po „Włączeniu” nie ma dawki. Uzupełnij dawkę we wpisach leczenia.'],
    ['dawka nieczytelna', 'dawka-nieczytelna', [[0, '0,6 mg', 100], [28, '1,8 → 3,0 mg', 98], [140, '1,8 → 3,0 mg', 97]],
      'nie odczytano dawki „1,8 → 3,0 mg” z wpisu 25.05.2026. Wpisz samą dawkę z „mg”, bez dopisków; przerwę w leczeniu jako „0 mg”.'], // C: to samo zdanie co w Karcie
    ['nieczytelna dawka w okresie, po którym dawkę zmniejszono', 'dawka-nieczytelna', [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [70, 'bez zmian', 98], [168, '2,4 mg', 97], [196, '2,4 mg', 97]],
      'nie odczytano dawki „bez zmian” z wpisu 16.03.2026. Wpisz samą dawkę z „mg”, bez dopisków; przerwę w leczeniu jako „0 mg”.'],
    ['jak wyżej, już na wizycie, na której dawkę zmniejszono', 'dawka-nieczytelna', [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [70, 'bez zmian', 98], [168, '2,4 mg', 97]],
      'nie odczytano dawki „bez zmian” z wpisu 16.03.2026. Wpisz samą dawkę z „mg”, bez dopisków; przerwę w leczeniu jako „0 mg”.'],
    // Do trzeciej rundy poprawek przy „30 mg” stała rada o dopiskach; Karta mówiła już, że takiej dawki nie ma w ChPL.
    ['dawka, której nie ma w ChPL', 'dawka-nieczytelna', [[0, '0,6 mg', 100], [28, '30 mg', 98], [140, '30 mg', 97]],
      'dawki „30 mg” z wpisu 25.05.2026 nie ma w ChPL. Sprawdź liczbę.'],
    ['jak wyżej, leczenie zakończono: bez rady', 'dawka-nieczytelna', [[0, '0,6 mg', 100], [28, '30 mg', 98], [140, '', 97, 'end']],
      'dawki „30 mg” z wpisu 02.02.2026 nie ma w ChPL.'],
    // „0 mg” to przerwa, a nie zmniejszenie dawki — jak w Karcie.
    ['leczenie przerwano przed upływem 12 tygodni', 'dawka-zmniejszona', [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [84, '0 mg', 95], [196, '0 mg', 95]],
      'leczenie przerwano (ostatnia dawka: 0 mg). 12 tyg. liczy się od powrotu do dawki 3,0 mg.'],
    ['jak wyżej, potem Zakończenie', 'dawka-zmniejszona', [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [84, '0 mg', 95], [168, '', 95, 'end']],
      'leczenie przerwano (ostatnia dawka: 0 mg z 30.03.2026).'],
    ['dawka sprzed 12 tygodni, potem same puste pola', 'dawka-nieaktualna', [[0, '0,6 mg', 100], [28, '1,8 mg', 98], [84, '', 97], [140, '', 97]],
      'ostatnia dawka we wpisach to 1,8 mg z 02.02.2026. Uzupełnij dawkę w późniejszych wpisach.'],
    ['puste pole 4 tygodnie po ostatniej dawce', 'dawka-nieosiagnieta', [[0, '0,6 mg', 100], [112, '1,8 mg', 98], [140, '', 97]],
      'we wpisach nie ma dawki 3,0 mg (ostatnia: 1,8 mg z 27.04.2026). Ocena po 12 tyg. stosowania dawki 3,0 mg.'],
    ['wpis z dawką nie ma daty', 'bez-daty', [[0, '0,6 mg', 100], [null, '3,0 mg', 98], [140, '3,0 mg', 97]],
      'nie każdy wpis leczenia ma datę, więc nie wiadomo, od kiedy liczyć 12 tyg. dawki 3,0 mg. Uzupełnij datę wpisu.'],
    // G: „nie wiadomo, od kiedy liczyć” przeczyło ocenie w Karcie, która zna 12 tygodni z wieku pacjenta. Brakuje tylko dnia na osi.
    ['żaden wpis nie ma daty, choć z wieku 12 tygodni minęło', 'bez-daty', [[null, '0,6 mg', 100], [null, '3,0 mg', 98], [null, '3,0 mg', 97], [null, '3,0 mg', 96]],
      'nie każdy wpis leczenia ma datę, więc nie da się wskazać dnia na wykresie. Z wieku pacjenta wynika, że 12 tyg. dawki 3,0 mg już minęło. Uzupełnij datę wpisu.'],
    ['jak wyżej, cykl zakończony: bez prośby', 'bez-daty', [[null, '0,6 mg', 100], [null, '3,0 mg', 98], [null, '3,0 mg', 97], [null, '3,0 mg', 96, 'end']],
      'nie każdy wpis leczenia ma datę, więc nie da się wskazać dnia na wykresie. Z wieku pacjenta wynika, że 12 tyg. dawki 3,0 mg już minęło.'],
    ['bez dat, dawka zmniejszona po pełnych 12 tygodniach', 'bez-daty', [[null, '0,6 mg', 100], [null, '3,0 mg', 98], [null, '3,0 mg', 97], [null, '2,4 mg', 96], [null, '2,4 mg', 96]],
      'nie każdy wpis leczenia ma datę, więc nie da się wskazać dnia na wykresie. Z wieku pacjenta wynika, że 12 tyg. dawki 3,0 mg już minęło. Uzupełnij datę wpisu.'],
    ['zakończono przed terminem oceny', 'zakonczony-przed-oknem', [[0, '0,6 mg', 100], [84, '3,0 mg', 98], [112, '3,0 mg', 97, 'end']],
      'leczenie zakończono przed terminem oceny (22.06.2026).'],
    ['zakończono bez 3,0 mg', 'dawka-nieosiagnieta', [[0, '0,6 mg', 100], [28, '1,8 mg', 98], [168, '2,4 mg', 97, 'end']],
      'we wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg).'],
    ['zakończono w 3. tygodniu', 'dawka-nieosiagnieta', [[0, '0,6 mg', 100], [21, '1,2 mg', 99, 'end']],
      'we wpisach nie ma dawki 3,0 mg (ostatnia: 1,2 mg).'],
    // 16 tygodni pełnej dawki z poprzedniej wersji tego przykładu zachowuje znacznik (tabela wyżej); tu jest 8.
    ['zakończono po zmniejszeniu dawki', 'dawka-zmniejszona', [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [84, '2,4 mg', 97], [168, '2,4 mg', 97, 'end']],
      'dawkę 3,0 mg zmniejszono przed zakończeniem leczenia (ostatnia: 2,4 mg).'],
    ['zakończono bez dawki w Zakończeniu', 'dawka-nieosiagnieta', [[0, '0,6 mg', 100], [28, '1,8 mg', 98], [168, '', 97, 'end']],
      'we wpisach nie ma dawki 3,0 mg (ostatnia: 1,8 mg z 02.02.2026).'],
    ['zakończono z pustymi dawkami', 'bez-dawek', [[0, '', 100], [280, '', 97, 'end']], 'we wpisach nie ma dawki.'],
  ])('%s', (_opis, powod, wpisy, zdanie) => {
    const m = postepy(cykl(wpisy)), pd = m.punktDecyzyjny;
    expect(pd).toMatchObject({
      jest: true, tygodnie: 12, progPct: 5, bezOsi: powod, zdanieOceny: BEZ + zdanie,
      tydzienOdOdniesienia: null, tydzienDokladny: null, dataISO: null, nominalna: false, zwiekszanieTyg: null,
    });
    expect(kamien(m)).toEqual([]);
    expect(legenda(m)).toEqual([]);
    const html = U.buildHtml(m), druk = kartka(m, 'kliniczny');
    expect(html).not.toContain(ZNACZNIK);
    expect(panel(m)).toContain(BEZ + zdanie);
    // Czcionka kartki nie ma strzałki, więc wydruk zamienia ją na „»” jak w każdym innym tekście.
    expect(tekstem(druk.content)).toContain((BEZ + zdanie).replace('→', '»'));
    expect(svgi(druk.content).join('')).not.toMatch(/stroke-dasharray="2 3"|zwiększanie dawki/);
    for (const tekst of [panel(m), tekstem(druk.content)]) expect(tekst.match(/Punktu? oceny wg ChPL/g), 'jedno zdanie, nie dwa').toHaveLength(1);
  });

  it('dopisana dawka stawia znacznik — panel rysuje się od nowa po zapisie wpisu', () => {
    const puste = cykl([[0, '0,6 mg', 100], [84, '', 97], [112, '', 96]]);
    expect(postepy(puste).punktDecyzyjny.bezOsi).toBe('bez-dawek');
    expect(postepy(puste.map((p, i) => (i === 1 ? { ...p, dose: '3,0 mg' } : p))).punktDecyzyjny.dataISO).toBe(dzien(168));
  });

  it('tekst dawki z wpisu jest escapowany w panelu', () => {
    const m = postepy(cykl([[0, '0,6 mg', 100], [140, '<b>3</b> mg', 97]]));
    expect(m.punktDecyzyjny.bezOsi).toBe('dawka-nieczytelna');
    expect(U.buildHtml(m)).toContain('„&lt;b&gt;3&lt;/b&gt; mg”');
  });
});

describe('Pierwszeństwo dotychczasowych powodów i leki spoza zmiany', () => {
  const PO_SCHEMACIE = [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [112, '3,0 mg', 96]];
  it.each([
    ['dwie wersje wpisu', (p) => p.map((x, i) => (i === 1 ? { ...x, dziennik: { konflikt: true } } : x)), 'konflikt-wersji-wpisu'],
    ['dwa Włączenia bez Zakończenia', (p) => p.map((x, i) => (i === 1 ? { ...x, type: 'start' } : x)), 'niezgodny-zapis-cyklu'],
    ['Włączenie bez masy', (p) => p.map((x, i) => (i ? x : { ...x, weight: null })), 'brak-punktu-wlaczenia'],
  ])('%s: dotychczasowe zdanie, bez zdania o terminie oceny', (_opis, zmien, kod) => {
    const m = postepy(zmien(cykl(PO_SCHEMACIE)));
    expect(m.punktDecyzyjny).toMatchObject({
      bezOsi: kod, tydzienOdOdniesienia: null, tydzienDokladny: null, dataISO: null, nominalna: false, zwiekszanieTyg: null, zdanieOceny: '',
    });
    expect(m.ostrzezenia).toHaveLength(1);
    expect(panel(m)).not.toMatch(/Punkt oceny wg ChPL:|Punktu oceny wg ChPL nie postawiono: (we wpisach|dawkę|nie )/);
    expect(U.buildHtml(m)).not.toContain(ZNACZNIK);
  });

  it('Mysimba bez zmian: 16. tydzień od Włączenia, bez daty i bez zdania', () => {
    const m = postepy(cykl([[0, '1 tabl.', 100], [50, '2 × 2 tabl.', 96]], MYSIMBA));
    expect(m.punktDecyzyjny).toMatchObject({
      jest: true, kotwica: 'start', tydzienOdOdniesienia: 16, tydzienDokladny: 16, dataISO: null, nominalna: false, zwiekszanieTyg: null, zdanieOceny: '',
    });
    expect(legenda(m)).toEqual(['ocena wg ChPL (16. tydz.)']);
    expect(kamien(m)).toEqual([[16, null, 'Punkt oceny odpowiedzi wg ChPL.']]);
    // wizyta z 50. dnia (7,1 tyg.) stoi jak dotąd w pełnym 7. tygodniu
    const svg = U.wykresMasy(m, {}), x = xWizyt(svg);
    expect((x[1] - x[0]) / (xZnacznika(svg) - x[0])).toBeCloseTo(7 / 16, 3);
  });

  it('bez punktów cyklu `punktDecyzyjny` podaje najwcześniejszy termin wg schematu i nie zmyśla daty', () => {
    expect(P.punktDecyzyjny('Saxenda', '', 40)).toMatchObject({
      tydzienOdOdniesienia: 16, dataISO: null, nominalna: true, zwiekszanieTyg: 4,
      zdanieOceny: 'Punkt oceny wg ChPL: najwcześniej 16. tydzień leczenia — po 12 tyg. stosowania dawki podtrzymującej.',
    });
  });

  it('dawki z poprzedniego cyklu się nie liczą', () => {
    const m = postepy([
      ...cykl([[0, '0,6 mg', 100], [28, '3,0 mg', 98], [140, '3,0 mg', 97, 'end']]),
      ...cykl([[200, '0,6 mg', 99, 'start'], [260, '1,8 mg', 97]]).map((p) => ({ ...p, id: `${p.id}-2` })),
    ]);
    expect(m.cykl).toMatchObject({ numer: 2, liczba: 2, niezgodnosci: [] });
    expect(m.punktDecyzyjny).toMatchObject({ bezOsi: 'dawka-nieosiagnieta', dataISO: null });
  });
});

describe('Kartka dla pacjenta', () => {
  it('nie ma znacznika, kamienia ani zdania o ocenie — przy żadnym stanie dawki', () => {
    for (const wpisy of [
      [[0, '0,6 mg', 100], [28, '3,0 mg', 98], [112, '3,0 mg', 96]],
      [[0, '0,6 mg', 100], [14, '1,2 mg', 99]],
      [[0, '0,6 mg', 100], [112, '2,4 mg', 96]],
      [[0, '', 100], [112, '', 96]],
      [[0, '0,6 mg', 100], [84, '3,0 mg', 98], [112, '3,0 mg', 97, 'end']],
    ]) {
      const d = kartka(postepy(cykl(wpisy)), 'pacjent');
      expect(tekstem(d.content)).not.toMatch(/ChPL|dawk/i);
      expect(svgi(d.content).join('')).not.toContain(ZNACZNIK);
    }
  });
});

describe('Losowe cykle: „Postępy” i Karta mają tę samą datę oceny', () => {
  it('3000 fikcyjnych cykli', () => {
    let ziarno = 20261223;
    const los = (n) => { ziarno = (ziarno * 1103515245 + 12345) % 2147483648; return Math.floor((ziarno / 2147483648) * n); };
    const DAWKI = ['', '0,6 mg', '1,2 mg', '1,8 mg / dobę', '2,4 mg', '3,0 mg', '3,0 mg / dobę', '3 mg', '3.0', 'bez zmian', '30 mg', '0 mg'];
    const licznik = { data: 0, najwczesniej: 0, brak: 0, pelny: 0 }, powody = {};
    for (let n = 0; n < 3000; n++) {
      let d = 0;
      const wpisy = [[0, DAWKI[los(4)], 100]];
      for (let i = los(6) + 1; i > 0; i--) wpisy.push([d += 1 + los(60), DAWKI[los(DAWKI.length)], 90 + los(10)]);
      if (los(4) === 0) wpisy.push([d + 1 + los(60), '', 95, 'end']);
      const punkty = cykl(wpisy), m = postepy(punkty), pd = m.punktDecyzyjny, O = K.oknoOceny(kryterium, punkty), opis = JSON.stringify(wpisy);
      const zakonczony = punkty[punkty.length - 1].type === 'end';
      if (O.otwarte || O.pelnyOkres || (O.powod === 'niepelne-tygodnie' && !zakonczony)) {
        licznik.data++;
        if (O.pelnyOkres) licznik.pelny++;
        expect([pd.dataISO, pd.nominalna, pd.bezOsi], opis).toEqual([O.oknoOdISO, false, undefined]);
        // miejsce na osi to dokładnie ten dzień, a pas nie sięga dalej niż pierwszy wpis z 3,0 mg
        expect(Math.round(pd.tydzienDokladny * 7), opis).toBe((Date.parse(pd.dataISO) - Date.parse(START)) / 864e5);
        if (pd.zwiekszanieTyg != null) expect(Math.round(pd.zwiekszanieTyg * 7), opis).toBe((Date.parse((O.dawka || O.pelnyOkres.dawka).dateISO) - Date.parse(START)) / 864e5);
      } else if (pd.nominalna) {
        licznik.najwczesniej++;
        expect([pd.dataISO, O.zwiekszanieWgSchematu, zakonczony], opis).toEqual([O.schematOdISO, true, false]);
      } else {
        licznik.brak++;
        expect([pd.dataISO, pd.tydzienDokladny, kamien(m).length], opis).toEqual([null, null, 0]);
        expect(pd.zdanieOceny, opis).toMatch(/^Punktu oceny wg ChPL nie postawiono: .+\.$/);
        // Ten sam powód co w Karcie. „Nie ma w ChPL” tylko przy liczbie większej niż w ChPL (od czwartej rundy poprawek także wtedy,
        // gdy pełnej dawki nie ma w żadnym czytelnym wpisie: „30 mg” mogło nią być), „przerwano” tylko przy „0 mg”.
        expect(pd.bezOsi, opis).toBe(O.powod === 'niepelne-tygodnie' ? 'zakonczony-przed-oknem' : O.powod);
        expect(pd.zdanieOceny.includes(' nie ma w ChPL'), opis).toBe((O.powod === 'dawka-nieczytelna' ? O.wpisDoPoprawy : O.nieodczytana)?.dose === '30 mg');
        expect(pd.zdanieOceny.includes('leczenie przerwano'), opis).toBe(O.powod === 'dawka-zmniejszona' && O.ostatniaDawka.mg === 0);
        const co = pd.zdanieOceny.includes('przerwano') ? 'przerwa' : pd.zdanieOceny.includes('nie ma w ChPL') ? 'spoza ChPL' : pd.bezOsi;
        powody[co] = (powody[co] || 0) + 1;
      }
      expect(pd.zdanieOceny, opis).not.toMatch(/undefined|null|NaN|\(\)|\.\./);
    }
    expect(Math.min(licznik.data, licznik.najwczesniej, licznik.brak), JSON.stringify(licznik)).toBeGreaterThan(50);
    expect(licznik.pelny, 'pełne 12 tygodni przed zmniejszeniem dawki').toBeGreaterThan(10);
    for (const co of ['przerwa', 'spoza ChPL', 'dawka-nieczytelna', 'dawka-zmniejszona', 'dawka-nieosiagnieta', 'bez-dawek', 'zakonczony-przed-oknem']) expect(powody[co] || 0, `${co}: ${JSON.stringify(powody)}`).toBeGreaterThan(5);
  });
});
