import { describe, expect, it } from 'vitest';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-TEMPO-GH-KOPIA: które punkty terapii GH są kopiami ręcznych wierszy „Danych i pomiarów”.
// Jedna reguła, ghTherapyCopies (vilda_advanced_growth.js), służy mostkowi Gabinetu, mostkowi DocPro
// (gh_therapy_monitor.js, syncTherapyToAdvancedGrowth) i odczytowi wieku kostnego punktu (vilda_bone_age.js).
// Test woła produkcyjne moduły. Dane wyłącznie fikcyjne.
const POLA = ['adv-age-years', 'adv-age-months', 'adv-height', 'adv-weight', 'adv-bone-age'];
const punkt = (id, extra = {}) => ({ id, type: 'continue', ageYears: 10, ageMonths: 6, height: 131.5, weight: 26.5, ...extra });
const starszy = (id, extra = {}) => punkt(id, { ageYears: 11, ageMonths: 0, height: 134.8, weight: 28, ...extra });
const WIERSZ_10_6 = ['10', '6', '131.5', '26.5', ''], WIERSZ_11_0 = ['11', '0', '134.8', '28', ''];

// Prawdziwy monitor DocPro z kartą zaawansowaną: kontener wierszy i addAdvMeasurementRow jak w app.js.
function docpro(punkty, wiersze, opcje = {}) {
  const a = utworzAtrapeMonitoraGh({ punkty, tylkoOdczyt: true, pola: { age: '11', ageMonths: '6', height: '138', weight: '29.5' }, ...opcje });
  const kontener = a.doc.createElement('div');
  kontener.id = 'advMeasurements';
  a.doc.body.appendChild(kontener);
  const dodaj = (wartosci = [], atrybuty = {}) => {
    const w = a.doc.createElement('div');
    w.className = 'measure-row';
    POLA.forEach((klasa, i) => {
      const pole = a.doc.createElement('input');
      pole.className = klasa;
      pole.value = wartosci[i] ?? '';
      w.appendChild(pole);
    });
    for (const [k, v] of Object.entries(atrybuty)) w.setAttribute(k, v);
    kontener.appendChild(w);
    return w;
  };
  let przeliczenia = 0;
  loadBrowserScript('vilda_advanced_growth.js', a.win);
  a.win.addAdvMeasurementRow = () => dodaj();
  a.win.calculateGrowthAdvanced = () => { przeliczenia += 1; };
  const reczne = wiersze.map(([wartosci, atrybuty]) => dodaj(wartosci, atrybuty));
  return { a, win: a.win, kontener, reczne, dodaj, odswiez: () => a.win.refreshGHTherapyMonitor(),
    wierszeGh: () => kontener.querySelectorAll('.measure-row').map((w) => w.getAttribute('data-gh-id')).filter(Boolean).sort(),
    kostne: () => reczne.map((w) => a.win.VildaBoneAge.therapyReadings().get(w)?.boneAgeYears ?? null), przeliczenia: () => przeliczenia };
}
const uid = (wartosc) => ({ 'data-measurement-uid': wartosc });
// Pomiary, z których liczy Analiza: wiersze tabeli przez measurementsForReading.
const pomiary = ({ win, kontener }) => {
  const wiersze = kontener.querySelectorAll('.measure-row'), odczyty = win.VildaBoneAge.therapyReadings(wiersze);
  return win.VildaBoneAge.measurementsForReading(wiersze.map((w) => {
    const [lata, mies, wzrost, masa, kostny] = POLA.map((k) => parseFloat(w.querySelector('.' + k).value)), liczba = (v) => (Number.isNaN(v) ? null : v);
    return win.VildaBoneAge.noteTherapyReading({ ageMonths: lata * 12 + mies, height: liczba(wzrost), weight: liczba(masa), boneAgeYears: liczba(kostny) }, odczyty.get(w));
  })).map((r) => [r.ageMonths, r.height, r.weight, r.boneAgeYears]).sort((a, b) => a[0] - b[0]);
};
const kopie = (punkty, wiersze) => {
  const { win, kontener, reczne } = docpro([], wiersze);
  return [...win.VildaAdvancedGrowth.ghTherapyCopies(punkty, kontener.querySelectorAll('.measure-row'))]
    .map(([p, w]) => [p.id, w === null ? null : reczne.indexOf(w)]).sort();
};

describe('P-TEMPO-GH-KOPIA • ghTherapyCopies: które punkty GH są kopiami wierszy i którego', () => {
  it('dawny punkt jest kopią jedynego pasującego wiersza, także z UID albo dniem', () => {
    expect(kopie([punkt('a')], [[WIERSZ_10_6, uid('m-review-fikc')]])).toEqual([['a', 0]]);
    expect(kopie([punkt('a')], [[WIERSZ_10_6, { 'data-measurement-date': '2025-06-16' }]])).toEqual([['a', 0]]);
    expect(kopie([punkt('a')], [[WIERSZ_10_6, {}]])).toEqual([['a', 0]]);
    expect(kopie([punkt('a', { height: 131.7 })], [[WIERSZ_10_6, uid('m-1')]])).toEqual([]);
    expect(kopie([punkt('a', { ageMonths: 7 })], [[WIERSZ_10_6, uid('m-1')]])).toEqual([]);
  });

  it('wiersz z UID należy do punktu z tym UID; dawny punkt obok niego zostaje osobny', () => {
    const lista = [punkt('uid', { measurementUid: 'm-1' }), punkt('dawny')];
    for (const p of [lista, [...lista].reverse()]) expect(kopie(p, [[WIERSZ_10_6, uid('m-1')]])).toEqual([['uid', 0]]);
  });

  it('niejednoznaczne dopasowanie nie łączy niczego, w każdej kolejności', () => {
    for (const p of [[punkt('a'), punkt('b')], [punkt('b'), punkt('a')]]) expect(kopie(p, [[WIERSZ_10_6, uid('m-1')]])).toEqual([]);
    for (const w of [['m-1', 'm-2'], ['m-2', 'm-1']]) expect(kopie([punkt('a')], w.map((u) => [WIERSZ_10_6, uid(u)]))).toEqual([]);
  });

  it('dwa punkty z UID tego samego wiersza są ukryte oba, w każdej kolejności', () => {
    const lista = [punkt('a', { measurementUid: 'm-1' }), punkt('b', { measurementUid: 'm-1' })];
    for (const p of [lista, [...lista].reverse()]) expect(kopie(p, [[WIERSZ_10_6, uid('m-1')]])).toEqual([['a', 0], ['b', 0]]);
  });

  it('punkt z UID wiersza to ten sam pomiar także po poprawce wiersza; wiersz bez wzrostu go nie zastępuje', () => {
    const p = [punkt('a', { measurementUid: 'm-1', dateISO: '2025-06-16' })];
    for (const [wartosci, extra] of [[['10', '6', '132.4', '26.5', '']], [['10', '3', '131.5', '30', '']], [WIERSZ_10_6, { 'data-measurement-date': '2025-06-22' }]])
      expect(kopie(p, [[wartosci, { ...uid('m-1'), ...extra }]])).toEqual([['a', 0]]);
    expect(kopie(p, [[['10', '6', '', '26.5', ''], uid('m-1')]])).toEqual([]);
  });

  it('dwa wiersze z jednym UID: punkt nie dostaje własnego wiersza, ale nie wskazuje żadnego', () => {
    expect(kopie([punkt('a', { measurementUid: 'm-1' })], [[WIERSZ_10_6, uid('m-1')], [WIERSZ_10_6, uid('m-1')]])).toEqual([['a', null]]);
  });

  it('punkty z różnych miesięcy dopasowują się niezależnie', () => {
    const lista = [punkt('a'), starszy('b')], w = [[WIERSZ_10_6, uid('m-1')], [WIERSZ_11_0, uid('m-2')]];
    expect(kopie(lista, w)).toEqual([['a', 0], ['b', 1]]);
    expect(kopie([...lista].reverse(), [...w].reverse())).toEqual([['a', 1], ['b', 0]]);
  });

  it('wiersze punktów GH i punkt równy bieżącemu pomiarowi nie biorą udziału', () => {
    expect(kopie([punkt('a')], [[WIERSZ_10_6, { 'data-gh-id': 'x' }], [WIERSZ_10_6, { 'data-gh-sync': 'true' }]])).toEqual([]);
    const dzis = punkt('dzis', { ageYears: 11, ageMonths: 6, height: 138, weight: 29.5 });
    expect(kopie([dzis], [[['11', '6', '138', '29.5', ''], uid('m-1')]])).toEqual([]);
  });
});

describe('P-TEMPO-GH-KOPIA • mostek DocPro i wiek kostny punktu', () => {
  const bez = [WIERSZ_11_0, uid('m-review-2')];

  it('kopia nie dostaje własnego wiersza, a jej wiek kostny należy do wiersza historii', () => {
    const d = docpro([punkt('a', { boneAge: 9.5 }), starszy('b')], [[WIERSZ_10_6, uid('m-review-1')], bez]);
    d.odswiez();
    expect(d.wierszeGh()).toEqual([]);
    expect(d.kostne()).toEqual([9.5, null]);
    // Pole wiersza zostaje puste: zapis się nie zmienia.
    expect(d.reczne.map((w) => w.querySelector('.adv-bone-age').value)).toEqual(['', '']);
    expect(d.przeliczenia()).toBeGreaterThan(0);
  });

  it('wiersze odtworzone po odświeżeniu monitora (wczytanie, F5): wiek kostny nadal przy wierszu', () => {
    const d = docpro([punkt('a', { boneAge: 9.5 })], [[WIERSZ_10_6, uid('m-review-1')]]);
    d.odswiez();
    d.reczne[0].remove();
    d.reczne[0] = d.dodaj(WIERSZ_10_6, uid('m-review-1'));
    expect(d.kostne()).toEqual([9.5]);
  });

  it('wiersz poprawiony po zapisie punktu z jego UID: DocPro nie dodaje drugiego pomiaru, wiek kostny zostaje', () => {
    const d = docpro([punkt('a', { boneAge: 9.5, measurementUid: 'm-review-1' })], [[['10', '6', '132.4', '26.5', ''], uid('m-review-1')]]);
    d.odswiez();
    expect(d.wierszeGh()).toEqual([]);
    expect(d.kostne()).toEqual([9.5]);
  });

  it('masa tylko w punkcie GH: DocPro zachowuje wiersz punktu, dopóki wiersz historii jej nie ma', () => {
    const d = docpro([punkt('a', { boneAge: 9.5 }), starszy('b')], [[['10', '6', '131.5', '', ''], uid('m-review-1')], bez]);
    d.odswiez();
    d.odswiez();
    expect(d.wierszeGh()).toEqual(['a']);
    expect(d.kostne()).toEqual([9.5, null]);
    expect(d.win.VildaBoneAge.therapyReadings().get(d.reczne[0]).weight).toBe(26.5);
    d.reczne[0].querySelector('.adv-weight').value = '26.5';
    d.odswiez();
    expect(d.wierszeGh()).toEqual([]);
    expect(d.kostne()).toEqual([9.5, null]);
  });

  // Dwie wersje punktu z jednym identyfikatorem: ślad po „Scal pacjentów”, dopóki Karta nie naprawi listy (P-GH-NAPRAWA).
  it.each([['wiersz ma masę', '26.5', 1], ['masa tylko w punkcie', '', 2]])('dwie wersje punktu z jednym identyfikatorem, %s: każdy pomiar liczy się raz', (_, masa, wlasne) => {
    const lista = [punkt('a', { boneAge: 9.5 }), punkt('a', { ageYears: 9, ageMonths: 9, boneAge: 8 })];
    for (const punkty of [lista, [...lista].reverse()]) {
      const d = docpro(punkty, [[['10', '6', '131.5', masa, ''], uid('m-review-1')]]);
      for (let raz = 0; raz < 2; raz += 1) {
        d.odswiez();
        expect(d.wierszeGh()).toEqual(Array(wlasne).fill('a'));
        expect(pomiary(d)).toEqual([[117, 131.5, 26.5, 8], [126, 131.5, 26.5, 9.5]]);
      }
    }
  });

  // Przypadek z rejestru (ALGORITHMS.md): punkt 9 l. 9 mies. poprawiony w jednej karcie na 10 l. 6 mies.
  it('dwie wersje punktu z jednym identyfikatorem: tempo 6,5 cm/rok z 12 miesięcy, jak w Karcie', () => {
    const wersje = [punkt('a', { ageYears: 9, ageMonths: 9 }), punkt('a')];
    for (const punkty of [wersje, [...wersje].reverse()]) {
      const d = docpro(punkty, [[['9', '9', '131.5', '26.5', ''], uid('m-1')]]);
      d.odswiez();
      loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
      const tempo = d.win.VildaTempoWzrastania.policz(pomiary(d).map(([ageMonths, height, weight]) => ({ ageMonths, height, weight })), { ageMonths: 138, height: 138, weight: 29.5 }, 'F', {});
      expect([tempo.cmPerYear, tempo.gapM]).toEqual([6.5, 12]);
    }
  });

  it('punkt bez identyfikatora, masa tylko w punkcie: wiersz punktu zostaje, a pomiar liczy się raz', () => {
    const { id, ...bezId } = punkt('a', { boneAge: 9.5 });
    const d = docpro([bezId], [[['10', '6', '131.5', '', ''], uid('m-review-1')]]);
    d.odswiez();
    expect(d.kontener.querySelectorAll('.measure-row')).toHaveLength(2);
    expect(pomiary(d)).toEqual([[126, 131.5, 26.5, 9.5]]);
  });

  it('punkty odświeżone przed wierszami ręcznymi: drugie odświeżenie usuwa powtórzony pomiar', () => {
    const d = docpro([punkt('a', { boneAge: 9.5 }), starszy('b')], []);
    d.odswiez();
    expect(d.wierszeGh()).toEqual(['a', 'b']);
    d.reczne.push(d.dodaj(WIERSZ_10_6, uid('m-review-1')), d.dodaj(WIERSZ_11_0, uid('m-review-2')));
    d.odswiez();
    expect(d.wierszeGh()).toEqual([]);
    expect(d.kostne()).toEqual([9.5, null]);
  });

  it('niejednoznaczny punkt zostaje osobnym wierszem w każdej kolejności i nie oddaje wieku kostnego', () => {
    for (const p of [[punkt('a', { boneAge: 9.5 }), punkt('b', { boneAge: 8 })], [punkt('b', { boneAge: 8 }), punkt('a', { boneAge: 9.5 })]]) {
      const d = docpro(p, [[WIERSZ_10_6, uid('m-review-1')]]);
      d.odswiez();
      expect(d.wierszeGh()).toEqual(['a', 'b']);
      expect(d.kostne()).toEqual([null]);
    }
  });
});
