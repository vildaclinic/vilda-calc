import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';

// P-OTYLOSC-WIEK-WLACZENIA (Z37 i Z38, przyjęte przez właściciela 2026-12-24).
// Z37: Karta i „Postępy” dobierają kryterium ChPL według wieku przy Włączeniu. Dotąd „Postępy” brały wiek obecny, więc pacjent
// na Saxendzie od 17. roku życia miał po 18. urodzinach próg 4% BMI w Karcie, a 5% masy w „Postępach”.
// Z38: „odstawić i ponownie ocenić” tylko w grupach dzieci i młodzieży; u dorosłych „odstawić”, bo tak mówi ChPL.
//
// Testy wołają PRAWDZIWE Kl_leczenie (wycięte z vilda_auth_ui.js) oraz scalSerie → analizuj, buildHtml i buildDokument.
// Dane wyłącznie FIKCYJNE.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUTH = fs.readFileSync(path.join(korzen, 'vilda_auth_ui.js'), 'utf8');
function fragment(od, doTekstu) {
  const i = AUTH.indexOf(od), j = AUTH.indexOf(doTekstu, i + od.length);
  expect(i, `vilda_auth_ui.js: nie znaleziono ${od}`).toBeGreaterThan(-1);
  expect(j, `vilda_auth_ui.js: nie znaleziono końca po ${od}`).toBeGreaterThan(i);
  return AUTH.slice(i, j);
}
const KOD = [
  fragment('function e(t,a,n){', 'function un('),
  fragment('function Tt(', 'function Pl('),
  fragment('function Pl(', '/* P-GH-DO-KARTY 5a (decyzja E5 9'),
  fragment('function bi(', 'function ro('),
].join('\n');

const doc = atrapaDokumentu(), proto = Object.getPrototypeOf(doc.createElement('div'));
if (!Object.getOwnPropertyDescriptor(proto, 'firstElementChild')) Object.defineProperty(proto, 'firstElementChild', { get() { return this.children[0] || null; } });
if (!Object.getOwnPropertyDescriptor(proto, 'childNodes')) Object.defineProperty(proto, 'childNodes', { get() { return this.children; } });
doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
doc.head = doc.documentElement;
const oknoKarty = { document: doc }, bledy = [];
loadBrowserScript('vilda_cykle_leczenia.js', oknoKarty); // + obesity_response_criteria.js (zależność)
const { Kl_leczenie } = new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn { Kl_leczenie };`)(oknoKarty, () => null, (g, b) => bledy.push(`${g}: ${b && b.message}`), () => {});
const K = oknoKarty.ObesityResponseCriteria;
const tekst = (el) => (el ? el.textContent : null);

/** Karta na dzień ostatniego wpisu: tytuł, pigułka i kafelek „Próg ChPL” [próg, grupa]. */
function karta(punkty) {
  bledy.length = 0;
  const r = Kl_leczenie({ patientId: 'pacjent-fikcyjny', rekord: { obesityTherapyPoints: punkty }, plec: 'F', zaawansowane: {}, siatka: null, notatki: [], user: {}, zakladka: '<span></span>', dzis: punkty[punkty.length - 1].dateISO || '2026-12-24' });
  expect(bledy, 'Karta nie zgłasza błędów rysunku').toEqual([]);
  const k = r.tresc.querySelectorAll('.vilda-gha-k').find((x) => x.textContent === 'Próg ChPL');
  return {
    tytul: tekst(r.tresc.querySelector('.vilda-oba-vt')),
    linia: tekst(r.tresc.querySelector('.vilda-ko-werdykt')),
    pigulka: tekst(r.paski.children[0].querySelector('.vilda-kl-pigulka')),
    prog: k ? [tekst(k.parentNode.querySelector('.vilda-gha-v')), tekst(k.parentNode.querySelector('.vilda-gha-sub'))] : null,
  };
}

const zCyklami = loadBrowserScript('vilda_postepy_doroslego_wydruk.js', {});
const bezCykli = loadBrowserScript('vilda_postepy_doroslego_wydruk.js', {});
delete bezCykli.VildaCykleLeczenia; // plik modułu cykli niewczytany
/** Cały tekst dokumentu pdfmake, niezależnie od zagnieżdżenia. */
const tekstem = (w) => (w == null ? '' : typeof w !== 'object' ? String(w)
  : (Array.isArray(w) ? w : [w.text, w.stack, w.columns, w.content, w.table && w.table.body]).map(tekstem).join(' ').replace(/\s+/g, ' '));
/** Wykresy (SVG) z dokumentu pdfmake: pas zwiększania dawki i kreska ze znacznikiem oceny wg ChPL. */
const wykresy = (w) => (!w || typeof w !== 'object' ? [] : [...(typeof w.svg === 'string' ? [w.svg] : []), ...Object.values(w).flatMap(wykresy)]);
const naWykresach = (tresc) => { const s = wykresy(tresc).join(''); return { pas: s.includes('>zwiększanie dawki</text>'), znacznik: s.includes('stroke-dasharray="2 3"') }; };
/** To samo wywołanie co panel „Postępy” Karty (vilda_auth_ui.js). `wiekMies` — wiek obecny. */
function postepy(punkty, wiekMies, okno = zCyklami) {
  const { VildaPostepyDoroslego: P, VildaPostepyDoroslegoUI: U, VildaPostepyDoroslegoWydruk: D } = okno;
  const ser = P.scalSerie({ pomiary: [], punktyLeczenia: punkty });
  const m = P.analizuj({ wiekMies, punktyLeczenia: punkty, pomiary: ser.pomiary.map((c) => ({ ageMonthsTotal: c.wiekMies, weight: c.masa, height: c.wzrost, dateISO: c.dateISO })) });
  const kartka = (wariant) => D.buildDokument(m, { wariant, pacjent: 'Fikcyjna Osoba', wiekLat: Math.floor(wiekMies / 12), dataWydruku: '2026-12-24' }).content;
  return {
    m, pd: m.punktDecyzyjny,
    panel: () => U.buildHtml(m).replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' '),
    legenda: () => U.legendaMasy(m).map((l) => l.tekst).filter((t) => /ocena wg ChPL|zwiększanie dawki/.test(t)),
    kamienie: m.kamienie.filter((k) => k.typ === 'punkt-chpl').map((k) => [k.tydzien, k.dateISO]),
    dokumentacja: () => tekstem(kartka('kliniczny')), pacjenta: () => tekstem(kartka('pacjent')),
    rysunek: () => ({ dokumentacja: naWykresach(kartka('kliniczny')), pacjenta: naWykresach(kartka('pacjent')) }),
  };
}

const LEKI = { wegovy: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', saxenda: 'Saxenda (liraglutyd) – s.c. 1×/dobę', mysimba: 'Mysimba (naltrekson/bupropion) – p.o.', mounjaro: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.' };
const START = '2026-01-05';
const pelneMiesiace = (od, d) => (d.slice(0, 4) - od.slice(0, 4)) * 12 + (d.slice(5, 7) - od.slice(5, 7)) - (d.slice(8, 10) < od.slice(8, 10) ? 1 : 0);
let nr = 0;
/** Cykl z wpisów [data, dawka, masa, typ?, nadpisane pola?]; `wiek` — miesiące w dniu START, jak wpisuje je monitor. */
const cykl = (lek, wiek, wpisy) => wpisy.map(([dateISO, dose, weight, type, nad], i) => {
  const m = wiek + pelneMiesiace(START, dateISO);
  return { id: `ww-${++nr}`, type: type || (i ? 'continue' : 'start'), dateISO, ageYears: Math.floor(m / 12), ageMonths: m % 12, weight, height: 165, drug: LEKI[lek], substance: '', dose, comment: '', ...nad };
});
// Wizyta po pełnych 12 tygodniach dawki z ChPL (Mysimba: po 16 tygodniach leczenia).
const PELNY = {
  saxenda: (kg) => [[START, '0,6 mg', 100], ['2026-02-02', '3,0 mg', 99], ['2026-05-04', '3,0 mg', kg]],
  wegovy: (kg) => [[START, '0,25 mg', 100], ['2026-04-27', '2,4 mg', 98], ['2026-07-27', '2,4 mg', kg]],
  mysimba: (kg) => [[START, '1 tabl.', 100], ['2026-02-02', '4 tabl.', 99], ['2026-05-04', '4 tabl.', kg]],
  mounjaro: (kg) => [[START, '2,5 mg', 100], ['2026-04-27', '10 mg', 98], ['2026-07-27', '10 mg', kg]],
};
const L17 = 17 * 12, L17_11 = 215, L18 = 216, L40 = 480;
const MLODZIEZ = 'Młodzież 12–17 lat: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI lub Z-score BMI o co najmniej 4% po 12 tyg. stosowania dawki 3,0 mg/dobę (lub maks. tolerowanej) — ChPL, pkt 4.1.';
const DOROSLI = 'Dorośli: leczenie należy przerwać, jeśli po 12 tyg. stosowania dawki 3,0 mg/dobę nie stwierdzono zmniejszenia początkowej masy ciała o co najmniej 5% — ChPL, pkt 4.1.';
const TERMIN_SAXENDY = { jest: true, dataISO: '2026-04-27', tydzienOdOdniesienia: 16, zdanieOceny: 'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (02.02.2026).' };

describe('Z37: „Postępy” dobierają kryterium ChPL według wieku przy Włączeniu, jak Karta', () => {
  it('WW-1: Saxenda od 17 l. 11 mies., dziś 18 l. 3 mies. — 4% BMI lub Z-score w obu miejscach, termin bez zmian', () => {
    const punkty = cykl('saxenda', L17_11, PELNY.saxenda(95.5)), k = karta(punkty), p = postepy(punkty, 219);
    expect([k.prog, k.tytul]).toEqual([['≥4 %', 'Saxenda 12–17 l.'], 'Odpowiedź wystarczająca — kontynuować leczenie']);
    expect(p.pd).toMatchObject({ metryka: 'bmiPctOrZscore', progPct: 4, tygodnie: 12, zdanie: MLODZIEZ, ...TERMIN_SAXENDY });
    expect(p.panel()).toContain(MLODZIEZ);
    expect(p.panel()).not.toContain('Dorośli: leczenie należy przerwać');
    expect(p.dokumentacja()).toContain(TERMIN_SAXENDY.zdanieOceny);
    // Leczenie włączone w wieku 6–11 lat trwa po 18. urodzinach: zdanie tamtej grupy.
    expect(postepy(cykl('saxenda', 11 * 12, PELNY.saxenda(95.5)), 217).pd.zdanie).toMatch(/^Dzieci 6–11 lat: leczenie należy przerwać i poddać ocenie, /);
  });

  it('WW-2: Wegovy od 17 l., dziś dorosły — „Postępy” podają termin oceny; dotąd „ChPL nie podaje progu”', () => {
    const punkty = cykl('wegovy', L17, PELNY.wegovy(95.5)), p = postepy(punkty, 219);
    const zdanie = 'Punkt oceny wg ChPL: 20.07.2026, 28. tydzień leczenia — 12 tyg. od wpisu z dawką 2,4 mg (27.04.2026).';
    expect(karta(punkty).prog).toEqual(['≥5 %', 'Wegovy 12–17 l.']);
    expect(p.pd).toMatchObject({ jest: true, metryka: 'bmiPct', progPct: 5, dataISO: '2026-07-20', tydzienOdOdniesienia: 28, zwiekszanieTyg: 16, zdanieOceny: zdanie });
    expect(p.legenda()).toEqual(['zwiększanie dawki (0–16 tydz.)', 'ocena wg ChPL od 20.07.2026 (28. tydz.)']);
    expect(p.kamienie).toEqual([[28, '2026-07-20']]);
    for (const t of [p.panel(), p.dokumentacja()]) expect(t).toContain(zdanie);
    expect(p.panel()).toContain('Młodzież: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI o co najmniej 5% po 12 tyg. stosowania dawki 2,4 mg');
    expect(p.panel() + p.dokumentacja()).not.toContain('Dorośli: ChPL nie podaje progu');
    expect(p.pacjenta(), 'kartka dla pacjenta nie mówi o ocenie nic').not.toMatch(/Punkt oceny|ocena wg ChPL/);
    // Na wykresie kartki dla pacjenta przybywa sam pas zwiększania dawki, jak u dorosłego na Saxendzie; znacznika oceny nie ma.
    const zPasem = { dokumentacja: { pas: true, znacznik: true }, pacjenta: { pas: true, znacznik: false } };
    expect(p.rysunek()).toEqual(zPasem);
    expect(postepy(cykl('saxenda', L40, PELNY.saxenda(95.5)), 485).rysunek()).toEqual(zPasem);
    expect(postepy(cykl('wegovy', L18, PELNY.wegovy(95.5)), 223).rysunek(), 'Wegovy od 18 l.: ani pasa, ani znacznika')
      .toEqual({ dokumentacja: { pas: false, znacznik: false }, pacjenta: { pas: false, znacznik: false } });
  });

  it.each([['mysimba', L17], ['mounjaro', L17]])('WW-3: %s od 17 l. (poza ChPL), dziś dorosły — bez kryterium, znacznika i zdania, jak w Karcie', (lek, wiek) => {
    const punkty = cykl(lek, wiek, PELNY[lek](95.5)), p = postepy(punkty, 219);
    expect(karta(punkty).tytul).toBe('Brak dopasowania do progów ChPL');
    expect([p.pd, p.legenda(), p.kamienie]).toEqual([null, [], []]);
    expect(p.panel() + p.dokumentacja()).not.toMatch(/Punkt(u)? oceny wg ChPL|Lek należy odstawić po 16 tyg|ChPL nie podaje we wskazaniu/);
  });

  it('WW-4: granica — 215 miesięcy przy Włączeniu to 12–17 lat, 216 to dorośli', () => {
    const grupa = (wiek) => { const punkty = cykl('saxenda', wiek, PELNY.saxenda(95.5)), pd = postepy(punkty, 222).pd; return [karta(punkty).prog[1], pd.metryka, pd.progPct, pd.zdanie]; };
    expect(grupa(L17_11)).toEqual(['Saxenda 12–17 l.', 'bmiPctOrZscore', 4, MLODZIEZ]);
    expect(grupa(L18)).toEqual(['Saxenda dorośli', 'massPct', 5, DOROSLI]);
  });

  it('WW-5: drugi cykl włączony po 18. urodzinach — kryterium dorosłych, choć pierwszy zaczęto w wieku 17 lat', () => {
    const punkty = cykl('saxenda', L17, [...PELNY.saxenda(97).slice(0, 2), ['2026-06-01', '3,0 mg', 97, 'end'],
      ['2027-01-11', '0,6 mg', 102, 'start'], ['2027-02-08', '3,0 mg', 100], ['2027-05-10', '3,0 mg', 97.4]]);
    expect(karta(punkty).prog).toEqual(['≥5 %', 'Saxenda dorośli']);
    expect(postepy(punkty, 220).pd).toMatchObject({ metryka: 'massPct', progPct: 5, zdanie: DOROSLI, dataISO: '2027-05-03' });
  });

  // Wiek przy Włączeniu znany tylko z lat, data z samym rokiem albo bez daty: kryterium i tak zależy od wieku.
  it.each([
    ['same lata (17 l.)', { ageMonths: undefined }, true],
    ['data z samym rokiem', { dateISO: '2026' }, false],
    ['bez daty', { dateISO: '' }, false],
  ])('WW-6: Włączenie, %s — grupa 12–17 lat w obu miejscach', (_opis, nad, znacznik) => {
    const punkty = cykl('saxenda', L17_11, PELNY.saxenda(95.5));
    Object.assign(punkty[0], nad);
    const pd = postepy(punkty, 219).pd;
    expect(karta(punkty).prog[1]).toBe('Saxenda 12–17 l.');
    expect([pd.metryka, pd.progPct, pd.zdanie]).toEqual(['bmiPctOrZscore', 4, MLODZIEZ]);
    expect(pd.dataISO != null, 'znacznik na wykresie').toBe(znacznik);
  });

  // Decyzja mówi o wieku PRZY WŁĄCZENIU. Gdy go nie ma, „Postępy” biorą wiek obecny, tak jak dotąd.
  // Cykl bez Włączenia: od P-OTYLOSC-ZDANIA-OCENY wiek z pierwszego wpisu (ZO-14 w otylosc-zdania-oceny.test.mjs).
  it.each([
    ['Włączenie bez wieku', (p) => { p[0].ageYears = p[0].ageMonths = undefined; }],
    ['wiek zapisany jako 0 l. 0 mies.', (p) => { p[0].ageYears = p[0].ageMonths = 0; }],
  ])('WW-7: %s — w „Postępach” bez zmian, wiek obecny', (_opis, zmien) => {
    const punkty = cykl('saxenda', L17_11, PELNY.saxenda(95.5));
    zmien(punkty);
    expect(postepy(punkty, 219).pd).toMatchObject({ metryka: 'massPct', progPct: 5, zdanie: DOROSLI });
  });

  it('WW-8: bez modułu cykli — też wiek przy Włączeniu', () => {
    expect(postepy(cykl('saxenda', L17_11, PELNY.saxenda(95.5)), 219, bezCykli).pd).toMatchObject({ progPct: 4, zdanie: MLODZIEZ });
    expect(postepy(cykl('saxenda', L40, PELNY.saxenda(95.5)), 485, bezCykli).pd).toMatchObject({ progPct: 5, zdanie: DOROSLI });
  });

  it('WW-9: każdy lek i wiek przy Włączeniu od 6 do 40 lat — ta sama grupa w Karcie i w „Postępach”', () => {
    const licz = {};
    for (const lek of Object.keys(LEKI)) for (const wiek of [72, 120, 143, 144, 180, L17, L17_11, L18, L18 + 1, 300, L40]) {
      const punkty = cykl(lek, wiek, PELNY[lek](95.5)), pd = postepy(punkty, Math.max(217, wiek + 7)).pd, k = karta(punkty);
      const g = K.getCriterion(LEKI[lek], '', wiek / 12)?.group;
      expect(k.prog, `${lek}, ${wiek} mies.: Karta`).toEqual(g ? [g.thresholdPct ? `≥${g.thresholdPct} %` : '—', g.label] : null);
      expect(pd && [pd.progPct, pd.zdanie], `${lek}, ${wiek} mies.: „Postępy”`).toEqual(g ? [g.thresholdPct, g.zdanie] : null);
      const id = g ? g.id : 'brak'; licz[id] = (licz[id] || 0) + 1;
    }
    expect(Object.keys(licz).sort()).toEqual(['brak', 'mounjaro-adult', 'mysimba-adult', 'saxenda-12-17', 'saxenda-6-11', 'saxenda-adult', 'wegovy-12-17', 'wegovy-adult']);
  });

  it('dostępność „Postępów” zależy nadal od wieku obecnego, a nie od wieku przy Włączeniu', () => {
    const punkty = cykl('saxenda', L17_11, PELNY.saxenda(95.5));
    expect([215, 216].map((w) => postepy(punkty, w).m.dostepne.ok)).toEqual([false, true]);
  });
});

describe('Z38: „ponownie ocenić” tylko tam, gdzie mówi o tym ChPL', () => {
  const ODSTAWIC = 'wg ChPL odstawić', OCENIC = 'wg ChPL odstawić i ponownie ocenić';
  it.each([
    ['Saxenda od 40 l.', 'saxenda', L40, ODSTAWIC],
    ['Saxenda od 18 l.', 'saxenda', L18, ODSTAWIC],
    ['Mysimba od 40 l.', 'mysimba', L40, ODSTAWIC],
    ['Wegovy od 14 l.', 'wegovy', 168, OCENIC],
    ['Wegovy od 17 l. 11 mies., przy ocenie dorosły', 'wegovy', L17_11, OCENIC],
  ])('WW-10: %s, −3% — tytuł, „Przegląd” i pigułka', (_opis, lek, wiek, zalecenie) => {
    const k = karta(cykl(lek, wiek, PELNY[lek](97)));
    expect([k.tytul, k.pigulka]).toEqual([`Odpowiedź niewystarczająca — ${zalecenie}`, `✗ ${zalecenie}`]);
    expect(k.linia.startsWith(`✗Odpowiedź niewystarczająca — ${zalecenie}Osiągnięto −3,0% `), k.linia).toBe(true);
  });

  // Te testy działają bez silnika BMI, więc zmiany bmiSDS nie ma (P-OTYLOSC-OCENIA-LEKARZ; do 2026-12-30 „odstawić i ponownie ocenić”).
  it.each([['10 l.', 120], ['14 l.', 168]])('WW-10: Saxenda od %s, −3%, bez silnika BMI — „ocenia lekarz”', (_opis, wiek) => {
    const k = karta(cykl('saxenda', wiek, PELNY.saxenda(97)));
    expect([k.tytul, k.pigulka]).toEqual(['Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz', '⚖️ ocenia lekarz']);
  });

  // Do P-OTYLOSC-SAXENDA-18 (Z41, zgoda właściciela 2026-12-28) było tu „odstawić i ponownie ocenić”. ChPL dopuszcza też Z-score BMI, a po
  // 18. urodzinach jego zmiany Karta nie liczy. Przypadki: otylosc-saxenda-po-18.test.mjs.
  it('WW-10: Saxenda od 17 l. 11 mies., przy ocenie dorosły, −3% — „ocenia lekarz” zamiast zalecenia', () => {
    const k = karta(cykl('saxenda', L17_11, PELNY.saxenda(97)));
    expect([k.tytul, k.pigulka]).toEqual(['Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz', '⚖️ ocenia lekarz']);
    expect(k.linia.startsWith('⚖️Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarzBMI: −3,0% '), k.linia).toBe(true);
  });

  it('WW-11: znacznik `ponownaOcena` mają dokładnie grupy, których zdanie z ChPL mówi „poddać ocenie”', () => {
    const grupy = K.CRITERIA.flatMap((l) => l.groups);
    expect(grupy.filter((g) => g.ponownaOcena).map((g) => g.id)).toEqual(['wegovy-12-17', 'saxenda-6-11', 'saxenda-12-17']);
    for (const g of grupy) expect([!!g.ponownaOcena, /ponownie ocenić/.test(g.rule)], g.id).toEqual(Array(2).fill(/poddać ocenie/.test(g.zdanie)));
  });
});
