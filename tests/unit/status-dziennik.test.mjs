import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-STATUS-DZIENNIK (decyzje właściciela 2026-11-28: reguła „≈”, próg 3 miesięcy, makieta zaakceptowana 2026-11-28
// z ostatnią masą z gabinetu w kafelku „Waga”). Zakładka „Status” Karty pacjenta czytała masę i wzrost wyłącznie
// z ostatniej wizyty, więc masa wpisana przez „+ Kontynuacja” (dziennik leczenia) jej nie zmieniała.
//   1. VildaDziennikOtylosci.pomiarBiezacy — najnowsza masa z dziennika i ostatni zmierzony wzrost;
//   2. VildaDziennikOtylosci.trybBmiZOstatniegoWzrostu — czy BMI wolno policzyć z tej pary (pełne / „≈” / wcale);
//   3. vilda_auth_ui.js — czytelne funkcje Karty (Sp_*) na prawdziwym module dziennika i prawdziwym silniku BMI.
// Dane wyłącznie FIKCYJNE.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const W = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const pkt = (id, type, dateISO, lata, mies, weight, nad = {}) => ({ id, type, dateISO, ageYears: lata, ageMonths: mies, weight, height: null, drug: W, ...nad });

const D = loadBrowserScript('vilda_cykle_leczenia.js', {}).VildaDziennikOtylosci;

// Testowa Zuzanna (fikcyjna, ur. 11.04.2013): wizyta 13.10.2026 (75,2 kg / 162,9 cm), masa od pacjentki 12.11.2026.
const WIZYTA_A = { wiekMies: 162, masa: 75.2, wzrost: 162.9, dataISO: '2026-10-13' };
const PUNKTY_A = [
  pkt('a-start', 'start', '2026-04-14', 13, 0, 80, { height: 160 }),
  pkt('a-paz', 'continue', '2026-10-13', 13, 6, 75.2, { height: 162.9 }),
  pkt('a-lis', 'continue', '2026-11-12', 13, 7, 73.4, { weightSource: 'pacjent' }),
];
// Testowa Hanna (fikcyjna): ostatni wzrost 08.07.2026, potem same masy od pacjentki.
const WIZYTA_B = { wiekMies: 158, masa: 77.9, wzrost: 161.4, dataISO: '2026-07-08' };
const PUNKTY_B = [
  pkt('b-start', 'start', '2026-04-14', 13, 0, 80, { height: 160 }),
  pkt('b-lip', 'continue', '2026-07-08', 13, 2, 77.9, { height: 161.4 }),
  pkt('b-sie', 'continue', '2026-08-12', 13, 4, 76.9, { weightSource: 'pacjent' }),
  pkt('b-wrz', 'continue', '2026-09-11', 13, 5, 76.0, { weightSource: 'pacjent' }),
  pkt('b-paz', 'continue', '2026-10-13', 13, 6, 75.2, { weightSource: 'pacjent' }),
  pkt('b-lis', 'continue', '2026-11-12', 13, 7, 73.4, { weightSource: 'pacjent' }),
];
// Testowy Marek (fikcyjny, ur. 02.03.1984): wizyta 08.09.2026 (118,0 kg / 178 cm), masy od pacjenta.
const WIZYTA_C = { wiekMies: 510, masa: 118, wzrost: 178, dataISO: '2026-09-08' };
const PUNKTY_C = [
  pkt('c-start', 'start', '2026-06-02', 42, 3, 124.6, { height: 178 }),
  pkt('c-wrz', 'continue', '2026-09-08', 42, 6, 118, { height: 178 }),
  pkt('c-paz', 'continue', '2026-10-13', 42, 7, 115.4, { weightSource: 'pacjent' }),
  pkt('c-lis', 'continue', '2026-11-12', 42, 8, 113.2, { weightSource: 'pacjent' }),
];

describe('reguła „≈” jest daną modułu', () => {
  it('próg 3 miesięcy i dorosłość od 216 miesięcy; obiekt zamrożony', () => {
    const R = D.REGULA_BMI_Z_OSTATNIEGO_WZROSTU;
    expect(R.maksOdstepMies).toBe(3);
    expect(R.doroslyOdMies).toBe(216);
    expect(Object.isFrozen(R)).toBe(true);
    expect(D.VERSION).toBe('3');
  });
});

describe('trybBmiZOstatniegoWzrostu — czy BMI wolno policzyć z nowszej masy i wcześniejszego wzrostu', () => {
  const tryb = (masa, wzrost, o) => D.trybBmiZOstatniegoWzrostu(masa, wzrost, o).tryb;

  it('dziecko: odstęp z dat — dokładnie 3 miesiące to jeszcze „≈”, dzień dłużej już nie', () => {
    const wzrost = { wiekMies: 160, dataISO: '2026-08-13' };
    expect(D.trybBmiZOstatniegoWzrostu({ wiekMies: 163, dataISO: '2026-11-13' }, wzrost)).toEqual({ tryb: 'szacunek', odstepMies: 3, zDat: true, regula: D.REGULA_BMI_Z_OSTATNIEGO_WZROSTU });
    expect(tryb({ wiekMies: 163, dataISO: '2026-11-14' }, wzrost)).toBe('zmierzone');
    expect(tryb({ wiekMies: 160, dataISO: '2026-08-13' }, wzrost), 'ten sam dzień').toBe('szacunek');
  });

  it('koniec miesiąca: 30.11 + 3 miesiące to 28.02 (dnia 30.02 nie ma)', () => {
    const wzrost = { wiekMies: 150, dataISO: '2026-11-30' };
    expect(tryb({ wiekMies: 153, dataISO: '2027-02-28' }, wzrost)).toBe('szacunek');
    expect(tryb({ wiekMies: 153, dataISO: '2027-03-01' }, wzrost)).toBe('zmierzone');
    expect(tryb({ wiekMies: 152, dataISO: '2027-01-31' }, { wiekMies: 149, dataISO: '2026-10-31' }), '31.10 + 3 mies. = 31.01').toBe('szacunek');
  });

  it('bez dat — odstęp z wieku w pełnych miesiącach; wiek nieznany — nie przeliczamy', () => {
    expect(D.trybBmiZOstatniegoWzrostu({ wiekMies: 163 }, { wiekMies: 160 })).toMatchObject({ tryb: 'szacunek', odstepMies: 3, zDat: false });
    expect(tryb({ wiekMies: 164 }, { wiekMies: 160 })).toBe('zmierzone');
    expect(tryb({ wiekMies: 163, dataISO: '2026-11-12' }, { wiekMies: 160 }), 'jedna data — liczy wiek').toBe('szacunek');
    expect(tryb({}, {})).toBe('zmierzone');
    expect(tryb(null, null)).toBe('zmierzone');
  });

  it('dorosły przy obu pomiarach — pełna wartość bez względu na odstęp', () => {
    expect(tryb({ wiekMies: 512, dataISO: '2026-11-12' }, { wiekMies: 410, dataISO: '2018-05-10' })).toBe('pelne');
    expect(tryb({ wiekMies: 216 }, { wiekMies: 216 }), 'granica: 18 lat').toBe('pelne');
  });

  it('dorosły z wzrostem zmierzonym przed 18. rokiem życia — reguła „≈” jak u dziecka', () => {
    expect(tryb({ wiekMies: 217, dataISO: '2026-11-12' }, { wiekMies: 215, dataISO: '2026-09-20' })).toBe('szacunek');
    expect(tryb({ wiekMies: 222, dataISO: '2027-04-12' }, { wiekMies: 215, dataISO: '2026-09-20' })).toBe('zmierzone');
  });

  it('opcja dorosly(wiekMies) zastępuje granicę z reguły; wyjątek w niej nie daje pełnej wartości', () => {
    const o = { dorosly: (w) => w >= 240 };
    expect(tryb({ wiekMies: 230, dataISO: '2026-11-12' }, { wiekMies: 220, dataISO: '2026-01-12' }, o)).toBe('zmierzone');
    expect(tryb({ wiekMies: 250, dataISO: '2026-11-12' }, { wiekMies: 241, dataISO: '2026-02-12' }, o)).toBe('pelne');
    expect(tryb({ wiekMies: 512 }, { wiekMies: 500 }, { dorosly: () => { throw new Error('x'); } })).toBe('zmierzone');
  });
});

describe('pomiarBiezacy — najnowsza masa z dziennika i ostatni zmierzony wzrost', () => {
  it('A: masa od pacjentki miesiąc po wizycie — „≈”, wzrost i masa odniesienia z wizyty', () => {
    expect(D.pomiarBiezacy(WIZYTA_A, PUNKTY_A)).toEqual({
      masa: { wartosc: 73.4, wiekMies: 163, dataISO: '2026-11-12', zrodlo: 'pacjent' },
      wzrost: { wartosc: 162.9, wiekMies: 162, dataISO: '2026-10-13', zrodlo: 'gabinet' },
      odniesienie: { masa: 75.2, wzrost: 162.9, wiekMies: 162, dataISO: '2026-10-13', zrodloMasy: 'gabinet', zrodloWzrostu: 'gabinet', zWizyty: true },
      tryb: 'szacunek',
      odstepMies: 0,
      zDat: true,
      regula: D.REGULA_BMI_Z_OSTATNIEGO_WZROSTU,
    });
  });

  it('B: wzrost sprzed 4 miesięcy — BMI nie jest przeliczane', () => {
    const m = D.pomiarBiezacy(WIZYTA_B, PUNKTY_B);
    expect(m.masa).toEqual({ wartosc: 73.4, wiekMies: 163, dataISO: '2026-11-12', zrodlo: 'pacjent' });
    expect(m.odniesienie).toMatchObject({ masa: 77.9, wzrost: 161.4, dataISO: '2026-07-08', zWizyty: true });
    expect([m.tryb, m.odstepMies]).toEqual(['zmierzone', 4]);
  });

  it('C: dorosły — pełne BMI z nowej masy i wzrostu z wizyty', () => {
    const m = D.pomiarBiezacy(WIZYTA_C, PUNKTY_C);
    expect(m.masa).toEqual({ wartosc: 113.2, wiekMies: 512, dataISO: '2026-11-12', zrodlo: 'pacjent' });
    expect(m.wzrost).toEqual({ wartosc: 178, wiekMies: 510, dataISO: '2026-09-08', zrodlo: 'gabinet' });
    expect(m.tryb).toBe('pelne');
  });

  it('bez nowszej masy — null (Status zostaje przy wizycie)', () => {
    expect(D.pomiarBiezacy(WIZYTA_A, PUNKTY_A.slice(0, 2)), 'wpis z datą wizyty to ta sama wizyta').toBeNull();
    expect(D.pomiarBiezacy(WIZYTA_A, [])).toBeNull();
    expect(D.pomiarBiezacy(WIZYTA_A, null)).toBeNull();
    expect(D.pomiarBiezacy(null, PUNKTY_A)).toBeNull();
    expect(D.pomiarBiezacy(WIZYTA_A, [pkt('bez-masy', 'continue', '2026-11-12', 13, 7, null), pkt('bez-wieku', 'continue', '2026-11-12', 0, 0, 73), { id: 'x', type: 'kontrola', dateISO: '2026-11-12', ageYears: 13, ageMonths: 7, weight: 73 }])).toBeNull();
  });

  it('wpis w tym samym miesiącu życia co wizyta, ale z późniejszą datą — jest nowszy', () => {
    const m = D.pomiarBiezacy(WIZYTA_A, [pkt('pozniej', 'continue', '2026-10-28', 13, 6, 74.5, { weightSource: 'pacjent' })]);
    expect(m.masa).toEqual({ wartosc: 74.5, wiekMies: 162, dataISO: '2026-10-28', zrodlo: 'pacjent' });
    expect(m.tryb).toBe('szacunek');
  });

  it('wizyta bez pewnej daty pomiaru — rozstrzyga miesiąc życia; ten sam miesiąc nie przesuwa Statusu', () => {
    const wizyta = { wiekMies: 162, masa: 75.2, wzrost: 162.9, dataISO: null };
    expect(D.pomiarBiezacy(wizyta, [pkt('ten-sam', 'continue', '2026-10-28', 13, 6, 74.5)])).toBeNull();
    const m = D.pomiarBiezacy(wizyta, [pkt('nast', 'continue', '2026-11-12', 13, 7, 73.4, { weightSource: 'pacjent' })]);
    expect(m.masa.wartosc).toBe(73.4);
    expect([m.tryb, m.odstepMies, m.zDat], 'odstęp z wieku').toEqual(['szacunek', 1, false]);
    expect(D.pomiarBiezacy({ wiekMies: 162.4, masa: 75.2, wzrost: 162.9 }, [pkt('nast', 'continue', '', 13, 7, 73.4)]).masa.wiekMies, 'punkt bez daty').toBe(163);
  });

  it('najnowszy wpis ma własny wzrost — tryb „pomiar”: masa i wzrost z tego wpisu, ze swoim źródłem', () => {
    const m = D.pomiarBiezacy(WIZYTA_A, [
      pkt('p1', 'continue', '2026-11-12', 13, 7, 73.4, { weightSource: 'pacjent' }),
      pkt('p2', 'continue', '2026-12-10', 13, 7, 72.8, { weightSource: 'pacjent', height: 163.4, heightSource: 'pacjent' }),
    ]);
    expect(m.masa).toEqual({ wartosc: 72.8, wiekMies: 163, dataISO: '2026-12-10', zrodlo: 'pacjent' });
    expect(m.wzrost).toEqual({ wartosc: 163.4, wiekMies: 163, dataISO: '2026-12-10', zrodlo: 'pacjent' });
    expect([m.tryb, m.odniesienie]).toEqual(['pomiar', null]);
  });

  it('wzrost z wpisu dziennika nowszego niż wizyta, potem sama masa — odniesieniem jest ten wpis', () => {
    const m = D.pomiarBiezacy(WIZYTA_A, [
      pkt('g', 'continue', '2026-11-20', 13, 7, 73.0, { weightSource: 'gabinet', height: 163.2, heightSource: 'gabinet' }),
      pkt('p', 'continue', '2026-12-18', 13, 8, 71.9, { weightSource: 'pacjent' }),
    ]);
    expect(m.masa.wartosc).toBe(71.9);
    expect(m.odniesienie).toEqual({ masa: 73.0, wzrost: 163.2, wiekMies: 163, dataISO: '2026-11-20', zrodloMasy: 'gabinet', zrodloWzrostu: 'gabinet', zWizyty: false });
    expect(m.tryb).toBe('szacunek');
  });

  it('wizyta bez wzrostu i dziennik bez wzrostu — „brak-wzrostu”; masa i tak najnowsza', () => {
    const m = D.pomiarBiezacy({ wiekMies: 162, masa: 75.2, wzrost: null, dataISO: '2026-10-13' }, [pkt('p', 'continue', '2026-11-12', 13, 7, 73.4, { weightSource: 'pacjent' })]);
    expect([m.masa.wartosc, m.wzrost, m.odniesienie, m.tryb]).toEqual([73.4, null, null, 'brak-wzrostu']);
  });

  it('kolejność punktów na wejściu nie ma znaczenia; Zakończenie z masą też jest pomiarem', () => {
    const m = D.pomiarBiezacy(WIZYTA_A, [
      pkt('z', 'end', '2026-12-20', 13, 8, 71.0, { height: 163.5 }),
      pkt('p', 'continue', '2026-11-12', 13, 7, 73.4, { weightSource: 'pacjent' }),
    ].concat(PUNKTY_A.slice(0, 2)));
    expect([m.masa.wartosc, m.masa.dataISO, m.tryb]).toEqual([71.0, '2026-12-20', 'pomiar']);
  });
});

// ── Karta pacjenta: czytelne funkcje Sp_* i kafelek BMI „Przeglądu” wycięte z produkcyjnego vilda_auth_ui.js ────────
const AUTH = fs.readFileSync(path.join(ROOT, 'vilda_auth_ui.js'), 'utf8');
function fragment(od, doTekstu) {
  const i = AUTH.indexOf(od);
  expect(i, `vilda_auth_ui.js: nie znaleziono ${od}`).toBeGreaterThan(-1);
  expect(AUTH.indexOf(od, i + 1), `vilda_auth_ui.js: ${od} występuje więcej niż raz`).toBe(-1);
  const j = AUTH.indexOf(doTekstu, i + od.length);
  expect(j, `vilda_auth_ui.js: nie znaleziono końca po ${od}`).toBeGreaterThan(i);
  return AUTH.slice(i, j);
}
// e() (budowa elementów), et/xt/St (centyl, kafelek i liczba z showPatientCard), blok Sp_*, kafelki „Przeglądu” (Ko_*).
const KOD = [
  fragment('function e(t,a,n){', 'function oe('),
  fragment('function et(ct){', 'var Wt="";'),
  fragment('function Sp_dataPL(', '/* KONIEC P-STATUS-DZIENNIK */'),
  fragment('function Ob_zeroMg(', 'function Ob_przerwa('),
  fragment('function Ko_zapomnij(', 'function Ko_werdykt('),
].join('\n');

// Siatka BMI SYNTETYCZNA (L = 1, M = 23,5, S = 0,1 w całym zakresie OLAF) — test sprawdza, którą wartość i w jakim wieku
// Karta oddaje silnikowi i jak rysuje wynik; prawdziwe siatki i liczby sprawdza e2e (status-dziennik.spec.mjs).
const SIATKA = { 36: [1, 23.5, 0.1], 216: [1, 23.5, 0.1] };

function srodowisko(opcje = {}) {
  const doc = atrapaDokumentu();
  doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
  const w = { document: doc };
  if (!opcje.bezDziennika) loadBrowserScript('vilda_cykle_leczenia.js', w);
  if (!opcje.bezBmi) {
    loadBrowserScript('vilda_bmi.js', w);
    w.VildaBmi.ustawDane({ LMS_BMI_OLAF_GIRLS: SIATKA, LMS_BMI_OLAF_BOYS: SIATKA });
  }
  if (opcje.wiekDokladny) w.vildaWiekPomiaruMies = (r, _iso, pelne) => (opcje.wiekDokladny(r, pelne));
  const bledy = [];
  const sluchacze = [];
  const K = new Function('i', 'Ot', 'Le', 'Ob_dzSluchacze', 'Ob_dzPunkty', `${KOD}
    return { e, et, xt, St, Sp_dataPL, Sp_dataKrotka, Sp_dzien, Sp_dataWizyty, Sp_wiekDokladny, Sp_model, Sp_para, Sp_kafelki, Sp_nota, Sp_sekcja, Sp_przegladBmi, Ko_kafelki };`)(
    w, (k, x) => bledy.push([k, String(x && x.stack || x)]), (m) => `${Math.floor(m / 12)} lat ${m % 12} mies.`, sluchacze, (rekord) => rekord.obesityTherapyPoints);
  const wywolaniaEn = [];
  // Centyle masy i wzrostu: w aplikacji En → calcPercentileStats; tu wartości stałe i zapis wywołań.
  const En = (wartosc, plec, lata, metryka, zrodlo, wp) => { wywolaniaEn.push([wartosc, +(lata * 12).toFixed(2), metryka, zrodlo, wp.wiekMies]); return { percentile: metryka === 'WT' ? 97.4 : 64.2 }; };
  const narzedzia = (nad = {}) => ({ xt: K.xt, et: K.et, St: K.St, En, bmi: w.VildaBmi, plec: 'F', zrodlo: 'OLAF', populacja: 'OGOLNA', odniesienieDoroslego: { wiekMies: 216, zrodlo: 'OLAF' }, ...nad });
  return { w, doc, K, bledy, sluchacze, wywolaniaEn, narzedzia };
}

const teksty = (el, selektor) => el.querySelectorAll(selektor).map((x) => x.textContent);
/** Kafelek → { klasa, etykieta, wartosc, linie: [klasa bez przedrostka: tekst] } do porównań. */
const opisKafla = (k) => ({
  klasa: k.className.replace(/vilda-patient-stat/g, '').trim(),
  etykieta: teksty(k, '.vilda-patient-stat-label')[0],
  wartosc: teksty(k, '.vilda-patient-stat-value')[0],
  linie: k.querySelectorAll('.vilda-patient-stat-sub, .vilda-patient-stat-extra, .vilda-patient-stat-sub-alt, .vilda-patient-stat-zr, .vilda-patient-stat-zm-k, .vilda-patient-stat-zm-v')
    .map((x) => `${x.className.replace(/vilda-patient-stat-/g, '')}: ${x.textContent}`),
});
const UZYTKOWNIK_A = { dobISO: '2013-04-11', measuredAtISO: '2026-10-13' };
const daneA = (nad = {}) => ({ wiekMies: 162, wiekDokladny: 162.07, masa: 75.2, wzrost: 162.9, user: UZYTKOWNIK_A, migawka: { savedAtISO: '2026-10-13T10:00:00Z' }, ...nad });

describe('Karta: daty i wiek pomiaru (Sp_dataPL, Sp_dataKrotka, Sp_para, Sp_dataWizyty, Sp_wiekDokladny)', () => {
  const { K, w } = srodowisko();

  it('data polska, krótka w tym samym roku, para „masa … · wzrost …”', () => {
    expect(K.Sp_dataPL('2026-11-12')).toBe('12.11.2026');
    expect(K.Sp_dataPL('')).toBe('');
    expect(K.Sp_dataKrotka('2026-11-12', '2026-10-13')).toBe('12.11');
    expect(K.Sp_dataKrotka('2027-01-12', '2026-10-13')).toBe('12.01.2027');
    expect(K.Sp_para({ dataISO: '2026-11-12', wiekMies: 163 }, { dataISO: '2026-10-13', wiekMies: 162 })).toBe('masa 12.11 · wzrost 13.10');
    expect(K.Sp_para({ dataISO: '2027-01-12', wiekMies: 165 }, { dataISO: '2026-10-13', wiekMies: 162 })).toBe('masa 12.01.2027 · wzrost 13.10.2026');
    expect(K.Sp_para({ dataISO: '2026-11-12', wiekMies: 163 }, { dataISO: null, wiekMies: 162 }), 'wizyta bez pewnej daty — wiek').toBe('masa 12.11.2026 · wzrost 13 lat 6 mies.');
  });

  it('data pomiaru wizyty: measuredAtISO; bez niej dzień zapisu tylko zgodny z zapisanym wiekiem', () => {
    const vault = { calcAgeFromDOB: (_dob, iso) => ({ totalMonths: iso.startsWith('2026-10') ? 162 : 163 }) };
    expect(K.Sp_dataWizyty({ measuredAtISO: '2026-10-13' }, null, 162, vault)).toBe('2026-10-13');
    expect(K.Sp_dataWizyty({ dobISO: '2013-04-11' }, { savedAtISO: '2026-10-13T10:00:00' }, 162, vault)).toBe('2026-10-13');
    expect(K.Sp_dataWizyty({ dobISO: '2013-04-11' }, { savedAtISO: '2026-11-20T10:00:00' }, 162, vault), 'ponowny zapis starej wizyty').toBeNull();
    expect(K.Sp_dataWizyty({}, { savedAtISO: '2026-10-13T10:00:00' }, 162, vault), 'bez daty urodzenia').toBeNull();
    expect(K.Sp_dataWizyty({ dobISO: '2013-04-11' }, { savedAtISO: '2026-10-13T10:00:00' }, 162, null)).toBeNull();
  });

  it('dokładny wiek wpisu: reguła wieku zapisanej wizyty na dacie wpisu; bez niej null (pełne miesiące)', () => {
    expect(K.Sp_wiekDokladny('2013-04-11', '2026-11-12', 163)).toBeNull();
    const wywolania = [];
    w.vildaWiekPomiaruMies = (r, iso, pelne) => { wywolania.push([r.user, iso, pelne]); return 163.03; };
    expect(K.Sp_wiekDokladny('2013-04-11', '2026-11-12', 163)).toBe(163.03);
    expect(wywolania).toEqual([[{ dobISO: '2013-04-11', measuredAtISO: '2026-11-12', age: 13, ageMonths: 7 }, null, 163]]);
    expect(K.Sp_wiekDokladny(null, '2026-11-12', 163)).toBeNull();
    delete w.vildaWiekPomiaruMies;
  });
});

describe('Karta: model sekcji „Pomiar” (Sp_model)', () => {
  it('nowsza masa — model z wiekiem masy (z wpisu) i wiekiem odniesienia (z wizyty, dokładny z Karty)', () => {
    const { K, narzedzia } = srodowisko({ wiekDokladny: (r) => (r.user.measuredAtISO === '2026-11-12' ? 163.03 : null) });
    const S = K.Sp_model(narzedzia(daneA()), PUNKTY_A);
    expect(S.model.tryb).toBe('szacunek');
    expect(S.wiekMasy).toEqual({ mies: 163, dokl: 163.03 });
    expect(S.wiekOdn).toEqual({ mies: 162, dokl: 162.07 });
  });

  it('bez nowszej masy, bez punktów, bez modułu dziennika albo bez silnika BMI — null (Status jak dotąd)', () => {
    const { K, narzedzia } = srodowisko();
    expect(K.Sp_model(narzedzia(daneA()), PUNKTY_A.slice(0, 2))).toBeNull();
    expect(K.Sp_model(narzedzia(daneA()), [])).toBeNull();
    expect(K.Sp_model(narzedzia(daneA({ wiekMies: null })), PUNKTY_A)).toBeNull();
    expect(K.Sp_model(narzedzia(daneA({ bmi: null })), PUNKTY_A)).toBeNull();
    const bez = srodowisko({ bezDziennika: true });
    expect(bez.K.Sp_model(bez.narzedzia(daneA()), PUNKTY_A)).toBeNull();
  });
});

describe('Karta: kafelki sekcji „Pomiar” (Sp_kafelki) i linia nad nimi (Sp_nota)', () => {
  it('A — dziecko, wzrost sprzed miesiąca: Waga z masą z gabinetu pod kreską, BMI i Cole „≈” bez koloru, zmierzone pod kreską', () => {
    const { K, narzedzia, wywolaniaEn, bledy } = srodowisko();
    const o = narzedzia(daneA());
    const S = K.Sp_model(o, PUNKTY_A);
    const kafle = K.Sp_kafelki(S, o).map(opisKafla);
    expect(kafle).toEqual([
      { klasa: '--ok', etykieta: 'Wzrost', wartosc: '162,9 cm', linie: ['sub: 64. centyl', 'zr: 13.10.2026gabinet'] },
      { klasa: '--alert', etykieta: 'Waga', wartosc: '73,4 kg', linie: ['extra: 97. centyl', 'zr: 12.11.2026pacjent', 'zr: 13.10.2026gabinet', 'zm-v zm-v--alert: 75,2 kg · 97. centyl'] },
      { klasa: '--szac', etykieta: 'BMI', wartosc: '≈ 27,7 kg/m²', linie: ['sub: ≈ 96. centyl', 'zr: masa 12.11 · wzrost 13.10', 'zm-k: zmierzone 13.10.2026', 'zm-v zm-v--alert: 28,3 · 98. centyl'] },
      { klasa: '--szac', etykieta: "Wskaźnik Cole'a", wartosc: '≈ 117,7%', linie: ['zr: masa 12.11 · wzrost 13.10', 'zm-k: zmierzone 13.10.2026', 'zm-v zm-v--alert: 120,6%'] },
    ]);
    // centyle: wzrost w wieku wizyty (dokładnym z Karty), masa w wieku wpisu, masa z gabinetu w wieku wizyty
    expect(wywolaniaEn).toEqual([[162.9, 162, 'HT', 'OLAF', 162.07], [73.4, 163, 'WT', 'OLAF', null], [75.2, 162, 'WT', 'OLAF', 162.07]]);
    expect(K.Sp_nota(S)).toBe("Masa z 12.11.2026 — od pacjenta (Wpisy leczenia). Wzrost z 13.10.2026 — gabinet. BMI i wskaźnik Cole'a przeliczone z tych dwóch pomiarów (≈), bez oceny kolorem.");
    expect(bledy).toEqual([]);
  });

  it('A — znak „≈” jest osobnym elementem przed wartością i podpisem', () => {
    const { K, narzedzia } = srodowisko();
    const o = narzedzia(daneA());
    const bmi = K.Sp_kafelki(K.Sp_model(o, PUNKTY_A), o)[2];
    expect(teksty(bmi, '.vilda-szac')).toEqual(['≈', '≈']);
    expect(bmi.querySelectorAll('.vilda-patient-stat-zm-odstep')).toHaveLength(1);
  });

  it('B — wzrost starszy niż 3 miesiące: BMI i Cole zmierzone, z datą i „potrzebny pomiar wzrostu”', () => {
    const { K, narzedzia } = srodowisko();
    const o = narzedzia({ wiekMies: 158, wiekDokladny: null, masa: 77.9, wzrost: 161.4, user: { dobISO: '2013-04-11', measuredAtISO: '2026-07-08' } });
    const S = K.Sp_model(o, PUNKTY_B);
    const kafle = K.Sp_kafelki(S, o).map(opisKafla);
    expect(kafle.map((k) => [k.klasa, k.etykieta, k.wartosc])).toEqual([['--ok', 'Wzrost', '161,4 cm'], ['--alert', 'Waga', '73,4 kg'], ['--alert', 'BMI', '29,9 kg/m²'], ['--alert', "Wskaźnik Cole'a", '127,3%']]);
    expect(kafle[1].linie).toEqual(['extra: 97. centyl', 'zr: 12.11.2026pacjent', 'zr: 08.07.2026gabinet', 'zm-v zm-v--alert: 77,9 kg · 97. centyl']);
    expect(kafle[2].linie).toEqual(['extra: >99. centyl', 'zr: z pomiaru 08.07.2026', 'zr zr--mocne: potrzebny pomiar wzrostu']);
    expect(kafle[3].linie).toEqual(['zr: z pomiaru 08.07.2026', 'zr zr--mocne: potrzebny pomiar wzrostu']);
    expect(K.Sp_nota(S)).toBe("Masa z 12.11.2026 — od pacjenta (Wpisy leczenia). Wzrost, BMI i wskaźnik Cole'a z pomiaru 08.07.2026: wzrost ma ponad 3 miesiące, więc BMI nie jest przeliczane z nowej masy.");
  });

  it('C — dorosły: pełne BMI z kolorem stopnia, masa docelowa z nowej masy; kafelki wizyty spoza reguły zostają', () => {
    const { K, narzedzia, wywolaniaEn, w } = srodowisko();
    const skale = K.xt('Skale odniesienia', 'OLAF · BMI', 'wzrost — siatki OLAF (18 lat)', 'neutral', 'masa ciała — standardy BMI dla dorosłych');
    const talia = K.xt('Obwód talii', '112,0 cm', 'zwiększone ryzyko', 'alert', null);
    const stare = ['Wzrost', 'Waga', 'BMI', 'Masa ciała docelowa'].map((l) => K.xt(l, 'stara', null, 'neutral', null));
    const o = narzedzia({ wiekMies: 510, wiekDokladny: null, masa: 118, wzrost: 178, plec: 'M', user: { dobISO: '1984-03-02', measuredAtISO: '2026-09-08' }, kafelki: stare.concat([talia, skale]) });
    const S = K.Sp_model(o, PUNKTY_C);
    const wynik = K.Sp_kafelki(S, o);
    const cel = w.VildaBmi.celMasyDorosly({ wzrostCm: 178, masaKg: 113.2 });
    expect(wynik.map(opisKafla)).toEqual([
      { klasa: '', etykieta: 'Wzrost', wartosc: '178,0 cm', linie: ['zr: 08.09.2026gabinet'] },
      { klasa: '--alert', etykieta: 'Waga', wartosc: '113,2 kg', linie: ['extra: ocena wg BMI', 'zr: 12.11.2026pacjent', 'zr: 08.09.2026gabinet', 'zm-v zm-v--alert: 118,0 kg'] },
      { klasa: '--alert', etykieta: 'BMI', wartosc: '35,7 kg/m²', linie: ['extra: Otyłość II stopnia', 'zr: masa 12.11 · wzrost 08.09'] },
      { klasa: '', etykieta: 'Masa ciała docelowa', wartosc: `${K.St(cel.cel.masa, 1)} kg`, linie: [`sub: −${K.St(Math.abs(cel.cel.roznica), 1)} kg do górnej granicy normy`, `sub-alt: −${K.St(Math.abs(cel.posredni.roznica), 1)} kg do BMI 30 — koniec otyłości`] },
      opisKafla(talia),
      opisKafla(skale),
    ]);
    expect(wynik.slice(4)).toEqual([talia, skale]);
    expect(wywolaniaEn, 'dorosły: bez centyli masy i wzrostu z siatek dziecięcych').toEqual([]);
    expect(K.Sp_nota(S)).toBe('Masa z 12.11.2026 — od pacjenta (Wpisy leczenia). Wzrost z 08.09.2026 — gabinet. U dorosłego wzrost się nie zmienia, więc BMI i masa docelowa liczą się z nowej masy i tego wzrostu.');
  });

  it('wpis z własnym wzrostem („pomiar”): wszystko zmierzone tego dnia, bez „≈” i bez bloku pod kreską', () => {
    const { K, narzedzia } = srodowisko();
    const o = narzedzia(daneA());
    const S = K.Sp_model(o, [pkt('p', 'continue', '2026-12-10', 13, 7, 72.8, { weightSource: 'pacjent', height: 163.4, heightSource: 'pacjent' })]);
    const kafle = K.Sp_kafelki(S, o).map(opisKafla);
    expect(kafle.map((k) => [k.klasa, k.etykieta, k.wartosc, k.linie])).toEqual([
      ['--ok', 'Wzrost', '163,4 cm', ['sub: 64. centyl', 'zr: 10.12.2026pacjent']],
      ['--alert', 'Waga', '72,8 kg', ['extra: 97. centyl', 'zr: 10.12.2026pacjent']],
      ['--improve', 'BMI', '27,3 kg/m²', ['extra: 95. centyl']],
      ['--improve', "Wskaźnik Cole'a", '116,0%', []],
    ]);
    expect(K.Sp_nota(S)).toBe('Masa i wzrost z 10.12.2026 — od pacjenta (Wpisy leczenia).');
  });

  it('wizyta i dziennik bez wzrostu: sama Waga (bez BMI), linia mówi dlaczego', () => {
    const { K, narzedzia } = srodowisko();
    const o = narzedzia(daneA({ wzrost: null }));
    const S = K.Sp_model(o, PUNKTY_A.slice(2));
    expect(K.Sp_kafelki(S, o).map((k) => opisKafla(k).etykieta)).toEqual(['Waga']);
    expect(K.Sp_nota(S)).toBe('Masa z 12.11.2026 — od pacjenta (Wpisy leczenia). Wzrostu nie zmierzono, więc BMI nie ma.');
  });

  it('dorosły z wzrostem sprzed 18. roku życia (≤ 3 mies.): układ dorosłego, BMI „≈” ze stopniem, Waga bez koloru', () => {
    const { K, narzedzia } = srodowisko();
    const o = narzedzia({ wiekMies: 215, wiekDokladny: null, masa: 96, wzrost: 170, user: { dobISO: '2008-10-20', measuredAtISO: '2026-09-25' } });
    const S = K.Sp_model(o, [pkt('p', 'continue', '2026-11-25', 18, 1, 92, { weightSource: 'pacjent' })]);
    expect(S.model.tryb).toBe('szacunek');
    const kafle = K.Sp_kafelki(S, o).map(opisKafla);
    expect(kafle.map((k) => [k.klasa, k.etykieta, k.wartosc])).toEqual([['', 'Wzrost', '170,0 cm'], ['', 'Waga', '92,0 kg'], ['--szac', 'BMI', '≈ 31,8 kg/m²'], ['--szac', 'Masa ciała docelowa', '≈ 72,0 kg']]);
    expect(kafle[2].linie).toEqual(['sub: ≈ Otyłość I stopnia', 'zr: masa 25.11 · wzrost 25.09', 'zm-k: zmierzone 25.09.2026', 'zm-v zm-v--alert: 33,2 · >99. centyl']);
    expect(K.Sp_nota(S)).toBe('Masa z 25.11.2026 — od pacjenta (Wpisy leczenia). Wzrost z 25.09.2026 — gabinet. BMI przeliczone z tych dwóch pomiarów (≈), bez oceny kolorem.');
  });
});

describe('Karta: sekcja „Pomiar” (Sp_sekcja) — stan wyjściowy, nowsza masa, odświeżenie po zapisie wpisu', () => {
  function sekcja(punkty, nad = {}) {
    const s = srodowisko();
    const host = s.doc.body.appendChild(s.doc.createElement('div'));
    const bazowe = ['Wzrost', 'Waga', 'BMI', "Wskaźnik Cole'a"].map((l) => s.K.xt(l, `wizyta ${l}`, null, 'neutral', null));
    const o = s.narzedzia(daneA({ host, kafelki: bazowe, nota: 'Dane z wieku 13 lat 6 mies.', patientId: 'pac-1', rekord: { obesityTherapyPoints: punkty }, notatki: [], ...nad }));
    return { ...s, host, bazowe, o, wynik: s.K.Sp_sekcja(o) };
  }

  it('bez nowszej masy: nagłówek, linia wieku i siatka z TYMI SAMYMI kafelkami wizyty; słuchacz zapisany', () => {
    const x = sekcja(PUNKTY_A.slice(0, 2));
    expect(x.wynik).toBe(true);
    expect(x.host.children.map((c) => [c.tagName, c.className, c.textContent.slice(0, 27)])).toEqual([
      ['P', 'vilda-patient-section-h', 'Pomiar'], ['P', 'vilda-patient-age-note', 'Dane z wieku 13 lat 6 mies.'], ['DIV', 'vilda-patient-stats-grid', 'Wzrostwizyta WzrostWagawizy']]);
    expect(x.host.children[2].children).toEqual(x.bazowe);
    expect(x.host.children[2].getAttribute('data-pomiar')).toBeNull();
    expect(x.sluchacze.map((s) => [s.pid, s.ct === x.host])).toEqual([['pac-1', true]]);
  });

  it('nowsza masa przy otwarciu Karty: kafelki reguły, linia „z jakich dni”, atrybut trybu', () => {
    const x = sekcja(PUNKTY_A);
    const siatka = x.host.children[2];
    expect(siatka.getAttribute('data-pomiar')).toBe('szacunek');
    expect(siatka.children.map((k) => opisKafla(k).wartosc)).toEqual(['162,9 cm', '73,4 kg', '≈ 27,7 kg/m²', '≈ 117,7%']);
    expect(x.host.children[1].textContent.startsWith('Masa z 12.11.2026 — od pacjenta (Wpisy leczenia).')).toBe(true);
  });

  it('zapis wpisu (powiadomienie dziennika) przełącza sekcję w miejscu; usunięcie wpisu wraca do kafelków wizyty', () => {
    const x = sekcja(PUNKTY_A.slice(0, 2), { nota: '' });
    expect(x.host.children.map((c) => c.className), 'bez linii wieku').toEqual(['vilda-patient-section-h', 'vilda-patient-stats-grid']);
    x.sluchacze[0].fn({ punkty: PUNKTY_A });
    expect(x.host.children.map((c) => c.className)).toEqual(['vilda-patient-section-h', 'vilda-patient-age-note', 'vilda-patient-stats-grid']);
    expect(x.host.children[2].getAttribute('data-pomiar')).toBe('szacunek');
    expect(opisKafla(x.host.children[2].children[1]).wartosc).toBe('73,4 kg');
    x.sluchacze[0].fn({ punkty: PUNKTY_A.slice(0, 2) });
    expect(x.host.children.map((c) => c.className)).toEqual(['vilda-patient-section-h', 'vilda-patient-stats-grid']);
    expect(x.host.children[1].children).toEqual(x.bazowe);
    expect(x.host.children[1].getAttribute('data-pomiar')).toBeNull();
    expect(x.bledy).toEqual([]);
  });

  it('Gabinet aktualizuje przeniesioną siatkę i zachowuje źródło danych przy tym samym wieku wizyty', () => {
    const isCurrent = () => true;
    const x = sekcja(PUNKTY_A.slice(0, 2), { isCurrent });
    const [, wiek, siatka] = x.host.children;
    const pomiar = x.host.appendChild(x.doc.createElement('section'));
    pomiar.setAttribute('data-home-measurement-age-duplicate', '');
    pomiar.appendChild(siatka);
    x.host.removeChild(wiek);
    x.bazowe[1].firstChild.textContent = 'Masa';

    const sluchacz = x.sluchacze[0];
    expect(sluchacz).toMatchObject({ pid: 'pac-1', ct: siatka, home: true, isCurrent });
    sluchacz.fn({ punkty: PUNKTY_A });
    expect(pomiar.children).toEqual([wiek, siatka]);
    expect(wiek.textContent).toContain('Masa z 12.11.2026 — od pacjenta (Wpisy leczenia).');
    expect(siatka.getAttribute('data-pomiar')).toBe('szacunek');
    expect(siatka.children.map((k) => opisKafla(k).wartosc)).toEqual(['162,9 cm', '73,4 kg', '≈ 27,7 kg/m²', '≈ 117,7%']);

    sluchacz.fn({ punkty: PUNKTY_A.slice(0, 2) });
    expect(pomiar.children).toEqual([siatka]);
    expect(siatka.children).toEqual(x.bazowe);
    expect(siatka.getAttribute('data-pomiar')).toBeNull();
    expect(x.bledy).toEqual([]);
  });

  it('błąd przy rysowaniu kafelków reguły nie psuje Statusu — zostają kafelki wizyty', () => {
    const x = sekcja(PUNKTY_A, { En: () => { throw new Error('centyl'); }, bmi: { bmi: () => { throw new Error('silnik'); } } });
    expect(x.host.children[2].children.map((k) => opisKafla(k).etykieta)).toEqual(['Wzrost', 'Waga']);
    const y = sekcja(PUNKTY_A, { et: () => { throw new Error('etykieta'); } });
    expect(y.host.children[2].children).toEqual(y.bazowe);
    expect(y.bledy.map((b) => b[0])).toEqual(['status dziennik']);
  });

  it('bez kafelków wizyty, bez modułu dziennika albo bez silnika BMI — false (showPatientCard rysuje jak dotąd)', () => {
    const s = srodowisko();
    const host = s.doc.createElement('div');
    expect(s.K.Sp_sekcja(s.narzedzia(daneA({ host, kafelki: [] })))).toBe(false);
    expect(s.K.Sp_sekcja(s.narzedzia(daneA({ host, kafelki: [s.K.xt('Waga', '1', null, 'neutral', null)], bmi: null })))).toBe(false);
    const bez = srodowisko({ bezDziennika: true });
    expect(bez.K.Sp_sekcja(bez.narzedzia(daneA({ host, kafelki: [bez.K.xt('Waga', '1', null, 'neutral', null)] })))).toBe(false);
    expect(host.children).toEqual([]);
  });
});

describe('„Leczenie → Przegląd”: kafelek BMI, gdy ostatni wpis nie ma wzrostu (Sp_przegladBmi → Ko_kafelki)', () => {
  const procent = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1).replace('.', ',')}%`;
  const kafelBmi = (K, prz) => {
    const el = K.Ko_kafelki({ dawka: '2,4 mg' }, prz).children[3];
    return { v: teksty(el, '.vilda-ko-v')[0], szac: teksty(el, '.vilda-ko-v .vilda-szac'), cz: el.querySelectorAll('.vilda-ko-cz').map((c) => [c.textContent, c.className.replace(/vilda-ko-cz(?= |$)/, '').replace('vilda-ko-cz', '').trim()]) };
  };

  it('dziecko, wzrost sprzed miesiąca: „≈ 27,7”, daty pomiarów i wartość zmierzona; próg ChPL zostaje', () => {
    const { K } = srodowisko();
    const sp = K.Sp_przegladBmi(PUNKTY_A, PUNKTY_A[2], 31.25, procent);
    expect(sp).toEqual({ tryb: 'szacunek', szac: true, wartosc: '27,7', para: 'masa 12.11 · wzrost 13.10', zmierzone: 'zmierzone 13.10: 28,3', zWpisu: 'z wpisu 13.10.2026', redBmi: '' });
    const prog = { miara: 'BMI', tekst: '≥5%' };
    expect(kafelBmi(K, { spBmi: sp, bmiV: '—', bmiBrak: true, miara: 'BMI', od: 'od włączenia', prog })).toEqual({
      v: '≈ 27,7', szac: ['≈'], cz: [['masa 12.11 · wzrost 13.10', ''], ['zmierzone 13.10: 28,3', ''], ['próg ChPL ≥5%', '']] });
  });

  it('dziecko, wzrost starszy niż 3 miesiące: BMI zmierzone z datą wpisu i „potrzebny pomiar wzrostu”; ocena wg ChPL bez zmian', () => {
    const { K } = srodowisko();
    const sp = K.Sp_przegladBmi(PUNKTY_B, PUNKTY_B[5], 31.25, procent);
    expect(sp).toMatchObject({ tryb: 'zmierzone', szac: false, wartosc: '29,9', zWpisu: 'z wpisu 08.07.2026' });
    const prz = { spBmi: sp, bmiV: '—', bmiBrak: true, miara: 'BMI', od: 'od włączenia', prog: { miara: 'BMI', tekst: '≥5%' }, ocena: { miara: 'BMI', tekst: '−4,3%' }, ocenaZ: '08.07.2026' };
    expect(kafelBmi(K, prz)).toEqual({ v: '29,9', szac: [], cz: [['z wpisu 08.07.2026', ''], ['potrzebny pomiar wzrostu', '--mocne'], ['ocena: −4,3%', ''], ['próg ChPL ≥5%', '']] });
    // ocena z innego wpisu niż wartość kafelka — wpis oceny zostaje nazwany
    expect(kafelBmi(K, { ...prz, ocenaZ: '10.06.2026' }).cz[2]).toEqual(['ocena: −4,3% (z wpisu 10.06.2026)', '']);
  });

  it('dorosły: pełne BMI z nowej masy, zmiana od Włączenia i daty pomiarów', () => {
    const { K } = srodowisko();
    const bmiStart = 124.6 / (1.78 * 1.78);
    const sp = K.Sp_przegladBmi(PUNKTY_C, PUNKTY_C[3], bmiStart, procent);
    expect(sp).toMatchObject({ tryb: 'pelne', szac: false, wartosc: '35,7', para: 'masa 12.11 · wzrost 08.09', redBmi: '−9,1%' });
    expect(kafelBmi(K, { spBmi: sp, bmiV: '—', bmiBrak: true, miara: 'masa ciała', od: 'od włączenia', prog: { miara: 'masa ciała', tekst: '≥5%' } })).toEqual({
      v: '35,7', szac: [], cz: [['−9,1% od włączenia', ''], ['masa 12.11 · wzrost 08.09', '']] });
  });

  it('nic do przeliczenia — null i kafelek jak dotąd: ostatni wpis ze wzrostem, brak wcześniejszego wzrostu, brak silnika', () => {
    const { K } = srodowisko();
    expect(K.Sp_przegladBmi(PUNKTY_A, PUNKTY_A[1], 31.25, procent), 'ostatni wpis ma wzrost').toBeNull();
    expect(K.Sp_przegladBmi([pkt('a', 'continue', '2026-10-13', 13, 6, 75.2), pkt('b', 'continue', '2026-11-12', 13, 7, 73.4)], pkt('b', 'continue', '2026-11-12', 13, 7, 73.4), null, procent)).toBeNull();
    expect(K.Sp_przegladBmi(null, PUNKTY_A[2], 31.25, procent)).toBeNull();
    expect(srodowisko({ bezBmi: true }).K.Sp_przegladBmi(PUNKTY_A, PUNKTY_A[2], 31.25, procent)).toBeNull();
    expect(srodowisko({ bezDziennika: true }).K.Sp_przegladBmi(PUNKTY_A, PUNKTY_A[2], 31.25, procent)).toBeNull();
    expect(kafelBmi(K, { bmiV: '—', bmiBrak: true, miara: 'BMI', od: 'od włączenia', prog: { miara: 'BMI', tekst: '≥5%' } })).toEqual({ v: '—', szac: [], cz: [['brak wzrostu w ostatnim wpisie', ''], ['próg ChPL ≥5%', '']] });
    expect(kafelBmi(K, { bmiV: '28,3', redBmi: '−9,3%', miara: 'BMI', od: 'od włączenia', prog: { miara: 'BMI', tekst: '≥5%' } })).toEqual({ v: '28,3', szac: [], cz: [['−9,3% od włączenia', ''], ['próg ChPL ≥5%', '']] });
  });
});

describe('źródło łatek Karty (vilda_auth_ui.js)', () => {
  it('sekcję „Pomiar” rysuje Sp_sekcja, a gałąź zapasowa jest tą samą instrukcją co dotąd', () => {
    expect(AUTH).toContain('HomeJournalStatus=i.VildaHomeVisitComparisonModel.latest(t,HomeVisitRows)?.snapshotId===HomeInline.snapshotId;');
    expect(AUTH).toContain('(!HomePatientRequested||HomeJournalStatus&&(PsZ||["F","K","M"].includes(m.sex)))&&typeof Sp_sekcja=="function"&&Sp_sekcja({host:Nt,zrodloPomiaru:PsZ,bezPlci:!!PsZ&&!S,kafelki:At,nota:Gb3,patientId:t,rekord:s,migawka:c,user:m,notatki:GdNotatki,wiekMies:I,wiekDokladny:Gw0,masa:M,wzrost:D,plec:it,zrodlo:h,populacja:KartaPopulacja,bmi:Tb,odniesienieDoroslego:SDo,vault:o,xt:xt,et:et,St:St,En:En,isCurrent:HomePatientRequested?HomePatientIsCurrent:null})||At.length>0&&(Nt.appendChild(e("p",{class:"vilda-patient-section-h",text:"Pomiar"})),Gb3&&Nt.appendChild(e("p",{class:"vilda-patient-age-note",text:Gb3})),Nt.appendChild(e("div",{class:"vilda-patient-stats-grid"},At)));');
  });

  it('dane „Przeglądu” niosą wynik reguły tylko wtedy, gdy ostatni wpis nie ma BMI', () => {
    expect(AUTH).toContain('spBmi:v==null&&typeof Sp_przegladBmi=="function"?Sp_przegladBmi(o,c,h,be):null,ocena:Kl_out.redukcja,');
  });
});
