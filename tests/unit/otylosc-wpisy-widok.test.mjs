import { beforeEach, describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu, teksty } from '../support/atrapa-dom-lekka.mjs';
import { urzadzenie } from '../support/flota-dziennika.mjs';
import { doKosza, karta, nowaWizyta, pacjent, dopisz, punkt } from '../support/karta-wpisow-otylosci.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { modul } from '../support/otylosc-wpisy.mjs';
import { oknoZSilnikiem } from '../support/silnik-bmi.mjs';

// P-OTYLOSC-WPISY-WIDOK (docs/OTYLOSC_DO_KARTY_PLAN.md, etap 7, część pierwsza; makieta przyjęta 2026-12-29): widok „Wpisy” Karty.
// PRODUKCYJNE moduły dziennika, cykli, tabeli i BMI z prawdziwymi tablicami; atrapą jest tylko DOM. Dane wyłącznie FIKCYJNE.

const PID = 'fikcyjny-pacjent-1';
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.', OZEMPIC = 'Ozempic (semaglutyd) – s.c. 1×/tydz.', SAXENDA = 'Saxenda (liraglutyd) – s.c. 1×/dobę';
/** Wpis osoby dorosłej (42 lata) z masą i wzrostem z gabinetu. */
const P = (type, dateISO, weight, nad = {}) => ({ type, dateISO, ageYears: 42, ageMonths: 6, weight, weightSource: 'gabinet', height: 168, heightSource: 'gabinet', drug: WEGOVY, dose: '1,0', ...nad });
const DOROSLA = [P('start', '2026-09-19', 104.6, { dose: '0,25', ageMonths: 3 }), P('continue', '2026-12-11', 98.9, { height: null, weightSource: 'pacjent', heightSource: 'pacjent', comment: 'Recepta wysłana' })];
const N = (type, dateISO, lata, mies, weight, height, dose, nad = {}) => P(type, dateISO, weight, { ageYears: lata, ageMonths: mies, height, dose: `${dose} mg / tydz.`, ...nad });
const DZIECKO = [N('start', '2026-05-12', 13, 0, 84.2, 161.5, '0,25'), N('continue', '2026-06-16', 13, 1, 83.4, 161.8, '0,5'),
  N('continue', '2026-07-21', 13, 3, 81.9, null, '1', { weightSource: 'pacjent' }), N('continue', '2026-09-08', 13, 4, 79.3, 162.4, '1,7'),
  N('continue', '2026-10-20', 13, 6, 79.6, 162.4, '1.7', { heightSource: 'pacjent', comment: 'Wzrost podany przez mamę' }), N('continue', '2026-12-08', 13, 7, 77.1, 163.1, '2,4')];

const zwykle = (t) => t.replace(/\u00a0/g, ' ');
const jeden = (x, s) => teksty(x, s).map(zwykle).join('|');
const pary = (x) => Object.fromEntries(x.querySelectorAll('.vdo-para').map((p) => p.children.map((c) => zwykle(c.textContent))));
const komorka = (x, k) => zwykle(x.querySelector(`.vdo-k-${k}`)?.textContent ?? 'brak kolumny').trim();
const daty = (s) => s.querySelectorAll('.vdo-item').map((x) => x.getAttribute('data-date'));
const wiersz = (s, data) => s.querySelectorAll('.vdo-item').find((x) => x.getAttribute('data-date') === data);
const otwarte = (s) => s.querySelectorAll('.vdo-item').filter((x) => {
  const tak = x.querySelector('.vdo-rozwin').getAttribute('aria-expanded') === 'true';
  expect([!x.querySelector('.vdo-szcz').hasAttribute('hidden'), x.classList.contains('vdo-otwarty')]).toEqual([tak, tak]); // stan, treść i wygląd mówią to samo
  return tak;
}).map((x) => x.getAttribute('data-date'));
const dotknij = (s, data) => wiersz(s, data).querySelector('.vdo-rozwin').click();
const kolumny = (s) => s.querySelector('.vdo-kolumny').children.map((x) => zwykle(x.getAttribute('aria-label') || x.textContent));

/** Strona z widokiem. `notatki` albo same punkty; zwraca sekcję Karty i wszystko, co zależy od danych. */
function strona() {
  const w = oknoZSilnikiem(), doc = atrapaDokumentu();
  doc.createTextNode = (t) => { const x = doc.createElement('#text'); x.textContent = t; return x; };
  Object.assign(w, { document: doc, setTimeout() {} });
  loadBrowserScript('vilda_cykle_leczenia.js', w);
  modul(w); // tabela z tym samym silnikiem BMI, co okno: prawdziwe tablice OLAF i WHO
  const D = w.VildaDziennikOtylosci;
  let zegar = Date.parse('2026-12-20T08:00:00Z');
  const zapisz = (plan) => {
    expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true);
    const iso = new Date(zegar += 60e3).toISOString();
    return plan.wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: iso, updatedAtISO: iso }));
  };
  const s = { w, D, doc,
    wpisy: (lista) => lista.reduce((n, d) => [...n, ...zapisz(D.planNowego(D.zloz(n, []), PID, d, { teraz: new Date(zegar) }))], []),
    /** Ta sama wersja wpisu nr `ktory` zmieniona na kilku urządzeniach; null = usunięcie. */
    rownolegle(n, ktory, ...zmiany) {
      const stan = D.zloz(n, []), x = stan.wpisy[ktory], pola = Object.fromEntries(['type', 'dateISO', 'ageYears', 'ageMonths', 'weight', 'weightSource', 'height', 'heightSource', 'drug', 'substance', 'dose', 'comment'].map((k) => [k, x.punkt[k]]));
      return [...n, ...zmiany.flatMap((z) => zapisz(z ? D.planPoprawki(stan, PID, x.entryId, { ...pola, ...z }, { teraz: new Date(zegar) }) : D.planUsuniecia(stan, PID, x.entryId, { teraz: new Date(zegar) })))];
    },
    rysuj(n, nad = {}, punkty = []) {
      while (doc.body.firstChild) doc.body.removeChild(doc.body.firstChild);
      const wyjscie = {}, sekcja = w.VildaDziennikOtylosciUI.sekcja({ patientId: PID, stan: D.zloz(n, punkty), uklad: 'karta', prezentacja: 'gabinet', plec: 'F', siatka: 'OLAF', populacja: 'OGOLNA', wyjscie, onRysuj() { s.przerysowania += 1; }, ...nad });
      doc.body.appendChild(sekcja);
      return Object.assign(sekcja, { wyjscie });
    },
    przerysowania: 0,
    karta: (lista, nad) => s.rysuj(s.wpisy(lista), nad) };
  return s;
}
let S;
beforeEach(() => { S = strona(); });

describe('wiersz i szczegóły', () => {
  it('dorosły: w wierszu data, dawka, masa i zmiana od Włączenia; reszta dopiero po dotknięciu', () => {
    const s = S.karta(DOROSLA);
    expect(kolumny(s)).toEqual(['Data', 'Dawka Wegovy', 'Masa', 'Zmiana masy od Włączenia', 'Komentarz', 'Szczegóły']);
    expect(daty(s)).toEqual(['2026-12-11', '2026-09-19']);
    const [nowy, start] = s.querySelectorAll('.vdo-item');
    expect(['data', 'lek', 'masa', 'wl', 'uw', 'sds'].map((k) => komorka(nowy, k))).toEqual(['11.12.2026', '1,0', 'pacjent 98,9 kg', '−5,7 kg −5,4%', 'Recepta wysłana', 'brak kolumny']);
    expect(['data', 'lek', 'masa', 'wl', 'uw', 'sds'].map((k) => komorka(start, k))).toEqual(['19.09.2026 Włączenie', '0,25', '104,6 kg', '', '', 'brak kolumny']);
    expect(otwarte(s)).toEqual([]);
    expect(nowy.querySelector('.vdo-rozwin').getAttribute('aria-label').replace(/\u00a0/g, ' ')).toBe('Szczegóły wpisu z 11.12.2026, 98,9 kg');

    // Pierwszy wpis po Włączeniu nie powtarza „Od poprzedniego”: to ta sama liczba. Mówi, że przy Włączeniu ważył gabinet.
    expect(pary(nowy)).toEqual({ 'Od Włączenia': 'masa −5,4%', Pomiar: 'pacjent (przy Włączeniu gabinet)', Rodzaj: 'Kontynuacja' });
    expect(nowy.querySelector('.vdo-para').className, 'procent stoi w wierszu; tu tylko tam, gdzie się nie zmieścił').toBe('vdo-para vdo-w');
    expect(jeden(nowy, '.vdo-comment')).toBe('Recepta wysłana');
    expect(pary(start)).toEqual({ 'Wzrost': '168 cm · BMI 37,1', Pomiar: 'gabinet' });
    // Wiek i BMI-SDS nie mają u dorosłego żadnego miejsca.
    expect(s.textContent).not.toMatch(/BMI-SDS|42 l\./);
  });

  it('dziecko: BMI-SDS w wierszu; wiek, zmiana BMI, wzrost, „od poprzedniego” z „inne źródło” po dotknięciu', () => {
    const s = S.karta(DZIECKO);
    expect(kolumny(s)).toEqual(['Data', 'Dawka Wegovy', 'Masa', 'Zmiana masy od Włączenia', 'BMI-SDS', 'Komentarz', 'Szczegóły']);
    expect(s.querySelectorAll('.vdo-item').map((x) => ['data', 'lek', 'masa', 'wl', 'sds', 'uw'].map((k) => komorka(x, k)))).toEqual([
      ['08.12.2026', '2,4 mg / tydz.', '77,1 kg', '−7,1 kg −8,4%', '+2,13', ''],
      ['20.10.2026', '1,7 mg / tydz.', '79,6 kg', '−4,6 kg −5,5%', '+2,28', 'wzrost: pacjentWzrost podany przez mamę'],
      ['08.09.2026', '1,7 mg / tydz.', '79,3 kg', '−4,9 kg −5,8%', '+2,28', ''],
      ['21.07.2026', '1 mg / tydz.', 'pacjent 81,9 kg', '−2,3 kg −2,7%', '', ''],
      ['16.06.2026', '0,5 mg / tydz.', '83,4 kg', '−0,8 kg −1,0%', '+2,47', ''],
      ['12.05.2026 Włączenie', '0,25 mg / tydz.', '84,2 kg', '', '+2,52', ''],
    ]);
    expect(pary(wiersz(s, '2026-12-08'))).toEqual({ 'Od poprzedniego': '−2,5 kg', 'Od Włączenia': 'masa −8,4% · BMI −10,2%', 'Wzrost': '163,1 cm · BMI 29,0', Wiek: '13 l. 7 mies.', Pomiar: 'gabinet', Rodzaj: 'Kontynuacja' });
    expect(pary(wiersz(s, '2026-10-20'))).toMatchObject({ 'Od poprzedniego': '+0,3 kg', Pomiar: 'masa – gabinet, wzrost – pacjent' });
    expect(pary(wiersz(s, '2026-09-08'))).toMatchObject({ 'Od poprzedniego': '−2,6 kg · inne źródło' });
    expect(pary(wiersz(s, '2026-07-21'))).toEqual({ 'Od poprzedniego': '−1,5 kg · inne źródło', 'Od Włączenia': 'masa −2,7%', 'Wzrost': 'nie podano', Wiek: '13 l. 3 mies.', Pomiar: 'pacjent', Rodzaj: 'Kontynuacja' });
  });

  it('BMI-SDS w wierszu zależy od płci i siatki pacjenta, które podaje Karta; bez płci kolumna jest pusta', () => {
    const n = S.wpisy(DZIECKO), sds = (nad) => komorka(wiersz(S.rysuj(n, nad), '2026-12-08'), 'sds');
    const wzor = (plec, siatka) => S.w.VildaOtyloscWpisy.tabela(S.D.zloz(n, []).punkty, { plec, siatka })[0].wiersze[5].sds.tekst;
    const wyniki = [['F', 'OLAF'], ['M', 'OLAF'], ['F', 'WHO']].map(([plec, siatka]) => { const v = sds({ plec, siatka }); expect(v).toBe(wzor(plec, siatka)); return v; });
    expect(new Set(wyniki).size).toBe(3);
    expect(sds({ plec: '' })).toBe('');
  });

  it('jeden otwarty wiersz naraz; drugie dotknięcie zamyka; wybór zostaje po przerysowaniu i jest osobny dla pacjenta', () => {
    const n = S.wpisy(DZIECKO), s = S.rysuj(n);
    dotknij(s, '2026-10-20');
    expect(otwarte(s)).toEqual(['2026-10-20']);
    dotknij(s, '2026-07-21');
    expect(otwarte(s)).toEqual(['2026-07-21']);
    expect(S.przerysowania, 'otwarcie nie przebudowuje karty').toBe(0);
    expect(otwarte(S.rysuj(n))).toEqual(['2026-07-21']);
    expect(otwarte(S.rysuj(n, { patientId: 'fikcyjny-pacjent-2' }))).toEqual([]);
    const powrot = S.rysuj(n);
    expect(otwarte(powrot)).toEqual(['2026-07-21']);
    dotknij(powrot, '2026-07-21');
    expect([otwarte(powrot), otwarte(S.rysuj(n))]).toEqual([[], []]);
  });

  it('nieaktualna Karta (inny pacjent albo zamknięta) nie otwiera wierszy', () => {
    const n = S.wpisy(DOROSLA), s = S.rysuj(n, { homeContext: { actorLifetimeVersion: 1, isCurrent: () => false, onDialog() {} } });
    dotknij(s, '2026-12-11');
    expect(otwarte(s)).toEqual([]);
    expect(otwarte(S.rysuj(n))).toEqual([]);
  });

  it('dawny wpis przeniesiony do dziennika dostaje nowy identyfikator, a otwarty zostaje', () => {
    const dawne = DOROSLA.map((p, i) => ({ id: `fikcyjny-${i + 1}`, ...p })), s = S.rysuj([], {}, dawne);
    dotknij(s, '2026-12-11');
    const przed = wiersz(s, '2026-12-11').getAttribute('data-entry');
    const n = S.D.planMigracji(S.D.zloz([], dawne), PID).map((v) => ({ ...S.D.zakoduj(PID, v), createdAtISO: v.zapisanoISO }));
    expect(n).toHaveLength(2);
    const po = S.rysuj(n, {}, dawne);
    expect(wiersz(po, '2026-12-11').getAttribute('data-entry')).not.toBe(przed);
    expect(otwarte(po)).toEqual(['2026-12-11']);
  });

  it('tekst z danych pacjenta jest tekstem, nie HTML: komentarz, dawka i nazwa leku', () => {
    const HTML = '<img src=x onerror="globalThis.zle=1"><b>x</b>';
    const s = S.karta([P('start', '2026-09-19', 104.6), P('continue', '2026-12-11', 98.9, { comment: HTML, dose: '<i>1</i>', drug: '<u>Lek</u>' })]), x = wiersz(s, '2026-12-11');
    expect([jeden(x, '.vdo-kom'), jeden(x, '.vdo-comment'), jeden(x, '.vdo-dawka'), jeden(x, '.vdo-lek')]).toEqual([HTML, HTML, '<i>1</i>', '<u>Lek</u>']);
    expect(s.querySelectorAll('img,b,i,u,script')).toEqual([]);
  });
});

describe('zmiana masy w kg — nowa liczba (z mas zaokrąglonych do 0,1 kg)', () => {
  it.each([
    [98.9, 104.6, '−5,7 kg'], [104.6, 98.9, '+5,7 kg'], [80, 80, '0,0 kg'],
    // Liczy się to, co widać w wierszach: 100,0 − 119,7. „Analiza” z wartości dokładnych (−19,75) pokaże −19,8 kg.
    [99.95, 119.7, '−19,7 kg'],
    [80.04, 80, '0,0 kg'], [80, 80.04, '0,0 kg'], [79.96, 80, '0,0 kg'], [80.06, 80, '+0,1 kg'], [79.94, 80, '−0,1 kg'],
    [0.3, 0.1, '+0,2 kg'], // bez ogonka 0,19999999999999998
    ['98.9', '104.6', '−5,7 kg'],
  ])('%s kg, odniesienie %s kg → %s', (masa, od, wynik) => {
    expect(zwykle(S.w.VildaDziennikOtylosciUI._internal.zmianaKg(masa, od))).toBe(wynik);
  });

  it('w wierszu: odejmowanie liczb, które widać, zawsze się zgadza; procent zostaje z wartości dokładnych', () => {
    const s = S.karta([P('start', '2026-03-10', 119.7), P('continue', '2026-10-20', 99.95), P('continue', '2026-12-15', 100)]);
    expect(['2026-12-15', '2026-10-20'].map((d) => [komorka(wiersz(s, d), 'masa'), komorka(wiersz(s, d), 'wl')])).toEqual([['100,0 kg', '−19,7 kg −16,5%'], ['100,0 kg', '−19,7 kg −16,5%']]);
    expect(pary(wiersz(s, '2026-12-15'))['Od poprzedniego']).toBe('0,0 kg');
  });

  it('poprzedniaMasa: wcześniejszy dzień w tym samym cyklu, bez wpisów bez masy; null, gdy nie ma z czym porównać', () => {
    const f = S.w.VildaDziennikOtylosciUI._internal.poprzedniaMasa, w = (dateISO, weight, odniesienie = false) => ({ odniesienie, punkt: { dateISO, weight } }), nic = () => false;
    const L = [w('2026-03-10', 100, true), w('2026-03-10', 99), w('2026-04-10', null), w('2026-05-10', 97), w('2026-05-10', 96), w('', 95), w('', 94)];
    const wynik = (sporny) => L.map((_x, i) => L.indexOf(f(L, i, sporny, [])));
    //                          Włączenie, ten sam dzień, bez masy, pomija brak, ten sam dzień, bez daty × 2
    expect(wynik(nic)).toEqual([-1, -1, -1, 1, 1, 4, 5]);
    // Spór o wpis: ani jego zmiany, ani zmiany względem niego; nie sięga po wcześniejszy, bo nie wiadomo, czy to on jest poprzedni.
    expect(wynik((p) => p === L[1].punkt)).toEqual([-1, -1, -1, -1, -1, 4, 5]);
  });

  it('poprzedniaMasa: null także wtedy, gdy któraś wersja spornego wpisu ma datę między tym wpisem a poprzednim', () => {
    const f = S.w.VildaDziennikOtylosciUI._internal.poprzedniaMasa, w = (dateISO, weight, odniesienie = false) => ({ odniesienie, punkt: { dateISO, weight } });
    const L = [w('2026-06-19', 104.6, true), w('2026-08-10', 102), w('2026-10-10', 100)], od = (dateISO, weight = 101) => L.indexOf(f(L, 2, () => false, [{ dateISO, weight }]));
    expect(['2026-09-10', '2026-08-10', '2026-08-09', '2026-10-10', '2026-11-11', ''].map((d) => od(d))).toEqual([-1, -1, 1, 1, 1, 1]);
    expect(od('2026-09-10', null), 'wersja bez masy nie będzie poprzednim pomiarem').toBe(1);
  });

  it('wersje różnią się datą: wpis, przed którym może stanąć druga wersja, nie ma „Od poprzedniego”, dopóki jej nie wybrano', () => {
    const n = S.wpisy([P('start', '2026-06-19', 104.6), P('continue', '2026-08-10', 102), P('continue', '2026-09-10', 101), P('continue', '2026-10-10', 100)]);
    const od = (...daty) => { const x = wiersz(S.rysuj(S.rownolegle(n, 2, ...daty.map((dateISO) => ({ dateISO, comment: dateISO })))), '2026-10-10'); return [pary(x)['Od poprzedniego'], komorka(x, 'wl')]; };
    expect(od('2026-09-10', '2026-11-11')).toEqual([undefined, '−4,6 kg −4,4%']);
    expect(od('2026-11-12', '2026-11-11'), 'obie wersje są później: nic się nie zmieni').toEqual(['−2,0 kg', '−4,6 kg −4,4%']);
  });

  it('dwa wpisy z dnia Włączenia: drugi nie ma zmiany, a następny liczy „od Włączenia” i „od poprzedniego” osobno', () => {
    const s = S.karta([P('start', '2026-09-19', 104.6), P('continue', '2026-09-19', 103.8), P('continue', '2026-10-19', 101.8)]);
    expect(s.querySelectorAll('.vdo-item').map((x) => [komorka(x, 'data'), komorka(x, 'masa'), komorka(x, 'wl')])).toEqual([
      ['19.10.2026', '101,8 kg', '−2,8 kg −2,7%'], ['19.09.2026', '103,8 kg', ''], ['19.09.2026 Włączenie', '104,6 kg', '']]);
    expect(s.querySelectorAll('.vdo-item').map((x) => pary(x)['Od poprzedniego'])).toEqual(['−2,0 kg', undefined, undefined]);
  });

  it('gdy porównanie nie jest z wierszem niżej, stoi przy nim data', () => {
    const s = S.karta([P('start', '2026-06-19', 104.6), P('continue', '2026-08-10', 102), P('continue', '2026-09-10', 101, { weightSource: 'pacjent' }), P('continue', '2026-09-10', 100.5)]); // w jednym dniu pacjent stoi przed gabinetem
    expect(s.querySelectorAll('.vdo-item').map((x) => pary(x)['Od poprzedniego'])).toEqual(['−1,5 kg od 10.08.2026', '−1,0 kg · inne źródło', undefined, undefined]);
  });
});

describe('leki i braki', () => {
  it('różne leki w cyklu: kolumna „Lek i dawka”, nazwa przy każdej dawce', () => {
    const s = S.karta([P('start', '2026-09-19', 104.6, { dose: '0,25', drug: OZEMPIC }), P('continue', '2026-12-11', 98.9)]);
    expect(kolumny(s)[1]).toBe('Lek i dawka');
    expect(s.querySelectorAll('.vdo-item').map((x) => komorka(x, 'lek'))).toEqual(['Wegovy · 1,0', 'Ozempic · 0,25']);
  });

  it('brak leku, dawki, masy i daty jest nazwany', () => {
    const lista = [P('start', '2026-09-19', 104.6), P('continue', '2026-10-19', 102, { drug: '', dose: '' }), P('continue', '2026-11-19', 101, { dose: '' })];
    const s = S.karta(lista);
    expect(s.querySelectorAll('.vdo-item').map((x) => komorka(x, 'lek'))).toEqual(['Wegovy', 'lek nie podany', 'Wegovy · 1,0']);
    expect(komorka(S.karta([lista[0], lista[2]]).querySelector('.vdo-item'), 'lek'), 'jeden lek: nazwa stoi w nagłówku kolumny').toBe('nie podano');
    const dawne = S.rysuj([], {}, [{ id: 'd1', ...P('start', '2026-09-19', 104.6) }, { id: 'd2', ...P('continue', '2026-10-19', null) }, { id: 'd3', ...P('continue', '2026-11-19', 100) }]), bez = wiersz(dawne, '2026-10-19');
    expect([komorka(bez, 'masa'), komorka(bez, 'wl'), pary(bez)['Od poprzedniego'], jeden(bez, '.vdo-row-docpro')]).toEqual(['brak masy', '', undefined, 'Dawny, niepełny zapis — tylko do odczytu.']);
    expect(bez.querySelector('.vdo-rozwin').getAttribute('aria-label')).toBe('Szczegóły wpisu z 19.10.2026, brak masy');
    expect(jeden(S.rysuj([], {}, [{ id: 'b1', ...P('start', '', 104.6) }]).querySelector('.vdo-item'), '.vdo-date')).toBe('bez daty');
  });

  it('Włączenie bez masy: nikt w cyklu nie ma zmiany od Włączenia, a jego wiersz mówi dlaczego', () => {
    const s = S.rysuj([], {}, [{ id: 'd1', ...P('start', '2026-09-19', null) }, { id: 'd2', ...P('continue', '2026-10-19', 102) }, { id: 'd3', ...P('continue', '2026-11-19', 101) }]);
    expect(s.querySelectorAll('.vdo-item').map((x) => [komorka(x, 'masa'), komorka(x, 'wl')])).toEqual([['101,0 kg', ''], ['102,0 kg', ''], ['brak masy', '']]);
    expect(pary(wiersz(s, '2026-11-19'))['Od poprzedniego']).toBe('−1,0 kg');
  });

  it('cykl bez Włączenia: zmiana „od 1. wpisu”, w kolumnie i w szczegółach', () => {
    const s = S.rysuj([], {}, [{ id: 'd1', ...P('continue', '2026-09-19', 104) }, { id: 'd2', ...P('continue', '2026-10-19', 102, { weightSource: 'pacjent' }) }]);
    expect(kolumny(s)[3]).toBe('Zmiana masy od 1. wpisu');
    expect(komorka(s.querySelector('.vdo-item'), 'wl')).toBe('−2,0 kg −1,9%');
    expect(pary(s.querySelector('.vdo-item'))['Od 1. wpisu']).toBe('masa −1,9%');
    expect(s.querySelectorAll('.vdo-cykl-n'), 'jeden cykl nie ma nagłówka; „od 1. wpisu” mówi, że Włączenia brak').toEqual([]);
  });
});

describe('dwie wersje wpisu', () => {
  const L = [P('start', '2026-06-19', 104.6), P('continue', '2026-08-10', 102), P('continue', '2026-10-10', 100)];
  const sporne = (x) => ['.vdo-dawka', '.vdo-meas'].map((s) => x.querySelector(s).classList.contains('vdo-sporne'));

  it.each([
    ['dawka', { dose: '1,7' }, { dose: '2,4' }, [true, false]],
    ['masa', { weight: 99 }, { weight: 98 }, [false, true]],
    ['dawka i masa', { dose: '1,7' }, { weight: 98 }, [true, true]],
    ['jedna usunięta', null, { weight: 98 }, [true, true]],
    ['tylko komentarz', { comment: 'a' }, { comment: 'b' }, [false, false]],
  ])('różni je %s: zamiast zmiany „dwie wersje”, a bez pogrubienia jest tylko to, czym się różnią', (_n, a, b, oczekiwane) => {
    const s = S.rysuj(S.rownolegle(S.wpisy(L), 2, a, b)), x = wiersz(s, '2026-10-10');
    expect([komorka(x, 'wl'), x.classList.contains('vdo-item-conflict'), sporne(x)]).toEqual(['dwie wersje', true, oczekiwane]);
    expect([pary(x)['Od poprzedniego'], pary(x)['Od Włączenia']]).toEqual([undefined, undefined]);
    expect(teksty(x.querySelector('.vdo-szcz'), 'button')).toEqual(['Wybierz wersję']);
    expect(komorka(wiersz(s, '2026-08-10'), 'wl'), 'pozostałe wpisy liczą się dalej').toBe('−2,6 kg −2,5%');
    expect(s.wyjscie.pasek.textContent).not.toContain('Zmiany od Włączenia');
  });

  it('spór o wpis pośrodku: następny ma zmianę od Włączenia, ale nie „od poprzedniego”', () => {
    const s = S.rysuj(S.rownolegle(S.wpisy(L), 1, { weight: 101 }, { weight: 103 })), x = wiersz(s, '2026-10-10');
    expect([komorka(x, 'wl'), pary(x)['Od poprzedniego']]).toEqual(['−4,6 kg −4,4%', undefined]);
  });

  it('dwie wersje Włączenia: w całym cyklu nie ma zmian od Włączenia, a pasek mówi, kiedy wrócą', () => {
    const s = S.rysuj(S.rownolegle(S.wpisy(L), 0, { weight: 105 }, { weight: 106 }));
    expect(s.querySelectorAll('.vdo-item').map((x) => komorka(x, 'wl'))).toEqual(['', '', 'dwie wersje']);
    expect(pary(wiersz(s, '2026-10-10'))['Od poprzedniego'], 'to porównanie nie zależy od Włączenia').toBe('−2,0 kg');
    expect(pary(wiersz(s, '2026-08-10'))['Od poprzedniego']).toBe(undefined);
    expect(zwykle(s.wyjscie.pasek.querySelector('p').textContent)).toMatch(/^Wpis z 19\.06\.2026 ma dwie różne wersje: .* Zmiany od Włączenia pokażą się po wyborze wersji\.$/);
  });
});

describe('„ta wizyta”', () => {
  it('zielony wiersz i napis tylko przy wpisie z otwartej wizyty', async () => {
    const { U, w } = await pacjent();
    const oznaczone = (k) => k.sekcja().querySelectorAll('.vdo-item').filter((x) => x.classList.contains('vdo-item-ta')).map((x) => [x.getAttribute('data-date'), jeden(x, '.vdo-znak')]);
    expect(oznaczone(await karta(U, w.pid, 'wizyta', w.wizyta))).toEqual([['2026-11-10', 'ta wizyta']]);
    for (const gdzie of ['bez', 'okno', null]) expect(oznaczone(await karta(U, w.pid, gdzie, w.wizyta)), String(gdzie)).toEqual([]);
    await dopisz(U, w.pid, { dateISO: '2026-10-20' }, w.wizyta);
    expect(oznaczone(await karta(U, w.pid, 'wizyta', w.wizyta))).toEqual([['2026-11-10', 'ta wizyta'], ['2026-10-20', 'dodano w tej wizycie']]);
  });
});

// Makieta, „Zawsze widoczne”: wpis z otwartej wizyty, możliwa powtórka i wizyta w koszu nie giną w skrócie ani w zwiniętym cyklu.
describe('wpis, który ma być widoczny', () => {
  // Zakończony cykl na Saxendzie, potem cykl na Wegovy.
  const ZAKONCZONY = [punkt('fikcyjny-1', '2026-05-10', { type: 'start', drug: SAXENDA, dose: '0,6' }), punkt('fikcyjny-2', '2026-08-10', { type: 'end', drug: SAXENDA, dose: '3', weight: 76 }), punkt('fikcyjny-3', '2026-09-10', { type: 'start', weight: 77 })];
  const DLUGI = [punkt('fikcyjny-1', '2026-05-10', { type: 'start' }), ...['08-10', '08-20', '09-10', '09-20', '10-10'].map((d, i) => punkt(`fikcyjny-${i + 2}`, `2026-${d}`, { weight: 79 - i }))];
  /** Karta pacjenta z wizytą z 10.07.2026; `wpis` — dodany w niej wpis z tego dnia. */
  async function zWizyta(lista, gdzie, { wpis = {}, kosz = false, nad = {} } = {}) {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-07-10', undefined, undefined, lista);
    if (wpis) await dopisz(U, w.pid, { dateISO: '2026-07-10', weight: 78, drug: lista[0].drug, ...wpis }, { ...w.wizyta, pomiar: true }, lista);
    if (kosz) await doKosza(U, w);
    return karta(U, w.pid, gdzie, w.wizyta, { lista0: lista, ...nad });
  }
  const stary = (k) => k.sekcja().querySelectorAll('.vdo-cykl')[1], ukryty = (k) => stary(k).querySelector('.vdo-tab').hasAttribute('hidden');
  const naglowek = (k) => stary(k).querySelector('button.vdo-cykl-n');

  it('otwarta wizyta z zakończonego cyklu: cykl zaczyna rozwinięty, wpis ma „ta wizyta”, „Popraw” i „Usuń”; lekarz może go zwinąć', async () => {
    const k = await zWizyta(ZAKONCZONY, 'wizyta');
    expect([ukryty(k), naglowek(k).getAttribute('aria-expanded'), jeden(wiersz(k.sekcja(), '2026-07-10'), '.vdo-znak')]).toEqual([false, 'true', 'ta wizyta']);
    expect(k.przyciski('2026-07-10')).toEqual(['Popraw', 'Usuń']);
    naglowek(k).click();
    expect([ukryty(k), naglowek(k).getAttribute('aria-expanded')]).toEqual([true, 'false']);
    await k.rysuj();
    expect(ukryty(k), 'wybór lekarza zostaje po przerysowaniu').toBe(true);
    naglowek(k).click();
    await k.rysuj();
    expect(ukryty(k)).toBe(false);
  });

  it('ten sam cykl bez otwartej wizyty jest zwinięty; zwinięty wcześniej otwiera się, gdy lekarz otworzy wizytę z tego cyklu', async () => {
    const k = await zWizyta(ZAKONCZONY, 'bez');
    expect(ukryty(k)).toBe(true);
    naglowek(k).click(); naglowek(k).click();
    await k.rysuj();
    expect(ukryty(k)).toBe(true);
    k.przejdz('wizyta');
    await k.rysuj();
    expect(ukryty(k)).toBe(false);
  });

  it('bieżący cykl: wpis z otwartej wizyty jest widoczny, choć nie należy do 5 najnowszych', async () => {
    expect(daty((await zWizyta(DLUGI, 'wizyta')).sekcja())).toEqual(['2026-10-10', '2026-09-20', '2026-09-10', '2026-08-20', '2026-08-10', '2026-07-10', '2026-05-10']);
    expect(daty((await zWizyta(DLUGI, 'bez')).sekcja())).toEqual(['2026-10-10', '2026-09-20', '2026-09-10', '2026-08-20', '2026-08-10', '2026-05-10']);
  });

  it('wizyta w koszu: znak stoi przy zwiniętym cyklu i przy „Pokaż wszystkie wpisy”, gdy wiersza nie widać', async () => {
    const k = await zWizyta(ZAKONCZONY, 'bez', { kosz: true });
    await vi.waitFor(() => expect(jeden(naglowek(k), '.vdo-znak')).toBe('wizyta w koszu'));
    expect([ukryty(k), jeden(wiersz(k.sekcja(), '2026-07-10'), '.vdo-znak')]).toEqual([true, 'wizyta w koszu']);
    const d = await zWizyta(DLUGI, 'bez', { kosz: true });
    await vi.waitFor(() => expect(jeden(d.sekcja().querySelector('.vdo-reszta'), '.vdo-znak')).toBe('wizyta w koszu'));
    d.sekcja().querySelector('.vdo-reszta .vdo-more').click();
    await d.rysuj();
    expect([jeden(d.sekcja().querySelector('.vdo-reszta'), '.vdo-znak'), jeden(wiersz(d.sekcja(), '2026-07-10'), '.vdo-znak')]).toEqual(['', 'wizyta w koszu']);
    for (const lista of [ZAKONCZONY, DLUGI]) { // wizyta jest na miejscu: bez znaku
      const bez = await zWizyta(lista, 'bez');
      await new Promise((ok) => { setTimeout(ok, 50); });
      expect(jeden(bez.sekcja(), '.vdo-cykl-n .vdo-znak') + jeden(bez.sekcja(), '.vdo-reszta .vdo-znak')).toBe('');
    }
  });

  it('możliwa powtórka w zakończonym cyklu: cykl zaczyna rozwinięty', () => {
    const X = P('continue', '2025-11-02', 99, { drug: SAXENDA, weightSource: 'pacjent' });
    const s = S.karta([P('start', '2025-09-02', 100, { drug: SAXENDA }), X, X, P('end', '2026-03-10', 97.4, { drug: SAXENDA }), P('start', '2026-05-05', 99)]), c = s.querySelectorAll('.vdo-cykl')[1];
    expect([jeden(c, '.vdo-tag'), c.querySelector('.vdo-tab').hasAttribute('hidden'), !!c.querySelector('button.vdo-cykl-n')]).toEqual(['możliwa powtórka', false, true]);
  });

  it.each([['w zakończonym cyklu', ZAKONCZONY], ['poza 5 najnowszymi', DLUGI]])('nowy wpis z datą %s widać od razu po zapisie', async (_n, lista) => {
    const k = await zWizyta(lista, 'bez', { wpis: null }), widac = () => {
      const x = wiersz(k.sekcja(), '2026-07-01');
      return !!x && k.sekcja().querySelectorAll('.vdo-tab').some((t) => !t.hasAttribute('hidden') && t.querySelectorAll('.vdo-item').includes(x));
    };
    expect(widac()).toBe(false);
    k.przycisk('+\u00a0Kontynuacja').click();
    k.wpisz({ vdoDate: '2026-07-01', vdoW: '78,5' });
    k.okno().dispatch('submit');
    await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
    await k.rysuj();
    expect(widac()).toBe(true);
    await k.rysuj();
    expect(widac(), 'Karta po zapisie rysuje się kilka razy').toBe(true);
  });
});

describe('skrót i cykle', () => {
  const SIEDEM = [P('start', '2026-02-02', 110), ...['2026-03-02', '2026-04-13', '2026-05-25', '2026-07-06', '2026-08-17', '2026-10-26', '2026-12-07'].map((d, i) => P('continue', d, 108 - i))];
  const DWA = [P('start', '2025-09-02', 100, { drug: SAXENDA, dose: '0,6' }), P('continue', '2025-12-02', 98.5, { drug: SAXENDA, dose: '3,0' }), P('end', '2026-03-10', 97.4, { drug: SAXENDA, dose: '3,0' }),
    P('start', '2026-05-05', 99), P('continue', '2026-08-05', 95)];

  it('5 najnowszych i zawsze Włączenie; przycisk stoi w miejscu ukrytych; po rozwinięciu fokus idzie na pierwszy odsłonięty', () => {
    const n = S.wpisy(SIEDEM);
    let s;
    // Karta trzyma sekcję w .vilda-ob-dz i wymienia ją w środku; atrapa nie ma closest().
    Object.getPrototypeOf(S.doc.body).closest = function (sel) { let x = this; while (x && !(x.className || '').split(' ').includes(sel.slice(1))) x = x.parentNode; return x; };
    try {
      const pudlo = S.doc.createElement('div'); pudlo.className = 'vilda-ob-dz';
      const wymien = () => { const nowa = S.rysuj(n, { onRysuj: wymien }); while (pudlo.firstChild) pudlo.removeChild(pudlo.firstChild); pudlo.appendChild(nowa); S.doc.body.appendChild(pudlo); s = nowa; };
      wymien();
      expect(daty(s)).toEqual(['2026-12-07', '2026-10-26', '2026-08-17', '2026-07-06', '2026-05-25', '2026-02-02']);
      const lista = s.querySelector('.vdo-list');
      expect(lista.children.map((x) => x.className.split(' ')[0])).toEqual([...Array(5).fill('vdo-item'), 'vdo-reszta', 'vdo-item']);
      expect(pary(wiersz(s, '2026-05-25'))['Od poprzedniego'], 'poprzedni wpis jest ukryty, więc z datą').toBe('−1,0 kg od 13.04.2026');
      const wiecej = s.querySelector('.vdo-reszta .vdo-more');
      expect([wiecej.textContent, wiecej.getAttribute('aria-expanded')]).toEqual(['Pokaż wszystkie wpisy (8) ▾', 'false']);
      wiecej.focus(); wiecej.click();
      expect(daty(s)).toEqual(SIEDEM.map((p) => p.dateISO).reverse());
      expect(pary(wiersz(s, '2026-05-25'))['Od poprzedniego']).toBe('−1,0 kg');
      expect(S.doc.activeElement).toBe(wiersz(s, '2026-04-13').querySelector('.vdo-rozwin'));
      const mniej = s.querySelector('.vdo-reszta .vdo-more');
      expect([mniej.textContent, mniej.getAttribute('aria-expanded')]).toEqual(['Pokaż mniej ▴', 'true']);
      mniej.click();
      expect([daty(s).length, S.doc.activeElement === s.querySelector('.vdo-reszta .vdo-more')]).toEqual([6, true]);
    } finally { delete Object.getPrototypeOf(S.doc.body).closest; }
  });

  it('dwa cykle: bieżący rozwinięty bez dat, zakończony zwinięty z lekiem, datami i wynikiem; zmiany liczone w każdym osobno', () => {
    const n = S.wpisy(DWA), s = S.rysuj(n), [nowy, stary] = s.querySelectorAll('.vdo-cykl');
    expect([nowy, stary].map((c) => [jeden(c, '.vdo-cykl-t'), jeden(c, '.vdo-cykl-d'), c.querySelector('.vdo-tab').hasAttribute('hidden')])).toEqual([
      ['Cykl 2 · Wegovy', '', false], ['Cykl 1 · Saxenda', '02.09.2025 – 10.03.2026 · −2,6% masy', true]]);
    expect([nowy.querySelector('button.vdo-cykl-n'), kolumny(nowy)[1]]).toEqual([null, 'Dawka']); // lek stoi w nagłówku cyklu
    expect(nowy.querySelectorAll('.vdo-item').map((x) => komorka(x, 'wl'))).toEqual(['−4,0 kg −4,0%', '']);
    expect(stary.querySelectorAll('.vdo-item').map((x) => [komorka(x, 'data'), komorka(x, 'wl')])).toEqual([['10.03.2026 Zakończenie', '−2,6 kg −2,6%'], ['02.12.2025', '−1,5 kg −1,5%'], ['02.09.2025 Włączenie', '']]);
    expect(pary(nowy.querySelectorAll('.vdo-item')[1])['Od poprzedniego'], 'Włączenie nie porównuje się z poprzednim cyklem').toBe(undefined);

    const naglowek = stary.querySelector('button.vdo-cykl-n'), stan = (c) => [c.querySelector('.vdo-cykl-n').getAttribute('aria-expanded'), c.querySelector('.vdo-tab').hasAttribute('hidden')];
    expect(naglowek.getAttribute('aria-controls')).toBe(stary.querySelector('.vdo-tab').id);
    naglowek.click();
    expect(stan(stary)).toEqual(['true', false]);
    dotknij(s, '2025-12-02');
    expect(otwarte(s)).toEqual(['2025-12-02']);
    const po = S.rysuj(n).querySelectorAll('.vdo-cykl')[1];
    expect([stan(po), otwarte(po)]).toEqual([['true', false], ['2025-12-02']]);
    po.querySelector('button.vdo-cykl-n').click();
    expect(stan(po)).toEqual(['false', true]);
  });

  it('zakończony cykl z dwiema wersjami wpisu nie jest zwinięty; spór o jego ostatni wpis zdejmuje wynik z nagłówka', () => {
    const s = S.rysuj(S.rownolegle(S.wpisy(DWA), 2, { weight: 97 }, { weight: 96 })), stary = s.querySelectorAll('.vdo-cykl')[1];
    expect([stary.querySelector('.vdo-tab').hasAttribute('hidden'), stary.querySelector('button.vdo-cykl-n'), jeden(stary, '.vdo-cykl-d')]).toEqual([false, null, '02.09.2025 – 10.03.2026']);
  });

  it('jeden cykl bez uwag nie ma nagłówka; pusty dziennik nie ma tabeli, a brak modułu tabeli jest nazwany', () => {
    const s = S.karta(DOROSLA);
    expect(s.querySelectorAll('.vdo-cykl-n')).toEqual([]);
    delete S.w.VildaOtyloscWpisy;
    const bez = S.karta(DOROSLA);
    expect([bez.querySelectorAll('.vdo-item').length, bez.textContent.includes('Nie udało się pokazać wpisów. Odśwież stronę.')]).toEqual([0, true]);
  });
});
