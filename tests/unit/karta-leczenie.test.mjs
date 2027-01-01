import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { preparatyZalecen } from '../support/zalecenia-otylosci.mjs';

// P-KARTA-LECZENIE, etap 1 (decyzje właściciela 2026-11-19, D1–D5; docs/KARTA_LECZENIE_PLAN.md). Zakładka „Leczenie”
// i pasek leczenia nad zakładkami Karty pacjenta. Testy wołają PRAWDZIWE funkcje Karty wycięte z produkcyjnego
// vilda_auth_ui.js (konwencja karta-otylosc-r6.test.mjs): Kl_leczenie buduje zakładkę z tymi samymi blokami co dotąd
// (wl, kl, Ob_dz → Cl, „Wpisy leczenia”, Ml, jl) i paski z wartości, które te same wywołania oddają obok rysunku.
// Kryteria ChPL i moduł cykli — prawdziwe (loader, zależności). Statystyka wzrostu (hSDS) podstawiona prostą funkcją
// liniową: test porównuje pasek z kafelkiem z tego samego rysunku, a nie liczy hSDS. Lekka atrapa DOM (bez CSS),
// więc dopasowanie szerokości pasków sprawdza e2e. Dane wyłącznie FIKCYJNE.
// P-GH-WZNOWIENIE, część 1 (decyzje właściciela 2026-11-20, W1–W4): kursy GH z vilda_trajectory_analysis.js
// (VildaTrajectoryAnalysis.ghKursy — ładowany na tych samych stronach co Karta, więc i tutaj) — bieżący kurs w wl/kl,
// trend (Pl) i pas na siatkach (prawdziwe Lt wycięte z showPatientCard).
// P-KARTA-LECZENIE, etap 2 (makieta hybrydy 2026-11-19, „zaczynaj etap 2” 2026-11-21): grupa otyłości jako jedna karta
// leczenia z przełącznikiem „Przegląd | Wpisy (N) | Analiza” (Ko_karta) — kafelki i linia oceny z obiektów wyjściowych
// Cl/Ml (te same obliczenia co panel), sekcja „Wpisy leczenia” z prawdziwego vilda_cykle_leczenia.js w układzie „karta”.
// P-KARTA-LECZENIE, etap 3 (makieta hybrydy 2026-11-19, „Etap 3, karta leczenia GH” 2026-11-21): grupa GH jako jedna karta
// leczenia GH z przełącznikiem „Przegląd | Trend dawki | Analiza” (Kg_karta) — kafelki z obiektów wyjściowych wl/kl (te
// same obliczenia co pola podsumowania i kafelki panelu), trend dawki z prawdziwego Pl w trybie karty.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUTH = fs.readFileSync(path.join(korzen, 'vilda_auth_ui.js'), 'utf8');

function fragment(od, doTekstu) {
  const i = AUTH.indexOf(od);
  expect(i, `vilda_auth_ui.js: nie znaleziono ${od}`).toBeGreaterThan(-1);
  expect(AUTH.indexOf(od, i + 1), `vilda_auth_ui.js: ${od} występuje więcej niż raz`).toBe(-1);
  const j = AUTH.indexOf(doTekstu, i + od.length);
  expect(j, `vilda_auth_ui.js: nie znaleziono końca po ${od}`).toBeGreaterThan(i);
  return AUTH.slice(i, j);
}

// e() i oe() (budowa elementów), blok Karty od Tt() do Pl() (formatowanie, podsumowania i panele GH i otyłości,
// grupa Ob_dz, karta „wg notatek” jl, blok Gw_* i blok Kl_*), Pl() („Trend leczenia GH”) oraz bi() (nazwa leku
// w karcie „wg notatek”).
const KOD = [
  fragment('function e(t,a,n){', 'function un('),
  fragment('function Tt(', 'function Pl('),
  fragment('function Pl(', '/* P-GH-DO-KARTY 5a (decyzja E5 9'),
  fragment('function bi(', 'function ro('),
].join('\n');
// Rozpoznanie notatki z kontroli leczenia GH (edytor notatek) z odczytem treści Jr().
const notatkaKontrolna = () => new Function(`${fragment('function Gn_kontrola(', 'function Xr(')}\nreturn Gn_kontrola;`)();
// Pas leczenia na siatkach Karty (lokalne Lt w showPatientCard; zależy tylko od wieku bieżącego pomiaru I).
const pasLeczenia = (I) => new Function('I', `var ${fragment('Lt=function(pe,Ga,Tn){', ',Yt=')};return Lt;`)(I);

function okno(opcje = {}) {
  const doc = atrapaDokumentu();
  const proto = Object.getPrototypeOf(doc.createElement('div'));
  if (!Object.getOwnPropertyDescriptor(proto, 'firstElementChild')) {
    Object.defineProperty(proto, 'firstElementChild', { get() { return this.children[0] || null; } });
  }
  // przełącznik cykli panelu otyłości (Ob_seg) czyta childNodes
  if (!Object.getOwnPropertyDescriptor(proto, 'childNodes')) {
    Object.defineProperty(proto, 'childNodes', { get() { return this.children; } });
  }
  doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
  doc.head = doc.documentElement;
  const w = { document: doc };
  loadBrowserScript('vilda_cykle_leczenia.js', w); // + obesity_response_criteria.js (zależność)
  loadBrowserScript('vilda_tempo_wzrastania.js', w);
  // P-GH-WSKAZNIKI (etap 4c-2): kafel tempa, tabela wskaźników i zdanie B.64 z modułów stron Karty. Moduł wskaźników ładuje
  // trajektorię jako zależność; „bez trajektorii” zdejmuje ją po załadowaniu (moduł liczy wtedy jeden kurs, jak Karta).
  if (opcje.bezWskaznikow !== true) {
    loadBrowserScript('vilda_gh_wskazniki.js', w);
    loadBrowserScript('vilda_gh_response_b64.js', w);
  }
  if (opcje.bezTrajektorii !== true) loadBrowserScript('vilda_trajectory_analysis.js', w); // ghKursy (P-GH-WZNOWIENIE)
  else delete w.VildaTrajectoryAnalysis;
  if (opcje.odcinki) loadBrowserScript('gh_therapy_segments.js', w); // % dawki zalecanej w trendzie i odcinki leków
  if (opcje.bezKryteriow) delete w.ObesityResponseCriteria; // „Moduł progów ChPL niezaładowany”
  return w;
}

const bledy = [];
function karta(opcje) {
  return new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn { Kl_leczenie, Kl_zakladka, Kl_kolejnosc, Kl_daneOb, Kl_daneGh, wl, kl, Pl,
    Gw_pasy: typeof Gw_pasy == 'function' ? Gw_pasy : null,
    Ko_pierwszeZdanie: typeof Ko_pierwszeZdanie == 'function' ? Ko_pierwszeZdanie : null, Ko_CZESTOSC: typeof Ko_CZESTOSC == 'object' ? Ko_CZESTOSC : null,
    Kg: typeof Kg_karta == 'function' ? { Kg_punktyTrendu, Kg_maTrend, Kg_opcjeKarty, Kg_dawkaCz, Gwl_inc } : null,
    Gp: typeof Gp_biezacy == 'function' ? { Gp_biezacy, Gp_program, Gwl_isInc, Gwl_all } : null,
    Skok: typeof Kg_stanSkoku == 'function' ? { Kg_stanSkoku, Kg_poOtwarciu, Kg_SKOK_BRAK } : null, okno: i };`)(
    okno(opcje), () => null, (gdzie, blad) => bledy.push(`${gdzie}: ${blad && blad.message}`),
    (t) => { if (!t) return; while (t.firstChild) t.removeChild(t.firstChild); });
}

beforeAll(() => {
  // hSDS z prostej, fikcyjnej funkcji liniowej (ci() → En() → globalne calcPercentileStats strony).
  globalThis.calcPercentileStats = (h, _plec, wiek) => ({ sd: (h - (77 + 6 * wiek)) / 5.5 });
});
afterAll(() => { delete globalThis.calcPercentileStats; });

const tekst = (el) => (el ? el.textContent : null);
/** Tekst komórki tabeli wskaźników; twarde spacje w wieku (decyzja W 4 — osobny test niżej) jako zwykłe. */
const tekstKw = (el) => (el ? el.textContent.replace(/\u00a0/g, ' ').replace(/\u00ad/g, '') : null);
/** Karta z rekordu (migawka) i notatek; null — brak zakładki. „Dziś” jest ustalone (P-OCENA-OD-DAWKI): po dacie okna tytuł
    brzmi „Czas na ocenę…”, więc bez tego wynik zależałby od dnia uruchomienia testów. */
const DZIS = '2026-11-18';
function zbuduj(rekord, notatki = [], opcje, opcjeKarty = {}) {
  const K = (opcje && opcje.K) || karta(opcje);
  bledy.length = 0;
  const r = K.Kl_leczenie({
    patientId: 'pacjent-fikcyjny', populacja: 'OGOLNA', rekord, plec: rekord.plec || 'F', zaawansowane: {}, siatka: null, notatki,
    user: {}, zakladka: '<span class="vilda-patient-tab-lbl">Leczenie</span>', dzis: DZIS, ...opcjeKarty,
  });
  expect(bledy, 'Karta nie zgłasza błędów rysunku').toEqual([]);
  if (!r) return null;
  const paski = r.paski.children.map((p) => ({
    id: p.getAttribute('data-leczenie'),
    nazwa: p.getAttribute('aria-label'),
    odznaka: tekst(p.querySelector('.vilda-kl-pasek-odznaka')),
    stan: tekst(p.querySelector('.vilda-kl-pasek-stan')),
    czesci: p._klCzesci,
    wartosci: tekst(p.querySelector('.vilda-kl-pasek-t')),
    pigulka: tekst(p.querySelector('.vilda-kl-pigulka')),
    pigulkaKlasa: (p.querySelector('.vilda-kl-pigulka') || { className: null }).className,
  }));
  const pole = (etykieta) => {
    const k = r.tresc.querySelectorAll('.vilda-gh-summary-k').find((x) => x.textContent === etykieta);
    return k ? k.parentNode.children[1].textContent : null;
  };
  const kafel = (etykieta) => {
    const k = r.tresc.querySelectorAll('.vilda-gha-k').find((x) => x.textContent === etykieta);
    if (!k) return null;
    const t = k.parentNode;
    return { v: tekst(t.querySelector('.vilda-gha-v')), sub: tekst(t.querySelector('.vilda-gha-sub')) };
  };
  return {
    r, paski, pole, kafel, karta: kartaOtylosci(r.tresc), gh: kartaGh(r.tresc),
    tytul: tekst(r.tresc.querySelector('.vilda-oba-vt')),
    bloki: r.tresc.children.map((c) => c.className),
  };
}
/** P-KARTA-LECZENIE, etap 2: karta leczenia otyłości — przełącznik, widoki, kafelki „Przeglądu” i linia oceny. */
function kartaOtylosci(korzen) {
  const el = korzen.querySelector('.vilda-ko-karta');
  if (!el) return null;
  const zakladki = el.querySelectorAll('.vilda-ko-seg button');
  const widok = (id) => el.querySelector(`.vilda-ko-widok--${id}`);
  return {
    el, zakladki,
    przelacznik: zakladki.map(tekst),
    wybrany: (zakladki.find((b) => b.getAttribute('aria-selected') === 'true') || { getAttribute: () => null }).getAttribute('data-widok'),
    widoczne: el.querySelectorAll('.vilda-ko-widok').filter((w) => !w.hidden).map((w) => w.className.replace('vilda-ko-widok vilda-ko-widok--', '')),
    widok,
    naglowek: el.children[0].children.map((c) => c.className),
    kafelki: el.querySelectorAll('.vilda-ko-kafel').map((t) => ({
      k: tekst(t.querySelector('.vilda-ko-k')), v: tekst(t.querySelector('.vilda-ko-v')), sub: tekst(t.querySelector('.vilda-ko-sub')),
      kolor: (t.querySelector('.vilda-ko-cz--good, .vilda-ko-cz--bad') || { className: null }).className,
    })),
    linia: tekst(el.querySelector('.vilda-ko-werdykt')),
    liniaKlasa: (el.querySelector('.vilda-ko-werdykt') || { className: null }).className,
    cicha: tekst(el.querySelector('.vilda-ko-cicha')),
  };
}

/** P-KARTA-LECZENIE, etap 3: karta leczenia GH — nagłówek, przełącznik, widoki, kafelki „Przeglądu” i cicha linia. */
function kartaGh(korzen) {
  const el = korzen.querySelector('.vilda-kg-karta');
  if (!el) return null;
  const zakladki = el.querySelectorAll('.vilda-kg-seg button');
  const widok = (id) => el.querySelector(`.vilda-kg-widok--${id}`);
  const seg = el.querySelector('.vilda-kg-seg');
  return {
    el, zakladki, widok,
    przelacznik: zakladki.map(tekst),
    wybrany: (zakladki.find((b) => b.getAttribute('aria-selected') === 'true') || { getAttribute: () => null }).getAttribute('data-widok'),
    widoczne: el.querySelectorAll('.vilda-kg-widok').filter((w) => !w.hidden).map((w) => w.className.replace('vilda-kg-widok vilda-kg-widok--', '')),
    naglowek: el.children[0].children.map((c) => c.className),
    znaczniki: el.children[0].querySelectorAll('.vilda-gh-summary-chip').map(tekst),
    cichy: tekst(el.querySelector('.vilda-kg-cichy')),
    dymek: (el.querySelector('.vilda-kg-program') || { getAttribute: () => null }).getAttribute('title'),
    // bloki między nagłówkiem a przełącznikiem („Preparaty (historia)”, ramka P-GH-BEZ-STARTU / W2) — w każdym widoku
    nad: el.children.slice(1, el.children.indexOf(seg)).map(tekst),
    kafelki: el.querySelectorAll('.vilda-ko-kafel').map((t) => ({
      k: tekst(t.querySelector('.vilda-ko-k')), v: tekst(t.querySelector('.vilda-ko-v')), sub: tekst(t.querySelector('.vilda-ko-sub')),
      kolor: (/vilda-kg-kafel--([\w-]+)/.exec(t.className) || [])[1] || null,
    })),
    cicha: tekst(el.querySelector('.vilda-ko-cicha')),
  };
}

// ── fikcyjne punkty ────────────────────────────────────────────────────────────────────────────────
const WEGOVY = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd (agonista receptora GLP‑1)' };
const SAXENDA = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)' };
const OB = (id, type, dateISO, lata, mies, weight, height, dose, lek = WEGOVY) =>
  ({ id, type, dateISO, ageYears: lata, ageMonths: mies, weight, height, ...lek, dose });
// O1 (makieta): nastolatka, Wegovy od 23.06.2026, 20 tyg., 2,4 mg od ostatniego wpisu — za wcześnie na ocenę (12 tyg. tej dawki).
const O1 = [OB('o1-w', 'start', '2026-06-23', 17, 6, 91.9, 157, '0,25 mg'), OB('o1-k', 'continue', '2026-11-10', 17, 11, 84, 157, '2,4 mg')];
// 38 tyg. leczenia: redukcja BMI ≥ 5% — wystarczająca, także przed 12 tyg. pełnej dawki; −1,5% po 22 tyg. dawki 2,4 mg —
// niewystarczająca (grupa z twardym progiem). P-OCENA-OD-DAWKI (Z32): bez wpisu z 09.06.2026 byłoby „za wcześnie na ocenę”.
const O_PASS = [OB('p-w', 'start', '2026-02-17', 17, 2, 91.9, 157, '0,25 mg'), OB('p-k', 'continue', '2026-11-10', 17, 11, 79.4, 157.4, '2,4 mg')];
const O_FAIL = [OB('f-w', 'start', '2026-02-17', 17, 2, 91.9, 157, '0,25 mg'), OB('f-k1', 'continue', '2026-06-09', 17, 6, 91, 157, '2,4 mg'),
  OB('f-k', 'continue', '2026-11-10', 17, 11, 90.5, 157, '2,4 mg')];
// Okno otwarte, ostatni wpis bez wzrostu, w oknie żadnego wzrostu — „Potrzebny pomiar wzrostu”.
const O_BEZ_WZROSTU = [OB('b-w', 'start', '2026-02-17', 17, 2, 91.9, 157, '0,25 mg'), OB('b-k1', 'continue', '2026-06-09', 17, 6, 85, 157, '2,4 mg'),
  OB('b-k2', 'continue', '2026-11-10', 17, 11, 80, null, '2,4 mg')];
// Dorośli: Saxenda (próg z masy, 4 tyg. zwiększania + 12 tyg.) i Wegovy (ocena kliniczna, bez progu).
const A_SAX = [OB('s-w', 'start', '2026-01-12', 40, 1, 104, 170, '0,6 mg', SAXENDA), OB('s-k', 'continue', '2026-05-12', 40, 5, 97, 170, '3,0 mg', SAXENDA)];
// P-OTYLOSC-PROG-DOKLADNY: dokładnie −5% (w obliczeniu −4,999999999999995) i o 0,1 kg mniej; 3,0 mg od 09.02.2026 (13 tyg.).
const A_SAX_5 = [OB('5-w', 'start', '2026-01-12', 40, 1, 112, 170, '0,6 mg', SAXENDA), OB('5-k1', 'continue', '2026-02-09', 40, 2, 110, 170, '3,0 mg', SAXENDA),
  OB('5-k', 'continue', '2026-05-12', 40, 5, 106.4, 170, '3,0 mg', SAXENDA)];
const A_SAX_49 = [A_SAX_5[0], A_SAX_5[1], { ...A_SAX_5[2], weight: 106.5 }];
const A_WEG = [OB('a-w', 'start', '2026-01-12', 47, 1, 120, 180, '0,25 mg'), OB('a-k', 'continue', '2026-06-09', 47, 6, 106.2, 180, '2,4 mg')];
const O_BEZ_STARTU = [OB('n-k1', 'continue', '2026-02-17', 17, 2, 91.9, 157, '1 mg'), OB('n-k2', 'continue', '2026-11-10', 17, 11, 79.4, 157.4, '2,4 mg')];
const O_DWA_WLACZENIA = [OB('d-w1', 'start', '2026-02-17', 17, 2, 91.9, 157, '0,25 mg'), OB('d-w2', 'start', '2026-06-09', 17, 6, 85, 157, '0,25 mg'),
  OB('d-k', 'continue', '2026-11-10', 17, 11, 79.4, 157.4, '2,4 mg')];
const O_ZAKONCZONE = [...O_PASS, OB('z-z', 'end', '2026-11-17', 17, 11, 79.6, 157.4, '')];
const O_NIEZNANY_LEK = O1.map((p) => ({ ...p, drug: 'Lek fikcyjny', substance: '' }));

const GHP = (id, type, lata, mies, weight, height, dose, extra = {}) =>
  ({ id, type, ageYears: lata, ageMonths: mies, weight, height, dose, doseUnit: 'mg/kg/d', drug: 'Genotropin 12 mg', program: 'SNP', ...extra });
const G1 = [GHP('g-w', 'start', 7, 0, 18, 110, 0.025), GHP('g-k1', 'continue', 8, 0, 21.3, 118.7, 0.028), GHP('g-k2', 'continue', 10, 0, 29.8, 132.4, 0.033)];
const G_BEZ_STARTU = [GHP('gb-k1', 'continue', 7, 6, 19.6, 114.6, 0.025), GHP('gb-k2', 'continue', 10, 0, 29.8, 132.4, 0.033)];
const G_KROTKI = [GHP('gk-w', 'start', 9, 7, 25, 122, 0.025), GHP('gk-k', 'continue', 10, 0, 27, 127, 0.025)];
const INC = { program: 'IGF-1', drug: 'Increlex 40 mg' };
const G_INCRELEX = [GHP('gi-w', 'start', 7, 6, 19, 108, 1.6 / 19, { ...INC, doseAbs: 1.6 }), GHP('gi-k', 'continue', 8, 0, 20, 112, 0.24, { ...INC, doseAbs: 4.8 })];
const G_ZAKONCZONE = [GHP('x-w', 'start', 9, 0, 24, 121, 0.025), GHP('x-k1', 'continue', 11, 0, 36, 137.5, 0.03), GHP('x-k2', 'continue', 13, 0, 55, 153, 0.03),
  GHP('x-z', 'end', 15, 0, 78, 166.5, 0.025)];

const WAIT = '⏳ oceń od 02.02.2027'; // P-OCENA-OD-DAWKI: data 12 tyg. od wpisu z 2,4 mg (10.11.2026), dotąd „oceń po 12 tyg.”
const GOOD = '✓ kontynuować leczenie';
const BAD = '✗ wg ChPL odstawić i ponownie ocenić';
const BAD_DOROSLY = '✗ wg ChPL odstawić'; // Z38: o ponownej ocenie ChPL mówi tylko u dzieci i młodzieży

describe('P-KARTA-LECZENIE — warunek zakładki (A.2)', () => {
  it('pacjent bez punktów leczenia i bez notatek o leku → brak zakładki „Leczenie” (null)', () => {
    expect(zbuduj({})).toBeNull();
    expect(zbuduj({ ghTherapyPoints: [], obesityTherapyPoints: [] }, [{ patientId: 'pacjent-fikcyjny', title: 'Notatka', body: 'bez leku' }])).toBeNull();
  });

  // Etap 3: podsumowanie i „Dane analityczne” GH są JEDNĄ kartą leczenia GH z widokiem „Analiza” (dotąd belka
  // „📊 Dane analityczne” — .vilda-gha-btn). Zmiana zamierzona.
  it('punkty GH → zakładka „Leczenie” (data-tab="leczenie") z kartą leczenia GH (podsumowanie) i „Dane analityczne” w „Analizie”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    expect(k.r.zakladka.getAttribute('data-tab')).toBe('leczenie');
    expect(k.r.tresc.getAttribute('data-tab')).toBe('leczenie');
    expect(k.r.tresc.className).toContain('vilda-patient-tab-content--hidden'); // domyślnie „Status”
    expect(k.r.tresc.querySelectorAll('.vilda-gh-summary')).toHaveLength(1);
    expect(k.gh.widok('analiza').querySelectorAll('.vilda-gha-panel')).toHaveLength(1);
    expect(k.r.tresc.querySelectorAll('.vilda-gha-btn')).toHaveLength(0);
  });

  // Etap 2: podsumowanie, „Wpisy leczenia” i „Dane analityczne — otyłość” są widokami JEDNEJ karty leczenia
  // (dotąd trzy bloki: ['vilda-gh-summary', 'vdo', ''] z belką „Dane analityczne — otyłość”). Zmiana zamierzona.
  it('punkty otyłości → zakładka z grupą Ob_dz: jedna karta leczenia (podsumowanie) z widokami „Wpisy” (.vdo) i „Analiza” (panel)', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    expect(k.bloki).toEqual(['vilda-ob-dz']);
    const dz = k.r.tresc.children[0];
    expect(dz.children.map((c) => c.className)).toEqual(['vilda-gh-summary vilda-ko-karta']);
    expect(k.karta.widok('wpisy').querySelectorAll('.vdo')).toHaveLength(1);
    expect(k.karta.widok('analiza').querySelectorAll('.vilda-gha-panel')).toHaveLength(1);
  });

  it('tylko notatka z lekiem na otyłość (bez punktów) → zakładka z kartą „wg notatek” i paskiem z ostatnią dawką', () => {
    const notatki = [{ patientId: 'pacjent-fikcyjny', clinicalDateISO: '2026-05-01', medication: { name: 'Wegovy', dose: '0,5 mg', action: 'start' } }];
    const k = zbuduj({}, notatki);
    expect(tekst(k.r.tresc.querySelector('.vilda-gh-summary-badge'))).toBe('Leczenie otyłości — Wegovy (wg notatek)');
    expect(k.paski).toEqual([expect.objectContaining({
      id: 'ob', odznaka: 'Leczenie otyłości — Wegovy (wg notatek)', stan: 'aktywne (wg notatek)', czesci: ['0,5 mg'], pigulka: null,
    })]);
    const przerwane = zbuduj({}, [...notatki, { patientId: 'pacjent-fikcyjny', clinicalDateISO: '2026-08-01', medication: { name: 'Wegovy', dose: '', action: 'stop' } }]);
    expect(przerwane.paski[0]).toEqual(expect.objectContaining({ stan: 'przerwane (wg notatek)', czesci: [] }));
  });
});

describe('P-KARTA-LECZENIE — kolejność (D2): trwające przed zakończonymi, przy równym stanie GH, otyłość', () => {
  it('X1: GH zakończone + otyłość trwa → najpierw otyłość (pasek i blok), potem GH', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_ZAKONCZONE, obesityTherapyPoints: O1 });
    expect(k.paski.map((p) => [p.id, p.stan])).toEqual([['ob', 'aktywne'], ['gh', 'leczenie zakończone']]);
    expect(k.bloki).toEqual(['vilda-ob-dz', 'vilda-kl-gh']);
  });

  it('oba trwają → GH, otyłość (jak dotąd)', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1, obesityTherapyPoints: O1 });
    expect(k.paski.map((p) => p.id)).toEqual(['gh', 'ob']);
    expect(k.bloki).toEqual(['vilda-kl-gh', 'vilda-ob-dz']);
  });

  it('GH trwa + otyłość zakończona → GH, otyłość; oba zakończone → GH, otyłość', () => {
    expect(zbuduj({ plec: 'M', ghTherapyPoints: G1, obesityTherapyPoints: O_ZAKONCZONE }).paski.map((p) => p.id)).toEqual(['gh', 'ob']);
    const oba = zbuduj({ plec: 'M', ghTherapyPoints: G_ZAKONCZONE, obesityTherapyPoints: O_ZAKONCZONE });
    expect(oba.paski.map((p) => [p.id, p.stan])).toEqual([['gh', 'leczenie zakończone'], ['ob', 'leczenie zakończone']]);
  });

  // P-GH-WZNOWIENIE część 1 (W1): GH „zakończone” = bieżący (ostatni) kurs zamknięty Zakończeniem — dotąd jakikolwiek
  // punkt „Zakończenie” w historii; GH wznowione po Zakończeniu jest aktywne (test „GR1 + O1” niżej). Zmiana zamierzona.
  it('„zakończone” = ten sam warunek co znacznik podsumowania (GH: bieżący kurs zamknięty Zakończeniem; otyłość: ostatni punkt)', () => {
    const K = karta();
    const kol = K.Kl_kolejnosc([{ n: 'gh', dane: { zakonczone: true } }, { n: 'ob', dane: { zakonczone: false } }, { n: 'x', dane: null }]);
    expect(kol.map((x) => x.n)).toEqual(['ob', 'x', 'gh']);
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_ZAKONCZONE, obesityTherapyPoints: O_ZAKONCZONE });
    for (const p of k.paski) {
      const pods = k.r.tresc.querySelectorAll('.vilda-gh-summary-badge').find((b) => b.textContent === p.odznaka).parentNode;
      expect(tekst(pods.querySelector('.vilda-gh-summary-chip'))).toBe(p.stan);
    }
  });
});

describe('P-KARTA-LECZENIE — wartości paska otyłości z tego samego rysunku co bloki (C.4)', () => {
  it('O1 (nastolatka, Wegovy): „2,4 mg · 20 tyg. · BMI −8,6%” — dawka jak „Aktualna dawka”, czas jak „Czas leczenia”, BMI jak „Redukcja do oceny”', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    const [p] = k.paski;
    expect(p).toEqual(expect.objectContaining({
      id: 'ob', nazwa: 'Leczenie otyłości — Wegovy: otwórz zakładkę Leczenie', odznaka: 'Leczenie otyłości — Wegovy', stan: 'aktywne',
      czesci: ['2,4 mg', '20 tyg.', 'BMI −8,6%'], wartosci: '2,4 mg · 20 tyg. · BMI −8,6%',
    }));
    // Etap 2: pola podsumowania zniknęły z góry karty — „Aktualna dawka” jest kafelkiem „Przeglądu” (dotąd pole siatki).
    expect(k.karta.kafelki[0]).toEqual(expect.objectContaining({ k: 'Aktualna dawka', v: p.czesci[0] }));
    expect(k.kafel('Czas leczenia').v).toBe(p.czesci[1]);
    expect(k.kafel('Redukcja do oceny')).toEqual({ v: '−8,6%', sub: 'BMI · okno 12 tyg.' });
  });

  it('dorosły, Saxenda (ocena z masy): „3,0 mg · 17 tyg. · masa −6,7%” — miara „masa” jak „Redukcja do oceny: masa ciała”', () => {
    const k = zbuduj({ obesityTherapyPoints: A_SAX });
    expect(k.paski[0].czesci).toEqual(['3,0 mg', '17 tyg.', 'masa −6,7%']);
    expect(k.kafel('Redukcja do oceny')).toEqual({ v: '−6,7%', sub: 'masa ciała · okno 12 tyg.' });
  });

  it('dorosły, Wegovy (ocena kliniczna, bez progu ChPL): „2,4 mg · 21 tyg. · masa −11,5%”, bez pigułki', () => {
    const k = zbuduj({ obesityTherapyPoints: A_WEG });
    expect(k.paski[0].czesci).toEqual(['2,4 mg', '21 tyg.', 'masa −11,5%']);
    expect(k.kafel('Redukcja do oceny').v).toBe('−11,5%');
    expect(k.tytul).toBe('Ocena kliniczna — brak twardego progu SmPC');
    expect(k.paski[0].pigulka).toBeNull();
  });

  it('dziecko, okno trwa, w oknie brak wzrostu: redukcja do oceny „—” → pominięta (bez „—”), zostaje „2,4 mg · 38 tyg.”', () => {
    const k = zbuduj({ obesityTherapyPoints: O_BEZ_WZROSTU });
    expect(k.kafel('Redukcja do oceny').v).toBe('—');
    expect(k.paski[0].czesci).toEqual(['2,4 mg', '38 tyg.']);
    expect(k.paski[0].wartosci).not.toContain('—');
  });

  it('cykl bez punktu „Włączenie”: bez czasu (kafelek „Czas od 1. punktu”) i bez redukcji (kafelek zdjęty) — sama dawka', () => {
    const k = zbuduj({ obesityTherapyPoints: O_BEZ_STARTU });
    expect(k.kafel('Czas od 1. punktu').v).toBe('38 tyg.');
    expect(k.kafel('Redukcja do oceny')).toBeNull();
    expect(k.paski[0].czesci).toEqual(['2,4 mg']);
  });

  it('leczenie zakończone: stan „leczenie zakończone”, wartości na koniec (dawka punktu „Zakończenie” pusta → pominięta), bez pigułki', () => {
    const k = zbuduj({ obesityTherapyPoints: O_ZAKONCZONE });
    expect(k.paski[0]).toEqual(expect.objectContaining({ stan: 'leczenie zakończone', czesci: ['39 tyg.', 'BMI −13,8%'], pigulka: null }));
    // Kafelek „Przeglądu”; po Zakończeniu nazywa się „Ostatnia dawka” (P-OTYLOSC-ZDARZENIA).
    expect(k.karta.kafelki[0]).toEqual(expect.objectContaining({ k: 'Ostatnia dawka', v: '—', sub: null }));
    expect(k.tytul).toBe('Cykl zakończony — odpowiedź była wystarczająca wg ChPL');
  });
});

describe('P-KARTA-LECZENIE — wartości paska GH z tego samego rysunku co bloki (C.4)', () => {
  it('ze startem: „0,033 mg/kg/d · 36 mies. · tempo 6,9 cm/rok · ΔhSDS +0,80” = „Aktualna dawka”, „przez 36 mies.”, kafelki tempa i ΔhSDS', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    const [p] = k.paski;
    expect(p).toEqual(expect.objectContaining({
      id: 'gh', nazwa: 'Leczony hormonem wzrostu (rhGH): otwórz zakładkę Leczenie', odznaka: 'Leczony hormonem wzrostu (rhGH)', stan: 'aktywne',
      czesci: ['0,033 mg/kg/d', '36 mies.', 'tempo 6,9 cm/rok', 'ΔhSDS +0,80'], pigulka: null,
    }));
    // etap 3: „Aktualna dawka” (dotąd pole podsumowania) — kafelek „Preparat i dawka” karty GH (liczba i jednostka)
    expect(k.gh.kafelki[0].v).toBe('0,033 mg/kg/d');
    expect(k.kafel('Przyrost całkowity').sub).toBe('przez 36 mies.');
    expect(k.kafel('Tempo wzrastania').v).toBe('6,9 cm/rok');
    expect(k.kafel('Odpowiedź (ΔhSDS)').v).toBe('+0,80');
  });

  it('bez punktu „Włączenie” (P-GH-BEZ-STARTU): bez czasu — pierwszy punkt nie jest startem', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_BEZ_STARTU });
    expect(k.kafel('Przyrost od 1. punktu').sub).toBe('przez 30 mies.');
    expect(k.paski[0].czesci).toEqual(['0,033 mg/kg/d', 'tempo 7,1 cm/rok', 'ΔhSDS +0,51']);
    expect(k.kafel('Odpowiedź (ΔhSDS)')).toEqual({ v: '+0,51', sub: 'od 1. punktu (brak punktu włączenia)' });
  });

  it('krótki odstęp (P-GH-WSKAZNIKI, decyzja 12b): bez tempa — „odstęp 5 mies. — tempo od 6 mies.”, pasek je pomija', () => {
    // Do etapu 4c-2 (P-TEMPO decyzja 1): „12 cm/rok · od włączenia (z 5 mies., krótki odstęp)”. Decyzja 12b z 2026-12-09:
    // tempo tylko z odstępu ≥ 6 mies. (180 dni programu B.64), także w kaflu.
    const k = zbuduj({ plec: 'F', ghTherapyPoints: G_KROTKI });
    expect(k.kafel('Tempo wzrastania')).toEqual({ v: '—', sub: 'odstęp 5 mies. — tempo od 6 mies.' });
    expect(k.paski[0].czesci).toEqual(['0,025 mg/kg/d', '5 mies.', 'ΔhSDS +0,45']);
    expect(k.kafel('Odpowiedź (ΔhSDS)').v).toBe('+0,45');
  });

  it('Increlex (P-GH-INCRELEX-KARTA): dawka na podanie jak w podsumowaniu, odznaka „Leczony IGF-1 (mekasermina)”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_INCRELEX });
    expect(k.paski[0].odznaka).toBe('Leczony IGF-1 (mekasermina)');
    expect(k.paski[0].czesci[0]).toBe('2 × 2,4 mg na dobę (0,12 mg/kg na podanie)');
    // etap 3: pole „Aktualna dawka” → kafelek „Preparat i dawka”: „2 × 2,4 mg” + „na dobę”, podpis „0,12 mg/kg na podanie · …”
    const d = k.gh.kafelki[0];
    expect(`${d.v} (${d.sub.split(' · ')[0]})`).toBe(k.paski[0].czesci[0]);
  });

  it('GH zakończone: wartości z podsumowania i panelu (stan na koniec), stan „leczenie zakończone”, bez pigułki', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_ZAKONCZONE });
    expect(k.paski[0]).toEqual(expect.objectContaining({ stan: 'leczenie zakończone', pigulka: null }));
    expect(k.paski[0].czesci.slice(0, 2)).toEqual(['0,025 mg/kg/d', '72 mies.']);
  });
});

describe('P-KARTA-LECZENIE — pigułka oceny (D1): tylko trzy stany, z tytułu pola oceny', () => {
  const przypadki = [
    ['przed oknem oceny (O1)', O1, WAIT, 'wait', 'Za wcześnie na ocenę — oceń od 02.02.2027'],
    ['odpowiedź wystarczająca', O_PASS, GOOD, 'good', 'Odpowiedź wystarczająca — kontynuować leczenie'],
    ['odpowiedź niewystarczająca (twardy próg)', O_FAIL, BAD, 'bad', 'Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić'],
    ['dorosły, Saxenda, wystarczająca', A_SAX, GOOD, 'good', 'Odpowiedź wystarczająca — kontynuować leczenie'],
    ['dorosły, Saxenda, dokładnie −5% (112 → 106,4 kg)', A_SAX_5, GOOD, 'good', 'Odpowiedź wystarczająca — kontynuować leczenie'],
    ['dorosły, Saxenda, −4,9% (112 → 106,5 kg)', A_SAX_49, BAD_DOROSLY, 'bad', 'Odpowiedź niewystarczająca — wg ChPL odstawić'],
  ];
  for (const [opis, punkty, pigulka, klasa, tytul] of przypadki) {
    it(`${opis} → pigułka „${pigulka}”, a pole oceny „${tytul}”`, () => {
      const k = zbuduj({ obesityTherapyPoints: punkty });
      expect(k.tytul).toBe(tytul);
      expect(k.paski[0].pigulka).toBe(pigulka);
      expect(k.paski[0].pigulkaKlasa).toBe(`vilda-kl-pigulka vilda-kl-pigulka--${klasa}`);
      // Pigułka to końcówka tytułu po „ — ” (to samo N tygodni, te same słowa).
      expect(pigulka.slice(2)).toBe(tytul.slice(tytul.indexOf(' — ') + 3));
    });
  }
  // P-OCENA-OD-DAWKI, trzecia runda poprawek (2026-12-24): tu pigułka jest krótsza niż tytuł, a kolor ma jak „za wcześnie”.
  const SAX = (id, type, dateISO, mies, weight, dose) => OB(id, type, dateISO, 40, mies, weight, 170, dose, SAXENDA);
  const MYSIMBA = { drug: 'Mysimba (naltrekson/bupropion) – p.o.', substance: 'Naltrekson/bupropion' };
  it.each([
    ['przerwa w leczeniu po pełnych 12 tyg. dawki', [SAX('q-w', 'start', '2026-01-12', 1, 112, '0,6 mg'), SAX('q-k1', 'continue', '2026-02-09', 2, 110, '3,0 mg'), SAX('q-k2', 'continue', '2026-06-08', 6, 109, '0 mg'), SAX('q-k3', 'continue', '2026-07-06', 7, 110, '0 mg')],
      '⚖️ przerwa — ocenia lekarz', 'Leczenie przerwano po pełnych 12 tyg. — ocenia lekarz'],
    ['Mysimba, 112 dni od Włączenia minęło bez wpisu', [OB('m-w', 'start', '2026-01-12', 40, 1, 112, 170, '', MYSIMBA), OB('m-k', 'continue', '2026-03-09', 40, 3, 110, 170, '', MYSIMBA)],
      '⏳ oceń teraz (od 04.05.2026)', 'Czas na ocenę wg ChPL — dodaj wpis z pomiarem'],
  ])('%s → pigułka krótsza niż tytuł', (_opis, punkty, pigulka, tytul) => {
    const k = zbuduj({ obesityTherapyPoints: punkty });
    expect([k.tytul, k.paski[0].pigulka, k.paski[0].pigulkaKlasa]).toEqual([tytul, pigulka, 'vilda-kl-pigulka vilda-kl-pigulka--wait']);
  });

  const bez = [
    ['ocena kliniczna (dorosły, Wegovy)', A_WEG, 'Ocena kliniczna — brak twardego progu SmPC'],
    ['potrzebny pomiar wzrostu', O_BEZ_WZROSTU, 'Potrzebny pomiar wzrostu do oceny ChPL'],
    ['brak punktu „Włączenie”', O_BEZ_STARTU, 'Brak punktu „Włączenie” — ocena wg ChPL niedostępna'],
    ['zapis cyklu do uporządkowania (dwa Włączenia)', O_DWA_WLACZENIA, 'Ocena wg ChPL wstrzymana'],
    ['cykl zakończony (odpowiedź była wystarczająca)', O_ZAKONCZONE, 'Cykl zakończony — odpowiedź była wystarczająca wg ChPL'],
    ['nierozpoznany lek', O_NIEZNANY_LEK, 'Brak dopasowania do progów ChPL'],
  ];
  for (const [opis, punkty, tytul] of bez) {
    it(`${opis} → bez pigułki (pole oceny „${tytul}”)`, () => {
      const k = zbuduj({ obesityTherapyPoints: punkty });
      expect(k.tytul).toBe(tytul);
      expect(k.paski[0].pigulka).toBeNull();
    });
  }

  it('GH nigdy nie ma pigułki', () => {
    expect(zbuduj({ plec: 'M', ghTherapyPoints: G1 }).paski[0].pigulka).toBeNull();
  });

  it('dwa leczenia (X1): pigułka tylko przy otyłości', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_ZAKONCZONE, obesityTherapyPoints: O1 });
    expect(k.paski.map((p) => [p.id, p.pigulka])).toEqual([['ob', WAIT], ['gh', null]]);
  });
});

describe('P-KARTA-LECZENIE — biała lista zakładek i przywracanie (A.3)', () => {
  it('Kl_zakladka: „leczenie” bez zakładki → „antro” (Status); z zakładką i pozostałe — bez zmian', () => {
    const { Kl_zakladka } = karta();
    expect(Kl_zakladka('leczenie', null)).toBe('antro');
    expect(Kl_zakladka('leczenie', { zakladka: {} })).toBe('leczenie');
    for (const tab of ['antro', 'traj', 'notes', 'timeline', 'lab', 'care', undefined]) expect(Kl_zakladka(tab, null)).toBe(tab);
  });

  it('showPatientCard: opcja activeTab, stan nawigacji, xa.restoreTab i przełącznik zakładek znają „leczenie”', () => {
    expect(AUTH).toContain('r.activeTab==="antro"||r.activeTab==="leczenie"&&KlL||r.activeTab==="traj"');
    expect(AUTH).toContain('var Ka={screen:"card",patientId:t,tab:Kl_zakladka(r&&r.activeTab,KlL)||"antro"}');
    expect(AUTH).toMatch(/restoreTab:function\(ct\)\{[^}]*ua\(Kl_zakladka\(ct,KlL\)\|\|"antro"\)\}/);
    const przelacznik = fragment('function ua(ct)', 'KlL&&KlL.zakladka.addEventListener("click"');
    expect(przelacznik).toContain('[Et,KlL&&KlL.zakladka,Bt,pt,kt,GdLabTab,CarePatientTab].filter(Boolean)');
    expect(przelacznik).toContain('[Nt,KlL&&!HomePatientRequested&&KlL.tresc,Ct,sa,ca,GdLabHost,CarePatientHost].filter(Boolean)');
    expect(AUTH).toContain('KlL&&KlL.zakladka.addEventListener("click",function(){ua("leczenie");HomeTab({screen:"card",patientId:t,tab:HomePatientRequested?"treatment":"leczenie"})})');
  });

  it('bloki leczenia nie stoją już nad paskiem zakładek: Karta składa paski, pasek zakładek, Status i „Leczenie”', () => {
    expect(AUTH).toContain('KlL?(HomePatientRequested?KlL.tresc:KlL.paski):null,Ft,Nt,KlL&&!HomePatientRequested?KlL.tresc:null,Ct,');
    expect(AUTH).not.toContain('function(){try{return wl(s.ghTherapyPoints)}catch{return null}}()');
  });

  it('Notatki: „Wpisy leczenia otyłości (N) — Leczenie →” otwiera zakładkę „Leczenie”', () => {
    expect(AUTH).toContain("karta.querySelector('button[data-tab=\"leczenie\"]')");
  });
});

describe('P-KARTA-LECZENIE — blok, który się nie narysował, nie zostawia wartości na pasku', () => {
  // Ob_b wypełnia obiekt wyjściowy paska przed wykresem (Al). Gdy wykres rzuci wyjątek, panel otyłości nie powstaje
  // (Ob_dz łapie błąd), więc pasek nie może pokazać czasu, redukcji ani oceny z tego panelu.
  it('O1: wykres panelu otyłości rzuca wyjątek → bez panelu; pasek tylko z dawką z podsumowania, bez pigułki', () => {
    const KOD_BLAD = KOD.replace('function Al(t,a,n,r,Ob_pop){', 'function Al(t,a,n,r,Ob_pop){throw new Error("wykres: błąd testowy");');
    expect(KOD_BLAD).not.toBe(KOD);
    const zgloszone = [];
    const K = new Function('i', 'jt', 'Ot', 'oe', `${KOD_BLAD}\nreturn { Kl_leczenie };`)(
      okno(), () => null, (gdzie) => zgloszone.push(gdzie),
      (t) => { if (!t) return; while (t.firstChild) t.removeChild(t.firstChild); });
    const r = K.Kl_leczenie({
      patientId: 'pacjent-fikcyjny', populacja: 'OGOLNA', rekord: { plec: 'F', obesityTherapyPoints: O1 }, plec: 'F', zaawansowane: {}, siatka: null,
      notatki: [], user: {}, zakladka: '<span class="vilda-patient-tab-lbl">Leczenie</span>',
    });
    expect(zgloszone).toContain('karta otylosc panel');
    // Etap 2: karta bez widoku „Analiza” (dotąd: podsumowanie i sekcja bez „Dane analityczne — otyłość”); kafelki
    // z panelu — „—”, bez linii oceny.
    const k = kartaOtylosci(r.tresc);
    expect(k.przelacznik).toEqual(['Przegląd', 'Wpisy (2)']);
    expect(k.kafelki.map((x) => [x.k, x.v])).toEqual([['Aktualna dawka', '2,4 mg'], ['Czas leczenia', '—'], ['Masa', '—'], ['BMI', '—']]);
    expect(k.linia).toBeNull();
    const p = r.paski.children[0];
    expect(p._klCzesci).toEqual(['2,4 mg']);
    expect(p.querySelector('.vilda-kl-pigulka')).toBeNull();
  });
});

// ── P-GH-WZNOWIENIE, część 1 (decyzje właściciela 2026-11-20, W1–W4; docs/clinical/ALGORITHMS.md) ────────────────
// Leczenie GH wznowione po Zakończeniu: stan, „Włączenie”, czas, przyrost, tempo i ΔhSDS od bieżącego (ostatniego)
// kursu; granica kursu = samo Zakończenie (VildaTrajectoryAnalysis.ghKursy). Wiek w latach;miesiącach, wzrost w cm.
const GR1 = [GHP('r1-w1', 'start', 7, 0, 18, 110, 0.025), GHP('r1-k1', 'continue', 8, 0, 21, 117, 0.028), GHP('r1-z', 'end', 9, 0, 24, 123, 0.03),
  GHP('r1-w2', 'start', 10, 0, 27, 130, 0.03), GHP('r1-k2', 'continue', 11, 0, 30, 137, 0.033)];
const GR2 = [GHP('r2-w', 'start', 7, 0, 18, 110, 0.025), GHP('r2-z', 'end', 9, 0, 24, 123, 0.03), GHP('r2-k', 'continue', 10, 0, 27, 130, 0.03)];
const GR3 = [GHP('r3-w', 'start', 7, 0, 18, 110, 0.025), GHP('r3-k', 'continue', 8, 0, 21, 117, 0.028), GHP('r3-z', 'end', 9, 0, 24, 123, 0.03)];
const GR_PROGRAM = (p1, p2) => GR1.map((p, j) => ({ ...p, program: j < 3 ? p1 : p2 }));
const znaczniki = (k) => k.r.tresc.querySelector('.vilda-gh-summary-head').querySelectorAll('.vilda-gh-summary-chip').map(tekst);
// Etap 3: informacje pod nagłówkiem karty GH, nad przełącznikiem (dotąd: pod siatką pól podsumowania — children.slice(2)).
const informacje = (k) => (k.gh ? k.gh.nad : k.r.tresc.querySelector('.vilda-gh-summary').children.slice(2).map(tekst));
/** Drzewo DOM jako napis (tag, klasa, atrybuty, tekst) — do porównania dwóch rysunków. */
const drzewo = (el) => (!el ? 'null' : `<${el.tagName}.${el.className}[${[...el.atrybuty.entries()].sort().join(';')}]${el.wlasnyTekst}${el.children.map(drzewo).join('')}>`);
const sciezkaDawki = (el) => el.querySelectorAll('path').map((p) => p.getAttribute('d'));

describe('P-GH-WZNOWIENIE — podsumowanie i „Dane analityczne” GH od bieżącego kursu (B.1, B.2)', () => {
  it('GR1 wznowienie: „aktywne”, „kurs 2 z 2”, Włączenie 10 l., „2 w kursie (5 łącznie)”, wartości od Włączenia kursu 2', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: GR1 });
    expect(znaczniki(k)).toEqual(['aktywne', 'kurs 2 z 2']);
    // etap 3: pola podsumowania (Program, Preparat, Włączenie, Aktualna dawka, Punkty kontrolne, Ostatnia kontrola) →
    // cichy tekst nagłówka, kafelki „Przeglądu” i cicha linia „Analizy” — te same wartości
    expect(k.gh.cichy).toBe('Program SNP · 2 punkty kontrolne w kursie (5 łącznie)');
    expect(k.gh.kafelki[0]).toEqual(expect.objectContaining({ v: '0,033 mg/kg/d', sub: 'Genotropin 12 mg' }));
    expect(k.gh.kafelki[1]).toEqual(expect.objectContaining({ k: 'Czas leczenia', sub: 'od 10 l. 0 mies.' }));
    expect(k.gh.cicha).toBe('SNP — somatotropinowa niedoczynność przysadki · Genotropin 12 mg · ostatnia kontrola w wieku 11 l. 0 mies.');
    expect(informacje(k)).toEqual([]);
    expect(tekst(k.r.tresc.querySelector('.vilda-gha-sec'))).toBe('Wzrastanie — kurs 2 z 2A');
    expect(k.kafel('Wzrost przy włączeniu')).toEqual({ v: '130 cm', sub: 'hSDS −1,27 · 10 l. 0 mies.' });
    expect(k.kafel('Przyrost całkowity')).toEqual({ v: '+7,0 cm', sub: 'przez 12 mies.' });
    // decyzja 11 (P-GH-WSKAZNIKI): tempo zawsze z jedną cyfrą po przecinku — „7,0”, dotąd „7”.
    expect(k.kafel('Tempo wzrastania')).toEqual({ v: '7,0 cm/rok', sub: 'ost. okres (z 12 mies.)' });
    expect(k.kafel('Odpowiedź (ΔhSDS)')).toEqual({ v: '+0,18', sub: 'catch-up od włączenia' });
    // dotąd: „leczenie zakończone”, Włączenie 7 l. 0 mies., 48 mies., ΔhSDS +0,55 (od pierwszego Włączenia, przerwa liczona)
    expect(k.paski).toEqual([expect.objectContaining({ id: 'gh', stan: 'aktywne', czesci: ['0,033 mg/kg/d', '12 mies.', 'tempo 7,0 cm/rok', 'ΔhSDS +0,18'] })]);
  });

  it('GR1 + otyłość trwająca (D2): GH wznowione jest aktywne — pasek i blok GH przed otyłością (dotąd po niej)', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: GR1, obesityTherapyPoints: O1 });
    expect(k.paski.map((p) => [p.id, p.stan])).toEqual([['gh', 'aktywne'], ['ob', 'aktywne']]);
    expect(k.bloki).toEqual(['vilda-kl-gh', 'vilda-ob-dz']);
  });

  it('GR4: punkty GR1 w innej kolejności tablicy → ten sam rysunek i ten sam pasek', () => {
    const a = zbuduj({ plec: 'M', ghTherapyPoints: GR1 });
    for (const pts of [[GR1[3], GR1[0], GR1[4], GR1[2], GR1[1]], GR1.slice().reverse()]) {
      const b = zbuduj({ plec: 'M', ghTherapyPoints: pts });
      expect(drzewo(b.r.tresc)).toBe(drzewo(a.r.tresc));
      expect(b.paski).toEqual(a.paski);
    }
  });

  // P-GH-WZNOWIENIE, część 2: ramka W2 prosi o dopisanie Włączenia w DocPro (monitor przyjmuje już Włączenie po
  // Zakończeniu); dotąd (część 1) tylko informowała, że kurs nie ma Włączenia.
  it('GR2 (W2): Kontynuacja po Zakończeniu bez Włączenia — „aktywne”, bez czasu, przyrostu i ΔhSDS, prośba o dopisanie Włączenia w DocPro', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: GR2 });
    expect(znaczniki(k)).toEqual(['aktywne', 'kurs 2 z 2']);
    // etap 3: „Włączenie: brak punktu” → kafelek „Czas leczenia” „—” z „brak Włączenia po Zakończeniu”; punkty → nagłówek
    expect(k.gh.kafelki[1]).toEqual({ k: 'Czas leczenia', v: '—', sub: 'brak Włączenia po Zakończeniu', kolor: null });
    expect(k.gh.cichy).toBe('Program SNP · 1 punkt kontrolny w kursie (3 łącznie)');
    expect(informacje(k)).toEqual(['Kontynuacja po Zakończeniu bez nowego Włączenia (Zakończenie w wieku 9 l. 0 mies., pierwszy punkt '
      + 'kursu: w wieku 10 l. 0 mies.). Dopisz punkt „Włączenie leczenia” w „Punktach leczenia”, by liczyć czas leczenia, '
      + 'przyrost i ΔhSDS od wznowienia.']);
    expect(k.kafel('Wzrost w 1. punkcie').v).toBe('130 cm');
    expect(k.kafel('Przyrost od Włączenia')).toEqual({ v: '—', sub: 'brak Włączenia po Zakończeniu' });
    expect(k.kafel('Odpowiedź (ΔhSDS)')).toEqual({ v: '—', sub: 'brak Włączenia po Zakończeniu' });
    expect(k.paski).toEqual([expect.objectContaining({ id: 'gh', stan: 'aktywne', czesci: ['0,03 mg/kg/d'] })]);
  });

  // P-GH-WZNOWIENIE, część 2, GW5: Włączenie dopisane w DocPro do starego zapisu W2 (w miesiącu pierwszego punktu kursu,
  // 10 l. 0 mies., albo wcześniej — 9 l. 6 mies.) — kurs 2 ma Włączenie: czas, przyrost i ΔhSDS wracają, bez ramki W2.
  it('GW5: stary zapis W2 + Włączenie z DocPro (10 l. 0 mies. albo 9 l. 6 mies.) — kurs 2 z Włączeniem, czas i ΔhSDS wracają, bez ramki W2', () => {
    const w10 = zbuduj({ plec: 'M', ghTherapyPoints: [...GR2, GHP('gw5-w', 'start', 10, 0, 27, 130, 0.03)] });
    expect(znaczniki(w10)).toEqual(['aktywne', 'kurs 2 z 2']);
    expect(w10.gh.kafelki[1].sub).toBe('od 10 l. 0 mies.'); // etap 3: dotąd pole „Włączenie: w wieku 10 l. 0 mies.”
    expect(w10.gh.cichy).toBe('Program SNP · 2 punkty kontrolne w kursie (4 łącznie)'); // dotąd „Punkty kontrolne: 2 w kursie (4 łącznie)”
    expect(informacje(w10)).toEqual([]);
    expect(w10.kafel('Wzrost przy włączeniu')).toEqual({ v: '130 cm', sub: 'hSDS −1,27 · 10 l. 0 mies.' });
    expect(w10.kafel('Przyrost od Włączenia')).toBeNull();
    const w96 = zbuduj({ plec: 'M', ghTherapyPoints: [...GR2, GHP('gw5-w', 'start', 9, 6, 26, 127, 0.03), GHP('gw5-k', 'continue', 11, 0, 30, 137, 0.033)] });
    expect(w96.gh.kafelki[1].sub).toBe('od 9 l. 6 mies.');
    expect(informacje(w96)).toEqual([]);
    expect(w96.kafel('Przyrost całkowity')).toEqual({ v: '+10,0 cm', sub: 'przez 18 mies.' });
    expect(w96.kafel('Odpowiedź (ΔhSDS)').v).not.toBe('—');
    expect(w96.paski[0].czesci).toEqual(expect.arrayContaining(['18 mies.']));
  });

  it('W2 z dwiema Kontynuacjami po Zakończeniu: tempo z punktów kursu zostaje; pasek bez czasu i ΔhSDS', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: [...GR2, GHP('r2-k2', 'continue', 11, 0, 30, 137, 0.033)] });
    // decyzja 11 (P-GH-WSKAZNIKI): tempo zawsze z jedną cyfrą po przecinku — „7,0”, dotąd „7”.
    expect(k.kafel('Tempo wzrastania')).toEqual({ v: '7,0 cm/rok', sub: 'ost. okres (z 12 mies.)' });
    expect(k.kafel('Odpowiedź (ΔhSDS)').v).toBe('—');
    expect(k.paski[0].czesci).toEqual(['0,033 mg/kg/d', 'tempo 7,0 cm/rok']);
  });

  it('GR3 / GR6: jeden kurs (W → K → Z, bez startu, krótki odstęp, Increlex) — rysunek identyczny jak bez modułu kursów', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: GR3 });
    expect(znaczniki(k)).toEqual(['leczenie zakończone']);
    expect(k.gh.cichy).toBe('Program SNP · 3 punkty kontrolne'); // etap 3: dotąd pole „Punkty kontrolne: 3”
    expect(k.paski[0]).toEqual(expect.objectContaining({ stan: 'leczenie zakończone', czesci: ['0,03 mg/kg/d', '24 mies.', 'tempo 6,0 cm/rok', 'ΔhSDS +0,18'] }));
    for (const pts of [GR3, GR3.slice().reverse(), G1, G_BEZ_STARTU, G_KROTKI, G_INCRELEX, G_ZAKONCZONE]) {
      const z = zbuduj({ plec: 'M', ghTherapyPoints: pts });
      const bez = zbuduj({ plec: 'M', ghTherapyPoints: pts }, [], { bezTrajektorii: true });
      expect(drzewo(z.r.tresc)).toBe(drzewo(bez.r.tresc));
      expect(z.paski).toEqual(bez.paski);
    }
  });

  it('drugie Włączenie w otwartym kursie (scalone duplikaty, dopisane na koniec tablicy): Włączenie pierwsze wg wieku', () => {
    const pts = [GHP('d-w2', 'start', 7, 6, 19.6, 114.6, 0.025), GHP('d-k', 'continue', 8, 0, 21.3, 118.7, 0.028),
      GHP('d-k2', 'continue', 10, 0, 29.8, 132.4, 0.033), GHP('d-w1', 'start', 7, 0, 18, 110, 0.025)];
    const k = zbuduj({ plec: 'M', ghTherapyPoints: pts });
    expect(znaczniki(k)).toEqual(['aktywne']);
    // dotąd pierwsze Włączenie w kolejności tablicy: 7 l. 6 mies. i 30 mies.
    expect(k.gh.kafelki[1].sub).toBe('od 7 l. 0 mies.'); // etap 3: dotąd pole „Włączenie: w wieku 7 l. 0 mies.”
    expect(k.kafel('Przyrost całkowity').sub).toBe('przez 36 mies.');
  });
});

describe('P-GH-WZNOWIENIE — przypadki z przeglądu: ten sam miesiąc, dwa Włączenia w jednym kursie', () => {
  it('Kontynuacja z miesiąca Zakończenia dopisana po nim: „leczenie zakończone”, bez „kurs 2 z 2” (jak dotąd)', () => {
    const pts = [...GR3, GHP('r3-k2', 'continue', 9, 0, 24, 123, 0.03)];
    const k = zbuduj({ plec: 'M', ghTherapyPoints: pts });
    expect(znaczniki(k)).toEqual(['leczenie zakończone']);
    expect(k.paski[0].stan).toBe('leczenie zakończone');
  });

  it('jeden kurs z dwoma Włączeniami w odwrotnej kolejności tablicy: pas na siatkach od pierwszego Włączenia wg wieku', () => {
    const K = karta();
    const Lt = pasLeczenia(120);
    const gh = (pe) => Lt(pe, 'GH', '#0F6E56');
    const pts = [GHP('d-w8', 'start', 8, 0, 21, 117, 0.03), GHP('d-w7', 'start', 7, 0, 18, 110, 0.025), GHP('d-k9', 'continue', 9, 0, 24, 123, 0.03)];
    expect(K.Gw_pasy(pts, gh)).toEqual({ startAgeM: 84, endAgeM: 120, active: true, label: 'GH', color: '#0F6E56' });
  });
});

// P-GH-JEDEN-PUNKT (decyzje właściciela 2026-12-11, U5.3, H1–H8; docs/clinical/ALGORITHMS.md): bieżący kurs z jednym punktem —
// początek i koniec to ten sam punkt, więc ΔhSDS i przyrost to nie wynik, tylko brak drugiego pomiaru. Dotąd: zielone „0,00”
// z „hSDS −1,20 → −1,20”, „Przyrost całkowity 0,0 cm” i „ΔhSDS 0,00” w pasku leczenia.
const G_JEDEN = [GHP('j-w', 'start', 9, 5, 27, 131, 0.03)];
const G_JEDEN_BEZ_STARTU = [GHP('jb-k', 'continue', 9, 5, 27, 131, 0.03)];
const GR_JEDEN = [...GR3, GHP('rj-w2', 'start', 10, 0, 27, 130, 0.03)];
describe('P-GH-JEDEN-PUNKT — „Odpowiedź (ΔhSDS)” i przyrost przy jednym punkcie bieżącego kursu (U5.3)', () => {
  it('H1: samo Włączenie — „Przegląd” i „Analiza”: „—” w zwykłym kolorze, „po następnej kontroli”; pasek bez „ΔhSDS”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_JEDEN });
    expect(k.gh.kafelki[3]).toEqual({ k: 'Odpowiedź (ΔhSDS)', v: '—', sub: 'po następnej kontroli', kolor: null });
    const odp = kafelekPanelu(k, 'Odpowiedź (ΔhSDS)');
    expect([odp.v, odp.sub, odp.tile.className]).toEqual(['—', 'po następnej kontroli', 'vilda-gha-tile']);
    expect(k.kafel('Przyrost całkowity')).toEqual({ v: '—', sub: 'po następnej kontroli' });
    expect(k.paski[0].czesci).toEqual(['0,03 mg/kg/d']);
    expect(k.paski[0].wartosci).not.toContain('ΔhSDS');
  });

  it('H5: tempo, czas i wzrosty jak dotąd — tempo „—” bez podpisu, czas „—” · „od 9 l. 5 mies.”, oba wzrosty z punktu', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_JEDEN });
    expect(k.gh.kafelki[1]).toEqual({ k: 'Czas leczenia', v: '—', sub: 'od 9 l. 5 mies.', kolor: null });
    expect(k.gh.kafelki[2]).toEqual({ k: 'Tempo wzrastania', v: '—', sub: null, kolor: null });
    expect(k.kafel('Tempo wzrastania')).toEqual({ v: '—', sub: null });
    expect(k.kafel('Wzrost przy włączeniu').v).toBe('131 cm');
    expect(k.kafel('Wzrost ostatni').v).toBe('131 cm');
  });

  it('H2: jedyny punkt to Kontynuacja (kurs bez Włączenia) — ten sam podpis, przyrost „od 1. punktu”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_JEDEN_BEZ_STARTU });
    expect(k.gh.kafelki[3]).toEqual({ k: 'Odpowiedź (ΔhSDS)', v: '—', sub: 'po następnej kontroli', kolor: null });
    expect(k.kafel('Odpowiedź (ΔhSDS)')).toEqual({ v: '—', sub: 'po następnej kontroli' });
    expect(k.kafel('Przyrost od 1. punktu')).toEqual({ v: '—', sub: 'po następnej kontroli' });
    expect(k.paski[0].czesci).not.toContainEqual(expect.stringMatching(/ΔhSDS/));
  });

  it('H6: wznowienie — nowy kurs z samym Włączeniem: „—” i „po następnej kontroli”, choć poprzedni kurs ma wynik', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: GR_JEDEN });
    expect(znaczniki(k)).toEqual(['aktywne', 'kurs 2 z 2']);
    expect(k.gh.kafelki[3]).toEqual({ k: 'Odpowiedź (ΔhSDS)', v: '—', sub: 'po następnej kontroli', kolor: null });
    expect(k.kafel('Przyrost całkowity')).toEqual({ v: '—', sub: 'po następnej kontroli' });
    expect(k.paski[0].czesci).toEqual(['0,03 mg/kg/d']);
  });

  it('od drugiego punktu jak dotąd: G_KROTKI (dwa punkty, 5 mies.) — „+0,45”, zielony, przyrost i pasek z ΔhSDS', () => {
    const k = zbuduj({ plec: 'F', ghTherapyPoints: G_KROTKI });
    expect(k.gh.kafelki[3]).toEqual(expect.objectContaining({ v: '+0,45', kolor: 'good' }));
    expect(k.kafel('Przyrost całkowity').sub).toBe('przez 5 mies.');
    expect(k.paski[0].czesci).toContain('ΔhSDS +0,45');
  });

  it('W2 (Kontynuacja po Zakończeniu, jeden punkt kursu) — zostaje „brak Włączenia po Zakończeniu”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: GR2 });
    expect(k.kafel('Odpowiedź (ΔhSDS)')).toEqual({ v: '—', sub: 'brak Włączenia po Zakończeniu' });
    expect(k.kafel('Przyrost od Włączenia')).toEqual({ v: '—', sub: 'brak Włączenia po Zakończeniu' });
  });
});

describe('P-GH-WZNOWIENIE — trend GH i pas na siatkach (B.4, B.5, GR7)', () => {
  it('GR7 trend (mg/kg/d): linia dawki przerwana między Zakończeniem (9 l.) a ponownym Włączeniem (10 l.)', () => {
    const K = karta();
    const gr1 = sciezkaDawki(K.Pl('pacjent-fikcyjny', GR1));
    expect(gr1).toEqual(['M 56.0 178.3 L 191.0 178.3 L 191.0 138.3 L 326.0 138.3 L 326.0 111.7 M 461.0 111.7 L 596.0 111.7 L 596.0 71.7']);
    // jeden kurs — linia ciągła, jak dotąd
    const g1 = sciezkaDawki(K.Pl('pacjent-fikcyjny', G1));
    expect(g1).toHaveLength(1);
    expect(g1[0]).not.toContain(' M ');
    expect(sciezkaDawki(karta({ bezTrajektorii: true }).Pl('pacjent-fikcyjny', G1))).toEqual(g1);
  });

  it('GR7 trend (% dawki zalecanej): bez odcinka między kursami — 3 odcinki po 2 linie (dotąd 4)', () => {
    const K = karta({ odcinki: true });
    const linieDawki = (pts) => K.Pl('pacjent-fikcyjny', pts).querySelectorAll('line[stroke-width="3.2"]').length;
    expect(linieDawki(GR1)).toBe(6);
    expect(linieDawki(GR3)).toBe(4);
  });

  it('GR7 trend: program (typowy zakres dawki) z bieżącego kursu, nie z pierwszego Włączenia', () => {
    const K = karta();
    const przelacznik = (pts) => tekst(K.Pl('pacjent-fikcyjny', pts)).includes('Pokaż typowy zakres dawki');
    expect(przelacznik(GR_PROGRAM('Inny', 'SNP'))).toBe(true);
    expect(przelacznik(GR_PROGRAM('SNP', 'Inny'))).toBe(false);
  });

  it('GR7 pas na siatkach: jeden pas na kurs (drugi aktywny do bieżącego wieku); jeden kurs — ten sam pas co dotąd', () => {
    const K = karta();
    const Lt = pasLeczenia(133);
    const gh = (pe) => Lt(pe, 'GH', '#0F6E56');
    expect(K.Gw_pasy(GR1, gh)).toEqual([
      { startAgeM: 84, endAgeM: 108, active: false, label: 'GH', color: '#0F6E56' },
      { startAgeM: 120, endAgeM: 133, active: true, label: 'GH', color: '#0F6E56' },
    ]);
    // dotąd: jeden pas od pierwszego Włączenia do Zakończenia, „nieaktywny” — wznowione leczenie bez pasa
    expect(gh(GR1)).toEqual({ startAgeM: 84, endAgeM: 108, active: false, label: 'GH', color: '#0F6E56' });
    expect(K.Gw_pasy(G1, gh)).toEqual(gh(G1));
    expect(K.Gw_pasy(GR3, gh)).toEqual(gh(GR3));
    expect(AUTH).toContain('Yt=Gw_pasy(s.ghTherapyPoints,function(pe){return Lt(pe,"GH","#0F6E56")})');
    expect(AUTH).toContain('Ne=[].concat(Yt||[],ke||[])');
  });
});


// ── P-KARTA-LECZENIE, etap 2 (makieta hybrydy 2026-11-19, „zaczynaj etap 2” 2026-11-21; docs/clinical/ALGORITHMS.md) ──
// Karta leczenia otyłości z przełącznikiem „Przegląd | Wpisy (N) | Analiza”. Kafelki i linia oceny „Przeglądu” z obiektów
// wyjściowych Cl i Ml/Ob_b (te same obliczenia co panel) — testy porównują je z kafelkami i polem oceny panelu z tego
// samego rysunku. Dane wyłącznie FIKCYJNE.
const OB2 = (id, type, dateISO, lata, mies, weight, height, dose) => OB(id, type, dateISO, lata, mies, weight, height, dose);
// Dwa cykle: Wegovy 06–12.2025 zakończony, nowy cykl od 23.06.2026 (jak O1).
const O_DWA_CYKLE = [OB2('c1-w', 'start', '2025-06-10', 16, 6, 95, 156, '0,25 mg'), OB2('c1-k', 'continue', '2025-10-14', 16, 10, 92, 156.5, '1 mg'),
  OB2('c1-z', 'end', '2025-12-09', 17, 0, 92.5, 156.5, ''), ...O1];
// Sześć wpisów (sekcja pokazuje 5, „Pokaż wszystkie wpisy (6)” przebudowuje grupę).
const O_SZESC = [OB2('s6-w', 'start', '2026-02-17', 17, 2, 91.9, 157, '0,25 mg'), OB2('s6-k1', 'continue', '2026-03-17', 17, 3, 90.3, 157, '0,5 mg'),
  OB2('s6-k2', 'continue', '2026-04-14', 17, 4, 88.4, 157, '1 mg'), OB2('s6-k3', 'continue', '2026-06-09', 17, 6, 85.1, 157.2, '2,4 mg'),
  OB2('s6-k4', 'continue', '2026-08-18', 17, 8, 82.2, 157.2, '2,4 mg'), OB2('s6-k5', 'continue', '2026-11-10', 17, 11, 79.4, 157.4, '2,4 mg')];
// Siódmy wpis: skrót (5 najnowszych i zawsze Włączenie) ukrywa wtedy dokładnie jeden, z 17.03.2026.
const O_SIEDEM = [...O_SZESC, OB2('s6-k6', 'continue', '2026-12-08', 18, 0, 78.6, 157.4, '2,4 mg')];
const opisPola = (k) => tekst(k.karta.widok('analiza').querySelector('.vilda-oba-vd'));
const tytulPola = (k) => tekst(k.karta.widok('analiza').querySelector('.vilda-oba-vt'));
const ikonaPola = (k) => tekst(k.karta.widok('analiza').querySelector('.vilda-oba-vic'));
const kafelPanelu = (k, etykieta) => {
  const t = k.karta.widok('analiza').querySelectorAll('.vilda-gha-k').find((x) => x.textContent === etykieta);
  return t ? { v: tekst(t.parentNode.querySelector('.vilda-gha-v')), sub: tekst(t.parentNode.querySelector('.vilda-gha-sub')) } : null;
};

describe('P-KARTA-LECZENIE, etap 2 — karta leczenia otyłości: nagłówek, przełącznik, widoki', () => {
  it('O1: jedna karta (kontener podsumowania), nagłówek: znacznik, stan i „+ Kontynuacja”; bez pól siatki podsumowania', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    const c = k.karta;
    expect(c.naglowek).toEqual(['vilda-gh-summary-badge', 'vilda-gh-summary-chip', 'vdo-head-actions vdo-zewn']);
    expect(tekst(c.el.querySelector('.vilda-gh-summary-badge'))).toBe('Leczenie otyłości — Wegovy');
    expect(tekst(c.el.querySelector('.vilda-gh-summary-chip'))).toBe('aktywne');
    const dodaj = c.el.children[0].querySelector('.vdo-add');
    expect(tekst(dodaj)).toBe('+ Kontynuacja');
    expect(dodaj.getAttribute('aria-disabled')).toBeNull();
    expect(c.el.querySelectorAll('.vdo-add')).toHaveLength(1); // ten sam przycisk — nie kopia
    expect(c.el.querySelectorAll('.vilda-gh-summary-grid')).toHaveLength(0);
    for (const pole of ['Lek', 'Substancja', 'Włączenie', 'Punkty kontrolne', 'Ostatnia kontrola', 'Aktualna dawka']) expect(k.pole(pole)).toBeNull();
  });

  it('O1: przełącznik „Przegląd | Wpisy (2) | Analiza” (tablist/tab, aria-selected), domyślnie „Przegląd”; klik zmienia widok', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    const c = k.karta;
    expect(c.el.querySelector('.vilda-ko-seg').getAttribute('role')).toBe('tablist');
    expect(c.zakladki.map((b) => b.getAttribute('role'))).toEqual(['tab', 'tab', 'tab']);
    expect(c.przelacznik).toEqual(['Przegląd', 'Wpisy (2)', 'Analiza']);
    expect([c.wybrany, c.widoczne]).toEqual(['przeglad', ['przeglad']]);
    for (const b of c.zakladki) expect(c.el.querySelector(`#${b.getAttribute('aria-controls')}`).getAttribute('aria-labelledby')).toBe(b.id);
    c.zakladki[1].click();
    expect(kartaOtylosci(k.r.tresc)).toEqual(expect.objectContaining({ wybrany: 'wpisy', widoczne: ['wpisy'] }));
    c.zakladki[2].click();
    expect(kartaOtylosci(k.r.tresc)).toEqual(expect.objectContaining({ wybrany: 'analiza', widoczne: ['analiza'] }));
  });

  it('O1 Przegląd: 2,4 mg (1×/tydz. · od 10.11.2026), 20 tyg. (od 23.06.2026 (17 l. 6 mies.)), 84 kg (−7,9 kg (−8,6%) od włączenia), BMI 34,1 (−8,6% od włączenia · próg ChPL ≥5%)', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    expect(k.karta.kafelki).toEqual([
      { k: 'Aktualna dawka', v: '2,4 mg', sub: '1×/tydz. · od 10.11.2026', kolor: null },
      { k: 'Czas leczenia', v: '20 tyg.', sub: 'od 23.06.2026 (17 l. 6 mies.)', kolor: null },
      { k: 'Masa', v: '84 kg', sub: '−7,9 kg (−8,6%) od włączenia', kolor: 'vilda-ko-cz vilda-ko-cz--good' },
      { k: 'BMI', v: '34,1', sub: '−8,6% od włączenia · próg ChPL ≥5%', kolor: null },
    ]);
    // te same obliczenia co kafelki panelu z tego samego rysunku
    expect(kafelPanelu(k, 'Czas leczenia').v).toBe('20 tyg.');
    expect(kafelPanelu(k, 'Masa ostatnia').v).toBe('84 kg');
    expect(kafelPanelu(k, 'Masa ostatnia').sub).toContain('BMI 34,1 kg/m² · 17 l. 11 mies. · 10.11.2026');
    expect(kafelPanelu(k, 'Redukcja masy')).toEqual({ v: '−7,9 kg', sub: '−8,6% od włączenia' });
    expect(kafelPanelu(k, 'Redukcja BMI').sub).toBe('−8,6% od włączenia');
    expect(kafelPanelu(k, 'Próg ChPL')).toEqual({ v: '≥5 %', sub: 'Wegovy 12–17 l.' });
  });

  // P-OCENA-OD-DAWKI: dotąd „Przed oknem oceny — oceń po 12 tyg. Obecnie 4. tydz. stosowania dawki podtrzymującej.” — tygodnie liczone
  // z założenia, a dawkę 2,4 mg wpisano dopiero 10.11.2026.
  it('O1 linia oceny: „⏳ Za wcześnie na ocenę — oceń od 02.02.2027 Dawka 2,4 mg we wpisach od 10.11.2026. Szczegóły oceny” = tytuł i 1. zdanie pola oceny', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    const linia = k.karta.el.querySelector('.vilda-ko-werdykt');
    expect(k.karta.liniaKlasa).toBe('vilda-ko-werdykt vilda-ko-werdykt--wait');
    expect([tekst(linia.children[0]), tekst(linia.children[1].children[0]), tekst(linia.children[1].children[1]), tekst(linia.children[2])])
      .toEqual(['⏳', 'Za wcześnie na ocenę — oceń od 02.02.2027', 'Dawka 2,4 mg we wpisach od 10.11.2026.', 'Szczegóły oceny']);
    expect([ikonaPola(k), tytulPola(k)]).toEqual(['⏳', 'Za wcześnie na ocenę — oceń od 02.02.2027']);
    expect(opisPola(k).startsWith('Dawka 2,4 mg we wpisach od 10.11.2026. Ocena po 12 tyg. tej dawki. Próg (Wegovy 12–17 l.): ')).toBe(true);
    expect(linia.children[2].tagName).toBe('BUTTON');
  });

  it('„Szczegóły oceny” → widok „Analiza”, fokus na polu oceny (to samo pole, które opisuje linia)', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    k.karta.el.querySelector('.vilda-ko-werdykt-link').click();
    const c = kartaOtylosci(k.r.tresc);
    expect([c.wybrany, c.widoczne]).toEqual(['analiza', ['analiza']]);
    const pole = c.widok('analiza').querySelector('.vilda-oba-verdict');
    expect(pole.ownerDocument.activeElement).toBe(pole);
    expect(pole.getAttribute('tabindex')).toBe('-1');
  });

  it('O1 Wpisy: sekcja bez nagłówka (bez tytułu i przycisków), „Jak działa dziennik leczenia ⌄” rozwija dzisiejsze akapity objaśnień', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    const sekcja = k.karta.widok('wpisy').querySelector('.vdo');
    expect(sekcja.className).toBe('vdo vdo-karta');
    expect(sekcja.getAttribute('aria-label')).toBe('Wpisy leczenia');
    expect(sekcja.querySelectorAll('.vdo-head')).toHaveLength(0);
    expect(sekcja.querySelectorAll('.vdo-title')).toHaveLength(0);
    expect(sekcja.querySelectorAll('.vdo-add')).toHaveLength(0);
    expect(sekcja.querySelectorAll('.vdo-list .vdo-item')).toHaveLength(2);
    const jak = sekcja.querySelector('.vdo-jak');
    const tresc = sekcja.querySelector('.vdo-jak-tresc');
    expect(tekst(jak)).toBe('Jak działa dziennik leczenia⌄');
    expect([jak.getAttribute('aria-expanded'), jak.getAttribute('aria-controls'), tresc.hidden]).toEqual(['false', tresc.id, true]);
    expect(tresc.children.map(tekst)).toEqual([
      'Wpis z pomiarem z gabinetu dodajesz w otwartej wizycie i jest z nią powiązany. Wpis z masą od pacjenta nie tworzy wizyty i nie zmienia jej pomiarów.',
      'Włączenie, Zakończenie i zmianę leku dodajesz w Gabinecie, w otwartej wizycie: „+\u00a0Włączenie” albo „Więcej”. Każdy wpis poprawisz i usuniesz po dotknięciu jego wiersza.',
      'Wpisy z pomiarem z gabinetu poprawisz i usuniesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.',
      'Wpisy z dawnych wizyt przeniesione ze źródłem „gabinet”.',
    ]);
    jak.click();
    expect([jak.getAttribute('aria-expanded'), tresc.hidden]).toEqual(['true', false]);
    jak.click();
    expect([jak.getAttribute('aria-expanded'), tresc.hidden]).toEqual(['false', true]);
  });

  // P-OTYLOSC-WPISY-WIDOK: „Wpisy” liczą kilogramy z mas zaokrąglonych do 0,1 kg (tych z wierszy), „Analiza” z dokładnych. Różnica przyjęta 2026-12-29.
  it('masa 99,95 kg po 119,7 kg: „Wpisy” −19,7 kg, „Analiza” −19,8 kg, a procent wszędzie ten sam', () => {
    const k = zbuduj({ obesityTherapyPoints: [OB('r-w', 'start', '2026-03-10', 40, 1, 119.7, 175, '0,25 mg'), OB('r-k', 'continue', '2026-10-20', 40, 8, 99.95, 175, '2,4 mg')] });
    const wpis = k.karta.widok('wpisy').querySelector('.vdo-item');
    expect(['.vdo-meas', '.vdo-gl', '.vdo-pct'].map((s) => tekst(wpis.querySelector(s)).replace(/\u00a0/g, ' '))).toEqual(['100,0 kg', '−19,7 kg', '−16,5%']);
    expect(k.kafel('Redukcja masy')).toEqual({ v: '−19,8 kg', sub: '−16,5% od włączenia' });
  });

  it('„Poprzednie cykle” z podsumowania widać w „Przeglądzie” i „Analizie”, a we „Wpisach” nie: te same dane są w nagłówkach cykli', () => {
    const k = zbuduj({ obesityTherapyPoints: O_DWA_CYKLE }).karta, hist = k.el.querySelector('.vilda-ob-hist');
    expect(tekst(hist)).not.toBe('');
    expect(k.zakladki.map((z) => { z.click(); return [z.getAttribute('data-widok'), !!hist.hidden]; })).toEqual([['przeglad', false], ['wpisy', true], ['analiza', false]]);
  });

  it('O1 Analiza: panel „Dane analityczne — otyłość” rozwinięty, bez belki; cicha linia „lek · substancja · 2 punkty kontrolne”', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    const a = k.karta.widok('analiza');
    expect(a.querySelectorAll('.vilda-gha-btn')).toHaveLength(0);
    const panel = a.querySelector('.vilda-gha-panel');
    expect(panel.getAttribute('style')).toBeNull();
    expect(a.children[0].children.map((c) => c.className)).toEqual(['vilda-ko-cicha', 'vilda-gha-panel']);
    expect(k.karta.cicha).toBe('Wegovy (semaglutyd) – s.c. 1×/tydz. · Semaglutyd (agonista receptora GLP‑1) · 2 punkty kontrolne');
    expect(panel.querySelectorAll('.vilda-gha-sec').map(tekst)).toEqual(['Przebieg leczenia otyłościA', 'Odpowiedź na leczenieB', 'Dawka a przebieg leczeniaA']);
    expect(panel.querySelectorAll('.vilda-oba-verdict')).toHaveLength(1);
  });
});

describe('P-KARTA-LECZENIE, etap 2 — przypadki „Przeglądu” (wartości z tych samych obliczeń co panel)', () => {
  // P-OCENA-OD-DAWKI: dotąd „po 22 tyg. stosowania dawki podtrzymującej”, choć 2,4 mg wpisano dopiero w dniu oceny.
  it('O2 (wystarczająca): linia „✓ Odpowiedź wystarczająca — kontynuować leczenie” + 1. zdanie pola oceny; 38 tyg., BMI −14,0%', () => {
    const k = zbuduj({ obesityTherapyPoints: O_PASS });
    expect(k.karta.liniaKlasa).toBe('vilda-ko-werdykt vilda-ko-werdykt--good');
    expect(k.karta.linia).toBe('✓Odpowiedź wystarczająca — kontynuować leczenie'
      + 'Osiągnięto −14,0% (BMI) po 38 tyg. leczenia · próg ChPL: redukcja BMI ≥5% po 12 tyg. dawki 2,4 mg/tydz. (lub maks. tolerowanej) — inaczej odstawić i ponownie ocenić.'
      + 'Szczegóły oceny');
    expect(k.karta.kafelki.map((x) => [x.v, x.sub])).toEqual([['2,4 mg', '1×/tydz. · od 10.11.2026'], ['38 tyg.', 'od 17.02.2026 (17 l. 2 mies.)'],
      ['79,4 kg', '−12,5 kg (−13,6%) od włączenia'], ['32', '−14,0% od włączenia · próg ChPL ≥5%']]);
  });

  it('niewystarczająca: linia czerwona „✗ Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić”', () => {
    const k = zbuduj({ obesityTherapyPoints: O_FAIL });
    expect(k.karta.liniaKlasa).toBe('vilda-ko-werdykt vilda-ko-werdykt--bad');
    expect(k.karta.linia.startsWith('✗Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenićOsiągnięto −1,5% (BMI) po 22 tyg. stosowania dawki podtrzymującej · ')).toBe(true);
  });

  it('dorosły, Saxenda (ocena z masy): „próg ChPL ≥5%” w kafelku Masa, nie BMI; 3,0 mg (1×/dobę · od 12.05.2026)', () => {
    const k = zbuduj({ obesityTherapyPoints: A_SAX });
    expect(k.karta.kafelki).toEqual([
      { k: 'Aktualna dawka', v: '3,0 mg', sub: '1×/dobę · od 12.05.2026', kolor: null },
      { k: 'Czas leczenia', v: '17 tyg.', sub: 'od 12.01.2026 (40 l. 1 mies.)', kolor: null },
      { k: 'Masa', v: '97 kg', sub: '−7,0 kg (−6,7%) od włączenia · próg ChPL ≥5%', kolor: 'vilda-ko-cz vilda-ko-cz--good' },
      { k: 'BMI', v: '33,6', sub: '−6,7% od włączenia', kolor: null },
    ]);
    expect(kafelPanelu(k, 'Redukcja do oceny').sub).toBe('masa ciała · okno 12 tyg.');
  });

  it('dorosły, Wegovy (ocena kliniczna, „Próg ChPL: —”): bez progu w kafelkach; linia „ℹ️ Ocena kliniczna — brak twardego progu SmPC” + 1. zdanie', () => {
    const k = zbuduj({ obesityTherapyPoints: A_WEG });
    expect(kafelPanelu(k, 'Próg ChPL').v).toBe('—');
    expect(k.karta.kafelki.map((x) => x.sub).join(' ')).not.toContain('próg');
    expect(k.karta.linia).toBe('ℹ️Ocena kliniczna — brak twardego progu SmPC'
      + 'ChPL nie podaje dla dorosłych progu skuteczności ani terminu oceny — o kontynuacji decyduje ocena kliniczna.Szczegóły oceny');
  });

  it('bez punktu „Włączenie”: kafelek „Czas od 1. punktu” (jak panel, bez podpisu z Włączenia), redukcje „od 1. punktu”, linia jak pole oceny', () => {
    const k = zbuduj({ obesityTherapyPoints: O_BEZ_STARTU });
    expect(k.karta.kafelki[1]).toEqual({ k: 'Czas od 1. punktu', v: '38 tyg.', sub: null, kolor: null });
    expect(kafelPanelu(k, 'Czas od 1. punktu').v).toBe('38 tyg.');
    expect(k.karta.kafelki[2].sub).toBe('−12,5 kg (−13,6%) od 1. punktu');
    expect(k.karta.kafelki[3].sub).toBe('−14,0% od 1. punktu · próg ChPL ≥5%');
    expect(k.karta.linia).toBe(`ℹ️${tytulPola(k)}ChPL ocenia odpowiedź od początkowej masy ciała i od włączenia leczenia (albo od osiągnięcia dawki `
      + 'podtrzymującej); pierwszy zapisany punkt tego nie zastępuje.Szczegóły oceny');
    // ostrzeżenie „Brak punktu „Włączenie”…” z podsumowania zostaje widoczne nad przełącznikiem (w każdym widoku)
    const ostrzezenie = k.karta.el.children.find((c) => tekst(c).startsWith('Brak punktu „Włączenie” (pierwszy zapisany punkt'));
    expect(k.karta.el.children.indexOf(ostrzezenie)).toBeLessThan(k.karta.el.children.indexOf(k.karta.el.querySelector('.vilda-ko-seg')));
  });

  it('zakończone: ta sama karta i przełącznik; poza Gabinetem „+ Włączenie” nieaktywne, z powodem nad przełącznikiem — w każdym widoku', () => {
    const K = karta({});
    K.okno.addEventListener = () => {};
    loadBrowserScript('vilda_otylosc_karta_ui.js', K.okno);
    const k = zbuduj({ obesityTherapyPoints: O_ZAKONCZONE }, [], { K });
    const c = k.karta;
    expect(tekst(c.el.querySelector('.vilda-gh-summary-chip'))).toBe('leczenie zakończone');
    expect(c.przelacznik).toEqual(['Przegląd', 'Wpisy (3)', 'Analiza']);
    const glowa = c.el.children[0];
    const wlacz = glowa.querySelector('[data-zdarzenie="wlacz"]');
    expect([glowa.querySelector('.vdo-add'), wlacz.getAttribute('aria-disabled')]).toEqual([null, 'true']);
    expect(tekst(glowa.querySelector(`#${wlacz.getAttribute('aria-describedby')}`))).toBe('Włączenie dodasz w Gabinecie, w otwartej wizycie.');
    expect(glowa.querySelectorAll('.vdo-btn-docpro')).toHaveLength(0);
    const komunikat = c.el.children[1];
    expect([komunikat.className, komunikat.getAttribute('hidden')]).toEqual(['vdo-msg', '']);
    wlacz.click();
    expect(k.r.tresc.ownerDocument.body.querySelectorAll('.vdo-dialog')).toHaveLength(0);
    expect(c.kafelki[0]).toEqual({ k: 'Ostatnia dawka', v: '—', sub: null, kolor: null });
    expect(c.linia).toBe('✓Cykl zakończony — odpowiedź była wystarczająca wg ChPLCykl zakończony 17.11.2026 — ocena na dzień Zakończenia, bez zaleceń na dziś.Szczegóły oceny');
  });

  it('dwa cykle: Przegląd z bieżącego cyklu (jak O1), „cykl 2 z 2” w nagłówku, przełącznik cykli w „Analizie”, „2 punkty kontrolne w cyklu (5 łącznie)”', () => {
    const k = zbuduj({ obesityTherapyPoints: O_DWA_CYKLE });
    const jeden = zbuduj({ obesityTherapyPoints: O1 });
    expect(k.karta.kafelki).toEqual(jeden.karta.kafelki);
    expect(k.karta.linia).toBe(jeden.karta.linia);
    expect(k.karta.el.children[0].querySelectorAll('.vilda-gh-summary-chip').map(tekst)).toEqual(['aktywne', 'cykl 2 z 2']);
    expect(k.karta.widok('analiza').querySelectorAll('.vilda-ob-seg button').map(tekst)).toEqual(['Cykl 2 · Wegovy · bieżący', 'Cykl 1 · Wegovy']);
    expect(k.karta.widok('przeglad').querySelectorAll('.vilda-ob-seg')).toHaveLength(0);
    expect(k.karta.cicha).toBe('Wegovy (semaglutyd) – s.c. 1×/tydz. · Semaglutyd (agonista receptora GLP‑1) · 2 punkty kontrolne w cyklu (5 łącznie)');
    expect(tekst(k.karta.el.querySelector('.vilda-ob-hist'))).toContain('Poprzednie cykle');
  });

  it('dawka „od”: najwcześniejszy punkt cyklu z tą samą dawką ciągle do ostatniego (2,4 mg od 09.06.2026 przy 3 wpisach z 2,4 mg)', () => {
    const k = zbuduj({ obesityTherapyPoints: O_SZESC });
    expect(k.karta.kafelki[0]).toEqual(expect.objectContaining({ v: '2,4 mg', sub: '1×/tydz. · od 09.06.2026' }));
  });

  it('linia oceny dla każdego stanu = ikona, tytuł pola oceny i jego 1. zdanie (bez zmiany tekstu); kolor jak pole oceny', () => {
    const stany = [
      [O_BEZ_WZROSTU, 'Potrzebny pomiar wzrostu do oceny ChPL', 'Wegovy 12–17 l. ocenia odpowiedź z BMI.'],
      [O_DWA_WLACZENIA, 'Ocena wg ChPL wstrzymana', null],
      [O_NIEZNANY_LEK, 'Brak dopasowania do progów ChPL', 'Nie rozpoznano leku (Wegovy/Saxenda/Mysimba/Mounjaro) albo wiek przy włączeniu jest poza wskazaniem — ocena automatyczna niedostępna.'],
    ];
    for (const pts of [O1, O_PASS, O_FAIL, A_SAX, A_WEG, O_BEZ_STARTU, O_ZAKONCZONE, O_DWA_CYKLE, ...stany.map((x) => x[0])]) {
      const k = zbuduj({ obesityTherapyPoints: pts });
      const pole = k.karta.widok('analiza').querySelector('.vilda-oba-verdict');
      const linia = k.karta.el.querySelector('.vilda-ko-werdykt');
      const zdanie = tekst(linia.querySelector('.vilda-ko-werdykt-d'));
      expect(tekst(linia.querySelector('.vilda-ko-werdykt-t'))).toBe(tytulPola(k));
      expect(tekst(linia.querySelector('.vilda-ko-werdykt-ic'))).toBe(ikonaPola(k));
      expect(linia.className.replace('vilda-ko-werdykt vilda-ko-werdykt--', '')).toBe(pole.className.replace('vilda-oba-verdict ', ''));
      expect(opisPola(k).startsWith(zdanie)).toBe(true);
      expect(/[.!?]\)?$/.test(zdanie)).toBe(true);
    }
    for (const [pts, tytul, zdanie] of stany) {
      const k = zbuduj({ obesityTherapyPoints: pts });
      expect(tytulPola(k)).toBe(tytul);
      if (zdanie) expect(tekst(k.karta.el.querySelector('.vilda-ko-werdykt-d'))).toBe(zdanie);
    }
  });

  it('Ko_pierwszeZdanie: skróty („4.”, „tyg.”, „l.”, „~mies.)”) nie kończą zdania przed małą literą; kończą przed wielką', () => {
    const { Ko_pierwszeZdanie: z } = karta();
    expect(z('Obecnie 4. tydz. stosowania dawki podtrzymującej. Próg (Wegovy 12–17 l.): redukcja.')).toBe('Obecnie 4. tydz. stosowania dawki podtrzymującej.');
    expect(z('Obecnie 18. tydz. (z delty wieku, dokładność ~mies.) Próg (X): r.')).toBe('Obecnie 18. tydz. (z delty wieku, dokładność ~mies.)');
    expect(z('Obecnie 14. tydz. Próg (Mysimba): r.')).toBe('Obecnie 14. tydz.');
    expect(z('Cykl zakończony 17.11.2026 — ocena na dzień Zakończenia, bez zaleceń na dziś. Osiągnięto')).toBe('Cykl zakończony 17.11.2026 — ocena na dzień Zakończenia, bez zaleceń na dziś.');
    expect(z('brak dat wizyt (tygodnie od włączenia nieznane). Uzupełnij daty.')).toBe('brak dat wizyt (tygodnie od włączenia nieznane).');
    expect(z('Jedno zdanie bez końca')).toBe('Jedno zdanie bez końca');
    expect(z('')).toBe('');
  });

  it('moduł progów ChPL niezaładowany: pole oceny w „Analizie” zostaje, w „Przeglądzie” bez linii i bez częstości', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 }, [], { bezKryteriow: true });
    expect(tytulPola(k)).toBe('Moduł progów ChPL niezaładowany');
    expect(k.karta.linia).toBeNull();
    expect(k.karta.kafelki[0]).toEqual(expect.objectContaining({ v: '2,4 mg', sub: 'od 10.11.2026' }));
    expect(k.karta.kafelki[3].sub).toBe('−8,6% od włączenia');
  });

  it('częstość podania: lek rozpoznany jak w ocenie ChPL, wartości jak products[…].frequency w katalogu obesity_therapy.js', () => {
    const { Ko_CZESTOSC } = karta();
    const preparaty = preparatyZalecen();
    const czestosc = (klucz) => preparaty.find((p) => p.key === klucz)?.frequency;
    expect(Object.keys(Ko_CZESTOSC).sort()).toEqual(['mounjaro', 'saxenda', 'wegovy']);
    for (const lek of Object.keys(Ko_CZESTOSC)) expect(Ko_CZESTOSC[lek]).toBe(czestosc(lek));
    expect(czestosc('mysimba')).toBe('wg titracji'); // bez jednej częstości — bez części w podpisie
  });
});

describe('P-KARTA-LECZENIE, etap 2 — stan widoku i przebudowa grupy', () => {
  function otworzKarte(K, rekord, opcje = {}) {
    bledy.length = 0;
    const r = K.Kl_leczenie({ patientId: 'pacjent-fikcyjny', populacja: 'OGOLNA', rekord, plec: 'F', zaawansowane: {}, siatka: null, notatki: [], user: {},
      zakladka: '<span class="vilda-patient-tab-lbl">Leczenie</span>', ...opcje });
    expect(bledy).toEqual([]);
    return r;
  }

  it('przebudowa grupy („Pokaż wszystkie wpisy (7)”) zostawia „Wpisy”; nowe otwarcie Karty — „Przegląd”; odświeżenie po synchronizacji (tlo) — „Wpisy”', () => {
    const K = karta();
    // Sześć wpisów, szósty to Włączenie: widać wszystkie, więc przycisku nie ma.
    const szesc = kartaOtylosci(otworzKarte(K, { obesityTherapyPoints: O_SZESC }).tresc);
    expect([szesc.przelacznik[1], szesc.widok('wpisy').querySelectorAll('.vdo-list .vdo-item').length, szesc.widok('wpisy').querySelector('.vdo-more')]).toEqual(['Wpisy (6)', 6, null]);
    const r = otworzKarte(K, { obesityTherapyPoints: O_SIEDEM });
    let c = kartaOtylosci(r.tresc);
    expect(c.przelacznik).toEqual(['Przegląd', 'Wpisy (7)', 'Analiza']);
    c.zakladki[1].click();
    const stara = c.el;
    const wiecej = c.widok('wpisy').querySelector('.vdo-more');
    expect(tekst(wiecej)).toBe('Pokaż wszystkie wpisy (7) ▾');
    expect(c.widok('wpisy').querySelectorAll('.vdo-list .vdo-item').map((x) => x.getAttribute('data-date'))).toEqual(['2026-12-08', '2026-11-10', '2026-08-18', '2026-06-09', '2026-04-14', '2026-02-17']);
    wiecej.click();
    c = kartaOtylosci(r.tresc);
    expect(c.el).not.toBe(stara); // grupa przebudowana
    expect([c.wybrany, c.widoczne]).toEqual(['wpisy', ['wpisy']]);
    expect(c.widok('wpisy').querySelectorAll('.vdo-list .vdo-item')).toHaveLength(7);
    // odświeżenie Karty po synchronizacji (ta sama Karta) — widok zostaje
    expect(kartaOtylosci(otworzKarte(K, { obesityTherapyPoints: O_SIEDEM }, { tlo: true }).tresc).wybrany).toBe('wpisy');
    // nowe otwarcie Karty — „Przegląd”
    expect(kartaOtylosci(otworzKarte(K, { obesityTherapyPoints: O_SIEDEM }).tresc).wybrany).toBe('przeglad');
    expect(kartaOtylosci(otworzKarte(K, { obesityTherapyPoints: O_SIEDEM }, { tlo: true }).tresc).wybrany).toBe('przeglad');
  });

  it('„Jak działa dziennik leczenia” rozwinięte zostaje rozwinięte po przebudowie grupy', () => {
    const K = karta();
    const r = otworzKarte(K, { obesityTherapyPoints: O_SIEDEM });
    let c = kartaOtylosci(r.tresc);
    c.widok('wpisy').querySelector('.vdo-jak').click();
    c.widok('wpisy').querySelector('.vdo-more').click();
    c = kartaOtylosci(r.tresc);
    expect(c.widok('wpisy').querySelector('.vdo-jak').getAttribute('aria-expanded')).toBe('true');
    expect(c.widok('wpisy').querySelector('.vdo-jak-tresc').hidden).toBe(false);
  });

  it('karta się nie składa (wyjątek Ko_karta) → grupa jak w etapie 1: podsumowanie z polami, sekcja z nagłówkiem, panel z belką', () => {
    const KOD_BLAD = KOD.replace('function Ko_karta(o) {', 'function Ko_karta(o) {throw new Error("karta: błąd testowy");');
    expect(KOD_BLAD).not.toBe(KOD);
    const zgloszone = [];
    const K = new Function('i', 'jt', 'Ot', 'oe', `${KOD_BLAD}\nreturn { Kl_leczenie };`)(
      okno(), () => null, (gdzie) => zgloszone.push(gdzie),
      (t) => { if (!t) return; while (t.firstChild) t.removeChild(t.firstChild); });
    const r = K.Kl_leczenie({ patientId: 'pacjent-fikcyjny', populacja: 'OGOLNA', rekord: { obesityTherapyPoints: O1 }, plec: 'F', zaawansowane: {}, siatka: null,
      notatki: [], user: {}, zakladka: '<span class="vilda-patient-tab-lbl">Leczenie</span>' });
    expect(zgloszone).toEqual(['karta leczenie karta']);
    const dz = r.tresc.children[0];
    expect(dz.children.map((c) => c.className)).toEqual(['vilda-gh-summary', 'vdo', '']);
    expect(dz.querySelectorAll('.vilda-gh-summary-grid')).toHaveLength(1);
    expect(tekst(dz.querySelector('.vdo-title'))).toBe('Wpisy leczenia');
    expect(tekst(dz.querySelector('.vilda-gha-btn'))).toContain('Dane analityczne — otyłość');
    expect(dz.querySelector('.vilda-gha-panel').getAttribute('style')).toBe('display:none;');
    expect(r.paski.children[0]._klCzesci).toEqual(['2,4 mg', '20 tyg.', 'BMI −8,6%']);
  });

  it('pasek leczenia (etap 1) liczony z tego samego rysunku co karta — bez zmian treści', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    expect(k.paski[0]).toEqual(expect.objectContaining({ wartosci: '2,4 mg · 20 tyg. · BMI −8,6%', pigulka: WAIT }));
    expect(k.karta.kafelki[0].v).toBe(k.paski[0].czesci[0]);
    expect(k.karta.kafelki[1].v).toBe(k.paski[0].czesci[1]);
  });

  // Etap 3: GH ma własną kartę leczenia (.vilda-kg-karta, przełącznik .vilda-kg-seg) — nie kartę otyłości (.vilda-ko-*).
  it('GH — bez karty otyłości (własna karta leczenia GH, etap 3); karta „wg notatek” — bez karty z przełącznikiem (bez zmian)', () => {
    const gh = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    expect(gh.karta).toBeNull();
    expect(gh.r.tresc.querySelectorAll('.vilda-ko-seg')).toHaveLength(0);
    expect(gh.gh).not.toBeNull();
    const wg = zbuduj({}, [{ patientId: 'pacjent-fikcyjny', clinicalDateISO: '2026-05-01', medication: { name: 'Wegovy', dose: '0,5 mg', action: 'start' } }]);
    expect(wg.karta).toBeNull();
    expect(wg.r.tresc.querySelectorAll('.vilda-gh-summary-grid')).toHaveLength(1);
  });

  it('showPatientCard przekazuje „tlo” (odświeżenie po synchronizacji tej samej Karty); Notatki przełączają kartę na „Wpisy”', () => {
    expect(AUTH).toContain('zakladka:at(Kl_IKONA,"Leczenie"),tlo:GdTlo})');
    expect(AUTH).toContain("karta.querySelector('.vilda-ko-seg [data-widok=\"wpisy\"]')");
  });
});

describe('P-KARTA-LECZENIE, etap 2 — sekcja „Wpisy leczenia” bez opcji układu: jak dotąd', () => {
  it('sekcja bez uklad: nagłówek z tytułem, wstępem i „+ Kontynuacja”, podpowiedź DocPro pod nagłówkiem; wyjscie nietknięte', () => {
    const w = okno();
    const D = w.VildaDziennikOtylosci;
    const stan = D.zloz([], O1);
    const wyjscie = {};
    const s = w.VildaDziennikOtylosciUI.sekcja({ patientId: 'pacjent-fikcyjny', stan, migawka: O1, wyjscie });
    expect(s.className).toBe('vdo');
    expect(s.getAttribute('aria-labelledby')).toBe('vdoTytul-pacjent-fikcyjny');
    expect(s.children.map((c) => c.className)).toEqual(['vdo-head', 'vdo-hint', 'vdo-cofnij', 'vdo-msg', 'vdo-msg', 'vdo-hint', 'vdo-cykle', 'vdo-hint']);
    expect(s.children.filter((c) => c.className === 'vdo-msg').map((c) => c.hidden || c.hasAttribute('hidden'))).toEqual([true, true]); // komunikat i ostrzeżenie o pomiarze wizyty
    expect(tekst(s.children[5])).toBe('Wpisy z pomiarem z gabinetu poprawisz i usuniesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
    const glowa = s.children[0];
    expect(glowa.children[0].children.map((c) => c.className)).toEqual(['vdo-title', 'vdo-intro']);
    expect(glowa.children[1].className).toBe('vdo-head-actions');
    expect(tekst(glowa.querySelector('.vdo-add'))).toBe('+ Kontynuacja');
    expect(s.querySelectorAll('.vdo-jak')).toHaveLength(0);
    expect(wyjscie).toEqual({});
  });
});

// ── P-KARTA-LECZENIE, etap 2 — poprawki po przeglądzie (2026-11-21) ──────────────────────────────────────────────
// Nastolatka, Wegovy: ostatni wpis bez wzrostu (masa od pacjentki) — ocena wg ChPL z ostatniego wpisu ze wzrostem.
const O_OSTATNI_BEZ_WZROSTU = [OB('t-w', 'start', '2026-01-05', 17, 0, 95, 160, '0,25 mg'), OB('t-k1', 'continue', '2026-08-01', 17, 7, 88, 160, '2,4 mg'),
  OB('t-k2', 'continue', '2026-11-10', 17, 10, 85, null, '2,4 mg')];

describe('P-KARTA-LECZENIE, etap 2 — poprawki po przeglądzie', () => {
  it('„Szczegóły oceny” po wyborze cyklu 1 w „Analizie” → panel wraca do bieżącego cyklu (tego, który opisuje linia)', () => {
    const k = zbuduj({ obesityTherapyPoints: O_DWA_CYKLE });
    const c = k.karta;
    c.zakladki[2].click();
    const cykle = () => c.widok('analiza').querySelectorAll('.vilda-ob-seg button');
    expect(cykle().map((b) => [b.textContent, b.getAttribute('data-biezacy')])).toEqual([['Cykl 2 · Wegovy · bieżący', 'true'], ['Cykl 1 · Wegovy', 'false']]);
    cykle()[1].click();
    expect(tytulPola(k)).toMatch(/^Cykl zakończony/);
    c.zakladki[0].click();
    expect(tekst(c.el.querySelector('.vilda-ko-werdykt-t'))).toBe('Za wcześnie na ocenę — oceń od 02.02.2027');
    c.el.querySelector('.vilda-ko-werdykt-link').click();
    expect(kartaOtylosci(k.r.tresc).wybrany).toBe('analiza');
    expect(tytulPola(k)).toBe('Za wcześnie na ocenę — oceń od 02.02.2027');
    expect(cykle().map((b) => b.getAttribute('aria-selected'))).toEqual(['true', 'false']);
    const pole = c.widok('analiza').querySelector('.vilda-oba-verdict');
    expect(pole.ownerDocument.activeElement).toBe(pole);
  });

  it('ostatni wpis bez wzrostu, ocena z BMI: kafelek BMI „—” z „brak wzrostu w ostatnim wpisie · ocena: −7,4% (z wpisu 01.08.2026) · próg ChPL ≥5%”', () => {
    const k = zbuduj({ obesityTherapyPoints: O_OSTATNI_BEZ_WZROSTU });
    expect(k.karta.kafelki[3]).toEqual({ k: 'BMI', v: '—', sub: 'brak wzrostu w ostatnim wpisie · ocena: −7,4% (z wpisu 01.08.2026) · próg ChPL ≥5%', kolor: null });
    // te same liczby co pasek leczenia i panel („Redukcja do oceny”, „Wzrost do oceny”)
    expect(k.paski[0].czesci).toContain('BMI −7,4%');
    expect(kafelPanelu(k, 'Redukcja do oceny').v).toBe('−7,4%');
    expect(kafelPanelu(k, 'Wzrost do oceny').sub).toBe('pomiar z 01.08.2026 · ostatni wpis bez wzrostu');
    expect(k.karta.kafelki[2]).toEqual(expect.objectContaining({ k: 'Masa', v: '85 kg' }));
  });

  it('ostatni wpis bez wzrostu i bez wzrostu w oknie (ocena wstrzymana): „brak wzrostu w ostatnim wpisie · próg ChPL ≥5%”, bez wartości oceny', () => {
    const k = zbuduj({ obesityTherapyPoints: O_BEZ_WZROSTU });
    expect(k.karta.kafelki[3]).toEqual({ k: 'BMI', v: '—', sub: 'brak wzrostu w ostatnim wpisie · próg ChPL ≥5%', kolor: null });
    expect(kafelPanelu(k, 'Redukcja do oceny').v).toBe('—');
  });

  it('ostatni wpis ze wzrostem albo ocena z masy — kafelek BMI bez zmian', () => {
    expect(zbuduj({ obesityTherapyPoints: O1 }).karta.kafelki[3].sub).toBe('−8,6% od włączenia · próg ChPL ≥5%');
    const dorosly = zbuduj({ obesityTherapyPoints: [...A_SAX, OB('s-k2', 'continue', '2026-06-09', 40, 6, 96, null, '3,0 mg', SAXENDA)] });
    expect(dorosly.karta.kafelki[3]).toEqual(expect.objectContaining({ k: 'BMI', v: '—', sub: null }));
    expect(dorosly.karta.kafelki[2].sub).toContain('próg ChPL ≥5%');
  });
});

// ── P-KARTA-LECZENIE, etap 3 (makieta hybrydy 2026-11-19, „Etap 3, karta leczenia GH” 2026-11-21; docs/clinical/ALGORITHMS.md) ──
// Karta leczenia GH z przełącznikiem „Przegląd | Trend dawki | Analiza”. Kafelki „Przeglądu” z obiektów wyjściowych wl i kl
// (te same obliczenia co pola podsumowania i kafelki panelu) — testy porównują je z kafelkami panelu z tego samego rysunku;
// „Trend dawki” — prawdziwy Pl w trybie karty. hSDS z atrapy liniowej (wyżej). Dane wyłącznie FIKCYJNE.
const G2 = [GHP('g2-w', 'start', 7, 0, 18, 110, 0.025), GHP('g2-k1', 'continue', 8, 0, 21.3, 118.7, 0.028),
  GHP('g2-k2', 'continue', 9, 0, 25.4, 126.1, 0.03, { drug: 'Omnitrope 10 mg' }), GHP('g2-k3', 'continue', 10, 0, 29.8, 132.4, 0.033, { drug: 'Omnitrope 10 mg' })];
const G_NGENLA = [GHP('gn-w', 'start', 8, 0, 21, 118, 0.66, { drug: 'Ngenla 60 mg', doseUnit: 'mg/kg/tydz' }),
  GHP('gn-k', 'continue', 9, 0, 24, 124, 0.66, { drug: 'Ngenla 60 mg', doseUnit: 'mg/kg/tydz' })];
const G_BEZ_DAWKI = G1.map((p) => ({ ...p, dose: null }));
const kafelekPanelu = (k, etykieta) => {
  const t = k.gh.widok('analiza').querySelectorAll('.vilda-gha-k').find((x) => x.textContent === etykieta);
  return t ? { v: tekst(t.parentNode.querySelector('.vilda-gha-v')), sub: tekst(t.parentNode.querySelector('.vilda-gha-sub')), tile: t.parentNode } : null;
};
const hsdsZPodpisu = (sub) => (/^(hSDS [−+]?\d+,\d+)/.exec(sub || '') || [])[1];

describe('P-KARTA-LECZENIE, etap 3 — karta leczenia GH: nagłówek, przełącznik, widoki', () => {
  it('G1: jedna karta (kontener podsumowania), nagłówek: znacznik, stan i cichy „Program SNP · 3 punkty kontrolne” z dymkiem; bez pól i przycisków', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    expect(k.bloki).toEqual(['vilda-kl-gh']);
    expect(k.r.tresc.children[0].children.map((c) => c.className)).toEqual(['vilda-gh-summary vilda-kg-karta']);
    expect(k.gh.naglowek).toEqual(['vilda-gh-summary-badge', 'vilda-gh-summary-chip', 'vilda-kg-cichy']);
    expect(tekst(k.gh.el.querySelector('.vilda-gh-summary-badge'))).toBe('Leczony hormonem wzrostu (rhGH)');
    expect(k.gh.znaczniki).toEqual(['aktywne']);
    expect(k.gh.cichy).toBe('Program SNP · 3 punkty kontrolne');
    expect(k.gh.dymek).toBe('SNP — somatotropinowa niedoczynność przysadki'); // ten sam dymek co pole „Program”
    expect(k.gh.el.querySelectorAll('.vilda-gh-summary-grid')).toHaveLength(0);
    expect(k.gh.el.querySelectorAll('.vilda-gha-btn')).toHaveLength(0);
    expect(k.gh.el.children[0].querySelectorAll('button')).toHaveLength(0);
    expect(k.gh.nad).toEqual([]);
  });

  it('G1: przełącznik „Przegląd | Trend dawki | Analiza” (tablist/tab, aria-selected, tabpanel), domyślnie „Przegląd”; klik zmienia widok', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    expect(k.gh.przelacznik).toEqual(['Przegląd', 'Trend dawki', 'Analiza']);
    const seg = k.gh.el.querySelector('.vilda-kg-seg');
    expect(seg.className).toBe('vilda-oba-seg vilda-kg-seg');
    expect(seg.getAttribute('role')).toBe('tablist');
    expect(seg.getAttribute('aria-label')).toBe('Leczony hormonem wzrostu (rhGH) — widok karty');
    expect(k.gh.zakladki.map((b) => [b.getAttribute('role'), b.getAttribute('data-widok'), b.getAttribute('aria-selected')]))
      .toEqual([['tab', 'przeglad', 'true'], ['tab', 'trend', 'false'], ['tab', 'analiza', 'false']]);
    expect(k.gh.widoczne).toEqual(['przeglad']);
    const trend = k.gh.widok('trend');
    expect(trend.getAttribute('role')).toBe('tabpanel');
    expect(trend.getAttribute('aria-labelledby')).toBe(k.gh.zakladki[1].id);
    k.gh.zakladki[1].click();
    expect(kartaGh(k.r.tresc)).toEqual(expect.objectContaining({ wybrany: 'trend', widoczne: ['trend'] }));
    k.gh.zakladki[2].click();
    expect(kartaGh(k.r.tresc)).toEqual(expect.objectContaining({ wybrany: 'analiza', widoczne: ['analiza'] }));
  });

  it('G1 Przegląd: 0,033 mg/kg/d · Genotropin 12 mg; 36 mies. · od 7 l. 0 mies.; 6,9 cm/rok · ost. okres (turkusowy, > 3 cm/rok); +0,80 · hSDS −1,64 → −0,84 (zielony)', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    expect(k.gh.kafelki).toEqual([
      { k: 'Preparat i dawka', v: '0,033 mg/kg/d', sub: 'Genotropin 12 mg', kolor: null },
      { k: 'Czas leczenia', v: '36 mies.', sub: 'od 7 l. 0 mies.', kolor: null },
      // P-GH-WSKAZNIKI, decyzja 12: kolor tempa jak wyniki aplikacji — powyżej 3,0 cm/rok turkusowy (dotąd zielony „good”).
      { k: 'Tempo wzrastania', v: '6,9 cm/rok', sub: 'ost. okres (z 24 mies.)', kolor: 'tempo-primary' },
      { k: 'Odpowiedź (ΔhSDS)', v: '+0,80', sub: 'hSDS −1,64 → −0,84', kolor: 'good' },
    ]);
    expect(k.gh.el.querySelector('.vilda-ko-kafelki').children).toHaveLength(4);
    // te same liczby co kafelki panelu z tego samego rysunku (i pasek leczenia)
    expect(kafelekPanelu(k, 'Przyrost całkowity').sub).toBe(`przez ${k.gh.kafelki[1].v}`);
    const tempo = kafelekPanelu(k, 'Tempo wzrastania');
    expect([tempo.v, tempo.sub, tempo.tile.className]).toEqual([k.gh.kafelki[2].v, k.gh.kafelki[2].sub, 'vilda-gha-tile tempo-primary']);
    const odp = kafelekPanelu(k, 'Odpowiedź (ΔhSDS)');
    expect([odp.v, odp.tile.className]).toEqual([k.gh.kafelki[3].v, 'vilda-gha-tile good']);
    expect(k.gh.kafelki[3].sub).toBe(`${hsdsZPodpisu(kafelekPanelu(k, 'Wzrost przy włączeniu').sub)} → ${hsdsZPodpisu(kafelekPanelu(k, 'Wzrost ostatni').sub).slice(5)}`);
    expect(k.paski[0].czesci).toEqual(['0,033 mg/kg/d', '36 mies.', 'tempo 6,9 cm/rok', 'ΔhSDS +0,80']);
    // „od …” = pole „Włączenie” podsumowania poza kartą (wl bez trybu karty — rysunek etapu 1)
    const K = karta();
    const pods = K.wl(G1, {});
    const wl = pods.querySelectorAll('.vilda-gh-summary-k').find((x) => x.textContent === 'Włączenie').parentNode.children[1].textContent;
    expect(`od ${wl.replace('w wieku ', '')}`).toBe(k.gh.kafelki[1].sub);
  });

  it('G1 Trend dawki: blok Pl w białej ramce, bez nagłówka „Trend leczenia GH”; wykres i tabela (3 punkty); karta zgłasza trendGh', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    expect(k.r.trendGh).toBe(true);
    const ramka = k.gh.widok('trend').children[0];
    expect(ramka.className).toBe('vilda-kg-ramka');
    const trend = ramka.children[0];
    expect(trend.className).toBe('vilda-kg-trend');
    expect(trend.getAttribute('style')).toBeNull();
    expect(trend.querySelectorAll('.vilda-patient-section-h')).toHaveLength(0);
    expect(tekst(trend)).not.toContain('Trend leczenia GH');
    expect(trend.querySelectorAll('svg')).toHaveLength(1);
    expect(sciezkaDawki(trend)).toHaveLength(1);
    expect(trend.querySelectorAll('tr').map(tekst)).toEqual(['WiekDawkaIGF-1', '7 l. 0 mies.0,025 mg/kg/d—', '8 l. 0 mies.0,028 mg/kg/d—', '10 l. 0 mies.0,033 mg/kg/d—']);
  });

  it('Pl bez opcji rysuje jak dotąd (nagłówek „Trend leczenia GH”, margines 18 px); z opcją karty — ten sam blok bez nagłówka i marginesu', () => {
    const K = karta({ odcinki: true });
    for (const pts of [G1, G2, GR1, G_INCRELEX]) {
      const dzis = K.Pl('pacjent-fikcyjny', pts);
      expect(dzis.getAttribute('style')).toBe('margin-top:18px;');
      expect(dzis.className).toBe('');
      expect(dzis.children[0].className).toBe('vilda-patient-section-h');
      expect(tekst(dzis.children[0])).toBe('Trend leczenia GH');
      const wKarcie = K.Pl('pacjent-fikcyjny', pts, { karta: true });
      expect(wKarcie.children.map(drzewo)).toEqual(dzis.children.slice(1).map(drzewo));
    }
  });

  it('jeden filtr punktów trendu: Pl i karta (Kg_punktyTrendu) — Włączenie, Kontynuacja, Zakończenie z liczbową dawką', () => {
    const { Kg } = karta();
    const pts = [GHP('f1', 'start', 7, 0, 18, 110, 0.025), GHP('f2', 'continue', 8, 0, 21, 117, null), GHP('f3', 'continue', 8, 6, 22, 120, '0,03'),
      GHP('f4', 'end', 9, 0, 24, 123, 0.03), { ...GHP('f5', 'inny', 9, 6, 25, 125, 0.03) }, null, GHP('f6', 'continue', 10, 0, 27, 130, Number.NaN)];
    expect(Kg.Kg_punktyTrendu(pts).map((p) => p.id)).toEqual(['f1', 'f4']);
    expect(Kg.Kg_punktyTrendu(null)).toEqual([]);
    expect(Kg.Kg_maTrend('pacjent-fikcyjny', pts)).toBe(true);
    expect(Kg.Kg_maTrend('pacjent-fikcyjny', G_BEZ_DAWKI)).toBe(false);
    for (const pid of ['', '__vilda_activity__', '__vilda_external__']) expect(Kg.Kg_maTrend(pid, G1)).toBe(false); // jak warunek w Pl
    expect(AUTH).toContain('Array.isArray(a)&&(l=Kg_punktyTrendu(a).map(');
    expect(AUTH).not.toContain('typeof u.dose=="number"&&isFinite(u.dose)');
  });

  it('G1 Analiza: panel „Dane analityczne” rozwinięty, bez belki; cicha linia „SNP — … · Genotropin 12 mg · ostatnia kontrola w wieku 10 l. 0 mies.”; treść panelu bez zmian', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    const an = k.gh.widok('analiza');
    expect(k.gh.cicha).toBe('SNP — somatotropinowa niedoczynność przysadki · Genotropin 12 mg · ostatnia kontrola w wieku 10 l. 0 mies.');
    const panel = an.querySelector('.vilda-gha-panel');
    expect(panel.getAttribute('style')).toBeNull();
    expect(an.querySelectorAll('.vilda-gha-btn')).toHaveLength(0);
    // P-GH-WSKAZNIKI (4c-2, decyzja 1): tabela wskaźników pod kaflami „Wzrastanie”.
    expect(an.querySelectorAll('.vilda-gha-sec').map(tekst)).toEqual(['WzrastanieA', 'Wskaźniki w kolejnych punktachA', 'Prognoza wzrostu ostatecznegoB']);
    // treść panelu jak „📊 Dane analityczne” poza kartą (kl bez trybu karty — panel pod belką)
    const K = karta();
    const dzis = K.kl(G1, 'M', {}, undefined, null, {}, 'OGOLNA');
    expect(dzis.children.map((c) => c.className)).toEqual(['vilda-gha-btn', 'vilda-gha-panel']);
    expect(panel.children.map(drzewo)).toEqual(dzis.children[1].children.map(drzewo));
  });
});

describe('P-KARTA-LECZENIE, etap 3 — przypadki karty leczenia GH (wartości z tych samych obliczeń co podsumowanie i panel)', () => {
  it('G2 (zmiana preparatu): „🔄 zmiana preparatu”, „Preparaty (historia)” nad przełącznikiem, legenda dwóch preparatów, „Odpowiedź na leczenie wg preparatu” w „Analizie”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G2 }, [], { odcinki: true });
    expect(k.gh.znaczniki).toEqual(['aktywne', '🔄 zmiana preparatu']);
    expect(k.gh.naglowek[k.gh.naglowek.length - 1]).toBe('vilda-kg-cichy');
    expect(k.gh.nad).toHaveLength(1);
    expect(k.gh.nad[0]).toMatch(/^Preparaty \(historia\)Genotropin 12 mg7 l\. 0 mies\. – .*→Omnitrope 10 mg9 l\. 0 mies\. · aktualny$/);
    expect(k.gh.kafelki[0]).toEqual(expect.objectContaining({ v: '0,033 mg/kg/d', sub: 'Omnitrope 10 mg' }));
    k.gh.zakladki[1].click();
    expect(tekst(k.gh.widok('trend'))).toContain('Genotropin 12 mgOmnitrope 10 mg· % dawki zalecanej');
    expect(k.gh.widok('analiza').querySelectorAll('.vilda-gha-sec').map(tekst)).toContain('Odpowiedź na leczenie wg preparatuA');
  });

  it('G3 (bez Włączenia): ramka P-GH-BEZ-STARTU nad przełącznikiem; „Czas od 1. punktu” 30 mies. · od 7 l. 6 mies.; ΔhSDS „… · od 1. punktu”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_BEZ_STARTU });
    expect(k.gh.nad).toEqual(['Brak punktu włączenia leczenia (pierwszy zapisany punkt kontrolny: w wieku 7 l. 6 mies.). Dodaj punkt „Włączenie leczenia” w monitorze terapii (także wstecznie), aby zmiany liczyły się od startu.']);
    expect(k.gh.kafelki[1]).toEqual({ k: 'Czas od 1. punktu', v: '30 mies.', sub: 'od 7 l. 6 mies.', kolor: null });
    expect(kafelekPanelu(k, 'Przyrost od 1. punktu').sub).toBe('przez 30 mies.');
    expect(k.gh.kafelki[3]).toEqual({ k: 'Odpowiedź (ΔhSDS)', v: '+0,51', sub: 'hSDS −1,35 → −0,84 · od 1. punktu', kolor: 'good' });
    expect(kafelekPanelu(k, 'Wzrost w 1. punkcie').sub).toBe('hSDS −1,35 · 7 l. 6 mies.');
    expect(k.gh.przelacznik).toEqual(['Przegląd', 'Trend dawki', 'Analiza']);
  });

  it('Increlex: znacznik IGF-1, kafelek „2 × 2,4 mg na dobę” · 0,12 mg/kg na podanie · Increlex 40 mg; trend „dawka (mg/kg na podanie)”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_INCRELEX });
    expect(tekst(k.gh.el.querySelector('.vilda-gh-summary-badge'))).toBe('Leczony IGF-1 (mekasermina)');
    expect(k.gh.cichy).toBe('Program IGF-1 · 2 punkty kontrolne');
    expect(k.gh.dymek).toBe('IGF-1 — pierwotny niedobór IGF-1');
    const d = k.gh.el.querySelector('.vilda-ko-kafel');
    expect(tekst(d.querySelector('.vilda-ko-v small'))).toBe(' na dobę'); // jednostka mała
    expect(k.gh.kafelki[0]).toEqual({ k: 'Preparat i dawka', v: '2 × 2,4 mg na dobę', sub: '0,12 mg/kg na podanie · Increlex 40 mg', kolor: null });
    expect(tekst(k.gh.widok('trend'))).toContain('dawka (mg/kg na podanie)');
    expect(k.gh.widok('trend').querySelectorAll('tr').map(tekst)[2]).toBe('8 l. 0 mies.2 × 2,4 mg na dobę (0,12 mg/kg na podanie)—');
  });

  it('Increlex — części kafelka z tych samych danych co tekst „Aktualnej dawki” (Gwl_inc); tekst Gwl_inc bez zmian', () => {
    const { Kg } = karta();
    const warianty = [
      [{ dose: 0.24, doseAbs: 4.8, weight: 20 }, '2 × 2,4 mg na dobę (0,12 mg/kg na podanie)', { v: '2 × 2,4 mg', j: 'na dobę', sub: '0,12 mg/kg na podanie' }],
      [{ dose: 0.08, weight: 13 }, '2 × 0,52 mg na dobę (0,04 mg/kg na podanie)', { v: '2 × 0,52 mg', j: 'na dobę', sub: '0,04 mg/kg na podanie' }],
      [{ dose: 0.08 }, '0,04 mg/kg na podanie', { v: '0,04', j: 'mg/kg na podanie', sub: '' }],
      [{}, '—', null],
    ];
    for (const [d, tekstDawki, czesci] of warianty) {
      const cz = {};
      expect(Kg.Gwl_inc(d)).toBe(tekstDawki);
      expect(Kg.Gwl_inc(d, cz)).toBe(tekstDawki);
      expect(Kg.Kg_dawkaCz(true, cz, d, 'mg/kg/d')).toEqual(czesci);
    }
    expect(Kg.Kg_dawkaCz(false, {}, { dose: 0.66 }, 'mg/kg/tydz')).toEqual({ v: '0,66', j: 'mg/kg/tydz', sub: '' });
    expect(Kg.Kg_dawkaCz(false, {}, { dose: null }, 'mg/kg/d')).toBeNull();
    // bez dawki dobowej w mg (bez doseAbs i masy) — kafelek „0,04 mg/kg na podanie” = tekst pola
    const bez = zbuduj({ plec: 'M', ghTherapyPoints: G_INCRELEX.map((p) => ({ ...p, doseAbs: undefined, weight: null })) });
    expect(bez.gh.kafelki[0]).toEqual(expect.objectContaining({ v: '0,12 mg/kg na podanie', sub: 'Increlex 40 mg' }));
    expect(bez.paski[0].czesci[0]).toBe('0,12 mg/kg na podanie');
  });

  it('Ngenla (mg/kg/tydz): „0,66 mg/kg/tydz” · Ngenla 60 mg; brak dawki — „—” z preparatem', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_NGENLA });
    expect(k.gh.kafelki[0]).toEqual({ k: 'Preparat i dawka', v: '0,66 mg/kg/tydz', sub: 'Ngenla 60 mg', kolor: null });
    expect(k.paski[0].czesci[0]).toBe('0,66 mg/kg/tydz');
    const bez = zbuduj({ plec: 'M', ghTherapyPoints: G_BEZ_DAWKI });
    expect(bez.gh.kafelki[0]).toEqual({ k: 'Preparat i dawka', v: '—', sub: 'Genotropin 12 mg', kolor: null });
  });

  it('zakończone: „leczenie zakończone”, ta sama karta i przełącznik; wartości na koniec leczenia', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_ZAKONCZONE });
    expect(k.gh.znaczniki).toEqual(['leczenie zakończone']);
    expect(k.gh.przelacznik).toEqual(['Przegląd', 'Trend dawki', 'Analiza']);
    expect(k.gh.kafelki.map((x) => [x.k, x.v])).toEqual([['Preparat i dawka', '0,025 mg/kg/d'], ['Czas leczenia', '72 mies.'],
      ['Tempo wzrastania', kafelekPanelu(k, 'Tempo wzrastania').v], ['Odpowiedź (ΔhSDS)', kafelekPanelu(k, 'Odpowiedź (ΔhSDS)').v]]);
    expect(k.gh.cicha).toBe('SNP — somatotropinowa niedoczynność przysadki · Genotropin 12 mg · ostatnia kontrola w wieku 15 l. 0 mies.');
  });

  it('wznowienie GR1 (2 kursy): „kurs 2 z 2”, „2 punkty kontrolne w kursie (5 łącznie)”, kafelki z bieżącego kursu, trend z przerwą linii', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: GR1 });
    expect(k.gh.znaczniki).toEqual(['aktywne', 'kurs 2 z 2']);
    expect(k.gh.cichy).toBe('Program SNP · 2 punkty kontrolne w kursie (5 łącznie)');
    expect(k.gh.kafelki).toEqual([
      { k: 'Preparat i dawka', v: '0,033 mg/kg/d', sub: 'Genotropin 12 mg', kolor: null },
      { k: 'Czas leczenia', v: '12 mies.', sub: 'od 10 l. 0 mies.', kolor: null },
      { k: 'Tempo wzrastania', v: '7,0 cm/rok', sub: 'ost. okres (z 12 mies.)', kolor: 'tempo-primary' },
      { k: 'Odpowiedź (ΔhSDS)', v: '+0,18', sub: 'hSDS −1,27 → −1,09', kolor: 'good' },
    ]);
    expect(sciezkaDawki(k.gh.widok('trend'))[0]).toContain(' M 461.0 111.7 ');
    expect(tekst(k.gh.widok('analiza').querySelector('.vilda-gha-sec'))).toBe('Wzrastanie — kurs 2 z 2A');
  });

  it('W2 (Kontynuacja po Zakończeniu bez Włączenia): Czas „—” z „brak Włączenia po Zakończeniu”, ΔhSDS „—”, informacja W2 nad przełącznikiem', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: GR2 });
    expect(k.gh.nad).toEqual(['Kontynuacja po Zakończeniu bez nowego Włączenia (Zakończenie w wieku 9 l. 0 mies., pierwszy punkt kursu: w wieku 10 l. 0 mies.). '
      + 'Dopisz punkt „Włączenie leczenia” w „Punktach leczenia”, by liczyć czas leczenia, przyrost i ΔhSDS od wznowienia.']);
    expect(k.gh.kafelki.slice(1)).toEqual([
      { k: 'Czas leczenia', v: '—', sub: 'brak Włączenia po Zakończeniu', kolor: null },
      { k: 'Tempo wzrastania', v: '—', sub: null, kolor: null },
      { k: 'Odpowiedź (ΔhSDS)', v: '—', sub: 'brak Włączenia po Zakończeniu', kolor: null },
    ]);
    expect(kafelekPanelu(k, 'Odpowiedź (ΔhSDS)')).toEqual(expect.objectContaining({ v: '—', sub: 'brak Włączenia po Zakończeniu' }));
  });

  it('punkty bez dawki: przełącznik „Przegląd | Analiza”, bez trendGh (trend — z Terminarza, jeśli jest — w „Siatkach centylowych”)', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_BEZ_DAWKI });
    expect(k.gh.przelacznik).toEqual(['Przegląd', 'Analiza']);
    expect(k.gh.widok('trend')).toBeNull();
    expect(k.r.trendGh).toBe(false);
    expect(AUTH).toContain('try{KlL&&KlL.trendGh||Ct.appendChild(Pl(t,s.ghTherapyPoints))}catch{}');
  });

  it('GH + otyłość: dwie karty (GH przed trwającą otyłością, D2), paski bez zmian; widoki obu kart niezależne', () => {
    const K = karta();
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1, obesityTherapyPoints: O1 }, [], { K });
    expect(k.bloki).toEqual(['vilda-kl-gh', 'vilda-ob-dz']);
    expect(k.paski.map((p) => p.id)).toEqual(['gh', 'ob']);
    expect(k.r.tresc.querySelectorAll('.vilda-kg-karta')).toHaveLength(1);
    expect(k.r.tresc.querySelectorAll('.vilda-ko-karta')).toHaveLength(1);
    k.gh.zakladki[1].click();
    expect(kartaGh(k.r.tresc).wybrany).toBe('trend');
    expect(kartaOtylosci(k.r.tresc).wybrany).toBe('przeglad');
    kartaOtylosci(k.r.tresc).zakladki[2].click();
    expect(kartaGh(k.r.tresc).wybrany).toBe('trend');
    // odświeżenie po synchronizacji (tlo) — oba widoki zostają; nowe otwarcie — oba od „Przeglądu”
    const tlo = zbuduj({ plec: 'M', ghTherapyPoints: G1, obesityTherapyPoints: O1 }, [], { K }, { tlo: true });
    expect([tlo.gh.wybrany, tlo.karta.wybrany]).toEqual(['trend', 'analiza']);
    const nowa = zbuduj({ plec: 'M', ghTherapyPoints: G1, obesityTherapyPoints: O1 }, [], { K });
    expect([nowa.gh.wybrany, nowa.karta.wybrany]).toEqual(['przeglad', 'przeglad']);
  });
});

describe('P-KARTA-LECZENIE, etap 3 — stan widoku, odnośniki i karta, która się nie składa', () => {
  it('odświeżenie po synchronizacji (tlo) zostawia widok karty GH; nowe otwarcie Karty — „Przegląd”', () => {
    const K = karta();
    const a = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K });
    a.gh.zakladki[2].click();
    expect(zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, { tlo: true }).gh.wybrany).toBe('analiza');
    expect(zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }).gh.wybrany).toBe('przeglad');
    // P-OTYLOSC-DO-KARTY, etap 4: w Gabinecie karta otyłości też pamięta widok; Karta w oknie nadal zaczyna od „Przeglądu”.
    expect(AUTH).toContain('if (o && !o.tlo) { if (o.prezentacja !== "gabinet") Ko_zapomnij(o.patientId); if (!o.homeContext) Kg_zapomnij(o.patientId); }');
  });

  it('opcja widokGh „trend” (notatka GH): karta na „Trendzie dawki” i pokazGh; bez „Trendu dawki” — „Przegląd” i Karta na „Siatkach centylowych”', () => {
    const K = karta();
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, { widokGh: 'trend' });
    expect([k.gh.wybrany, k.gh.widoczne]).toEqual(['trend', ['trend']]);
    expect(typeof k.r.pokazGh).toBe('function');
    // pamiętany jak wybór lekarza: odświeżenie po synchronizacji zostawia „Trend dawki”
    expect(zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, { tlo: true }).gh.wybrany).toBe('trend');
    const bez = zbuduj({ plec: 'M', ghTherapyPoints: G_BEZ_DAWKI }, [], undefined, { widokGh: 'trend' });
    expect(bez.gh.wybrany).toBe('przeglad');
    const { Kg } = K;
    const opcje = { activeTab: 'leczenie', widokGh: 'trend', focusNoteId: null };
    expect(Kg.Kg_opcjeKarty(opcje, { trendGh: true })).toBe(opcje);
    expect(Kg.Kg_opcjeKarty(opcje, { trendGh: false })).toEqual({ activeTab: 'traj', widokGh: null, focusNoteId: null });
    expect(Kg.Kg_opcjeKarty(opcje, null)).toEqual({ activeTab: 'traj', widokGh: null, focusNoteId: null });
    for (const r of [undefined, { activeTab: 'notes' }, { activeTab: 'leczenie' }, { activeTab: 'traj' }]) expect(Kg.Kg_opcjeKarty(r, null)).toBe(r);
  });

  it('showPatientCard: widokGh do Kl_leczenie, Siatki bez trendu przy karcie z „Trendem dawki”, przewinięcie po otwarciu; notatka GH „↗ Trend dawki / punkt GH”', () => {
    const opcje = fragment('KlL=Kl_leczenie({', '),Kg_opcje=r=Kg_opcjeKarty(r,KlL),Ft=');
    expect(opcje).toContain('user:m,widokGh:r&&r.widokGh,');
    expect(opcje).toContain('populacja:KartaPopulacja,'); // P-KARTA-POPULACJA: populacja pacjenta Karty, policzona raz
    expect(opcje).toContain('zakladka:at(Kl_IKONA,"Leczenie"),tlo:GdTlo}');
    // P-OTYLOSC-DO-KARTY, etap 4: rodzaj Karty i pokazana wizyta (jej listę karta otyłości bierze po zapisie).
    expect(opcje).toContain('prezentacja:HomeInline?"gabinet":"okno",captureVisitBinding:HomeInline&&HomeInline.captureVisitBinding||null,snapshotId:c&&c.snapshotId||null,');
    expect(AUTH).toContain('ua(Kl_zakladka(ct,KlL)||"antro")}};}Kg_poOtwarciu(KlL,r);');
    // 5a (E5 9): notatka z identyfikatorem punktu prowadzi do punktu w Karcie, starsza (bez id) — do „Trendu dawki”.
    expect(AUTH).toContain('text:r&&r.ghPointId?"\\u2197 Poka\\u017C punkt leczenia":"\\u2197 Trend dawki / punkt GH"');
    expect(AUTH).not.toContain('Siatki / punkt GH');
    expect(AUTH).toContain('typeof Gr=="function"&&r.ghPointId?Gr(h,r.ghPointId):se(h,null,null,{activeTab:"leczenie",widokGh:"trend"})');
  });

  it('karta GH się nie składa (wyjątek Kg_karta) → bloki jak w etapie 1: podsumowanie z polami, „Dane analityczne” z belką; bez trendGh', () => {
    const KOD_BLAD = KOD.replace('function Kg_karta(o) {', 'function Kg_karta(o) {throw new Error("karta: błąd testowy");');
    expect(KOD_BLAD).not.toBe(KOD);
    const zgloszone = [];
    const K = new Function('i', 'jt', 'Ot', 'oe', `${KOD_BLAD}\nreturn { Kl_leczenie };`)(
      okno(), () => null, (gdzie) => zgloszone.push(gdzie),
      (t) => { if (!t) return; while (t.firstChild) t.removeChild(t.firstChild); });
    const r = K.Kl_leczenie({ patientId: 'pacjent-fikcyjny', populacja: 'OGOLNA', rekord: { plec: 'M', ghTherapyPoints: G1 }, plec: 'M', zaawansowane: {}, siatka: null,
      notatki: [], user: {}, zakladka: '<span class="vilda-patient-tab-lbl">Leczenie</span>' });
    expect(zgloszone).toEqual(['karta leczenie gh']);
    const gh = r.tresc.children[0];
    expect(gh.children.map((c) => c.className)).toEqual(['vilda-gh-summary', '']);
    expect(gh.querySelectorAll('.vilda-gh-summary-grid')).toHaveLength(1);
    expect(tekst(gh.querySelector('.vilda-gha-btn'))).toContain('Dane analityczne');
    expect(gh.querySelector('.vilda-gha-panel').getAttribute('style')).toBe('display:none;');
    expect(gh.querySelectorAll('.vilda-kg-seg, .vilda-kg-cichy')).toHaveLength(0);
    expect(r.trendGh).toBe(false);
    expect(r.paski.children[0]._klCzesci).toEqual(['0,033 mg/kg/d', '36 mies.', 'tempo 6,9 cm/rok', 'ΔhSDS +0,80']);
  });

  it('pacjent bez GH — bez karty GH (.vilda-kg-*); otyłość — karta etapu 2 bez zmian', () => {
    const k = zbuduj({ obesityTherapyPoints: O1 });
    expect(k.gh).toBeNull();
    expect(k.r.tresc.querySelectorAll('.vilda-kg-karta, .vilda-kg-seg, .vilda-kg-cichy')).toHaveLength(0);
    expect(k.r.trendGh).toBe(false);
    expect(k.karta.przelacznik).toEqual(['Przegląd', 'Wpisy (2)', 'Analiza']);
  });
});

describe('P-GH-WYDANIE-KARTA — zakładki „Wydanie leku” i „Punkty leczenia” karty GH w Gabinecie (decyzje 2026-12-09, Z1–Z6)', () => {
  const GABINET = { homeContext: { patientId: 'pacjent-fikcyjny' } };
  // Sekcja GH Karty (vilda_patient_treatment_ui.js) wysyła do karty zdarzenie „vilda-kg-gniazda” z blokami (null — bez bloku).
  const wypelnij = (k, detail) => {
    const zdarzenie = { type: 'vilda-kg-gniazda', detail: { przyjete: false, ...detail } };
    (k.gh.el.sluchacze.get('vilda-kg-gniazda') || []).forEach((fn) => fn(zdarzenie));
    return zdarzenie.detail.przyjete;
  };
  const blok = (k, nazwa) => { const el = k.gh.el.ownerDocument.createElement('div'); el.className = nazwa; return el; };
  const widoczne = (k) => k.gh.zakladki.filter((b) => !b.hidden).map(tekst);

  it('Karta w oknie (bez homeContext): przełącznik jak dotąd, bez gniazd i bez słuchacza', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    expect(k.gh.przelacznik).toEqual(['Przegląd', 'Trend dawki', 'Analiza']);
    expect(k.gh.el.getAttribute('data-kg-gniazda')).toBeNull();
    expect(k.gh.el.sluchacze.has('vilda-kg-gniazda')).toBe(false);
  });

  it('Gabinet: puste gniazda bez zakładek; po wypełnieniu kolejność Przegląd · Wydanie leku · Punkty leczenia · Trend dawki · Analiza', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], undefined, GABINET);
    expect(k.gh.el.getAttribute('data-kg-gniazda')).toBe('');
    expect(k.gh.przelacznik).toEqual(['Przegląd', 'Wydanie leku', 'Punkty leczenia', 'Trend dawki', 'Analiza']);
    expect(widoczne(k)).toEqual(['Przegląd', 'Trend dawki', 'Analiza']);
    expect([k.gh.wybrany, k.gh.widoczne]).toEqual(['przeglad', ['przeglad']]);
    const wydanie = blok(k, 'vpt-gw-slot'), punkty = blok(k, 'vpt-gh-points');
    expect(wypelnij(k, { wydanie, punkty })).toBe(true);
    expect(widoczne(k)).toEqual(['Przegląd', 'Wydanie leku', 'Punkty leczenia', 'Trend dawki', 'Analiza']);
    expect(k.gh.wybrany).toBe('przeglad');
    expect(k.gh.widok('wydanie').contains(wydanie)).toBe(true);
    expect(k.gh.widok('punkty').contains(punkty)).toBe(true);
    expect(k.gh.widok('wydanie').getAttribute('role')).toBe('tabpanel');
    expect(k.gh.widok('wydanie').getAttribute('aria-labelledby')).toBe(k.gh.zakladki[1].id);
    k.gh.zakladki[1].click();
    expect(kartaGh(k.r.tresc)).toEqual(expect.objectContaining({ wybrany: 'wydanie', widoczne: ['wydanie'] }));
    k.gh.zakladki[2].click();
    expect(kartaGh(k.r.tresc)).toEqual(expect.objectContaining({ wybrany: 'punkty', widoczne: ['punkty'] }));
    // Przebudowa sekcji GH: nowe bloki zastępują stare, wybrana zakładka zostaje.
    const nowe = blok(k, 'vpt-gh-points');
    wypelnij(k, { wydanie: blok(k, 'vpt-gw-slot'), punkty: nowe });
    expect(k.gh.widok('punkty').querySelector('.vilda-kg-gniazdo').children).toEqual([nowe]);
    expect(kartaGh(k.r.tresc).wybrany).toBe('punkty');
  });

  it('bez bloku (null) zakładka znika; gdy była wybrana — „Przegląd”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], undefined, GABINET);
    wypelnij(k, { wydanie: blok(k, 'vpt-gw-slot'), punkty: blok(k, 'vpt-gh-points') });
    k.gh.zakladki[1].click();
    wypelnij(k, { wydanie: null, punkty: blok(k, 'vpt-gh-points') });
    expect(widoczne(k)).toEqual(['Przegląd', 'Punkty leczenia', 'Trend dawki', 'Analiza']);
    expect(k.gh.widok('wydanie').querySelector('.vilda-kg-gniazdo').children).toHaveLength(0);
    expect(kartaGh(k.r.tresc)).toEqual(expect.objectContaining({ wybrany: 'przeglad', widoczne: ['przeglad'] }));
  });

  it('wybrana zakładka gniazda wraca po odświeżeniu po synchronizacji (tlo), gdy gniazdo się wypełni', () => {
    const K = karta();
    const a = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    wypelnij(a, { wydanie: blok(a, 'vpt-gw-slot'), punkty: blok(a, 'vpt-gh-points') });
    a.gh.zakladki[2].click();
    const b = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, { ...GABINET, tlo: true });
    expect(b.gh.wybrany).toBe('przeglad'); // gniazdo jeszcze puste
    wypelnij(b, { wydanie: blok(b, 'vpt-gw-slot'), punkty: blok(b, 'vpt-gh-points') });
    expect(kartaGh(b.r.tresc)).toEqual(expect.objectContaining({ wybrany: 'punkty', widoczne: ['punkty'] }));
  });

  it('Gabinet przebudowuje Kartę po zapisie wizyty (bez tlo) — zakładka zostaje; nowe wczytanie pacjenta albo wyczyszczenie danych — „Przegląd”', () => {
    const K = karta();
    const otworz = (opcje = GABINET) => {
      const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, opcje);
      wypelnij(k, { wydanie: blok(k, 'vpt-gw-slot'), punkty: blok(k, 'vpt-gh-points') });
      return kartaGh(k.r.tresc).wybrany;
    };
    const zdarzenie = (type, detail) => K.okno.document.dispatchEvent({ type, detail });
    const a = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    wypelnij(a, { wydanie: blok(a, 'vpt-gw-slot'), punkty: blok(a, 'vpt-gh-points') });
    a.gh.zakladki[2].click();
    expect(otworz()).toBe('punkty'); // przebudowa po zapisie punktu
    zdarzenie('vilda:patient-loaded', { patientId: 'pacjent-fikcyjny', source: 'save' });
    expect(otworz()).toBe('punkty'); // wczytanie po zapisie wizyty to nie otwarcie
    zdarzenie('vilda:patient-loaded', { patientId: 'pacjent-fikcyjny', source: 'pick' });
    expect(otworz()).toBe('przeglad'); // ponowne otwarcie tego samego pacjenta
    const b = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    wypelnij(b, { wydanie: blok(b, 'vpt-gw-slot'), punkty: blok(b, 'vpt-gh-points') });
    b.gh.zakladki[1].click();
    expect(otworz()).toBe('wydanie');
    zdarzenie('vilda:user-state-cleared', {});
    expect(otworz()).toBe('przeglad');
    // Karta w oknie (bez homeContext): każde otwarcie od „Przeglądu”, jak dotąd.
    const c = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K });
    c.gh.zakladki[1].click();
    expect(zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }).gh.wybrany).toBe('przeglad');
  });

  it('pokaz: blok punktów czeka z fokusem na przebudowę — karta pokazuje „Punkty leczenia” i zapamiętuje wybór', () => {
    const K = karta();
    const a = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    expect(wypelnij(a, { wydanie: blok(a, 'vpt-gw-slot'), punkty: blok(a, 'vpt-gh-points'), pokaz: 'punkty' })).toBe(true);
    expect(kartaGh(a.r.tresc)).toEqual(expect.objectContaining({ wybrany: 'punkty', widoczne: ['punkty'] }));
    const b = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    wypelnij(b, { wydanie: blok(b, 'vpt-gw-slot'), punkty: blok(b, 'vpt-gh-points') });
    expect(kartaGh(b.r.tresc).wybrany).toBe('punkty');
    // Bez bloku punktów (null) prośba nic nie zmienia.
    const c = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K: karta() }, GABINET);
    wypelnij(c, { wydanie: blok(c, 'vpt-gw-slot'), punkty: null, pokaz: 'punkty' });
    expect(kartaGh(c.r.tresc).wybrany).toBe('przeglad');
  });

  it('lekarz wybrał inną zakładkę, zanim gniazdo się wypełniło — zapamiętany widok nie wraca', () => {
    const K = karta();
    const a = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    wypelnij(a, { wydanie: blok(a, 'vpt-gw-slot'), punkty: blok(a, 'vpt-gh-points') });
    a.gh.zakladki[1].click();
    const b = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, { ...GABINET, tlo: true });
    b.gh.zakladki[4].click();
    wypelnij(b, { wydanie: blok(b, 'vpt-gw-slot'), punkty: blok(b, 'vpt-gh-points') });
    expect(kartaGh(b.r.tresc).wybrany).toBe('analiza');
  });
});

describe('P-KARTA-LECZENIE, etap 3 — trend rysowany po odczycie notatek (asynchronicznie)', () => {
  /** Karta z sejfem, którego odczyt notatek kończy się dopiero na żądanie testu (jak na stronie: Pl czeka na IGF-1). */
  function kartaZNotatkami() {
    let zakoncz;
    const odczyt = new Promise((r) => { zakoncz = r; });
    const w = okno();
    const K = new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn { Kl_leczenie, Pl };`)(
      w, () => ({ listPatientNotesForPatient: () => odczyt }), (gdzie, blad) => bledy.push(`${gdzie}: ${blad && blad.message}`),
      (t) => { if (!t) return; while (t.firstChild) t.removeChild(t.firstChild); });
    return { K, w, zakoncz: (n) => { zakoncz(n); return odczyt.then(() => new Promise((r) => { setTimeout(r, 0); })); } };
  }
  const opcjeKl = (o = {}) => ({ patientId: 'pacjent-fikcyjny', populacja: 'OGOLNA', rekord: { plec: 'M', ghTherapyPoints: G1 }, plec: 'M', zaawansowane: {}, siatka: null,
    notatki: [], user: {}, zakladka: '<span class="vilda-patient-tab-lbl">Leczenie</span>', ...o });

  it('Pl w trybie karty zgłasza koniec rysunku (poRysunku) po odczycie notatek; IGF-1 z notatki trafia do tabeli', async () => {
    bledy.length = 0;
    const { K, zakoncz } = kartaZNotatkami();
    const zgloszenia = [];
    const trend = K.Pl('pacjent-fikcyjny', G1, { karta: true, poRysunku: () => zgloszenia.push(trend.children.length) });
    expect(trend.children).toHaveLength(0); // karta nie czeka na trend
    await zakoncz([{ ghPointId: 'g-k2', igf1: { value: 322 } }]);
    expect(zgloszenia).toEqual([4]); // legenda, wykres, tabela … — zgłoszenie raz, po narysowaniu
    expect(trend.querySelectorAll('tr').map(tekst)[3]).toBe('10 l. 0 mies.0,033 mg/kg/d322 ng/mlz kontroli');
    expect(bledy).toEqual([]);
  });

  it('notatka GH: pokazGh przed narysowaniem trendu — fokus na „Trend dawki” teraz i ponownie po rysunku; po zmianie widoku bez ponowienia', async () => {
    bledy.length = 0;
    const a = kartaZNotatkami();
    const r = a.K.Kl_leczenie(opcjeKl({ widokGh: 'trend' }));
    a.w.document.body.appendChild(r.tresc);
    const tab = r.tresc.querySelector('.vilda-kg-seg [data-widok="trend"]');
    r.pokazGh('trend');
    expect(a.w.document.activeElement).toBe(tab);
    a.w.document.activeElement = null;
    await a.zakoncz([]);
    expect(a.w.document.activeElement).toBe(tab); // drugie przewinięcie po narysowaniu trendu

    const b = kartaZNotatkami();
    const r2 = b.K.Kl_leczenie(opcjeKl({ widokGh: 'trend' }));
    b.w.document.body.appendChild(r2.tresc);
    r2.pokazGh('trend');
    b.w.document.activeElement = null;
    r2.tresc.querySelector('.vilda-kg-seg [data-widok="przeglad"]').click(); // lekarz zmienił widok, zanim trend się narysował
    await b.zakoncz([]);
    expect(b.w.document.activeElement).toBeNull();
    expect(kartaGh(r2.tresc).wybrany).toBe('przeglad');
    expect(bledy).toEqual([]);
  });
});

// P-GH-IGF1-W-TRENDZIE (decyzje właściciela 5C 5 i 6, 2026-12-23): komórka IGF-1 w tabeli „Trendu dawki” — doba po dawce,
// „⚠” przy leku tygodniowym (reguła igf1CellInfo monitora DocPro) i wynik z wizyty kontrolnej osobno, z datą. Dane FIKCYJNE.
describe('P-GH-IGF1-W-TRENDZIE — wynik IGF-1 z dobą po dawce i z wizytą kontrolną', () => {
  const NG = { drug: 'Ngenla 24 mg', doseUnit: 'mg/kg/tydz' };
  const doby = (dni, extra = {}) => GHP(`d-${dni}`, 'continue', 8, 1, 25, 120, 0.66, { igf1: 350, igf1DaysSinceDose: dni, ...extra });
  const PRZYPIS = '⚠ Przy preparacie tygodniowym IGF-1 pobiera się w 3.–5. dobie po dawce.';
  /** Komórki IGF-1 (tablice napisów) i przypis po odczycie notatek; blad — odczyt notatek nieudany. */
  async function trend(punkty, notatki = [], { blad = false, wezszy = false } = {}) {
    const w = okno(), miary = [];
    w.ResizeObserver = class { constructor(f) { this.f = f; } observe(el) { miary.push([el, this.f]); } };
    const K = new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn { Pl };`)(w,
      () => ({ listPatientNotesForPatient: () => (blad ? Promise.reject(new Error('fikcyjny')) : Promise.resolve(notatki)) }), () => {},
      (t) => { while (t.firstChild) t.removeChild(t.firstChild); });
    const el = K.Pl('pacjent-fikcyjny', punkty, { karta: true });
    await new Promise((r) => { setTimeout(r, 0); });
    if (wezszy) miary.forEach(([m, f]) => { Object.defineProperty(m, 'clientWidth', { configurable: true, value: 300 }); f(); });
    const przypisy = el.querySelectorAll('.vilda-kg-trend-przypis').map(tekst);
    return { el, przypisy, igf: el.querySelectorAll('tr').slice(1).map((tr) => tr.children[2].children.map(tekst)),
      uwagi: el.querySelectorAll('.vilda-kg-trend-dop--uwaga').map(tekst), wykres: el.querySelectorAll('svg text').map(tekst) };
  }
  const kontrola = (ghPointId, value, dueDateISO, extra = {}) => ({ category: 'treatment', ghPointId, dueDateISO, igf1: { value, unit: 'ng/ml' }, ...extra });

  it('5C 5: lek tygodniowy — ostrzeżenie bez doby i poza 3.–5. dobą, jak w monitorze DocPro; lek dobowy — sama doba', async () => {
    for (const [dni, linia, uwaga] of [[2, '⚠ 2. doba po dawce', true], [3, '3. doba po dawce', false], [4, '4. doba po dawce', false], [5, '5. doba po dawce', false],
      [6, '⚠ 6. doba po dawce', true], [0, '⚠ 0. doba po dawce', true], [2.6, '3. doba po dawce', false], ['4', '4. doba po dawce', false],
      [null, '⚠ bez doby po dawce', true], ['', '⚠ bez doby po dawce', true]]) {
      const t = await trend([doby(dni, NG)]);
      expect(t.igf, `doba ${dni}`).toEqual([['350 ng/ml', linia]]);
      expect(t.uwagi, `doba ${dni}`).toEqual(uwaga ? [linia] : []);
      expect(t.przypisy, `doba ${dni}`).toEqual(uwaga ? [PRZYPIS] : []);
    }
    expect((await trend([doby(2), doby(null, { ageMonths: 6 })])).igf).toEqual([['350 ng/ml', '2. doba po dawce'], ['350 ng/ml']]);
    const bezWyniku = await trend([doby(2, { ...NG, igf1: null })]);
    expect(bezWyniku.igf).toEqual([['—']]);
    expect(bezWyniku.przypisy).toEqual([]);
  });

  it('5C 6: wynik z kontroli pod wynikiem punktu, z datą, kilka — od najstarszego; na wykresie wynik punktu', async () => {
    const P = [GHP('p-1', 'start', 9, 0, 26, 126, 0.03, { igf1: 118 }), GHP('p-2', 'continue', 10, 0, 29, 133, 0.031, { igf1: 220 })];
    const t = await trend(P, [kontrola('p-2', 510, '2026-09-17'), kontrola('p-2', 480.5, '2026-06-02'), kontrola('inny', 99, '2026-06-03'),
      { ghPointId: 'p-1', dueDateISO: '2026-05-01', igf1: null }]);
    expect(t.igf).toEqual([['118 ng/ml'], ['220 ng/ml', 'kontrola 02.06.2026: 480,5', 'kontrola 17.09.2026: 510']]);
    expect(t.wykres).toContain('220');
    expect(t.wykres).not.toContain('510');
  });

  it('5C 6: punkt bez własnego wyniku — najnowszy wynik z kontroli jako główny (i na wykresie), z datą i bez „⚠”; starsze pod nim', async () => {
    const P = [GHP('p-1', 'start', 9, 0, 26, 126, 0.66, { ...NG, igf1DaysSinceDose: 1 })];
    const t = await trend(P, [kontrola('p-1', 510, '2026-09-17'), kontrola('p-1', 300, null, { clinicalDateISO: '2026-03-02' })]);
    expect(t.igf).toEqual([['510 ng/ml', 'z kontroli 17.09.2026', 'kontrola 02.03.2026: 300']]);
    expect(t.wykres).toContain('510');
    expect([t.uwagi, t.przypisy]).toEqual([[], []]);
  });

  it('5C 6: data badania przed terminem wizyty; termin w przyszłości albo niestawienie — bez daty (jak w „Historii wyników”)', async () => {
    const P = [GHP('p-1', 'start', 9, 0, 26, 126, 0.03, { igf1: 118 })];
    const t = await trend(P, [kontrola('p-1', 300, '2999-03-20'), kontrola('p-1', 111, '2026-10-01', { clinicalDateISO: '2026-08-01' }),
      kontrola('p-1', 510, '2026-09-17', { clinicalDateISO: '2026-09-03' }), kontrola('p-1', 205, '2026-05-04', { noShowAtISO: '2026-05-05T08:00:00Z' })]);
    expect(t.igf).toEqual([['118 ng/ml', 'kontrola: 205', 'kontrola 01.08.2026: 111', 'kontrola 03.09.2026: 510', 'kontrola: 300']]);
    const bez = await trend([{ ...P[0], igf1: null }], [kontrola('p-1', 300, '2999-03-20')]);
    expect(bez.igf).toEqual([['300 ng/ml', 'z kontroli']]);
  });

  it('wąskie miejsce: te same linie, wartość bez jednostki, jeden przypis; nieudany odczyt notatek — wyniki punktów zostają', async () => {
    const P = [doby(2, { ...NG, id: 'p-1', type: 'start' })];
    const t = await trend(P, [kontrola('p-1', 510, '2026-09-17')], { wezszy: true });
    expect(t.igf).toEqual([['350', '⚠ 2. doba po dawce', 'kontrola 17.09.2026: 510']]);
    expect(t.przypisy).toEqual([PRZYPIS]);
    expect((await trend(P, [], { blad: true })).igf).toEqual([['350 ng/ml', '⚠ 2. doba po dawce']]);
  });
});

// ── P-GH-PREPARAT-BIEZACY (decyzja właściciela 2026-11-23: „popraw ten błąd”; docs/clinical/ALGORITHMS.md) ──────────
// Stan bieżący leczenia GH w Karcie opisuje BIEŻĄCY preparat (ostatni punkt wg wieku bieżącego kursu), nie program punktu
// Włączenia: po zmianie Increlex → rhGH znacznik, program, „Aktualna dawka” (bez dzielenia dawki rhGH na podanie), kafelek,
// pasek, cichy tekst i linia „Analizy” idą za Genotropinem. Punkt pojedynczy: lek decyduje, bez leku — program punktu.
// Dane wyłącznie FIKCYJNE; testy wołają prawdziwe wl/kl/Pl/Kl_leczenie i blok Gp_* z vilda_auth_ui.js.
const GEN = { drug: 'Genotropin 12 mg', program: 'SNP' };
// I→G (zgłoszenie z przeglądu etapu 3): Włączenie Increlex 40 mg (IGF-1, 0,04 mg/kg na podanie), dwie Kontynuacje Genotropin.
const G_I_DO_G = [GHP('ig-w', 'start', 7, 0, 18, 110, 0.08, { ...INC, doseAbs: 1.44 }),
  GHP('ig-k1', 'continue', 7, 6, 19.6, 114.6, 0.033, { ...GEN, doseAbs: 0.65 }), GHP('ig-k2', 'continue', 8, 0, 21.3, 118.7, 0.033, { ...GEN, doseAbs: 0.7 })];
// G→I (odwrotnie): Włączenie Genotropin (SNP), Kontynuacja Increlex 40 mg (IGF-1).
const G_G_DO_I = [GHP('gi2-w', 'start', 7, 0, 18, 110, 0.025, { ...GEN, doseAbs: 0.45 }),
  GHP('gi2-k', 'continue', 7, 6, 19.6, 114.6, 0.08, { ...INC, doseAbs: 1.6 })];
const bezLeku = (p) => ({ ...p, drug: null, program: null });
// Ostatni punkt bez leku i programu (stary zapis) po Genotropinie.
const G_I_DO_G_BEZ_LEKU = [G_I_DO_G[0], G_I_DO_G[1], bezLeku(G_I_DO_G[2])];
const G_BEZ_LEKU_NA_KONCU = [G1[0], G1[1], bezLeku(G1[2])];
// Niespójny zapis: Genotropin z programem IGF-1.
const G_NIESPOJNY = G1.map((p) => ({ ...p, program: 'IGF-1' }));
// Wznowienie: kurs 1 Increlex (W → Z), kurs 2 Genotropin (W → K).
const G_WZNOWIENIE_I_G = [GHP('wi-w', 'start', 7, 0, 18, 110, 0.08, { ...INC, doseAbs: 1.44 }), GHP('wi-z', 'end', 8, 0, 21, 117, 0.16, { ...INC, doseAbs: 3.36 }),
  GHP('wg-w', 'start', 9, 0, 24, 123, 0.03, GEN), GHP('wg-k', 'continue', 10, 0, 27, 130, 0.033, GEN)];
const wierszeTrendu = (k) => k.gh.widok('trend').querySelectorAll('tr').map(tekst);
const odznaka = (k) => tekst(k.gh.el.querySelector('.vilda-gh-summary-badge'));
const etykietaPrzelacznika = (k) => k.gh.el.querySelector('.vilda-kg-seg').getAttribute('aria-label');
/** Pas „typowego zakresu” trendu (po kliknięciu „Pokaż typowy zakres dawki”): prostokąt pasa albo null. */
function pasZakresu(K, punkty) {
  const el = K.Pl('pacjent-fikcyjny', punkty);
  const przycisk = el.querySelectorAll('[role="button"]').find((b) => tekst(b) === 'Pokaż typowy zakres dawki');
  if (!przycisk) return null;
  przycisk.click();
  const r = el.querySelector('rect[fill="#E1F5EE"]');
  return r ? { y: r.getAttribute('y'), h: r.getAttribute('height') } : null;
}

describe('P-GH-PREPARAT-BIEZACY — Karta opisuje bieżący preparat (Increlex → rhGH i odwrotnie)', () => {
  it('I→G: znacznik rhGH, „Program SNP · 3 punkty kontrolne”, kafelek „0,033 mg/kg/d” · Genotropin 12 mg, pasek bez „na podanie”; trend per punkt', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_I_DO_G });
    expect(odznaka(k)).toBe('Leczony hormonem wzrostu (rhGH)'); // dotąd „Leczony IGF-1 (mekasermina)”
    expect(etykietaPrzelacznika(k)).toBe('Leczony hormonem wzrostu (rhGH) — widok karty');
    expect(k.gh.cichy).toBe('Program SNP · 3 punkty kontrolne'); // dotąd „Program IGF-1 · …”
    expect(k.gh.dymek).toBe('SNP — somatotropinowa niedoczynność przysadki');
    expect(k.gh.kafelki[0]).toEqual({ k: 'Preparat i dawka', v: '0,033 mg/kg/d', sub: 'Genotropin 12 mg', kolor: null });
    expect(k.paski[0]).toEqual(expect.objectContaining({ odznaka: 'Leczony hormonem wzrostu (rhGH)', stan: 'aktywne' }));
    expect(k.paski[0].czesci[0]).toBe('0,033 mg/kg/d'); // dotąd „2 × 0,35 mg na dobę (0,017 mg/kg na podanie)”
    expect(k.paski[0].czesci.join(' · ')).not.toContain('na podanie');
    expect(k.gh.cicha).toBe('SNP — somatotropinowa niedoczynność przysadki · Genotropin 12 mg · ostatnia kontrola w wieku 8 l. 0 mies.');
    // trend: wiersz Increlex na podanie, wiersze Genotropin w mg/kg/d (jak dotąd — per punkt); legenda „dawka (mg/kg/d)”
    expect(wierszeTrendu(k)).toEqual(['WiekDawkaIGF-1', '7 l. 0 mies.2 × 0,72 mg na dobę (0,04 mg/kg na podanie)—',
      '7 l. 6 mies.0,033 mg/kg/d—', '8 l. 0 mies.0,033 mg/kg/d—']);
    expect(tekst(k.gh.widok('trend'))).toContain('dawka (mg/kg/d)');
    expect(tekst(k.gh.widok('trend'))).not.toContain('dawka (mg/kg na podanie)');
  });

  it('I→G z odcinkami leków: „🔄 zmiana preparatu”, „Preparaty (historia)” Increlex → Genotropin, % dawki zalecanej, odcinki na podanie / mg/kg/d', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_I_DO_G }, [], { odcinki: true });
    expect(k.gh.znaczniki).toEqual(['aktywne', '🔄 zmiana preparatu']);
    expect(k.gh.nad[0]).toMatch(/^Preparaty \(historia\)Increlex 40 mg7 l\. 0 mies\. – .*→Genotropin 12 mg7 l\. 6 mies\. · aktualny$/);
    expect(odznaka(k)).toBe('Leczony hormonem wzrostu (rhGH)');
    expect(k.gh.kafelki[0]).toEqual(expect.objectContaining({ v: '0,033 mg/kg/d', sub: 'Genotropin 12 mg' }));
    expect(tekst(k.gh.widok('trend'))).toContain('Increlex 40 mgGenotropin 12 mg· % dawki zalecanej');
    const analiza = tekst(k.gh.widok('analiza'));
    expect(analiza).toContain('0,04 mg/kg na podanie'); // odcinek Increlex — per odcinek, jak dotąd
    expect(analiza).toContain('0,033 mg/kg/d');
  });

  it('G→I: znacznik IGF-1, „2 × 0,8 mg na dobę” · 0,04 mg/kg na podanie · Increlex 40 mg, „Program IGF-1” (dotąd program Włączenia SNP)', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_G_DO_I });
    expect(odznaka(k)).toBe('Leczony IGF-1 (mekasermina)');
    expect(k.gh.cichy).toBe('Program IGF-1 · 2 punkty kontrolne');
    expect(k.gh.dymek).toBe('IGF-1 — pierwotny niedobór IGF-1');
    expect(k.gh.kafelki[0]).toEqual({ k: 'Preparat i dawka', v: '2 × 0,8 mg na dobę', sub: '0,04 mg/kg na podanie · Increlex 40 mg', kolor: null });
    expect(k.paski[0].czesci[0]).toBe('2 × 0,8 mg na dobę (0,04 mg/kg na podanie)');
    expect(wierszeTrendu(k).slice(1)).toEqual(['7 l. 0 mies.0,025 mg/kg/d—', '7 l. 6 mies.2 × 0,8 mg na dobę (0,04 mg/kg na podanie)—']);
  });

  it('cały kurs Increlex i cały kurs rhGH — znacznik, program, kafelek i pasek jak dotąd', () => {
    const inc = zbuduj({ plec: 'M', ghTherapyPoints: G_INCRELEX });
    expect([odznaka(inc), inc.gh.cichy, inc.paski[0].czesci[0]]).toEqual(['Leczony IGF-1 (mekasermina)', 'Program IGF-1 · 2 punkty kontrolne',
      '2 × 2,4 mg na dobę (0,12 mg/kg na podanie)']);
    const g1 = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    expect([odznaka(g1), g1.gh.cichy, g1.gh.kafelki[0].v, g1.gh.kafelki[0].sub]).toEqual(['Leczony hormonem wzrostu (rhGH)',
      'Program SNP · 3 punkty kontrolne', '0,033 mg/kg/d', 'Genotropin 12 mg']);
  });

  it('ostatni punkt bez leku po Genotropinie → rhGH, lek i program z wcześniejszego punktu kursu (dotąd przy Włączeniu Increlex — IGF-1)', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_I_DO_G_BEZ_LEKU });
    expect(odznaka(k)).toBe('Leczony hormonem wzrostu (rhGH)');
    expect(k.gh.cichy).toBe('Program SNP · 3 punkty kontrolne');
    expect(k.gh.kafelki[0]).toEqual(expect.objectContaining({ v: '0,033 mg/kg/d', sub: 'Genotropin 12 mg' })); // dotąd preparat Włączenia
    expect(wierszeTrendu(k)[3]).toBe('8 l. 0 mies.0,033 mg/kg/d—');
    // ten sam lek przez cały kurs, ostatni punkt bez leku — jak dotąd
    const g = zbuduj({ plec: 'M', ghTherapyPoints: G_BEZ_LEKU_NA_KONCU });
    expect([odznaka(g), g.gh.cichy, g.gh.kafelki[0].v, g.gh.kafelki[0].sub]).toEqual(['Leczony hormonem wzrostu (rhGH)',
      'Program SNP · 3 punkty kontrolne', '0,033 mg/kg/d', 'Genotropin 12 mg']);
  });

  it('luki w starych zapisach po Włączeniu Increlex: rodzaj z ostatniego punktu z lekiem albo programem, lek i program tylko tego samego rodzaju', () => {
    const [w, k1, k2] = G_I_DO_G;
    // A: Kontynuacje bez leku, z programem SNP → rhGH (program punktu), bez podpisu „Increlex”, dawka w mg/kg/d
    const bezLekuSnp = (p) => ({ ...p, drug: null, program: 'SNP' });
    const a = zbuduj({ plec: 'M', ghTherapyPoints: [w, bezLekuSnp(k1), bezLekuSnp(k2)] });
    expect(odznaka(a)).toBe('Leczony hormonem wzrostu (rhGH)'); // przed przeglądem: „Leczony IGF-1 (mekasermina)” przy „Program SNP”
    expect(a.gh.cichy).toBe('Program SNP · 3 punkty kontrolne');
    expect(a.gh.kafelki[0].v).toBe('0,033 mg/kg/d');
    expect(a.gh.kafelki[0].sub || '').not.toContain('Increlex');
    expect(wierszeTrendu(a)[3]).toBe('8 l. 0 mies.0,033 mg/kg/d—'); // wiersz trendu tego punktu — ten sam rodzaj co znacznik
    // B: Kontynuacje Genotropin bez programu → rhGH; program Włączenia IGF-1 nie przechodzi na rhGH
    const bezProgramu = (p) => ({ ...p, program: null });
    const b = zbuduj({ plec: 'M', ghTherapyPoints: [w, bezProgramu(k1), bezProgramu(k2)] });
    expect(odznaka(b)).toBe('Leczony hormonem wzrostu (rhGH)');
    expect(b.gh.cichy).toBe('3 punkty kontrolne'); // przed przeglądem: „Program IGF-1 · 3 punkty kontrolne”
    expect(b.gh.kafelki[0]).toEqual(expect.objectContaining({ v: '0,033 mg/kg/d', sub: 'Genotropin 12 mg' }));
    const { Gp } = karta();
    expect(Gp.Gp_biezacy([w, bezLekuSnp(k1), bezLekuSnp(k2)])).toEqual({ lek: '', program: 'SNP', increlex: false });
    expect(Gp.Gp_biezacy([w, bezProgramu(k1), bezProgramu(k2)])).toEqual({ lek: 'Genotropin 12 mg', program: '', increlex: false });
    expect(Gp.Gp_program([w, bezProgramu(k1), bezProgramu(k2)])).toBe(''); // pas „typowego zakresu” bez programu, nie IGF-1
  });

  it('niespójny zapis: Genotropin z programem IGF-1 → rhGH (lek decyduje), dawka i tabela w mg/kg/d; program pokazany jak zapisany', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_NIESPOJNY });
    expect(odznaka(k)).toBe('Leczony hormonem wzrostu (rhGH)'); // dotąd „Leczony IGF-1 (mekasermina)”
    expect(k.gh.cichy).toBe('Program IGF-1 · 3 punkty kontrolne');
    expect(k.gh.kafelki[0]).toEqual(expect.objectContaining({ v: '0,033 mg/kg/d', sub: 'Genotropin 12 mg' }));
    expect(wierszeTrendu(k).slice(1)).toEqual(['7 l. 0 mies.0,025 mg/kg/d—', '8 l. 0 mies.0,028 mg/kg/d—', '10 l. 0 mies.0,033 mg/kg/d—']);
    expect(tekst(k.gh.widok('trend'))).toContain('dawka (mg/kg/d)');
  });

  it('wznowienie: kurs 1 Increlex (W → Z), kurs 2 Genotropin → bieżący kurs rhGH, „Program SNP · 2 punkty kontrolne w kursie (4 łącznie)”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G_WZNOWIENIE_I_G });
    expect(k.gh.znaczniki).toEqual(['aktywne', 'kurs 2 z 2']);
    expect(odznaka(k)).toBe('Leczony hormonem wzrostu (rhGH)');
    expect(k.gh.cichy).toBe('Program SNP · 2 punkty kontrolne w kursie (4 łącznie)');
    expect(k.gh.kafelki[0]).toEqual(expect.objectContaining({ v: '0,033 mg/kg/d', sub: 'Genotropin 12 mg' }));
    expect(wierszeTrendu(k)[1]).toBe('7 l. 0 mies.2 × 0,72 mg na dobę (0,04 mg/kg na podanie)—');
  });

  it('trend: pas „typowego zakresu” z programu bieżącego (I→G — pas SNP, jak przy samym SNP; dotąd pas IGF-1)', () => {
    const K = karta();
    const igSnp = G_I_DO_G.map((p) => ({ ...p, program: 'SNP' }));
    const pas = pasZakresu(K, G_I_DO_G);
    expect(pas).not.toBeNull();
    expect(pas).toEqual(pasZakresu(K, igSnp));
    expect(pas).not.toEqual(pasZakresu(K, G_I_DO_G.map((p) => ({ ...p, program: 'IGF-1' }))));
    // wiersze tabeli trendu nie zależą od programu punktu, gdy punkt ma lek
    expect(K.Pl('pacjent-fikcyjny', G_I_DO_G).querySelectorAll('tr').map(tekst)).toEqual(K.Pl('pacjent-fikcyjny', igSnp).querySelectorAll('tr').map(tekst));
  });

  it('reguła w kodzie (blok Gp_*): lek bieżący, program bieżący i Increlex czy rhGH; punkt pojedynczy — lek decyduje, bez leku program', () => {
    const { Gp } = karta();
    expect(Gp).not.toBeNull();
    const [w, k1, k2] = G_I_DO_G;
    expect(Gp.Gp_biezacy(G_I_DO_G, k2, w)).toEqual({ lek: 'Genotropin 12 mg', program: 'SNP', increlex: false });
    expect(Gp.Gp_biezacy(G_I_DO_G_BEZ_LEKU, G_I_DO_G_BEZ_LEKU[2], w)).toEqual({ lek: 'Genotropin 12 mg', program: 'SNP', increlex: false });
    expect(Gp.Gp_biezacy(G_INCRELEX, G_INCRELEX[1], G_INCRELEX[0])).toEqual({ lek: 'Increlex 40 mg', program: 'IGF-1', increlex: true });
    // bez żadnego leku — program bieżący „IGF-1” (jak dotąd)
    const bez = G_INCRELEX.map(bezLeku).map((p) => ({ ...p, program: 'IGF-1' }));
    expect(Gp.Gp_biezacy(bez, bez[1], bez[0])).toEqual({ lek: '', program: 'IGF-1', increlex: true });
    expect(Gp.Gp_biezacy([bezLeku(k1)], bezLeku(k1), bezLeku(k1))).toEqual({ lek: '', program: '', increlex: false });
    expect(Gp.Gp_program([w, k1, bezLeku(k2)])).toBe('SNP');
    // punkt pojedynczy (Gwl_isInc: wiersz trendu, legenda, odcinki, Historia)
    expect(Gp.Gwl_isInc('Increlex 40 mg', 'SNP')).toBe(true);
    expect(Gp.Gwl_isInc('Genotropin 12 mg', 'IGF-1')).toBe(false); // dotąd true (program IGF*)
    expect(Gp.Gwl_isInc(null, 'IGF-1')).toBe(true);
    expect(Gp.Gwl_isInc('', 'IGF‑1 (niedobór IGF‑1 – mekasermina)')).toBe(true); // etykieta programu we wpisie Terminarza
    expect(Gp.Gwl_isInc('Genotropin 12 mg', 'SNP')).toBe(false);
    expect(Gp.Gwl_all([{ drug: 'Increlex 40 mg', program: 'IGF-1' }, { drug: null, program: 'IGF-1' }])).toBe(true);
    expect(Gp.Gwl_all([{ drug: 'Increlex 40 mg', program: 'IGF-1' }, { drug: 'Genotropin 12 mg', program: 'IGF-1' }])).toBe(false);
  });
});

// ── P-GH-WSKAZNIKI, etap 4c-2 (decyzje właściciela 2026-12-09, makieta etapu 4c: N1, N2, N4, N7) ────────────────────
// Karta rysuje wskaźniki z czytelnego modułu VildaGhWskazniki (liczby: tests/unit/gh-wskazniki.test.mjs — test różnicowy
// z monitorem DocPro); tu: kafel tempa (12, 12a, 12b), tabela w „Analizie” z trzema widokami (1, 2, 3, 8) i zdanie B.64
// w „Przeglądzie” i w „Analizie” (4). Dane fikcyjne; hSDS z liniowej atrapy (beforeAll).
describe('P-GH-WSKAZNIKI (etap 4c-2) — tabela wskaźników, kafel tempa i zdanie B.64 w Karcie', () => {
  // N7: wizyty co 6 mies. do 11 l. 5 mies., potem 11 l. 11 mies. i 12 l. 2 mies. (3 mies. po poprzedniej).
  const N7 = [GHP('n7-w', 'start', 9, 5, 26, 125.0, 0.025), GHP('n7-1', 'continue', 9, 11, 27, 129.4, 0.025),
    GHP('n7-2', 'continue', 10, 5, 28, 132.3, 0.025), GHP('n7-3', 'continue', 10, 11, 29, 134.9, 0.025),
    GHP('n7-4', 'continue', 11, 5, 30, 136.0, 0.025), GHP('n7-5', 'continue', 11, 11, 31, 136.9, 0.025),
    GHP('n7-6', 'continue', 12, 2, 31.5, 137.8, 0.025)];
  // Tempo poniżej progu: 0,9 cm w 6 mies. = 1,8 cm/rok.
  const WOLNO = [GHP('wl-w', 'start', 10, 0, 28, 130.0, 0.025), GHP('wl-k', 'continue', 10, 6, 28.5, 130.9, 0.025)];
  const tabela = (k) => {
    const an = k.gh.widok('analiza');
    return an.querySelectorAll('.vilda-kw-tab tbody tr').map((tr) => tr.children.map(tekstKw));
  };
  const przyciski = (k) => k.gh.widok('analiza').querySelectorAll('.vilda-kw-widok');
  const zdania = (k) => ({
    przeglad: k.gh.widok('przeglad').querySelectorAll('.vilda-kw-b64').map((p) => ({ t: tekst(p), cls: p.className })),
    analiza: k.gh.widok('analiza').querySelectorAll('.vilda-kw-b64').map((p) => ({ t: tekst(p), cls: p.className })),
  });

  it('G1 — tabela „Wartości”: najnowszy punkt na górze, tempo z jedną cyfrą i odstępem, Włączenie bez tempa; bez wzrostu rodziców „—”', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    const an = k.gh.widok('analiza');
    expect(tekst(an.querySelector('.vilda-kw-opis'))).toBe('3 punkty · najnowsze na górze · hSDS − mpSDS: brak wzrostu rodziców');
    expect(tabela(k)).toEqual([
      ['10 l. 0 mies.', '−0,84', '6,9z 24 mies.', '—'],
      ['8 l. 0 mies.', '−1,15', '8,7z 12 mies.', '—'],
      ['7 l. 0 mies.Włączenie', '−1,64', '—', '—'],
    ]);
    // Decyzja W 4 (2026-12-22): na wąskim telefonie wiek łamie się tylko między latami a miesiącami.
    expect(an.querySelectorAll('.vilda-kw-tab tbody tr').map((tr) => tr.children[0].childNodes[0].textContent)).toEqual(
      ['10\u00a0l. 0\u00a0mies.', '8\u00a0l. 0\u00a0mies.', '7\u00a0l. 0\u00a0mies.']);
    expect(an.querySelectorAll('.vilda-kw-tab th').map(tekst)).toEqual(['Wiek', 'hSDS', 'Tempo (cm/rok)', 'hSDS − mpSDS']);
    expect(przyciski(k).map((b) => [tekst(b), b.getAttribute('aria-pressed')])).toEqual([
      ['Wartości', 'true'], ['Zmiana od włączenia', 'false'], ['Zmiana od poprzedniego punktu', 'false']]);
    expect(an.querySelector('.vilda-kw-widoki').getAttribute('role')).toBe('group');
  });

  it('G1 — „Zmiana od włączenia” i „od poprzedniego punktu” (N2): bazy jak w DocPro, tempo od pierwszego tempa w leczeniu', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    przyciski(k)[1].click();
    expect(przyciski(k).map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
    expect(tekst(k.gh.widok('analiza').querySelector('.vilda-kw-opis')))
      .toBe('hSDS i hSDS − mpSDS od Włączenia (7 l. 0 mies.) · tempo od pierwszego tempa w leczeniu (8 l. 0 mies.: 8,7 cm/rok)');
    expect(tabela(k)).toEqual([
      // zmiana liczona z tempa przed zaokrągleniem (6,85 − 8,7 = −1,85 → „−1,9”), jak w DocPro (decyzja 7)
      ['10 l. 0 mies.', '+0,80', '−1,9', '—'],
      ['8 l. 0 mies.', '+0,49', '0,0odniesienie 8,7', '—'],
      ['7 l. 0 mies.Włączenie', '0,00', '—', '—'],
    ]);
    przyciski(k)[2].click();
    expect(tabela(k)).toEqual([
      ['10 l. 0 mies.', '+0,31', '−1,9', '—'],
      ['8 l. 0 mies.', '+0,49', '—', '—'],
      ['7 l. 0 mies.Włączenie', '—', '—', '—'],
    ]);
  });

  it('G1 — zdanie B.64 (słowo w słowo z modułu B.64) w „Przeglądzie” pod kaflami i w „Analizie” pod tabelą', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    const tekstB64 = 'Tempo wzrastania w trakcie leczenia hormonem wzrostu wynosi 6,9 cm/rok (z 24 mies.) — powyżej progu 2 cm/rok, '
      + 'poniżej którego program lekowy B.64 uznaje efekt leczenia za niezadowalający. Porównanie wg wieku · 8 lat – 10 lat. To kryterium programu, nie ocena kliniczna.';
    expect(zdania(k)).toEqual({ przeglad: [{ t: tekstB64, cls: 'vilda-kw-b64' }], analiza: [{ t: tekstB64, cls: 'vilda-kw-b64' }] });
  });

  it('N7 (decyzja 12b, wariant A): kafel, wiersz ostatniego punktu i zdanie — 2,4 cm/rok z 9 mies.; kafel bursztynowy', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: N7 });
    expect(k.gh.kafelki[2]).toEqual({ k: 'Tempo wzrastania', v: '2,4 cm/rok', sub: 'od 11 l. 5 mies. (z 9 mies.)', kolor: 'tempo-warning' });
    expect(k.kafel('Tempo wzrastania')).toEqual({ v: '2,4 cm/rok', sub: 'od 11 l. 5 mies. (z 9 mies.)' });
    expect(tabela(k).slice(0, 3).map((r) => r[2])).toEqual(['2,4z 9 mies.', '1,8z 6 mies.', '2,2z 6 mies.']);
    const z = zdania(k);
    expect(z.przeglad[0].t).toMatch(/^Tempo wzrastania w trakcie leczenia hormonem wzrostu wynosi 2,4 cm\/rok \(z 9 mies\.\) — powyżej progu 2 cm\/rok/);
    expect(z.analiza).toEqual(z.przeglad);
    expect(k.paski[0].czesci).toContain('tempo 2,4 cm/rok');
  });

  it('poniżej progu: kafel czerwony, zdanie czerwone (is-ponizej) w obu widokach', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: WOLNO });
    expect(k.gh.kafelki[2]).toEqual({ k: 'Tempo wzrastania', v: '1,8 cm/rok', sub: 'ost. okres (z 6 mies.)', kolor: 'tempo-danger' });
    const z = zdania(k);
    expect(z.przeglad).toEqual([{ t: expect.stringMatching(/wynosi 1,8 cm\/rok \(z 6 mies\.\) — poniżej progu 2 cm\/rok, przy którym program lekowy B\.64 definiuje/), cls: 'vilda-kw-b64 is-ponizej' }]);
    expect(z.analiza).toEqual(z.przeglad);
  });

  it('krótki odstęp od Włączenia: kafel „—” z „odstęp 5 mies. — tempo od 6 mies.”, szary; wiersz bez tempa; bez zdania B.64', () => {
    const k = zbuduj({ plec: 'F', ghTherapyPoints: G_KROTKI });
    expect(k.gh.kafelki[2]).toEqual({ k: 'Tempo wzrastania', v: '—', sub: 'odstęp 5 mies. — tempo od 6 mies.', kolor: null });
    expect(tabela(k)[0][2]).toBe('—odstęp 5 mies.');
    expect(zdania(k)).toEqual({ przeglad: [], analiza: [] });
  });

  it('wzrost rodziców: kolumna hSDS − mpSDS z mpSDS wspólnego budowniczego kontekstu Karty, MPH w linii opisu', () => {
    const K = karta();
    K.okno.vildaMpSdsStats = (mph) => ({ sd: (mph - 176) / 7, percentile: 50 }); // atrapa rdzenia mpSDS
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, { zaawansowane: { motherHeight: '165', fatherHeight: '180' } });
    expect(tekst(k.gh.widok('analiza').querySelector('.vilda-kw-opis'))).toBe('3 punkty · najnowsze na górze · hSDS − mpSDS: odniesienie do wzrostu rodziców (MPH 179 cm)');
    // mpSDS = (179 − 176) / 7 = 0,43; hSDS − mpSDS w 10 l.: −0,836 − 0,429 = −1,26
    expect(tabela(k).map((r) => r[3])).toEqual(['−1,26', '−1,57', '−2,06']);
  });

  it('kurs bez punktu Włączenia: przycisk „Zmiana od 1. punktu”, opis i baza od 1. punktu — panel nie mówi „od włączenia”', () => {
    const BEZ_STARTU = [GHP('bs-1', 'continue', 9, 7, 25, 122, 0.025), GHP('bs-2', 'continue', 10, 1, 27, 125.5, 0.025)];
    const k = zbuduj({ plec: 'M', ghTherapyPoints: BEZ_STARTU });
    expect(przyciski(k).map(tekst)).toEqual(['Wartości', 'Zmiana od 1. punktu', 'Zmiana od poprzedniego punktu']);
    przyciski(k)[1].click();
    expect(przyciski(k)[1].getAttribute('data-kw')).toBe('wlaczenie');
    const opis = tekst(k.gh.widok('analiza').querySelector('.vilda-kw-opis'));
    expect(opis.startsWith('hSDS i hSDS − mpSDS od 1. punktu (9 l. 7 mies.)')).toBe(true);
    expect(tekst(k.gh.widok('analiza'))).not.toContain('od włączenia');
    expect(tabela(k).map((r) => r[0])).toEqual(['10 l. 1 mies.', '9 l. 7 mies.']);
  });

  it('bez modułu wskaźników (strona bez skryptu): kafel tempa „—”, bez tabeli i bez zdania B.64; Karta się składa', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { bezWskaznikow: true });
    expect(k.gh.kafelki[2]).toEqual({ k: 'Tempo wzrastania', v: '—', sub: null, kolor: null });
    expect(k.gh.widok('analiza').querySelectorAll('.vilda-kw-tab')).toHaveLength(0);
    expect(zdania(k)).toEqual({ przeglad: [], analiza: [] });
  });
});

// Etap 4c-3 (decyzje właściciela 2026-12-10, makieta etapu 4c: S1–S7): sekcja GH Karty w Gabinecie buduje kartę GH z listy
// roboczej otwartej wizyty (VildaKartaGh.zbuduj — kontekst z budowy Karty w Gabinecie) i podaje punkt wizyty otwartej
// w Gabinecie (VildaKartaGh.oznaczWizyte). V (decyzje 2026-12-10, makieta V1–V3): „ta wizyta” to id punktu dodanego w tej
// wizycie (VildaKartaGh wersja 2), nie wiek. Dane fikcyjne; hSDS z liniowej atrapy (beforeAll).
describe('P-GH-WSKAZNIKI (etap 4c-3) — karta GH z listy roboczej otwartej wizyty i wiersz „ta wizyta”', () => {
  const GABINET = { homeContext: { patientId: 'pacjent-fikcyjny' } };
  // Punkt tej wizyty: 10 l. 6 mies. (126 mies.), 6 mies. po ostatnim zapisanym.
  const K3 = GHP('g-k3', 'continue', 10, 6, 31, 135.0, 0.033);
  const PROGNOZA = { data: { bayleyPinneau: { available: true, predictedAdultHeightCm: 172.4 } } };
  const wiersze = (gh) => gh.widok('analiza').querySelectorAll('.vilda-kw-tab tbody tr')
    .map((tr) => [tr.className === 'is-this-visit', ...tr.children.map(tekstKw)]);
  const zListy = (K, punkty, opcje) => {
    const el = K.okno.VildaKartaGh.zbuduj('pacjent-fikcyjny', punkty, opcje);
    if (!el) return null;
    const host = K.okno.document.createElement('div');
    host.appendChild(el);
    return { el, gh: kartaGh(host) };
  };
  const prognozy = (korzen) => korzen.querySelectorAll('.vilda-gha-sub').map(tekst)
    .filter((t) => /^Prognoz/.test(t));

  it('bez Karty zbudowanej w Gabinecie (brak kontekstu) zbuduj zwraca null; Karta w oknie kontekstu nie zapisuje', () => {
    const K = karta();
    expect(K.okno.VildaKartaGh.wersja).toBe(2);
    expect(K.okno.VildaKartaGh.zbuduj('pacjent-fikcyjny', [...G1, K3])).toBeNull();
    zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }); // Karta w oknie
    expect(K.okno.VildaKartaGh.zbuduj('pacjent-fikcyjny', [...G1, K3])).toBeNull();
    zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    expect(K.okno.VildaKartaGh.zbuduj('inny-pacjent', [...G1, K3])).toBeNull();
    expect(K.okno.VildaKartaGh.zbuduj('pacjent-fikcyjny', 'nie lista')).toBeNull();
    expect(K.okno.VildaKartaGh.zbuduj('pacjent-fikcyjny', [...G1, K3])).not.toBeNull();
  });

  it('decyzje 1–2: karta z listy roboczej liczy punkt tej wizyty (kafel tempa, tabela, zdanie B.64); wiersz „ta wizyta” z odznaką', () => {
    const K = karta();
    const zapisana = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    expect(zapisana.gh.kafelki[2].v).toBe('6,9 cm/rok');
    const z = zListy(K, [...G1, K3], { taWizyta: 'g-k3' });
    expect(bledy).toEqual([]);
    expect(z.el.className).toContain('vilda-kl-gh');
    // 135,0 − 132,4 = 2,6 cm w 6 mies. → 5,2 cm/rok (12b: od wizyty wstecz, odstęp ≥ 180 dni)
    expect(z.gh.kafelki[2]).toEqual({ k: 'Tempo wzrastania', v: '5,2 cm/rok', sub: 'ost. okres (z 6 mies.)', kolor: 'tempo-primary' });
    expect(wiersze(z.gh)).toEqual([
      [true, '10 l. 6 mies.ta wizyta', expect.any(String), '5,2z 6 mies.', '—'],
      [false, '10 l. 0 mies.', '−0,84', '6,9z 24 mies.', '—'],
      [false, '8 l. 0 mies.', '−1,15', '8,7z 12 mies.', '—'],
      [false, '7 l. 0 mies.Włączenie', '−1,64', '—', '—'],
    ]);
    const odznaka = z.gh.widok('analiza').querySelector('.vilda-kw-ta');
    expect(tekst(odznaka)).toBe('ta wizyta');
    expect(odznaka.parentNode.children.map((c) => c.className).filter(Boolean)).toEqual(['vilda-kw-ta']); // przed rodzajem punktu
    expect(tekst(z.gh.widok('przeglad').querySelector('.vilda-kw-b64'))).toMatch(/wynosi 5,2 cm\/rok \(z 6 mies\.\) — powyżej progu 2 cm\/rok/);
    // Zakładki karty Gabinetu jak w karcie zapisanej (homeContext).
    expect(z.gh.przelacznik).toEqual(zapisana.gh.przelacznik);
  });

  it('decyzja 2: odznaka i tło przy każdym widoku tabeli; „Włączenie” zostaje przy wierszu „ta wizyta”', () => {
    const K = karta();
    zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    const z = zListy(K, G1, { taWizyta: 'g-w' });
    expect(wiersze(z.gh).map((r) => [r[0], r[1]])).toEqual([[false, '10 l. 0 mies.'], [false, '8 l. 0 mies.'], [true, '7 l. 0 mies.ta wizytaWłączenie']]);
    z.gh.widok('analiza').querySelectorAll('.vilda-kw-widok')[2].click();
    expect(wiersze(z.gh).map((r) => r[0])).toEqual([false, false, true]);
  });

  it('oznaczWizyte: tabela karty zapisanej zaznacza wiersz punktu wizyty otwartej (po id, V) i zdejmuje zaznaczenie; inny element — bez błędu', () => {
    const K = karta();
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, GABINET);
    expect(wiersze(k.gh).map((r) => r[0])).toEqual([false, false, false]); // bez punktu wizyty — nic
    const tabelaPrzed = k.gh.widok('analiza').querySelector('.vilda-kw-tab tbody tr');
    K.okno.VildaKartaGh.oznaczWizyte(k.gh.el, 'g-k1');
    expect(wiersze(k.gh).map((r) => r[0])).toEqual([false, true, false]);
    const pierwszy = k.gh.widok('analiza').querySelector('.vilda-kw-tab tbody tr');
    K.okno.VildaKartaGh.oznaczWizyte(k.gh.el, 'g-k1'); // ten sam wiersz — tabela się nie przerysowuje
    expect(k.gh.widok('analiza').querySelector('.vilda-kw-tab tbody tr')).toBe(pierwszy);
    expect(pierwszy).not.toBe(tabelaPrzed);
    K.okno.VildaKartaGh.oznaczWizyte(k.gh.el, null);
    expect(wiersze(k.gh).map((r) => r[0])).toEqual([false, false, false]);
    K.okno.VildaKartaGh.oznaczWizyte(k.gh.el, 'inny-punkt'); // id spoza listy — nic
    expect(wiersze(k.gh).map((r) => r[0])).toEqual([false, false, false]);
    // V: wiek (dawne API wersji 1) nie zaznacza niczego — punkt „ta wizyta” wskazuje tylko id.
    K.okno.VildaKartaGh.oznaczWizyte(k.gh.el, 96);
    expect(wiersze(k.gh).map((r) => r[0])).toEqual([false, false, false]);
    expect(() => K.okno.VildaKartaGh.oznaczWizyte(null, 'g-k1')).not.toThrow();
    expect(bledy).toEqual([]);
  });

  it('Karta w oknie: bez wiersza „ta wizyta” (punkt wizyty podaje tylko sekcja GH Gabinetu)', () => {
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 });
    expect(wiersze(k.gh).map((r) => r[0])).toEqual([false, false, false]);
    expect(k.gh.widok('analiza').querySelectorAll('.vilda-kw-ta')).toHaveLength(0);
  });

  it('decyzja 3: prognoza z pokazanej wizyty; linia nowej wizyty zastępuje „Prognozy wg danych z …”; bez prognozy — bez linii', () => {
    const K = karta();
    const rekord = { plec: 'M', ghTherapyPoints: G1, timestampISO: '2026-06-17T10:00:00.000Z' };
    const k = zbuduj(rekord, [], { K }, { ...GABINET, zaawansowane: PROGNOZA });
    expect(prognozy(k.gh.widok('analiza'))).toEqual(['Prognozy wg danych z 17.06.2026.']);
    const linia = 'Prognoza z wizyty z 17.06.2026 — przeliczy się po zakończeniu wizyty.';
    const nowa = zListy(K, [...G1, K3], { taWizyta: 'g-k3', prognoza: linia });
    expect(prognozy(nowa.gh.widok('analiza'))).toEqual([linia]);
    expect(nowa.gh.widok('analiza').querySelectorAll('[data-kg-prognoza-wizyta]')).toHaveLength(1);
    expect(tekst(nowa.gh.widok('analiza'))).toContain('172,4');
    // edycja wizyty (bez linii nowej wizyty) — jak w karcie zapisanej
    expect(prognozy(zListy(K, [...G1, K3], { taWizyta: 'g-k3' }).gh.widok('analiza'))).toEqual(['Prognozy wg danych z 17.06.2026.']);
    // bez zapisanej prognozy linia nowej wizyty się nie pokazuje
    const K2 = karta();
    zbuduj(rekord, [], { K: K2 }, GABINET);
    expect(prognozy(zListy(K2, [...G1, K3], { taWizyta: 'g-k3', prognoza: linia }).gh.widok('analiza'))).toEqual([]);
  });

  it('decyzja 7: pierwszy punkt pacjenta bez punktów — karta z zakładkami z listy roboczej; wyczyszczenie danych usuwa kontekst', () => {
    const K = karta();
    zbuduj({ plec: 'M', ghTherapyPoints: [] }, [], { K }, GABINET);
    const z = zListy(K, [GHP('p-w', 'start', 9, 0, 25, 121.0, 0.03)], { taWizyta: 'p-w' });
    expect(z).not.toBeNull();
    expect(z.gh.przelacznik[0]).toBe('Przegląd');
    expect(wiersze(z.gh)).toEqual([[true, '9 l. 0 mies.ta wizytaWłączenie', expect.any(String), '—', '—']]);
    K.okno.document.dispatchEvent({ type: 'vilda:patient-loaded', detail: { patientId: 'pacjent-fikcyjny', source: 'pick' } });
    expect(K.okno.VildaKartaGh.zbuduj('pacjent-fikcyjny', G1)).not.toBeNull(); // wczytanie po budowie Karty — kontekst zostaje
    K.okno.document.dispatchEvent({ type: 'vilda:user-state-cleared', detail: {} });
    expect(K.okno.VildaKartaGh.zbuduj('pacjent-fikcyjny', G1)).toBeNull();
  });
});

// 5a, poprawka 15 (decyzja właściciela 5A14 15, 2026-12-14; plansza 5A14; docs/clinical/ALGORITHMS.md, P-GH-DO-KARTY-5A).
// Karta bez Gabinetu (strona otwarta osobno: karta GH bez gniazd, więc bez „Punktów leczenia”): skok z notatki („↗ Pokaż punkt
// leczenia”) kończy się w „Analizie” — wiersz punktu w tabeli „Wskaźniki w kolejnych punktach” podświetlony na 3 s i z fokusem,
// a punkt spoza listy albo z wcześniejszego kursu — bursztynowa linia z ikoną „i” pod przełącznikiem widoków. Prawdziwe
// Kl_leczenie, Kg_karta, Kw_sekcja, Kg_stanSkoku i Kg_poOtwarciu z vilda_auth_ui.js; czas — zegar Vitest. Dane fikcyjne.
describe('P-GH-DO-KARTY 5a, poprawka 15 — skok z notatki do punktu w Karcie bez Gabinetu (5A14 15)', () => {
  // Dwa kursy: 5–7 l. (Włączenie, Kontynuacja, Zakończenie) i od 8 l. (Włączenie, Kontynuacje 9 l. i 10 l.).
  const DWA_KURSY = [GHP('s-w1', 'start', 5, 0, 17.1, 106.0, 0.033), GHP('s-k1', 'continue', 6, 0, 19.2, 112.4, 0.033),
    GHP('s-z1', 'end', 7, 0, 21.0, 117.9, 0.033), GHP('s-w2', 'start', 8, 0, 22.4, 120.2, 0.033),
    GHP('s-k2', 'continue', 9, 0, 25.9, 128.1, 0.033), GHP('s-k3', 'continue', 10, 0, 29.8, 135.0, 0.033)];
  const SKOK_BRAK = 'Tego punktu leczenia nie ma już na liście — mógł zostać usunięty albo unieważniony.';
  const SKOK_WCZESNIEJSZY = 'Punkt 6 l. 0 mies. jest z wcześniejszego kursu leczenia — tabela pokazuje obecny kurs.';
  const GABINET = { homeContext: { patientId: 'pacjent-fikcyjny' } };
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  /** Karta w oknie z dwoma kursami, wpięta w dokument atrapy (skok działa tylko na karcie w dokumencie). */
  function kartaWOknie(opcjeKarty = {}, punkty = DWA_KURSY) {
    const K = karta();
    K.okno.setTimeout = (f, ms) => setTimeout(f, ms);
    const k = zbuduj({ plec: 'M', ghTherapyPoints: punkty }, [], { K }, opcjeKarty);
    K.okno.document.body.appendChild(k.r.tresc);
    return { K, k, gh: () => kartaGh(k.r.tresc) };
  }
  const wiersze = (k) => k.gh.widok('analiza').querySelectorAll('.vilda-kw-tab tbody tr');
  const wiersz = (k, id) => wiersze(k).find((tr) => tr.getAttribute('data-kw-punkt') === id) || null;
  const podswietlone = (k) => wiersze(k).filter((tr) => tr.classList.contains('is-jump')).map((tr) => tr.getAttribute('data-kw-punkt'));
  const linia = (k) => k.gh.el.querySelector('.vilda-kg-skok');

  it('Kg_stanSkoku: punkt w tabeli — „jest”; z wcześniejszego kursu — linia z wiekiem; spoza listy — linia „nie ma już na liście”', () => {
    const { Kg_stanSkoku, Kg_SKOK_BRAK } = karta().Skok;
    expect(Kg_SKOK_BRAK).toBe(SKOK_BRAK);
    const biezacy = DWA_KURSY.slice(3).map((punkt) => ({ punkt }));
    expect(Kg_stanSkoku(DWA_KURSY, biezacy, 's-k2')).toEqual({ stan: 'jest', id: 's-k2' });
    expect(Kg_stanSkoku(DWA_KURSY, biezacy, 's-k1')).toEqual({ stan: 'wczesniejszy', tekst: SKOK_WCZESNIEJSZY });
    expect(Kg_stanSkoku(DWA_KURSY, biezacy, 's-z1').tekst).toBe('Punkt 7 l. 0 mies. jest z wcześniejszego kursu leczenia — tabela pokazuje obecny kurs.');
    expect(Kg_stanSkoku(DWA_KURSY, biezacy, 's-usuniety')).toEqual({ stan: 'brak', tekst: SKOK_BRAK });
    expect(Kg_stanSkoku([], [], 's-k2')).toEqual({ stan: 'brak', tekst: SKOK_BRAK });
    // id liczbowe w danych i tekstowe w notatce — ten sam punkt (porównanie jak w Gabinecie: String(id))
    const liczbowy = { ...DWA_KURSY[5], id: 42 };
    expect(Kg_stanSkoku([liczbowy], [{ punkt: liczbowy }], '42')).toEqual({ stan: 'jest', id: '42' });
    // wpis bez rodzaju jest „na liście”, ale tabela go nie pokazuje; Karta bez tabeli — sama „Analiza”, bez linii
    expect(Kg_stanSkoku([...DWA_KURSY, { id: 's-bez-rodzaju', ageYears: 9 }], biezacy, 's-bez-rodzaju')).toEqual({ stan: 'bez-wiersza' });
    expect(Kg_stanSkoku(DWA_KURSY, null, 's-k1')).toEqual({ stan: 'bez-wiersza' });
  });

  it('punkt w obecnym kursie: „Analiza”, wiersz podświetlony (is-jump) z tabindex -1 i fokusem w następnej klatce; po 3 s bez podświetlenia', () => {
    const { K, k, gh } = kartaWOknie();
    expect(gh().przelacznik).toEqual(['Przegląd', 'Trend dawki', 'Analiza']);
    expect(gh().wybrany).toBe('przeglad');
    expect(typeof k.r.pokazPunktGh).toBe('function');
    // tabela ma tylko obecny kurs, najnowszy na górze; wiersze związane z id punktu
    expect(wiersze(k).map((tr) => tr.getAttribute('data-kw-punkt'))).toEqual(['s-k3', 's-k2', 's-w2']);
    expect(podswietlone(k)).toEqual([]);
    k.r.pokazPunktGh('s-k2');
    expect([gh().wybrany, gh().widoczne]).toEqual(['analiza', ['analiza']]);
    expect(podswietlone(k)).toEqual(['s-k2']);
    expect(wiersz(k, 's-k2').getAttribute('tabindex')).toBe('-1');
    expect(wiersz(k, 's-k3').getAttribute('tabindex')).toBeNull();
    expect(tekstKw(wiersz(k, 's-k2').children[0])).toBe('9 l. 0 mies.');
    expect(linia(k)).toBeNull();
    vi.advanceTimersByTime(16);
    expect(K.okno.document.activeElement).toBe(wiersz(k, 's-k2'));
    vi.advanceTimersByTime(2900); // 2916 ms od skoku — jeszcze podświetlony
    expect(podswietlone(k)).toEqual(['s-k2']);
    vi.advanceTimersByTime(100);
    expect(podswietlone(k)).toEqual([]);
    expect(wiersz(k, 's-k2').getAttribute('tabindex')).toBe('-1');
    expect(K.okno.document.activeElement).toBe(wiersz(k, 's-k2'));
    // zmiana widoku tabeli po 3 s rysuje wiersze od nowa — bez podświetlenia
    k.gh.widok('analiza').querySelectorAll('.vilda-kw-widok')[1].click();
    expect(podswietlone(k)).toEqual([]);
    expect(bledy).toEqual([]);
  });

  it('zmiana widoku tabeli w ciągu 3 s: podświetlenie zostaje na wierszu tego samego punktu', () => {
    const { k } = kartaWOknie();
    k.r.pokazPunktGh('s-k2');
    vi.advanceTimersByTime(1000);
    k.gh.widok('analiza').querySelectorAll('.vilda-kw-widok')[2].click();
    expect(podswietlone(k)).toEqual(['s-k2']);
    vi.advanceTimersByTime(2000);
    expect(podswietlone(k)).toEqual([]);
  });

  it('punktu nie ma na liście: bursztynowa linia z ikoną „i” zaraz pod przełącznikiem (rola status), „Analiza” z fokusem, bez podświetlenia', () => {
    const { K, k, gh } = kartaWOknie();
    k.r.pokazPunktGh('s-usuniety');
    expect(gh().wybrany).toBe('analiza');
    const l = linia(k);
    expect(l).not.toBeNull();
    // Poprawka po przeglądzie: linia jest pierwszym elementem panelu „Analiza” (panele idą zaraz po przełączniku, a ukryte
    // nie zajmują miejsca — linia stoi pod przełącznikiem), nie osobnym elementem karty między przełącznikiem a panelami.
    expect(l.parentNode).toBe(k.gh.widok('analiza'));
    expect(k.gh.widok('analiza').children.indexOf(l)).toBe(0);
    expect(k.gh.el.children.indexOf(l)).toBe(-1);
    expect([l.tagName.toLowerCase(), l.getAttribute('role'), l.getAttribute('tabindex')]).toEqual(['p', 'status', '-1']);
    expect(tekst(l)).toBe(''); // region statusu wstawiony pusty — tekst w następnej klatce (czytnik go ogłasza)
    vi.advanceTimersByTime(16);
    expect(tekst(l)).toBe(SKOK_BRAK);
    expect(l.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
    expect(K.okno.document.activeElement).toBe(k.gh.el.querySelector('.vilda-kg-seg [data-widok="analiza"]'));
    expect(podswietlone(k)).toEqual([]);
    expect(bledy).toEqual([]);
  });

  it('punkt z wcześniejszego kursu: linia „Punkt 6 l. 0 mies. jest z wcześniejszego kursu leczenia…”; kolejny skok zastępuje linię', () => {
    const { k } = kartaWOknie();
    k.r.pokazPunktGh('s-usuniety');
    vi.advanceTimersByTime(16);
    k.r.pokazPunktGh('s-k1');
    vi.advanceTimersByTime(16);
    expect(k.gh.el.querySelectorAll('.vilda-kg-skok').map(tekst)).toEqual([SKOK_WCZESNIEJSZY]);
    expect(wiersz(k, 's-k1')).toBeNull();
    expect(podswietlone(k)).toEqual([]);
    // skok do punktu z tabeli w tej samej karcie: linia poprzedniego skoku znika
    k.r.pokazPunktGh('s-k3');
    expect(linia(k)).toBeNull();
    expect(podswietlone(k)).toEqual(['s-k3']);
  });

  // Poprawka po przeglądzie (5A14 15): linia należy do widoku „Analiza” — po wyborze „Przeglądu” albo „Trendu dawki” jest
  // niewidoczna (tekst „tabela pokazuje obecny kurs” nie stoi nad wykresem obu kursów), po powrocie do „Analizy” — znowu jest.
  // Jak linia stanu w zakładce „Punkty leczenia” w Gabinecie (5A 8), która chowa się razem z tą zakładką.
  it('linia skoku chowa się z „Analizą”: po „Przeglądzie” i „Trendzie dawki” niewidoczna, po powrocie do „Analizy” — znowu', () => {
    const { k, gh } = kartaWOknie();
    const zakladka = (w) => k.gh.el.querySelector(`.vilda-kg-seg [data-widok="${w}"]`);
    // widoczna = linia w dokumencie i żaden jej przodek w karcie nie jest ukryty
    const widoczna = () => {
      const l = linia(k);
      if (!l) return false;
      for (let w = l; w && w !== k.gh.el; w = w.parentNode) if (w.hidden) return false;
      return true;
    };
    for (const [id, tekstLinii] of [['s-k1', SKOK_WCZESNIEJSZY], ['s-usuniety', SKOK_BRAK]]) {
      k.r.pokazPunktGh(id);
      vi.advanceTimersByTime(16);
      expect(tekst(linia(k))).toBe(tekstLinii);
      expect([gh().wybrany, widoczna()]).toEqual(['analiza', true]);
      zakladka('przeglad').click();
      expect([gh().wybrany, widoczna()]).toEqual(['przeglad', false]);
      zakladka('trend').click();
      expect([gh().wybrany, widoczna()]).toEqual(['trend', false]);
      zakladka('analiza').click();
      expect([gh().wybrany, widoczna()]).toEqual(['analiza', true]);
      expect(tekst(linia(k))).toBe(tekstLinii);
    }
    expect(k.gh.el.querySelectorAll('.vilda-kg-skok')).toHaveLength(1);
    expect(bledy).toEqual([]);
  });

  it('karta poza dokumentem (Karta zamknięta przed skokiem): skok niczego nie zmienia', () => {
    const { k, gh } = kartaWOknie();
    k.r.tresc.remove();
    k.r.pokazPunktGh('s-k2');
    expect(gh().wybrany).toBe('przeglad');
    expect(podswietlone(k)).toEqual([]);
  });

  it('Gabinet (homeContext): karta z „Punktami leczenia” nie ma pokazPunktGh; wiersze tabeli też niosą id punktu', () => {
    const { k } = kartaWOknie(GABINET);
    expect(k.r.pokazPunktGh).toBeNull();
    expect(wiersze(k).map((tr) => tr.getAttribute('data-kw-punkt'))).toEqual(['s-k3', 's-k2', 's-w2']);
  });

  it('Kg_poOtwarciu: skok z punktem → pokazPunktGh po 60 ms; bez pokazPunktGh (Gabinet) i notatka bez punktu — jak dotąd pokazGh', () => {
    const { Kg_poOtwarciu } = (() => { const K = karta(); K.okno.setTimeout = (f, ms) => setTimeout(f, ms); return K.Skok; })();
    const okno = { pokazPunktGh: vi.fn(), pokazGh: vi.fn() };
    Kg_poOtwarciu(okno, { activeTab: 'leczenie', widokGh: 'punkty', ghPointId: 42 });
    vi.advanceTimersByTime(59);
    expect(okno.pokazPunktGh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(okno.pokazPunktGh.mock.calls).toEqual([['42']]);
    expect(okno.pokazGh).not.toHaveBeenCalled();
    // notatka bez punktu („↗ Trend dawki / punkt GH”): „Trend dawki” jak dotąd
    Kg_poOtwarciu(okno, { activeTab: 'leczenie', widokGh: 'trend' });
    vi.advanceTimersByTime(60);
    expect(okno.pokazGh.mock.calls).toEqual([['trend']]);
    expect(okno.pokazPunktGh).toHaveBeenCalledTimes(1);
    // Karta bez pokazPunktGh (Gabinet albo brak karty GH): dotychczasowa droga pokazGh
    const gabinet = { pokazPunktGh: null, pokazGh: vi.fn() };
    Kg_poOtwarciu(gabinet, { activeTab: 'leczenie', widokGh: 'punkty', ghPointId: 's-k2' });
    vi.advanceTimersByTime(60);
    expect(gabinet.pokazGh.mock.calls).toEqual([['punkty']]);
    // inna zakładka albo brak widoku GH — nic
    const nic = { pokazPunktGh: vi.fn(), pokazGh: vi.fn() };
    Kg_poOtwarciu(nic, { activeTab: 'notatki', widokGh: 'punkty', ghPointId: 's-k2' });
    Kg_poOtwarciu(nic, { activeTab: 'leczenie', ghPointId: 's-k2' });
    vi.advanceTimersByTime(100);
    expect([nic.pokazPunktGh.mock.calls.length, nic.pokazGh.mock.calls.length]).toEqual([0, 0]);
  });

  // 5a, decyzja właściciela 5A18 4 (2026-12-14; plansze 5A16 i 5A18): zakładka „Leczenie” bez karty GH z „Analizą” (na liście
  // nie ma żadnego punktu albo same uszkodzone wpisy). Punktu nie ma na liście — ta sama bursztynowa linia na górze zakładki,
  // nad „Rozpoznaniami pacjenta”, fokus na zakładce „Leczenie”. Gabinet bez zmian.
  describe('5A18 4 — zakładka „Leczenie” bez karty GH', () => {
    /** Karta w oknie bez karty GH, wpięta w dokument atrapy razem z zakładką (pasek zakładek Karty). Zakładkę „Leczenie”
        niesie tu karta leczenia otyłości — „Rozpoznania pacjenta” wymagają sejfu, którego atrapa nie ma. */
    function bezKartyGh(punkty, opcjeKarty = {}) {
      const K = karta();
      K.okno.setTimeout = (f, ms) => setTimeout(f, ms);
      const k = zbuduj({ plec: 'M', ghTherapyPoints: punkty, obesityTherapyPoints: O1 }, [], { K }, opcjeKarty);
      expect(k, 'zakładka „Leczenie” jest').not.toBeNull();
      const pasek = K.okno.document.createElement('div');
      pasek.appendChild(k.r.zakladka);
      K.okno.document.body.appendChild(pasek);
      K.okno.document.body.appendChild(k.r.tresc);
      return { K, k };
    }
    const linieZakladki = (k) => k.r.tresc.querySelectorAll('.vilda-kg-skok');

    for (const [opis, punkty] of [
      ['pusta lista (usunięty albo unieważniony jedyny punkt lub kurs, pacjent bez punktów)', []],
      ['same uszkodzone wpisy', [null, 'uszkodzony', 7]],
    ]) {
      it(`${opis}: linia „nie ma już na liście” pierwszym elementem zakładki, fokus na zakładce „Leczenie”`, () => {
        const { K, k } = bezKartyGh(punkty);
        expect(k.gh, 'bez karty GH').toBeNull();
        expect(typeof k.r.pokazPunktGh).toBe('function');
        k.r.pokazPunktGh('s-usuniety');
        const l = linieZakladki(k)[0];
        expect(linieZakladki(k)).toHaveLength(1);
        expect(l.parentNode).toBe(k.r.tresc);
        expect(k.r.tresc.children.indexOf(l)).toBe(0); // nad pierwszym blokiem zakładki („Rozpoznania pacjenta”)
        const blok = k.r.tresc.children[1];
        expect(blok === k.karta.el || blok.querySelector('.vilda-ko-karta') === k.karta.el, 'pod linią — pierwszy blok zakładki').toBe(true);
        expect(k.r.tresc.children.length).toBeGreaterThan(1);
        expect([l.tagName.toLowerCase(), l.getAttribute('role'), l.getAttribute('tabindex')]).toEqual(['p', 'status', '-1']);
        expect(tekst(l)).toBe('');
        vi.advanceTimersByTime(16);
        expect(tekst(l)).toBe(SKOK_BRAK);
        expect(l.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
        expect(K.okno.document.activeElement).toBe(k.r.zakladka);
        // kolejny skok zastępuje linię (jedna linia)
        k.r.pokazPunktGh('s-inny');
        vi.advanceTimersByTime(16);
        expect(linieZakladki(k).map(tekst)).toEqual([SKOK_BRAK]);
        expect(bledy).toEqual([]);
      });
    }

    it('wpis z tym id jest na liście (bez rodzaju — karty GH nie ma): sama zakładka, bez linii; linia poprzedniego skoku znika', () => {
      const { k } = bezKartyGh([{ id: 's-bez-rodzaju', ageYears: 9 }]);
      expect(k.gh).toBeNull();
      k.r.pokazPunktGh('s-usuniety');
      vi.advanceTimersByTime(16);
      expect(linieZakladki(k)).toHaveLength(1);
      k.r.pokazPunktGh('s-bez-rodzaju');
      expect(linieZakladki(k)).toHaveLength(0);
      expect(bledy).toEqual([]);
    });

    it('zakładka zamknięta przed skokiem (treść poza dokumentem): skok niczego nie zmienia', () => {
      const { K, k } = bezKartyGh([]);
      k.r.tresc.remove();
      k.r.pokazPunktGh('s-usuniety');
      vi.advanceTimersByTime(16);
      expect(linieZakladki(k)).toHaveLength(0);
      expect(K.okno.document.activeElement).not.toBe(k.r.zakladka);
    });

    it('karta GH jest: linia jak dotąd w „Analizie” karty, nie na górze zakładki', () => {
      const { k } = kartaWOknie();
      k.r.pokazPunktGh('s-usuniety');
      vi.advanceTimersByTime(16);
      const l = linia(k);
      expect(l.parentNode).toBe(k.gh.widok('analiza'));
      expect(k.r.tresc.children.filter((c) => c.className === 'vilda-kg-skok')).toHaveLength(0);
    });

    it('Gabinet (homeContext): bez karty GH też bez pokazPunktGh — jak dotąd', () => {
      const K = karta();
      const k = zbuduj({ plec: 'M', ghTherapyPoints: [], obesityTherapyPoints: O1 }, [], { K }, GABINET);
      expect(k.gh).toBeNull();
      expect(k.r.pokazPunktGh).toBeNull();
    });
  });
});

// ── P-OTYLOSC-PORZADEK (2026-12-22) — co lekarz widzi w Karcie, gdy wpis ma dwie wersje albo jednej brakuje ─────────────
// Kiedy ocena czeka, sprawdza karta-otylosc-dwie-wersje.test.mjs. Tu: że powód widać w „Przeglądzie”, w „Analizie”,
// w podsumowaniu i we „Wpisach”, a przycisk, do którego Karta odsyła, jest na liście. Dane wyłącznie FIKCYJNE.
describe('P-OTYLOSC-PORZADEK — dwie wersje wpisu na ekranie Karty', () => {
  const PID = 'pacjent-fikcyjny';
  let zegar;
  beforeEach(() => { zegar = Date.parse('2026-12-08T08:00:00Z'); });
  // 13 lat, Wegovy: okno oceny wg ChPL zaczyna się 28 tygodni od Włączenia.
  const W = (type, dateISO, mies, weight, height, nad = {}) => ({ type, dateISO, ageYears: 13, ageMonths: mies, weight, height, ...WEGOVY, dose: '2,4 mg', ...nad });
  const LECZENIE = [W('start', '2026-04-06', 0, 80, 160), W('continue', '2026-08-10', 4, 77, 161), W('continue', '2026-11-16', 7, 74, 162)];
  function dziennik(K) {
    const D = K.okno.VildaDziennikOtylosci;
    const zapisz = (plan) => {
      expect(plan.ok).toBe(true);
      zegar += 60e3;
      const iso = new Date(zegar).toISOString();
      return plan.wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: iso, updatedAtISO: iso }));
    };
    const nowe = (leczenie) => leczenie.reduce((n, d) => [...n, ...zapisz(D.planNowego(D.zloz(n, []), PID, d, { teraz: new Date(zegar) }))], []);
    // Ta sama wersja wpisu nr `ktory` zmieniona na dwóch urządzeniach (null = usunięcie); druga zmiana jest nowsza.
    const rownolegle = (n, leczenie, ktory, ...zmiany) => {
      const s = D.zloz(n, []), id = s.wpisy[ktory].entryId;
      return zmiany.map((z) => zapisz(z ? D.planPoprawki(s, PID, id, { ...leczenie[ktory], ...z }, { teraz: new Date(zegar) }) : D.planUsuniecia(s, PID, id, { teraz: new Date(zegar) })));
    };
    return { D, nowe, rownolegle };
  }
  /** Karta pacjentki z dziennikiem: dwie wersje wpisu nr `ktory` (`a`, `b`) albo — bez `b` — wersja `a` znana tylko z zapisu wizyty. */
  function kartaZ(leczenie, ktory, a, b) {
    const K = karta(), { D, nowe, rownolegle } = dziennik(K), n = nowe(leczenie);
    if (ktory == null) return zbuduj({}, n, { K });
    if (b !== undefined) return zbuduj({}, [...n, ...rownolegle(n, leczenie, ktory, a, b).flat()], { K });
    return zbuduj({ obesityTherapyPoints: D.zloz([...n, ...rownolegle(n, leczenie, ktory, a)[0]], []).punkty }, n, { K });
  }
  const opis = (k) => tekst(k.r.tresc.querySelector('.vilda-oba-vd'));
  const wiersze = (k) => k.karta.widok('wpisy').querySelectorAll('.vdo-item');
  /** Pasek „Wpis z … ma dwie różne wersje” pod nagłówkiem karty: zdania (twarda spacja przed jednostką → zwykła) i przyciski. */
  const pasek = (k) => k.karta.el.querySelectorAll('.vdo-wersje-wpis').map((x) => ({ zdanie: tekst(x.querySelector('p')).replace(/\u00a0/g, ' '), przycisk: x.querySelector('button') }));

  // W oknie oceny nie ma wzrostu — żadna wersja Włączenia nie da oceny; prośba o pomiar wzrostu nie może zniknąć.
  it('w oknie nie ma wzrostu: dwie wersje Włączenia i brakująca wersja nie zasłaniają prośby o pomiar wzrostu', () => {
    const bez = [LECZENIE[0], LECZENIE[1], W('continue', '2026-11-16', 7, 74, null)];
    const POMIAR = 'Potrzebny pomiar wzrostu do oceny ChPL';
    expect(kartaZ(bez).tytul).toBe(POMIAR);
    const dwie = kartaZ(bez, 0, { weight: 80.4 }, { weight: 79 });
    expect(dwie.tytul).toBe(POMIAR);
    expect(opis(dwie)).toContain('Poproś pacjenta o pomiar wzrostu albo umów wizytę');
    expect(kartaZ(bez, 0, { weight: 82 }).tytul, 'brakująca wersja').toBe(POMIAR);
    const bezWlaczenia = [{ ...LECZENIE[0], height: null }, LECZENIE[1], LECZENIE[2]];
    expect(kartaZ(bezWlaczenia, 0, { weight: 80.4 }, { weight: 79 }).tytul).toBe('Potrzebny wzrost przy Włączeniu do oceny ChPL');
    // Gdy ocena jest z czego liczyć, dwie wersje Włączenia dalej ją wstrzymują.
    expect(kartaZ(LECZENIE, 0, { weight: 80.4 }, { weight: 79 }).tytul).toBe('Ocena wstrzymana — dwie wersje wpisu z 06.04.2026');
  });
  it('dwie wersje wpisu w oknie, obie bez wzrostu: ocena czeka, ale bez obietnicy „policzy się sama”', () => {
    const bez = [LECZENIE[0], LECZENIE[1], W('continue', '2026-11-16', 7, 74, null)];
    const k = kartaZ(bez, 2, { weight: 74.4 }, { weight: 73.2 });
    expect(k.tytul).toBe('Ocena wstrzymana — dwie wersje wpisu z 16.11.2026');
    expect(opis(k)).toMatch(/\(przycisk „Wybierz wersję”\)\.$/);
    expect(opis(kartaZ(LECZENIE, 2, { weight: 74.4 }, { weight: 73.2 }))).toContain('; potem ocena policzy się sama.');
  });

  // Obietnica musi być prawdziwa przy każdym wyborze, nie tylko przy wersji pokazanej na liście.
  it.each([
    ['jedna wersja usuwa Włączenie', 0, null, { weight: 80.4 }, 'Brak punktu „Włączenie” — ocena wg ChPL niedostępna'],
    ['jedna wersja ma rodzaj Włączenie', 1, { type: 'start' }, { weight: 77.4 }, 'Ocena wg ChPL wstrzymana'],
    ['jedna wersja w oknie jest bez wzrostu', 2, { height: null }, { weight: 73.2 }, 'Potrzebny pomiar wzrostu do oceny ChPL'],
  ])('%s: bez obietnicy „policzy się sama”', (_nazwa, ktory, a, b, poWyborzeA) => {
    const po = (z) => kartaZ(z ? LECZENIE.map((d, i) => (i === ktory ? { ...d, ...z } : d)) : LECZENIE.filter((_d, i) => i !== ktory)).tytul;
    expect([po(a), po(b)]).toEqual([poWyborzeA, 'Odpowiedź wystarczająca — kontynuować leczenie']);
    const k = kartaZ(LECZENIE, ktory, a, b);
    expect(k.tytul).toMatch(/^Ocena wstrzymana — dwie wersje wpisu z /);
    expect(opis(k)).toMatch(/\(przycisk „Wybierz wersję”\)\.$/);
  });

  // Makieta K1: pasek pod nagłówkiem karty, po jednym zdaniu z przyciskiem na wpis. Bez karty (DocPro, układ zapasowy) —
  // komunikat z liczbą wpisów nad listą, jak dotąd.
  it('kilka wpisów z dwiema wersjami: pasek ma zdanie i przycisk dla każdego, najnowszy pierwszy; bez karty — liczba wpisów po polsku', () => {
    const daty = ['2026-02-02', '2026-03-02', '2026-04-13', '2026-05-25', '2026-07-06', '2026-08-17', '2026-10-26'];
    const L = daty.map((d, i) => W(i ? 'continue' : 'start', d, i, 84 - i, 160.5));
    const zKonfliktami = (ile) => {
      const K = karta(), { D, nowe, rownolegle } = dziennik(K), n = nowe(L);
      const zm = Array.from({ length: ile }, (_x, i) => rownolegle(n, L, i + 1, { weight: 70.1 + i }, { weight: 70.2 + i }).flat()).flat();
      return { K, D, notatki: [...n, ...zm] };
    };
    const { K, notatki } = zKonfliktami(3);
    const k = zbuduj({}, notatki, { K });
    expect(pasek(k).map((x) => x.zdanie)).toEqual(['Wpis z 25.05.2026 ma dwie różne wersje: 72,1 kg i 72,2 kg.', 'Wpis z 13.04.2026 ma dwie różne wersje: 71,1 kg i 71,2 kg.', 'Wpis z 02.03.2026 ma dwie różne wersje: 70,1 kg i 70,2 kg.']);
    expect(pasek(k).map((x) => [tekst(x.przycisk), x.przycisk.getAttribute('aria-label')])).toEqual(['25.05.2026', '13.04.2026', '02.03.2026'].map((d) => ['Wybierz wersję', `Wybierz wersję wpisu z ${d}`]));
    expect(k.karta.el.querySelectorAll('.vdo-msg-t'), 'w karcie bez drugiego komunikatu nad listą').toHaveLength(0);
    const baner = (ile) => {
      const z = zKonfliktami(ile);
      const s = z.K.okno.VildaDziennikOtylosciUI.sekcja({ patientId: PID, stan: z.D.zloz(z.notatki, []), migawka: [] });
      expect(s.querySelectorAll('.vdo-wersje')).toHaveLength(0);
      return s.querySelectorAll('.vdo-msg-t').map(tekst).join();
    };
    expect([1, 2, 4, 5].map(baner)).toEqual(['Jeden wpis ma dwie wersje — wybierz prawidłową (przycisk „Wybierz wersję” przy wpisie).', '2 wpisy mają po dwie wersje — wybierz prawidłowe.',
      '4 wpisy mają po dwie wersje — wybierz prawidłowe.', '5 wpisów ma po dwie wersje — wybierz prawidłowe.']);
  });

  it('bez dwóch wersji: ocena jak zawsze', () => {
    const k = kartaZ(LECZENIE);
    expect(k.karta.linia).toContain('Odpowiedź wystarczająca — kontynuować leczenie');
    expect(k.r.tresc.textContent).not.toContain('Wybierz wersję');
  });

  // Dotąd: „Cykl zakończony przed oknem oceny”, a w „Przeglądzie” ani słowa o dwóch wersjach. Makieta K1: w „Przeglądzie”
  // sam tytuł, bo zdanie o wersjach stoi tuż nad nim, na pasku; pełne wyjaśnienie jest w „Analizie”.
  it('cykl zakończony, dwie wersje Zakończenia: powód widać na pasku i w tytule „Przeglądu”, a całość w „Analizie”', () => {
    const zakonczone = [LECZENIE[0], LECZENIE[1], W('end', '2026-09-01', 5, 76.5, 161)];
    const k = kartaZ(zakonczone, 2, { dateISO: '2026-11-16', ageMonths: 7, weight: 74 }, { dateISO: '2026-09-02', weight: 76.4 });
    const TYTUL = 'Ocena wstrzymana — dwie wersje wpisu z 02.09.2026';
    const ROZNICE = 'masa: 74 kg i 76,4 kg; data: 16.11.2026 i 02.09.2026';
    expect(pasek(k).map((x) => x.zdanie)).toEqual([`Wpis z 02.09.2026 ma dwie różne wersje — ${ROZNICE}.`]);
    expect(tekst(k.karta.el.querySelector('.vilda-ko-werdykt-t'))).toBe(TYTUL);
    expect(k.karta.linia).toContain(TYTUL);
    expect(k.karta.linia).not.toContain('równolegle');
    expect(k.tytul).toBe(TYTUL);
    expect(opis(k)).toBe(`Wpis poprawiono równolegle na dwóch urządzeniach albo w dwóch kartach (${ROZNICE}). `
      + 'Wybierz prawidłową wersję (przycisk „Wybierz wersję”); potem ocena policzy się sama. '
      + 'Cykl zakończony 02.09.2026 — ocena na dzień Zakończenia, bez zaleceń na dziś.');
  });

  it('cykl zakończony bez dwóch wersji: tytuły jak dotąd, a przed oknem najpierw powód', () => {
    const przed = kartaZ([LECZENIE[0], LECZENIE[1], W('end', '2026-09-01', 5, 76.5, 161)]);
    expect(przed.tytul).toBe('Cykl zakończony przed oknem oceny');
    // P-OCENA-OD-DAWKI: dotąd „…bez zaleceń na dziś. Obecnie 5. tydz.” — a 2,4 mg stoi we wpisach od Włączenia, czyli 21 tygodni.
    expect(opis(przed)).toBe('Dawka 2,4 mg we wpisach od 06.04.2026 (21 tyg.), a ChPL ocenia nie wcześniej niż w 28. tydz. leczenia '
      + '(16 tyg. zwiększania dawki wg ChPL + 12 tyg.). Cykl zakończony 01.09.2026 — bez zaleceń na dziś.');
    expect(kartaZ([...LECZENIE.slice(0, 2), W('end', '2026-11-16', 7, 74, 162)]).tytul).toBe('Cykl zakończony — odpowiedź była wystarczająca wg ChPL');
  });

  describe('Włączenia brakuje przez dwie wersje wpisu — Karta nie radzi go dopisać', () => {
    const RADA = 'Dopisz je w otwartej wizycie: „Więcej” › „Dopisz Włączenie” — tylko z udokumentowaną masą i datą';
    it.each([
      ['nowsza wersja Kontynuacji jest Zakończeniem', [...LECZENIE, W('continue', '2026-11-30', 7, 73.6, 162)], 1, { weight: 77.4 }, { type: 'end' }, '10.08.2026'],
      ['nowsza wersja Włączenia ma rodzaj Kontynuacja', LECZENIE, 0, { weight: 80.4 }, { type: 'continue' }, '06.04.2026'],
      ['po takim Zakończeniu zostaje jeden wpis', LECZENIE, 1, { weight: 77.4 }, { type: 'end' }, '10.08.2026'],
    ])('%s', (_nazwa, leczenie, ktory, a, b, data) => {
      const k = kartaZ(leczenie, ktory, a, b);
      expect(k.tytul).toBe(`Ocena wstrzymana — dwie wersje wpisu z ${data}`);
      expect(k.karta.el.textContent).toContain(`Punktu „Włączenie” może brakować tylko dlatego, że wpis z ${data} ma dwie wersje. `
        + 'Najpierw wybierz prawidłową (przycisk „Wybierz wersję”)');
      expect(k.karta.el.textContent).not.toContain(RADA);
      expect(k.karta.el.textContent).not.toContain('„Dopisz Włączenie” (tylko');
      expect(k.karta.el.textContent).toContain('a dopiero potem dopisuj Włączenie.');
      expect(opis(k)).toMatch(/\(przycisk „Wybierz wersję”\)\.$/); // bez obietnicy oceny — nie wiadomo, czy wróci
    });

    it('wersję Zakończenie zna tylko zapis wizyty, a notatek wpisu nie ma — też bez rady', () => {
      const K = karta(), { D, nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
      const lista = D.zloz([...n, ...rownolegle(n, LECZENIE, 1, { weight: 77.4 }, { type: 'end' }).flat()], []).punkty;
      const k = zbuduj({ obesityTherapyPoints: lista }, n.filter((x) => D.odkoduj(x).entryId !== lista[1].id), { K });
      expect(k.tytul).toBe('Ocena wstrzymana — brakuje wersji wpisu z 10.08.2026');
      expect(k.karta.el.textContent).toContain('Punktu „Włączenie” może brakować tylko dlatego, że na tym urządzeniu nie ma jednej z wersji wpisu z 10.08.2026.');
      expect(k.karta.el.textContent).not.toContain(RADA);
    });

    it('Włączenia naprawdę brakuje: rada zostaje, także przy dwóch wersjach innego wpisu', () => {
      const bez = [LECZENIE[1], LECZENIE[2]];
      expect(kartaZ(bez).karta.el.textContent).toContain(RADA);
      // Zakończonego leczenia w Karcie nie da się uzupełnić: rada prowadzi do DocPro.
      const zakonczone = kartaZ([...bez, W('end', '2026-12-01', 7, 74, 162)]).karta.el.textContent;
      expect([zakonczone.includes('Dodaj go w monitorze DocPro (także wstecznie)'), zakonczone.includes('„Dopisz Włączenie”')]).toEqual([true, false]);
      const k = kartaZ(bez, 0, { weight: 77.4 }, { weight: 76.8 });
      expect(k.tytul).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
      expect(k.karta.el.textContent).toContain(RADA);
    });
  });

  it('drugie Włączenie tylko przez dwie wersje wpisu: „może wymagać uporządkowania”, bez „Popraw go w monitorze”', () => {
    const k = kartaZ(LECZENIE, 1, { weight: 77.4 }, { type: 'start' });
    expect(k.tytul).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
    const podsumowanie = tekst(k.karta.el.querySelector('.vilda-ob-note'));
    expect(podsumowanie).toMatch(/^Zapis cyklu może wymagać uporządkowania tylko dlatego, że wpis z 10\.08\.2026 ma dwie wersje\. Najpierw wybierz prawidłową/);
    const K = karta(), { nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
    const trzy = zbuduj({}, [...n, ...rownolegle(n, LECZENIE, 1, { weight: 77.4 }, { weight: 76.8 }, { type: 'start' }).flat()], { K });
    expect(tekst(trzy.karta.el.querySelector('.vilda-ob-note'))).toMatch(/^Zapis cyklu może wymagać uporządkowania tylko dlatego, że wpis z 10\.08\.2026 ma kilka wersji\. Najpierw/);
    const dwa = kartaZ([LECZENIE[0], { ...LECZENIE[1], type: 'start' }, LECZENIE[2]]);
    // Etap 6c: naprawdę dwa Włączenia — zamiast baneru stoi pasek porządkowania, a pole oceny na niego czeka.
    expect(dwa.karta.el.querySelector('.vilda-ob-note')).toBeNull();
    expect(tekst(dwa.karta.el.querySelector('.vdo-porzadek'))).toMatch(/^Wegovy włączono dwa razy: 06\.04\.2026 i 10\.08\.2026\./);
    expect([dwa.tytul, opis(dwa)]).toEqual(['Ocena wg ChPL wstrzymana', 'Policzy się po uporządkowaniu zapisu.']);
    // Do tego dwie wersje innego wpisu: stoi sam pasek „Wybierz wersję”, bez drugiego komunikatu.
    const oba = kartaZ([LECZENIE[0], LECZENIE[1], { ...LECZENIE[2], type: 'start' }], 1, { weight: 77.4 }, { weight: 76.8 });
    expect([pasek(oba).length, oba.karta.el.querySelector('.vilda-ob-note'), oba.karta.el.querySelector('.vdo-porzadek')]).toEqual([1, null, null]);
  });

  it('pasek stoi między nagłówkiem a zakładkami, więc widać go w każdym widoku; przycisk otwiera to samo okno, a po wyborze paska nie ma', () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const K = karta(), { D, nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
    const notatki = [...n, ...rownolegle(n, LECZENIE, 2, { weight: 74.4 }, { weight: 73.2 }).flat()];
    const k = zbuduj({}, notatki, { K }), dzieci = k.karta.el.children;
    const i = dzieci.findIndex((x) => x.classList.contains('vdo-wersje'));
    expect(dzieci.slice(0, i).map((x) => [x.className, x.hasAttribute('hidden')]), 'nagłówek i pusty komunikat „+ Kontynuacja”').toEqual([['vilda-gh-summary-head', false], ['vdo-msg', true]]);
    expect(dzieci[i].getAttribute('role')).toBe('status');
    expect(dzieci[i + 1].className).toContain('vilda-ko-seg');
    k.karta.zakladki.forEach((z) => { z.click(); expect([z.getAttribute('data-widok'), dzieci[i].hidden, dzieci[i].isConnected]).toEqual([z.getAttribute('data-widok'), false, k.karta.el.isConnected]); });
    pasek(k)[0].przycisk.click();
    vi.useRealTimers();
    expect(tekst(K.okno.document.body.querySelector('.vdo-dialog-title'))).toBe('Ten wpis ma dwie różne wersje');
    const s = D.zloz(notatki, []), x = s.konflikty[0], plan = D.planRozstrzygniecia(s, PID, x.entryId, x.liscie[0].id, { teraz: new Date(zegar + 60e3) });
    const po = zbuduj({}, [...notatki, ...plan.wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: v.zapisanoISO }))]);
    expect(pasek(po)).toEqual([]);
    expect(po.karta.linia).toContain('Odpowiedź wystarczająca — kontynuować leczenie');
  });
  /** Karta po równoległych zmianach wpisu z 16.11.2026 na tylu urządzeniach, ile jest `zmiany`. */
  function kartaPo(...zmiany) {
    const K = karta(), { nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
    return zbuduj({}, [...n, ...rownolegle(n, LECZENIE, 2, ...zmiany).flat()], { K });
  }
  const zdania = (...zmiany) => pasek(kartaPo(...zmiany)).map((x) => x.zdanie);
  it('trzy różne wersje i ta sama poprawka z dwóch urządzeń: pasek liczy wersje różne, każdą raz', () => {
    expect(zdania({ weight: 74.4 }, { weight: 73.2 }, { weight: 78 })).toEqual(['Wpis z 16.11.2026 ma trzy różne wersje: 74,4 kg, 73,2 kg i 78 kg.']);
    expect(zdania({ weight: 74.4 }, { weight: 74.4 }, { weight: 73.2 })).toEqual(['Wpis z 16.11.2026 ma dwie różne wersje: 74,4 kg i 73,2 kg.']);
    expect(zdania({ weight: 74.4 }, { weight: 74.4 })).toEqual([]);
    expect(zdania(null, { weight: 78.4 })).toEqual(['Wpis z 16.11.2026 ma dwie różne wersje: jedna usunięta, druga 78,4 kg.']);
    expect(zdania({ comment: 'kontrola' }, { comment: 'po infekcji' })).toEqual(['Wpis z 16.11.2026 ma dwie różne wersje — różny komentarz.']);
  });
  // Pasek mówi, czym różni się każda z wersji: przy trzech dwie bywają takie same we wszystkich wymienionych wartościach.
  it.each([
    ['trzecia różni się tylko komentarzem', [{ weight: 74.1 }, { weight: 74.4 }, { weight: 74.4, comment: 'kontrola' }], ': 74,1 kg i 74,4 kg; różny komentarz.'],
    ['trzecia różni się tylko źródłem', [{ weight: 74.1 }, { weight: 74.4 }, { weight: 74.4, weightSource: 'pacjent' }], ': 74,1 kg i 74,4 kg; różne źródło pomiaru.'],
    ['trzecia różni się tylko wiekiem', [{ dateISO: '2026-11-17' }, { ageMonths: 6 }, { ageMonths: 8 }], ' — data: 17.11.2026 i 16.11.2026; różny wiek.'],
    ['usunięta i dwie poprawki', [null, { weight: 74.4 }, { weight: 73.2 }], ': 74,4 kg i 73,2 kg; jedna wersja usunięta.'],
    ['usunięta i dwie z innym komentarzem', [null, { comment: 'kontrola' }, { comment: 'po infekcji' }], ' — różny komentarz; jedna wersja usunięta.'],
  ])('trzy różne wersje, %s: pasek i ocena mówią to samo', (_nazwa, zmiany, koniec) => {
    expect(zdania(...zmiany)).toEqual([`Wpis z 16.11.2026 ma trzy różne wersje${koniec}`]);
    const k = kartaPo(...zmiany), data = koniec.includes('17.11') ? k.tytul.slice(-10) : '16.11.2026';
    expect(k.tytul).toBe(`Ocena wstrzymana — kilka wersji wpisu z ${data}`);
    expect(opis(k)).toContain(`równolegle na kilku urządzeniach albo w kilku kartach (${koniec.replace(/^(: | — )|\.$/g, '')}).`);
  });
  it('dawka i wiek kończą się kropką („tydz.”, „mies.”): zdanie na pasku ma jedną', () => {
    expect(zdania({ dose: '2,4 mg / tydz.' }, { dose: '1,7 mg / tydz.' })).toEqual(['Wpis z 16.11.2026 ma dwie różne wersje — dawka: 2,4 mg / tydz. i 1,7 mg / tydz.']);
    expect(zdania({ ageMonths: 6 }, { ageMonths: 8 })).toEqual(['Wpis z 16.11.2026 ma dwie różne wersje — wiek: 13 l. 6 mies. i 13 l. 8 mies.']);
  });

  // Makieta K1: „żeby nikt nie porównał niepewnej liczby z progiem”. „Analiza” zachowuje „Redukcję BMI/masy … od włączenia”, więc próg znika i tam.
  describe('gdy ocena czeka, Karta nie zestawia redukcji z progiem', () => {
    const dorosly = (type, dateISO, mies, weight) => W(type, dateISO, mies, weight, 170, { ageYears: 40, ...SAXENDA, dose: '3,0 mg' });
    const DOROSLY = [dorosly('start', '2026-02-02', 1, 100), dorosly('continue', '2026-06-22', 5, 94)];
    const zProgiem = (k) => ({ pasek: k.paski[0].czesci.filter((x) => /%/.test(x)), przeglad: k.karta.kafelki.filter((x) => /próg ChPL|ocena:/.test(x.sub)).map((x) => x.k),
      analiza: ['Redukcja do oceny', 'Próg ChPL'].filter((x) => kafelPanelu(k, x)) });
    it.each([
      ['dziecko (BMI)', LECZENIE, 2, { weight: 74.4 }, { weight: 73.2 }, 'BMI −9,8%', 'BMI'],
      ['dorosły (masa ciała)', DOROSLY, 1, { weight: 94.2 }, { weight: 96.4 }, 'masa −6,0%', 'Masa'],
    ])('%s: dwie wersje i brakująca wersja', (_nazwa, leczenie, ktory, a, b, redukcja, kafelek) => {
      expect(zProgiem(kartaZ(leczenie))).toEqual({ pasek: [redukcja], przeglad: [kafelek], analiza: ['Redukcja do oceny', 'Próg ChPL'] });
      for (const k of [kartaZ(leczenie, ktory, a, b), kartaZ(leczenie, ktory, b)]) {
        expect(k.tytul).toMatch(/^Ocena wstrzymana — /);
        expect(zProgiem(k)).toEqual({ pasek: [], przeglad: [], analiza: [] });
        expect(k.paski[0].pigulka, 'pasek leczenia bez pigułki oceny').toBeNull();
      }
    });
    it('dwie wersje, od których ocena nie zależy: liczby i ocena bez zmian', () => {
      const k = kartaZ(LECZENIE, 1, { weight: 77.4 }, { weight: 76.8 });
      expect(pasek(k)).toHaveLength(1);
      expect(k.karta.linia).toContain('Odpowiedź wystarczająca — kontynuować leczenie');
      expect(zProgiem(k)).toEqual(zProgiem(kartaZ(LECZENIE)));
    });
  });

  describe('wersja, której nie ma na tym urządzeniu: dopisek przy wpisie, bez paska i bez wyboru', () => {
    const dopiski = (k) => wiersze(k).flatMap((x) => x.querySelectorAll('.vdo-dop').map((p) => `${x.getAttribute('data-date')}: ${tekst(p)}`));
    const POCZATEK = 'Na tym urządzeniu brakuje innej wersji tego wpisu', KONIEC = 'Zwykle dociera z synchronizacją. Jeżeli się nie pojawi, sprawdź wpis i zapisz go';
    it.each([
      ['masa', 2, { weight: 78 }, `2026-11-16: ${POCZATEK} (78 kg w zapisie wizyty). ${KONIEC}, nawet bez zmian. Wtedy ocena policzy się sama.`],
      ['inne pole', 2, { height: 158 }, `2026-11-16: ${POCZATEK} (w zapisie wizyty — wzrost: 158 cm). ${KONIEC}, nawet bez zmian. Wtedy ocena policzy się sama.`],
      ['ta sama dawka inaczej zapisana', 2, { dose: '2.4 mg' }, `2026-11-16: ${POCZATEK} (w zapisie wizyty — różny sposób zapisu). ${KONIEC}, nawet bez zmian. Wtedy ocena policzy się sama.`],
      ['Włączenie poprawia się tak samo', 0, { weight: 82 }, `2026-04-06: ${POCZATEK} (82 kg w zapisie wizyty). ${KONIEC}, nawet bez zmian. Wtedy ocena policzy się sama.`],
      ['wpis sprzed okna — ocena nie czeka', 1, { weight: 76.8 }, `2026-08-10: ${POCZATEK} (76,8 kg w zapisie wizyty). ${KONIEC}, nawet bez zmian.`],
    ])('%s', (_nazwa, ktory, zmiana, oczekiwane) => {
      const k = kartaZ(LECZENIE, ktory, zmiana);
      expect(dopiski(k)).toEqual([oczekiwane]);
      expect(k.tytul.startsWith('Ocena wstrzymana — brakuje wersji wpisu')).toBe(oczekiwane.endsWith('policzy się sama.'));
      expect(pasek(k)).toEqual([]);
      expect(k.r.tresc.textContent).not.toContain('Wybierz wersję');
    });
    it('treści drugiej wersji nie zna nikt na tym urządzeniu: „przy zapisie wizyty miał dwie”', () => {
      const K = karta(), { D, nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
      const lista = D.zloz([...n, ...rownolegle(n, LECZENIE, 2, { weight: 77.4 }, { weight: 74 }).flat()], []).punkty;
      const k = zbuduj({ obesityTherapyPoints: lista }, n.filter((x) => D.odkoduj(x).entryId !== lista[2].id), { K });
      expect(dopiski(k)).toEqual([`2026-11-16: ${POCZATEK} (przy zapisie wizyty miał dwie). ${KONIEC}, nawet bez zmian. Wtedy ocena policzy się sama.`]);
    });
    it('ocena czeka na inny wpis: dopisek bez obietnicy „policzy się sama”', () => {
      const K = karta(), { D, nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
      const [brak] = rownolegle(n, LECZENIE, 1, { weight: 76.8 }), dwie = rownolegle(n, LECZENIE, 2, { weight: 74.4 }, { weight: 73.2 }).flat();
      const k = zbuduj({ obesityTherapyPoints: D.zloz([...n, ...brak], []).punkty }, [...n, ...dwie], { K });
      expect(k.tytul).toBe('Ocena wstrzymana — dwie wersje wpisu z 16.11.2026');
      expect(dopiski(k)).toEqual([`2026-08-10: ${POCZATEK} (76,8 kg w zapisie wizyty). ${KONIEC}, nawet bez zmian.`]);
    });
    it('przy dwóch wersjach na tym urządzeniu jest wybór, a nie dopisek', () => {
      expect(dopiski(kartaZ(LECZENIE, 2, { weight: 74.4 }, { weight: 73.2 }))).toEqual([]);
    });
  });

  describe('„Połączone powtórki” i „Możliwa powtórka” (makieta K3)', () => {
    /** Powtórka z wcześniejszej wersji aplikacji: ten sam wpis przeniesiony drugi raz z zapisu wizyty, z `inaczej` po poprawce. */
    function zPowtorka(leczenie, ktory, inaczej = {}) {
      const K = karta(), { D, nowe } = dziennik(K), n = nowe(leczenie), p = D.zloz(n, []).punkty[ktory];
      zegar += 60e3;
      const iso = new Date(zegar).toISOString();
      const kopia = D.planMigracji({ niezmigrowane: [{ id: String(p.id), punkt: { ...p, ...inaczej } }] }, PID).map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: iso, updatedAtISO: iso }));
      return { K, D, n, notatki: [...n, ...kopia], entryId: D.odkoduj(kopia[0]).entryId };
    }
    const dol = (k) => k.karta.widok('wpisy').querySelectorAll('.vdo-more');
    const dopiski = (k) => wiersze(k).flatMap((x) => x.querySelectorAll('.vdo-dop').map((p) => `${x.getAttribute('data-date')}: ${tekst(p)}`));

    it('powtórka liczy się raz: lista, liczba wpisów i ocena jak bez niej; na dole zwinięte „Połączone powtórki (1)”', () => {
      const { K, notatki } = zPowtorka(LECZENIE, 2), k = zbuduj({}, notatki, { K }), bez = kartaZ(LECZENIE);
      k.karta.zakladki[1].click();
      expect(k.karta.przelacznik).toEqual(['Przegląd', 'Wpisy (3)', 'Analiza']);
      expect([k.karta.linia, k.paski[0].wartosci, wiersze(k).map((x) => x.textContent)]).toEqual([bez.karta.linia, bez.paski[0].wartosci, wiersze(bez).map((x) => x.textContent)]);
      expect(dol(k).map((b) => [tekst(b), b.getAttribute('aria-expanded')])).toEqual([['Połączone powtórki (1) ▾', 'false']]);
      expect(dol(bez)).toEqual([]);
      dol(k)[0].click();
      const po = { ...k, karta: kartaOtylosci(k.r.tresc) };
      expect(po.karta.wybrany, 'rozwinięcie zostawia lekarza we „Wpisach”').toBe('wpisy');
      expect(dol(po).map((b) => [tekst(b), b.getAttribute('aria-expanded')])).toEqual([['Połączone powtórki (1) ▴', 'true']]);
      const lista = po.karta.widok('wpisy').querySelectorAll('.vdo-list-copies .vdo-item');
      expect(lista.map(tekst)).toEqual(['16.11.2026 · Kontynuacja · 74 kg gabinetZapisana drugi raz przy synchronizacji. Liczy się raz, jako wpis z 16.11.2026. Żaden zapis nie został usunięty.']);
      expect(lista[0].querySelectorAll('button'), 'tylko do sprawdzenia').toHaveLength(0);
      dol(po)[0].click();
      expect(k.r.tresc.querySelectorAll('.vdo-list-copies')).toHaveLength(0);
    });

    it('usunięty wpis z dołączoną powtórką: na dole tylko „Usunięte wpisy”; obie listy rozwijają się osobno', () => {
      const { K, D, notatki } = zPowtorka(LECZENIE, 2);
      const usun = (n, entryId) => { zegar += 60e3; return [...n, ...D.planUsuniecia(D.zloz(n, []), PID, entryId, { teraz: new Date(zegar) }).wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: v.zapisanoISO }))]; };
      const wpisy = D.zloz(notatki, []).wpisy;
      const bezPowtorki = zbuduj({}, usun(notatki, wpisy[2].entryId), { K });
      expect([bezPowtorki.karta.przelacznik[1], ...dol(bezPowtorki).map(tekst)]).toEqual(['Wpisy (2)', 'Usunięte wpisy (1) ▾']);
      const K2 = karta(), obie = zbuduj({}, usun(notatki, wpisy[1].entryId), { K: K2 });
      const stany = () => obie.r.tresc.querySelectorAll('.vdo-more').map((b) => `${tekst(b)} ${b.getAttribute('aria-expanded')}`);
      expect(stany()).toEqual(['Usunięte wpisy (1) ▾ false', 'Połączone powtórki (1) ▾ false']);
      dol(obie)[1].click();
      expect(stany()).toEqual(['Usunięte wpisy (1) ▾ false', 'Połączone powtórki (1) ▴ true']);
      expect(['.vdo-list-deleted', '.vdo-list-copies'].map((x) => obie.r.tresc.querySelectorAll(x).length)).toEqual([0, 1]);
    });

    it('powtórka usunięta wcześniej w osobnym wierszu: lista mówi, że ją usunięto, a wpis zostaje', () => {
      const { K, D, notatki, entryId } = zPowtorka(LECZENIE, 2);
      const sama = D.zloz(notatki.filter((x) => D.odkoduj(x).entryId === entryId), []);
      const us = D.planUsuniecia(sama, PID, entryId, { teraz: new Date(zegar + 60e3) }); // wcześniejsza wersja aplikacji zastępowała tylko ten wiersz
      const k = zbuduj({}, [...notatki, ...us.wersje.map((v) => ({ ...D.zakoduj(PID, { ...v, parents: [entryId] }), createdAtISO: v.zapisanoISO }))], { K });
      expect(wiersze(k)).toHaveLength(3);
      dol(k)[0].click();
      expect(k.r.tresc.querySelectorAll('.vdo-list-copies .vdo-item').map(tekst)).toEqual(['16.11.2026 · Kontynuacja · 74 kg gabinetZapisana drugi raz przy synchronizacji, potem usunięta. Liczy się wpis z 16.11.2026.']);
    });

    it('powtórka z inną datą zostaje osobnym wpisem z dopiskiem; po usunięciu jednego z nich dopisku nie ma', () => {
      const { K, D, notatki, entryId } = zPowtorka(LECZENIE, 2, { dateISO: '2026-11-17' });
      const k = zbuduj({}, notatki, { K });
      expect(k.karta.przelacznik[1]).toBe('Wpisy (4)');
      expect(dopiski(k)).toEqual(['2026-11-17: Możliwa powtórka wpisu z 16.11.2026. Jeśli to ten sam wpis, zostaw tylko jeden.']);
      expect(dol(k), 'nic nie połączono').toEqual([]);
      const s = D.zloz(notatki, []);
      for (const id of [entryId, s.wpisy[2].entryId]) {
        const us = D.planUsuniecia(s, PID, id, { teraz: new Date(zegar + 60e3) });
        const po = zbuduj({}, [...notatki, ...us.wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: v.zapisanoISO }))]);
        expect(dopiski(po)).toEqual([]);
        expect(po.karta.przelacznik[1]).toBe('Wpisy (3)');
      }
    });

    it('możliwa powtórka Włączenia: ten sam dopisek co przy Kontynuacji, bez odsyłania do DocPro', () => {
      const { K, notatki } = zPowtorka(LECZENIE, 0, { dateISO: '2026-04-07' });
      expect(dopiski(zbuduj({}, notatki, { K }))).toEqual(['2026-04-07: Możliwa powtórka wpisu z 06.04.2026. Jeśli to ten sam wpis, zostaw tylko jeden.']);
    });

    // Punkt dodany w DocPro, gdy dawna wersja aplikacji zapisała go dwa razy pod różnymi numerami: aplikacja nie wie, że to jedno.
    it('dwa wpisy bez wspólnego pochodzenia, ale z tą samą datą, rodzajem, masą i wzrostem — też z dopiskiem, a lista i ocena bez zmian', () => {
      const dwa = [...LECZENIE, { ...LECZENIE[2], comment: 'drugi zapis' }];
      const k = kartaZ(dwa);
      expect(k.karta.przelacznik[1]).toBe('Wpisy (4)');
      expect(dopiski(k)).toEqual(['2026-11-16: Możliwa powtórka wpisu z 16.11.2026. Jeśli to ten sam wpis, zostaw tylko jeden.']);
      expect(k.karta.linia).toBe(kartaZ(LECZENIE).karta.linia);
      for (const inny of [{ weight: 74.1 }, { height: 161.9 }, { type: 'end' }, { dateISO: '2026-11-17' }]) expect(dopiski(kartaZ([...LECZENIE, { ...LECZENIE[2], ...inny }])), JSON.stringify(inny)).toEqual([]);
    });
  });

  describe('„Wpisy”: wpis, do którego odsyła Karta, jest zawsze na liście', () => {
    const SIEDEM = [W('start', '2026-02-02', 0, 84, 160), ...['2026-03-02', '2026-04-13', '2026-05-25', '2026-07-06', '2026-08-17', '2026-10-26']
      .map((d, i) => W('continue', d, i + 1, 83 - i, 160.5))];
    it('dwie wersje Włączenia sprzed siedmiu wpisów: wiersz z „Wybierz wersję” stoi pod pięcioma najnowszymi', () => {
      const k = kartaZ(SIEDEM, 0, { weight: 84.4 }, { weight: 78 });
      expect(k.tytul).toBe('Ocena wstrzymana — dwie wersje wpisu z 02.02.2026');
      expect(wiersze(k).map((x) => x.getAttribute('data-date'))).toEqual(['2026-10-26', '2026-08-17', '2026-07-06', '2026-05-25', '2026-04-13', '2026-02-02']);
      expect(wiersze(k)[5].querySelector('.vdo-szcz').querySelectorAll('button').map(tekst)).toEqual(['Wybierz wersję']);
      expect(tekst(wiersze(k)[5].querySelector('.vdo-spor'))).toBe('dwie wersje');
      expect(tekst(k.karta.widok('wpisy').querySelector('.vdo-more'))).toBe('Pokaż wszystkie wpisy (7) ▾');
    });
    it('tak samo wpis, którego wersji brakuje; bez nich — pięć najnowszych i Włączenie', () => {
      const daty = (k) => wiersze(k).map((x) => x.getAttribute('data-date'));
      const PIEC = ['2026-10-26', '2026-08-17', '2026-07-06', '2026-05-25', '2026-04-13'];
      expect(daty(kartaZ(SIEDEM))).toEqual([...PIEC, '2026-02-02']);
      expect(daty(kartaZ(SIEDEM, 0, { weight: 78 }))).toEqual([...PIEC, '2026-02-02']);
      // Szósty od góry, więc poza skrótem: na liście jest tylko dlatego, że brakuje jego wersji.
      const brakuje = kartaZ(SIEDEM, 1, { weight: 78 });
      expect(daty(brakuje)).toEqual([...PIEC, '2026-03-02', '2026-02-02']);
      expect(wiersze(brakuje).map((x) => x.querySelectorAll('.vdo-tag').map(tekst).join())).toEqual(['', '', '', '', '', 'brakuje innej wersji', '']);
    });
  });

  describe('okno „Wybierz wersję”', () => {
    beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout'] }); });
    afterEach(() => { vi.useRealTimers(); });
    function oknoWyboru(k) {
      wiersze(k).flatMap((x) => x.querySelectorAll('button')).find((b) => tekst(b) === 'Wybierz wersję').click();
      const okno = k.K.okno.document.body.querySelector('.vdo-dialog');
      const wersje = okno.querySelectorAll('.vdo-version').map((s) => {
        const dt = s.querySelectorAll('dt').map(tekst), dd = s.querySelectorAll('dd');
        return { kto: tekst(s.querySelector('.vdo-version-h')), pola: Object.fromEntries(dt.map((t, i) => [t, tekst(dd[i])])), rozne: dt.filter((_t, i) => dd[i].classList.contains('vdo-diff')) };
      });
      return { okno, wersje };
    }
    const zOknem = (k, K) => ({ ...k, K });

    it('wersje różne tylko rodzajem i lekiem widać jako różne; okno mówi, że nic nie zniknęło, a stan pokazuje tylko, gdy się różni', () => {
      const K = karta(), { nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
      const k = zOknem(zbuduj({ name: 'Testowa Zuzanna' }, [...n, ...rownolegle(n, LECZENIE, 1, { ...SAXENDA }, { type: 'end' }).flat()], { K }), K);
      const { okno, wersje } = oknoWyboru(k);
      expect(wersje.map((v) => [v.pola.Rodzaj, v.pola.Lek])).toEqual([['Kontynuacja', 'Saxenda'], ['Zakończenie', 'Wegovy']]);
      expect(wersje.map((v) => v.rozne)).toEqual([['Rodzaj', 'Lek'], ['Rodzaj', 'Lek']]);
      expect(tekst(okno.querySelector('.vdo-dialog-title'))).toBe('Ten wpis ma dwie różne wersje');
      expect(tekst(okno.querySelector('.vdo-dialog-sub'))).toBe('Testowa Zuzanna · wpis z 10.08.2026');
      expect(tekst(okno.querySelector('.vdo-note'))).toBe('Żadna wersja nie zniknęła. Wybierz, która jest prawidłowa.');
      expect(okno.textContent).toContain('Różnice są zaznaczone. Odrzucona wersja pozostaje zapisana w danych pacjenta.');
      expect(wersje.map((v) => Object.keys(v.pola)), 'bez „Stan” i „Wiek”, bo są jednakowe').toEqual(Array(2).fill(['Rodzaj', 'Lek', 'Masa', 'Wzrost', 'Data pomiaru', 'Dawka', 'Komentarz']));
    });

    it.each([
      ['ta sama zmiana z dwóch urządzeń i jedna inna', [{ weight: 74.4 }, { weight: 74.4 }, { weight: 73.2 }], 'dwie różne wersje', 2, 'Wpis poprawiony na dwóch urządzeniach albo w dwóch kartach.', 'Odrzucona wersja pozostaje zapisana'],
      ['trzy różne', [{ weight: 74.4 }, { weight: 73.2 }, { weight: 78 }], 'trzy różne wersje', 3, 'Wpis poprawiony na kilku urządzeniach albo w kilku kartach.', 'Odrzucone wersje pozostają zapisane'],
      ['pięć różnych', [70, 71, 72, 73, 75].map((weight) => ({ weight })), '5 różnych wersji', 5, 'Wpis poprawiony na kilku urządzeniach albo w kilku kartach.', 'Odrzucone wersje pozostają zapisane'],
    ])('%s: pasek, wpis i okno liczą tak samo', (_nazwa, zmiany, ile, wersji, przyWpisie, pod) => {
      const K = karta(), { nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
      const k = zOknem(zbuduj({}, [...n, ...rownolegle(n, LECZENIE, 2, ...zmiany).flat()], { K }), K);
      expect(pasek(k)[0].zdanie).toContain(` ma ${ile}: `);
      expect(tekst(wiersze(k)[0].querySelector('.vdo-conflict-t'))).toBe(przyWpisie);
      expect(tekst(wiersze(k)[0].querySelector('.vdo-spor'))).toBe(wersji > 2 ? 'kilka wersji' : 'dwie wersje');
      const { okno, wersje } = oknoWyboru(k);
      expect(tekst(okno.querySelector('.vdo-dialog-title'))).toBe(`Ten wpis ma ${ile}`);
      expect(wersje).toHaveLength(wersji);
      expect(okno.textContent).toContain(`Różnice są zaznaczone. ${pod} w danych pacjenta.`);
    });

    // Po wyborze ocena nie czeka już na wersję, której tu nie ma, więc lekarz musi o niej wiedzieć, zanim wybierze.
    it('dwie wersje na urządzeniu i jeszcze inna w zapisie wizyty: mówi o niej wpis i okno; gdy dotrze po wyborze, Karta pyta jeszcze raz', () => {
      const K = karta(), { D, nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
      const [a, b, c] = rownolegle(n, LECZENIE, 2, { weight: 74.4 }, { weight: 73.2 }, { weight: 78 });
      const wizyta = { obesityTherapyPoints: D.zloz([...n, ...c], []).punkty }, notatki = [...n, ...a, ...b];
      const k = zOknem(zbuduj(wizyta, notatki, { K }), K);
      const O_TRZECIEJ = 'W zapisie wizyty jest jeszcze inna wersja tego wpisu (78 kg), której nie ma na tym urządzeniu.';
      expect(pasek(k)[0].zdanie).toBe('Wpis z 16.11.2026 ma dwie różne wersje: 74,4 kg i 73,2 kg.');
      expect(wiersze(k)[0].querySelectorAll('.vdo-dop').map(tekst)).toEqual([O_TRZECIEJ]);
      const { okno, wersje } = oknoWyboru(k);
      expect(wersje).toHaveLength(2);
      expect(tekst(okno.querySelector('.vdo-note')), 'bez „Żadna wersja nie zniknęła”').toBe('Wybierz, która jest prawidłowa.');
      expect(okno.querySelectorAll('.vdo-hint').map(tekst)).toContain(`${O_TRZECIEJ} Zwykle dociera z synchronizacją. Z wyborem możesz na nią poczekać.`);
      const s = D.zloz(notatki, wizyta.obesityTherapyPoints), x = s.konflikty[0];
      const plan = D.planRozstrzygniecia(s, PID, x.entryId, x.liscie[0], { teraz: new Date(zegar + 60e3) });
      const decyzja = plan.wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: v.zapisanoISO }));
      const po = zbuduj(wizyta, [...notatki, ...decyzja]);
      expect([pasek(po), po.r.tresc.querySelectorAll('.vdo-dop').map(tekst)]).toEqual([[], []]);
      expect(po.tytul).toBe('Odpowiedź wystarczająca — kontynuować leczenie');
      const dotarla = zbuduj(wizyta, [...notatki, ...c, ...decyzja]);
      expect(pasek(dotarla).map((x) => x.zdanie)).toEqual(['Wpis z 16.11.2026 ma dwie różne wersje: 78 kg i 74,4 kg.']);
      expect(dotarla.tytul).toBe('Ocena wstrzymana — dwie wersje wpisu z 16.11.2026');
    });
    it('dwie wersje na urządzeniu, a treści trzeciej nikt tu nie zna: zdanie bez liczb', () => {
      const K = karta(), { D, nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
      const [a, b, c, d] = rownolegle(n, LECZENIE, 2, { weight: 74.4 }, { weight: 73.2 }, { weight: 78 }, { weight: 79 });
      const lista = D.zloz([...n, ...c, ...d], []).punkty.map((p) => (p.dziennik && p.dziennik.inne ? { ...p, dziennik: { ...p.dziennik, inne: p.dziennik.inne.map((v) => (typeof v === 'string' ? v : { ...v, punkt: undefined, dane: undefined })) } } : p));
      const k = zOknem(zbuduj({ obesityTherapyPoints: lista }, [...n, ...a, ...b], { K }), K);
      const dop = wiersze(k)[0].querySelectorAll('.vdo-dop').map(tekst);
      expect(dop).toHaveLength(1);
      expect(dop[0]).toMatch(/^(W zapisie wizyty jest jeszcze inna wersja tego wpisu \(.+\)|Przy zapisie wizyty ten wpis miał jeszcze inną wersję), której nie ma na tym urządzeniu\.$/);
    });

    it('wersja znana tylko z zapisu wizyty jest tak podpisana', () => {
      // Tu wpis usunięto, a zapis wizyty z drugiego urządzenia zna jego późniejszą poprawkę.
      const K = karta(), { D, nowe, rownolegle } = dziennik(K), n = nowe(LECZENIE);
      const [usuniety, poprawka] = rownolegle(n, LECZENIE, 2, null, { weight: 78.4 });
      const k = zOknem(zbuduj({ obesityTherapyPoints: D.zloz([...n, ...poprawka], []).punkty }, [...n, ...usuniety], { K }), K);
      expect(k.tytul).toBe('Ocena wstrzymana — dwie wersje wpisu z 16.11.2026');
      expect(opis(k)).toMatch(/^Wpis zmieniono równolegle na dwóch urządzeniach albo w dwóch kartach \(jedna usunięta, druga 78,4 kg\)\./);
      const { wersje } = oknoWyboru(k);
      expect(wersje.map((v) => [v.kto.replace(/ · .*/, ''), v.pola.Stan]).sort()).toEqual([['Komputer', 'usunięty'], ['Zapis wizyty', 'w dzienniku']]);
    });

    const dwie = (leczenie, ktory, a, b) => { const K = karta(), { nowe, rownolegle } = dziennik(K), n = nowe(leczenie); return zOknem(zbuduj({}, [...n, ...rownolegle(n, leczenie, ktory, a, b).flat()], { K }), K); };

    // Od wieku przy Włączeniu zależy kryterium ChPL (12–17 l. albo dorośli), a w DocPro wiek jest osobnym polem.
    it('wersje różne tylko wiekiem: Karta i okno pokazują wiek', () => {
      const S = (type, dateISO, mies, weight, height, ageYears = 18) => W(type, dateISO, mies, weight, height, { ageYears, ...SAXENDA, dose: '3,0 mg' });
      const L = [S('start', '2026-03-10', 0, 100, 175), S('continue', '2026-05-18', 2, 97.5, 175), S('continue', '2026-09-14', 5, 95.5, 175.4)];
      const k = dwie(L, 0, { ageYears: 17, ageMonths: 11 }, {});
      expect(k.tytul).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.03.2026');
      expect(opis(k)).toContain('(wiek: 17 l. 11 mies. i 18 l. 0 mies.)');
      const { okno, wersje } = oknoWyboru(k);
      expect(wersje.map((v) => [v.pola.Wiek, v.rozne])).toEqual([['17 l. 11 mies.', ['Wiek']], ['18 l. 0 mies.', ['Wiek']]]);
      expect(okno.textContent).toContain('Różnice są zaznaczone.');
      // wybór zmienia kryterium, więc i ocenę
      expect([{ ageYears: 17, ageMonths: 11 }, {}].map((z) => kartaZ([{ ...L[0], ...z }, L[1], L[2]]).tytul))
        .toEqual(['Odpowiedź wystarczająca — kontynuować leczenie', 'Odpowiedź niewystarczająca — wg ChPL odstawić']);
    });
    it('inna data i inny wiek: zdanie mówi o dacie, okno zaznacza oba; brakująca wersja — z nazwą pola', () => {
      const k = dwie(LECZENIE, 0, { dateISO: '2026-03-02', ageYears: 12, ageMonths: 11 }, {});
      expect(opis(k)).toContain('(data: 02.03.2026 i 06.04.2026)');
      expect(oknoWyboru(k).wersje.map((v) => v.rozne)).toEqual([['Data pomiaru', 'Wiek'], ['Data pomiaru', 'Wiek']]);
      expect(opis(kartaZ(LECZENIE, 0, { ageYears: 12, ageMonths: 11 }))).toContain('jest inna wersja tego wpisu (wiek: 12 l. 11 mies.), której');
    });

    it('ta sama dawka zapisana „2.4 mg” i „2,4 mg”: bez „różne źródło” i bez „Różnice są zaznaczone”', () => {
      const k = dwie(LECZENIE, 2, { dose: '2.4 mg' }, {});
      expect(opis(k)).toContain('(różny sposób zapisu)');
      const { okno, wersje } = oknoWyboru(k);
      expect(wersje.map((v) => v.rozne)).toEqual([[], []]);
      expect(okno.textContent).not.toContain('Różnice są zaznaczone');
      expect(okno.textContent).toContain('Wersje różnią się tylko sposobem zapisu');
      expect(['2.4 mg', '2,4 mg'].map((dose) => kartaZ([LECZENIE[0], LECZENIE[1], { ...LECZENIE[2], dose }]).tytul)).toEqual(Array(2).fill('Odpowiedź wystarczająca — kontynuować leczenie'));
    });
    // Masa z pola tekstowego nie jest zaokrąglana, a 0,04 kg potrafi przesunąć wynik przez próg: różnicę musi być widać.
    it('masa różna o mniej niż 0,1 kg: Karta i okno pokazują różnicę', () => {
      const S = (type, dateISO, mies, weight) => W(type, dateISO, mies, weight, 170, { ageYears: 40, ...SAXENDA, dose: '3,0 mg' });
      const L = [S('start', '2026-02-02', 1, 100), S('continue', '2026-06-22', 5, 95.4)];
      expect([95.04, 95].map((m) => kartaZ([L[0], { ...L[1], weight: m }]).tytul))
        .toEqual(['Odpowiedź niewystarczająca — wg ChPL odstawić', 'Odpowiedź wystarczająca — kontynuować leczenie']);
      const k = dwie(L, 1, { weight: 95.04 }, { weight: 95 });
      expect(opis(k)).toContain('(95,04 kg i 95 kg)');
      const { wersje } = oknoWyboru(k);
      expect(wersje.map((v) => [v.pola.Masa, v.rozne])).toEqual([['95,04 kg · gabinet', ['Masa']], ['95 kg · gabinet', ['Masa']]]);
      expect(wersje[0].pola, 'wiek widać tylko wtedy, gdy się różni').not.toHaveProperty('Wiek');
    });
    it('źródło wzrostu: zdanie jak dotąd', () => {
      expect(opis(dwie(LECZENIE, 2, { heightSource: 'pacjent' }, {}))).toContain('(różne źródło pomiaru)');
    });

    it('tytuł okna dla dawnego wpisu bez daty', () => {
      const K = karta(), { D } = dziennik(K);
      const nad = { id: '1611111111111-aaaaa', bmi: 31 }, PKT = [{ ...LECZENIE[0], ...nad, dateISO: '' }, { ...LECZENIE[1], ...nad, id: '1611111111112-bbbbb', dateISO: '' }];
      const zapis = (plan) => { zegar += 60e3; const t = new Date(zegar).toISOString(); return plan.wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: t, updatedAtISO: t })); };
      const n = zapis({ wersje: D.planMigracji(D.zloz([], PKT), PID) }), s = D.zloz(n, PKT), x = s.wpisy[1], teraz = () => ({ teraz: new Date(zegar) });
      const popr = zapis(D.planPoprawki(s, PID, x.entryId, { ...x.biezaca.dane, dateISO: '2026-08-10' }, teraz()));
      const us = zapis(D.planUsuniecia(s, PID, x.entryId, teraz())), prz = zapis(D.planPrzywrocenia(D.zloz([...n, ...us], PKT), PID, x.entryId, teraz()));
      const k = zOknem(zbuduj({ obesityTherapyPoints: PKT }, [...n, ...popr, ...us, ...prz], { K }), K);
      expect(tekst(oknoWyboru(k).okno.querySelector('.vdo-dialog-sub'))).toBe('wpis bez daty');
      expect(pasek(k).map((x) => x.zdanie)).toEqual(['Wpis bez daty ma dwie różne wersje — data: 10.08.2026 i brak.']);
    });

    // „Scal pacjentów” potrafi złożyć listę z dwoma punktami o tym samym numerze i różnej masie; notatek jeszcze nie ma.
    it.each([[74, 0], [78, 1]])('dwie wersje z zapisu wizyty pod tym samym numerem: „Zostaw tę wersję” zapisuje klikniętą (%s kg)', async (masa, ktora) => {
      const K = karta(), { D, nowe } = dziennik(K), zapisane = [];
      K.okno.VildaVault = { listPatientNotesForPatient: async () => [], savePatientNoteOnce: async (n) => { zapisane.push(D.odkoduj(n)); return { saved: true }; } };
      const p = D.zloz(nowe([LECZENIE[2]]), []).punkty[0], start = D.zloz(nowe([LECZENIE[0]]), []).punkty[0];
      const k = zOknem(zbuduj({ obesityTherapyPoints: [start, p, { ...p, weight: 78 }] }, [], { K }), K);
      expect(k.tytul, 'ocena czeka, bo od wyboru zależy wynik').toBe('Ocena wstrzymana — dwie wersje wpisu z 16.11.2026');
      K.okno.document.removeEventListener = () => {}; // atrapa go nie ma, a potrzebuje go zamknięcie okna
      const { okno, wersje } = oknoWyboru(k);
      expect(wersje.map((v) => v.pola.Masa)).toEqual(['74 kg · gabinet', '78 kg · gabinet']);
      okno.querySelectorAll('.vdo-version')[ktora].querySelector('button').click();
      for (let i = 0; i < 9; i += 1) await Promise.resolve(); // zapis i zamknięcie okna
      expect(tekst(okno.querySelector('.vdo-msg'))).toBe('');
      expect(zapisane.map((v) => [v.op, v.dane.weight])).toEqual([['rozstrzygniecie', masa]]);
    });

    it('„– wybierz –” w dawnym wpisie to brak leku także w oknie', () => {
      const PUSTY = { drug: '– wybierz –', substance: '– wybierz –' };
      const k = dwie([LECZENIE[0], { ...LECZENIE[1], ...PUSTY }, LECZENIE[2]], 1, { comment: 'kontrola' }, { ...WEGOVY });
      expect(oknoWyboru(k).wersje.map((v) => v.pola.Lek)).toEqual(['—', 'Wegovy']);
    });
  });
});

// ── P-OTYLOSC-PRZYWROC (2026-12-22, makieta K4 i K5) — „Przywróć” i „Popraw” pytają reguły cykli ─────────────────────────
// K4: gdy usunięta Kontynuacja nie pasuje już do przebiegu leczenia, „Przywróć” jest nieaktywne, a pod nim stoi powód.
// K5: gdy nowa data przenosi wpis do innego cyklu, okno „Popraw” pyta przed zapisem. Dane wyłącznie FIKCYJNE.
describe('P-OTYLOSC-PRZYWROC — reguły cykli przy „Przywróć” i „Popraw” w Karcie', () => {
  const PID = 'pacjent-fikcyjny';
  let zegar;
  beforeEach(() => { zegar = Date.parse('2026-12-08T08:00:00Z'); });
  const W = (type, dateISO, mies, weight, nad = {}) => ({ type, dateISO, ageYears: 13, ageMonths: mies, weight, height: 162, ...WEGOVY, dose: '2,4 mg', ...nad });
  /** Dziennik na notatkach w pamięci: kolejne zmiany planuje i odczytuje prawdziwy moduł. */
  function dziennik(leczenie = []) {
    const K = karta({}), D = K.okno.VildaDziennikOtylosci, notatki = [];
    const przyjmij = (wersje) => { zegar += 60e3; const iso = new Date(zegar).toISOString(); notatki.push(...wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: iso, updatedAtISO: iso }))); };
    const plan = (p) => { expect(p.ok).toBe(true); przyjmij(p.wersje); };
    const teraz = () => ({ teraz: new Date(zegar) }), stan = () => D.zloz(notatki, []);
    const id = (dateISO, type) => stan().wpisy.find((x) => { const d = x.punkt || x.biezaca.dane; return d.dateISO === dateISO && (!type || d.type === type); }).entryId;
    const dopisz = (d) => plan(D.planNowego(stan(), PID, d, teraz()));
    // Wpis bez daty mógł powstać tylko dawniej, jako punkt wizyty.
    leczenie.forEach((d, i) => (d.dateISO ? dopisz(d) : przyjmij(D.planMigracji({ niezmigrowane: [{ id: `dawny-${i}`, punkt: { id: `dawny-${i}`, ...d } }] }, PID))));
    K.okno.VildaVault = { listPatientNotesForPatient: async () => notatki, savePatientNoteOnce: async (n) => { przyjmij([D.odkoduj(n)]); return { saved: true }; } };
    K.okno.document.removeEventListener = () => {}; // atrapa go nie ma, a potrzebuje go zamknięcie okna
    // Od PR C etapu 4 wpisy z gabinetu zmienia się tylko w Gabinecie, w otwartej wizycie; tu trwa fikcyjna, zapisana wizyta.
    const wizyta = { version: 1, visitId: '11111111-1111-4111-8111-111111111111', clinicalDateISO: '2026-12-08' };
    K.okno.addEventListener = () => {};
    K.okno.setTimeout = () => 0; // pierwszy odczyt najnowszej wizyty nie ma tu znaczenia
    K.okno.VildaHomeEncounter = { state: () => ({ mode: 'edit', snapshotId: 'fikcyjny-zapis', visitId: wizyta.visitId }), applyObesityEntry: async () => true };
    loadBrowserScript('vilda_otylosc_karta_ui.js', K.okno);
    const wWizycie = { prezentacja: 'gabinet', captureVisitBinding: () => ({ visitContext: wizyta, isCurrent: () => true, ensureRecorded: async () => true }) };
    return { K, D, stan, dopisz, id,
      usun: (dateISO, type) => plan(D.planUsuniecia(stan(), PID, id(dateISO, type), teraz())),
      popraw: (dateISO, dane) => plan(D.planPoprawki(stan(), PID, id(dateISO), dane, teraz())),
      rysuj: (user = {}) => zbuduj({}, notatki, { K }, { user, ...wWizycie }) };
  }
  const poczekaj = async () => { for (let i = 0; i < 40; i += 1) await Promise.resolve(); };
  const wKarcie = (k, selektor) => k.r.tresc.querySelectorAll(selektor);
  /** Lista „Usunięte wpisy” po rozwinięciu: opis, przycisk i — gdy nieaktywny — powód pod nim. */
  function usuniete(k) {
    const lista = () => wKarcie(k, '.vdo-list-deleted .vdo-item');
    if (!lista().length) wKarcie(k, '.vdo-more').find((b) => tekst(b).startsWith('Usunięte wpisy')).click();
    return lista().map((x) => {
      const b = x.querySelector('button'), p = x.querySelector('p');
      expect(b.getAttribute('aria-describedby'), 'powód jest powiązany z przyciskiem').toBe(p && p.getAttribute('id'));
      return [tekst(x.querySelector('span')), tekst(b), b.hasAttribute('disabled') ? 'nieaktywny' : 'aktywny', p && tekst(p)];
    });
  }
  const START = W('start', '2026-04-14', 4, 81.2), WIZYTA = W('continue', '2026-07-14', 7, 77.4), OPIS = '14.07.2026 · Kontynuacja · 77,4 kg — usunięto 08.12.2026';

  // Przebieg zmienił się po usunięciu wpisu (np. w DocPro), więc wpis nie ma już swojego miejsca w cyklu.
  it.each([
    ['po Zakończeniu (makieta K4)', (d) => d.dopisz(W('end', '2026-07-01', 6, 76.8)),
      '14.07.2026 jest po Zakończeniu leczenia (01.07.2026). Nowy cykl zaczyna się od Włączenia.'],
    ['przed Włączeniem', (d) => d.popraw('2026-04-14', { ...START, dateISO: '2026-08-03', ageMonths: 7 }),
      '14.07.2026 jest przed Włączeniem leczenia (03.08.2026).'],
    ['przed Włączeniem przesuniętym na dzień Zakończenia (wpis byłby sam w cyklu)', (d) => { d.dopisz(W('end', '2026-08-03', 7, 76.8)); d.popraw('2026-04-14', { ...START, dateISO: '2026-08-03', ageMonths: 7 }); },
      '14.07.2026 jest przed Włączeniem leczenia (03.08.2026).'],
    ['w przerwie między cyklami', (d) => { d.dopisz(W('end', '2026-07-01', 6, 76.8)); d.dopisz(W('start', '2026-08-20', 8, 79)); },
      '14.07.2026 wypada w przerwie między cyklami leczenia (Zakończenie 01.07.2026, Włączenie 20.08.2026).'],
    ['inna substancja niż w cyklu', (d) => d.popraw('2026-04-14', { ...START, ...SAXENDA }),
      'wpis ma inny lek (Wegovy) niż cykl leczenia (Saxenda).'],
  ])('K4: %s — „Przywróć” nieaktywne, pod nim powód', async (_nazwa, zmiana, powod) => {
    const d = dziennik([START, WIZYTA]);
    d.usun('2026-07-14');
    expect(usuniete(d.rysuj()), 'dopóki pasuje do cyklu').toEqual([[OPIS, 'Przywróć', 'aktywny', null]]);
    zmiana(d);
    const k = d.rysuj();
    expect(usuniete(k)).toContainEqual([OPIS, 'Przywróć', 'nieaktywny', `Nie można przywrócić: ${powod}`]);
    const ile = d.stan().punkty.length;
    wKarcie(k, '.vdo-list-deleted button').find((b) => b.hasAttribute('disabled')).click();
    await poczekaj();
    expect(d.stan().punkty).toHaveLength(ile);
  });

  it('bez Włączenia i Zakończenia przed wpisem: „Dodaj ponownie w DocPro →” jak dotąd, bo monitor pozwala zapisać taki wpis', () => {
    const d = dziennik([START, WIZYTA]);
    d.usun('2026-07-14');
    d.usun('2026-04-14');
    expect(usuniete(d.rysuj())).toContainEqual([OPIS, 'Dodaj ponownie w DocPro →', 'aktywny', null]);
  });

  it('cykl ze zmianą leku bez Zakończenia (dawny zapis): powód nie mówi o „innym leku”, bo Włączenie ma ten sam', () => {
    const d = dziennik([{ ...START, ...SAXENDA }, { ...WIZYTA, dateISO: '2026-05-14', ageMonths: 5 }, { ...WIZYTA, ...SAXENDA }]);
    d.usun('2026-07-14');
    expect(usuniete(d.rysuj())).toEqual([[OPIS, 'Przywróć', 'nieaktywny', 'Nie można przywrócić: wpis nie pasuje do cyklu leczenia.']]);
  });

  it('K4: wpis, który pasuje, wraca; Zakończenie dalej dodaje się ponownie w DocPro', async () => {
    const d = dziennik([START, WIZYTA, W('end', '2026-09-01', 8, 75)]);
    d.usun('2026-07-14');
    d.usun('2026-09-01');
    const k = d.rysuj();
    expect(usuniete(k)).toEqual([[OPIS, 'Przywróć', 'aktywny', null], ['01.09.2026 · Zakończenie · 75 kg — usunięto 08.12.2026', 'Dodaj ponownie w DocPro →', 'aktywny', null]]);
    wKarcie(k, '.vdo-list-deleted button')[0].click();
    await poczekaj();
    expect(d.stan().punkty.map((p) => [p.type, p.dateISO, p.weight])).toEqual([['start', '2026-04-14', 81.2], ['continue', '2026-07-14', 77.4]]);
  });

  // Okno usunięcia obiecuje: „Usunięcie można cofnąć”. Reguły porównują z listą bez tego wpisu, więc nie mogą go odrzucić zaraz po usunięciu.
  it('3000 losowych przebiegów: co Karta pozwala usunąć, to reguły od razu pozwalają oddać', () => {
    const { D, K } = dziennik(), reguly = K.okno.VildaCykleLeczenia, zle = [];
    let ziarno = 7, sprawdzone = 0;
    const los = (n) => { ziarno = ziarno * 16807 % 2147483647; return ziarno % n; };
    for (let nr = 0; nr < 3000; nr += 1) {
      const zakres = [20, 120, 700][los(3)], bezDat = los(3) === 0, dwaLeki = los(3) === 0;
      const stan = D.zloz([], Array.from({ length: 2 + los(7) }, (_, i) => {
        const dzien = los(zakres), mies = Math.floor(dzien / 30.4), rodzaj = los(20);
        return { ...W(!i || rodzaj > 17 ? 'start' : rodzaj > 14 ? 'end' : 'continue', '', 0, 80 - i, dwaLeki && los(3) === 0 ? SAXENDA : {}), id: `otyl-${(Date.UTC(2025, 5, 1) + i * 60000).toString(36)}-fikcja${i}`,
          dateISO: bezDat && los(4) === 0 ? '' : new Date(Date.UTC(2025, 0, 3 + dzien)).toISOString().slice(0, 10), ageYears: 13 + Math.floor(mies / 12), ageMonths: mies % 12 };
      }));
      stan.wpisy.filter((x) => x.punkt.dateISO && !D.zmianaPrzebiegu(stan, x)).forEach((x) => {
        sprawdzone += 1;
        const r = reguly.sprawdz(stan.punkty.filter((p) => p !== x.punkt), { rodzaj: 'dodaj', punkt: { ...x.punkt } });
        if (!r.ok) zle.push([r.kod, x.punkt.id, stan.punkty.map((p) => `${p.id} ${p.type} ${p.dateISO}`)]);
      });
    }
    expect(zle).toEqual([]);
    expect(sprawdzone).toBeGreaterThan(2000);
  });

  it('„Cofnij” oddaje wpis od razu po usunięciu; gdy potem leczenie zakończono przed tą datą, „Cofnij” znika', async () => {
    const d = dziennik([START, WIZYTA]);
    d.K.okno.confirm = () => { throw new Error('przeglądarka o nic nie pyta'); };
    const cofnij = () => wKarcie(d.rysuj(), '.vdo-cofnij button');
    const usunWKarcie = async () => { wKarcie(d.rysuj(), '.vdo-row-actions button').find((b) => tekst(b) === 'Usuń').click(); d.K.okno.document.body.querySelector('.vdo-usun').click(); await poczekaj(); };
    await usunWKarcie();
    expect([d.stan().punkty.length, cofnij().map(tekst)]).toEqual([1, ['Cofnij']]);
    cofnij()[0].click();
    await poczekaj();
    expect([d.stan().punkty.length, cofnij()]).toEqual([2, []]);
    await usunWKarcie();
    d.dopisz(W('end', '2026-07-01', 6, 76.8));
    expect(cofnij()).toEqual([]);
  });

  describe('makieta K5: pytanie przy „Popraw”', () => {
    // Cykl 1: Wegovy 10.01–01.03.2026. Cykl 2: Wegovy od 14.04.2026, trwa.
    const DWA = [W('start', '2026-01-10', 1, 82), W('continue', '2026-02-07', 2, 80.5), W('end', '2026-03-01', 2, 80), START, WIZYTA, W('continue', '2026-11-16', 11, 75)];
    /** Okno „Popraw” wpisu z podanego dnia. */
    function okno(d, dateISO, user) {
      const wiersz = wKarcie(d.rysuj(user), '.vdo-item').find((x) => x.getAttribute('data-date') === dateISO);
      wiersz.querySelectorAll('button').find((b) => tekst(b) === 'Popraw').click();
      const el = d.K.okno.document.body.querySelector('.vdo-dialog'), forma = el.querySelector('form'), msg = forma.querySelector('.vdo-msg');
      return { el, pole: (id) => el.querySelector(`#${id}`), zapisz: async () => { forma.querySelector('.vilda-auth-btn-primary').click(); await poczekaj(); },
        msg: () => (msg.hidden ? null : [msg.className.replace('vdo-msg vdo-msg-', ''), tekst(msg.querySelector('span')), ...msg.querySelectorAll('button').map(tekst)]),
        klik: async (nazwa) => { msg.querySelectorAll('button').find((b) => tekst(b) === nazwa).click(); await poczekaj(); } };
    }
    const dni = (d) => d.stan().punkty.map((p) => p.dateISO);

    it('data z innego cyklu: pyta; „Wróć” zostawia okno bez zapisu, „Zapisz mimo to” zapisuje', async () => {
      const d = dziennik(DWA), o = okno(d, '2026-07-14');
      o.pole('vdoDate').value = '2026-02-14';
      await o.zapisz();
      expect(o.msg()).toEqual(['warn', 'Wpis przejdzie z cyklu 2 do cyklu 1.', 'Wróć', 'Zapisz mimo to']);
      expect(tekst(d.K.okno.document.activeElement)).toBe('Wróć');
      await o.klik('Wróć');
      expect([o.msg(), tekst(d.K.okno.document.activeElement) === 'Zapisz zmiany', dni(d)]).toEqual([null, true, DWA.map((x) => x.dateISO)]);
      await o.zapisz();
      await o.klik('Zapisz mimo to');
      expect([o.el.isConnected, dni(d)]).toEqual([false, ['2026-01-10', '2026-02-07', '2026-02-14', '2026-03-01', '2026-04-14', '2026-11-16']]);
    });

    it('do trwającego cyklu: to samo zdanie z numerami cykli', async () => {
      const o = okno(dziennik(DWA), '2026-02-07');
      o.pole('vdoDate').value = '2026-08-10';
      await o.zapisz();
      expect(o.msg()[1]).toBe('Wpis przejdzie z cyklu 1 do cyklu 2.');
    });

    it('data w tym samym cyklu i poprawka samej masy: bez pytania', async () => {
      const d = dziennik(DWA), o = okno(d, '2026-07-14');
      o.pole('vdoDate').value = '2026-08-10';
      o.pole('vdoW').value = '77,1';
      await o.zapisz();
      expect([o.el.isConnected, dni(d)]).toEqual([false, ['2026-01-10', '2026-02-07', '2026-03-01', '2026-04-14', '2026-08-10', '2026-11-16']]);
    });

    // Wpis bez daty ustawia wszystkie według wieku, a okno liczy wiek od nowa z daty urodzenia.
    it('poprawka samej masy nie pyta o datę ani jej nie odrzuca, a wiek zostaje z wpisu', async () => {
      for (const dalej of [[], [W('start', '2026-03-02', 2, 81)]]) {
        const d = dziennik([W('start', '2026-01-10', 0, 82), W('continue', '2026-03-07', 0, 80), W('end', '', 1, 79), ...dalej]);
        const o = okno(d, '2026-03-07', { dobISO: '2012-12-01' });
        o.pole('vdoW').value = '80,4';
        await o.zapisz();
        expect([o.msg(), o.el.isConnected, d.stan().punkty.filter((p) => p.dateISO === '2026-03-07').map((p) => [p.weight, p.ageYears, p.ageMonths])]).toEqual([null, false, [[80.4, 13, 0]]]);
      }
    });

    it('dawny cykl bez nazwy leku albo z Zakończeniem bez daty: pytanie bez zmian', async () => {
      for (const [wlaczenie, koniec] of [[{ drug: '– wybierz –', substance: '' }, {}], [{}, { dateISO: '' }]]) {
        const o = okno(dziennik([{ ...DWA[0], ...wlaczenie }, { ...DWA[2], ...wlaczenie, ...koniec }, START, WIZYTA]), '2026-07-14');
        o.pole('vdoDate').value = '2026-02-14';
        await o.zapisz();
        expect(o.msg()[1]).toBe('Wpis przejdzie z cyklu 2 do cyklu 1.');
      }
    });

    it('zgoda dotyczy jednego pytania: data z jeszcze innego cyklu pyta od nowa', async () => {
      const d = dziennik([...DWA, W('end', '2026-11-20', 11, 74.8), W('start', '2026-12-01', 11, 75.4)]), o = okno(d, '2026-07-14');
      o.pole('vdoDate').value = '2026-02-14';
      await o.zapisz();
      expect(o.msg()[1]).toBe('Wpis przejdzie z cyklu 2 do cyklu 1.');
      d.K.okno.VildaVault.savePatientNoteOnce = async () => { throw new Error('Fikcyjna przerwa.'); };
      await o.klik('Zapisz mimo to');
      expect(o.msg()[0]).toBe('err');
      o.pole('vdoDate').value = '2026-12-05';
      await o.zapisz();
      expect(o.msg()[1]).toBe('Wpis przejdzie z cyklu 2 do cyklu 3.');
    });

    it('data po Zakończeniu leczenia: pytanie o cykl bez Włączenia; „Wróć” niczego nie zapisuje', async () => {
      const d = dziennik([START, WIZYTA, W('end', '2026-09-01', 8, 75)]), o = okno(d, '2026-07-14');
      o.pole('vdoDate').value = '2026-10-05';
      await o.zapisz();
      expect(o.msg()).toEqual(['warn', 'Powstanie cykl 2 bez Włączenia. Jego ocena się wstrzyma.', 'Wróć', 'Zapisz mimo to']);
      await o.klik('Wróć');
      expect(dni(d)).toEqual(['2026-04-14', '2026-07-14', '2026-09-01']);
    });
  });
});

// P-GH-TREND-TELEFON (decyzje właściciela TD 1–5, 2026-12-23): „Trend dawki” na telefonie i tablecie — dwa wykresy i tabela
// z „% zalecanej”, gdy na wykres jest mniej niż 560 px; szerzej wykres i tabela jak dotąd. Przerwa w linii IGF-1 między
// kursami leczenia obowiązuje w obu układach. Czytelność i szerokości sprawdza e2e (karta-gh-trend-telefon-mobile.spec.mjs).
describe('P-GH-TREND-TELEFON — „Trend dawki” na wąskim miejscu', () => {
  const OMN = { drug: 'Omnitrope 10 mg' };
  const ZIGF = [GHP('t-w', 'start', 9, 3, 26, 126, 0.027, { ...OMN, igf1: 118 }), GHP('t-k1', 'continue', 10, 3, 29, 133, 0.031, { ...OMN, igf1: 196 }),
    GHP('t-k2', 'continue', 11, 3, 33, 140, 0.03, { ...OMN, igf1: 243 }), GHP('t-k3', 'continue', 12, 3, 38, 147, 0.032, { ...OMN, igf1: 287 })];
  const KURSY = [[7, 118], [8, 150], [9, 171], [10, 140], [11, 260]].map(([, igf1], j) => ({ ...GR1[j], igf1 }));
  const BEZ_PROGRAMU = ZIGF.map((p) => ({ ...p, program: null }));
  /** Trend karty z atrapą ResizeObserver: szerokosc(px) — jak zmiana miejsca na wykres w przeglądarce. */
  function trend(punkty, { opcje = { odcinki: true }, opcjePl = { karta: true } } = {}) {
    const K = karta(opcje), obserwowane = [];
    K.okno.ResizeObserver = class { constructor(f) { this.f = f; } observe(el) { obserwowane.push([el, this.f]); } };
    const el = K.Pl('pacjent-fikcyjny', punkty, opcjePl);
    const szerokosc = (px) => obserwowane.forEach(([miara, f]) => {
      Object.defineProperty(miara, 'clientWidth', { configurable: true, value: px });
      f();
    });
    return { K, el, szerokosc, obserwowane };
  }
  const waski = (punkty, px = 288, opcje) => { const t = trend(punkty, opcje); t.szerokosc(px); return t; };
  const wiersze = (el) => el.querySelectorAll('tr').map((tr) => tr.children.map(tekst));
  const napisy = (svg) => svg.querySelectorAll('text').map(tekst);
  const lamane = (el) => el.querySelectorAll('polyline').map((l) => l.getAttribute('points').split(' ').length);
  const linieIgf = (svg) => svg.querySelectorAll('line[stroke="#7F77DD"]').length;

  it('decyzja 1: dwa wykresy — dawka i pod nią IGF-1, w skali 1:1 (szerokość rysunku = miejsce); bez legendy dawnego wykresu', () => {
    const { el } = waski(ZIGF);
    const svg = el.querySelectorAll('svg');
    expect(svg.map((s) => [s.getAttribute('viewBox'), s.getAttribute('width'), s.getAttribute('aria-label')])).toEqual([
      ['0 0 288 168', '288', 'Wykres dawki GH w procentach dawki zalecanej — wartości w tabeli niżej'],
      ['0 0 288 142', '288', 'Wykres IGF-1 w ng/ml — wartości w tabeli niżej']]);
    expect(el.querySelectorAll('.vilda-kg-trend-naglowek').map((n) => n.children.map(tekst))).toEqual([
      ['Dawka (% zalecanej)', 'Omnitrope 10 mg', '100% = zalecana'], ['IGF-1 (ng/ml)']]);
    expect(napisy(svg[0])).toEqual(['10', '11', '12', '0', '50', '100', '94%', '79%', '88%', '91%']); // lata, skala, wartości
    expect(napisy(svg[1])).toEqual(expect.arrayContaining(['118', '196', '243', '287']));
    expect(linieIgf(svg[1]), 'cztery punkty jednego kursu — trzy odcinki').toBe(3);
    expect(tekst(el)).not.toContain('% dawki zalecanej');
    expect(tekst(el.querySelector('.vilda-kg-trend-os'))).toBe('wiek (lata)');
  });

  it('decyzja 3: tabela z „% zalecanej” pod dawką i jednostką IGF-1 w nagłówku; bez programu — bez procentów', () => {
    expect(wiersze(waski(ZIGF).el)).toEqual([['Wiek', 'Dawka', 'IGF-1 (ng/ml)'], ['9 l. 3 mies.', '0,027 mg/kg/d79% zalecanej', '118'],
      ['10 l. 3 mies.', '0,031 mg/kg/d91% zalecanej', '196'], ['11 l. 3 mies.', '0,03 mg/kg/d88% zalecanej', '243'], ['12 l. 3 mies.', '0,032 mg/kg/d94% zalecanej', '287']]);
    const { el } = waski(BEZ_PROGRAMU);
    expect(wiersze(el)[1]).toEqual(['9 l. 3 mies.', '0,027 mg/kg/d', '118']);
    expect(tekst(el.querySelector('.vilda-kg-trend-naglowek').children[0])).toBe('Dawka (mg/kg/d)');
    // Increlex: dawka jak w dotychczasowej tabeli — dobowa w mg i na podanie
    const inc = waski(G_INCRELEX);
    const dawna = inc.K.Pl('pacjent-fikcyjny', G_INCRELEX).querySelectorAll('tr')[1].children[1].textContent;
    expect(dawna).toContain('na podanie');
    expect(wiersze(inc.el)[1][1].startsWith(dawna)).toBe(true);
  });

  it('decyzja 5: próg 560 px w obie strony; 0 px (zakładka schowana) nic nie zmienia; powrót na szerokie miejsce — układ jak na komputerze', () => {
    const { K, el, szerokosc } = trend(ZIGF);
    const komputer = K.Pl('pacjent-fikcyjny', ZIGF).children.slice(1).map(drzewo);
    const uklad = () => el.children.slice(0, -1).map(drzewo); // bez pustego paska pomiaru
    const ile = () => el.querySelectorAll('svg').length;
    expect(uklad()).toEqual(komputer);
    szerokosc(0); expect(ile()).toBe(1);
    szerokosc(560); expect(ile()).toBe(1);
    szerokosc(559); expect(ile()).toBe(2);
    szerokosc(0); expect(ile(), 'schowanie zakładki zostawia układ').toBe(2);
    szerokosc(320); expect(el.querySelectorAll('svg')[0].getAttribute('width')).toBe('320');
    expect(el.querySelectorAll('table'), 'jedna tabela').toHaveLength(1);
    szerokosc(620);
    expect(tekst(el.children[0])).toContain('% dawki zalecanej');
    expect(uklad()).toEqual(komputer);
    // dawka w mg/kg: między legendą a wykresem stoi przełącznik „typowy zakres” — legenda wraca przed niego
    const mgKg = trend(ZIGF, { opcje: {} }), przed = mgKg.el.children.slice(0, -1).map(drzewo);
    expect(mgKg.el.querySelectorAll('span[role="button"]')).toHaveLength(1);
    [320, 288, 620].forEach((px) => mgKg.szerokosc(px));
    expect(mgKg.el.children.slice(0, -1).map(drzewo)).toEqual(przed);
  });

  it('nowy układ tylko w karcie leczenia: „Trend leczenia GH” w „Siatkach centylowych” bez obserwatora; bez ResizeObserver karta jak dotąd', () => {
    expect(trend(ZIGF, { opcjePl: null }).obserwowane).toHaveLength(0);
    expect(karta({ odcinki: true }).Pl('pacjent-fikcyjny', ZIGF, { karta: true }).children).toHaveLength(3); // legenda, wykres, tabela
  });

  it('decyzja 4: linia IGF-1 przerwana między kursami — na wąskim i na szerokim miejscu (% zalecanej i mg/kg); jeden kurs — jedna linia', () => {
    for (const opcje of [{ odcinki: true }, {}]) {
      const { el, szerokosc } = trend(KURSY, { opcje });
      expect(lamane(el), 'komputer: kurs 1 — trzy punkty, kurs 2 — dwa').toEqual([3, 2]);
      expect(lamane(trend(ZIGF, { opcje }).el)).toEqual([4]);
      szerokosc(288);
      expect(linieIgf(el.querySelectorAll('svg')[1]), 'telefon: 2 + 1 odcinki zamiast 4').toBe(3);
    }
    // punkty te same co dotąd: połączone linie kursów = wszystkie punkty jednej linii bez podziału
    const punkty = (p) => karta({ odcinki: true }).Pl('pacjent-fikcyjny', p).querySelectorAll('polyline').map((l) => l.getAttribute('points')).join(' ');
    expect(punkty(KURSY)).toBe(punkty(KURSY.map((p, j) => ({ ...p, type: j ? 'continue' : 'start' }))));
  });

  it('dawka na wąskim: przerwa między kursami, 🔄 przy zmianie preparatu, bez odcinka przez punkt bez „% zalecanej”', () => {
    const schodki = (svg) => svg.querySelectorAll('line[stroke-width="2.4"]').length;
    expect(schodki(waski(ZIGF).el.querySelector('svg'))).toBe(6);
    expect(schodki(waski(KURSY).el.querySelector('svg')), 'kursy 3 + 2 punkty — 3 odcinki').toBe(6);
    const zmiana = waski(ZIGF.map((p, j) => (j > 1 ? { ...p, drug: 'Genotropin 12 mg' } : p))).el.querySelector('svg');
    expect(napisy(zmiana).filter((t) => t === '🔄')).toHaveLength(1);
    expect(napisy(waski(ZIGF).el.querySelector('svg'))).not.toContain('🔄');
    const luka = waski(ZIGF.map((p, j) => (j === 1 ? { ...p, program: null } : p))).el;
    expect(schodki(luka.querySelector('svg')), 'tylko odcinek między trzecim a czwartym punktem').toBe(2);
    expect(wiersze(luka)[2][1]).toBe('0,031 mg/kg/d');
  });

  it('decyzja 2: przy wielu punktach część podpisów — zawsze pierwszy i ostatni, bez nachodzenia na siebie; wszystkie wartości w tabeli', () => {
    const GESTO = Array.from({ length: 24 }, (_, j) => GHP(`d${j}`, j ? 'continue' : 'start', 6 + Math.floor(j / 4), (j % 4) * 3, 20, 110 + j, 0.025 + j * 0.0004, { ...OMN, igf1: 101 + j * 7 }));
    const { el } = waski(GESTO, 218);
    el.querySelectorAll('svg').forEach((svg, nr) => {
      const podpisy = svg.querySelectorAll('text[font-weight="700"]').map((t) => ({ x: +t.getAttribute('x'), t: tekst(t), kon: +t.getAttribute('x') + t.textContent.length * 4.2, pocz: +t.getAttribute('x') - t.textContent.length * 4.2 }))
        .sort((a, b) => a.x - b.x);
      // IGF-1 rośnie co 7 px — podpis środkowego punktu zasłaniałby sąsiedni, zostają pierwszy i ostatni.
      expect(podpisy.length).toBeGreaterThan(nr ? 1 : 2);
      expect(podpisy.length).toBeLessThan(24);
      podpisy.slice(1).forEach((p, j) => expect(p.pocz, `${podpisy[j].t} i ${p.t}`).toBeGreaterThan(podpisy[j].kon));
      expect(podpisy[0].pocz).toBeGreaterThan(0);
      expect(podpisy.at(-1).kon).toBeLessThanOrEqual(218);
    });
    const igf = el.querySelectorAll('svg')[1].querySelectorAll('text[font-weight="700"]').map(tekst);
    expect(igf).toContain('101');
    expect(igf).toContain('262');
    expect(el.querySelectorAll('circle')).toHaveLength(48);
    expect(wiersze(el).slice(1).map((w) => w[2])).toEqual(GESTO.map((p) => String(p.igf1)));
  });

  const podpisy = (svg) => svg.querySelectorAll('text[font-weight="700"]').map((t) => ({ t: tekst(t), x: +t.getAttribute('x'), y: +t.getAttribute('y') }));
  const kolka = (svg) => svg.querySelectorAll('circle').map((c) => ({ x: +c.getAttribute('cx'), y: +c.getAttribute('cy') }));
  /** Punkty zasłonięte przez podpisy (napis 13 px: ok. 11 px nad linią pisma, 2 px pod nią). */
  const zasloniete = (svg) => kolka(svg).filter((c) => podpisy(svg).some((n) => Math.abs(c.x - n.x) < n.t.length * 3.8 + 3 && c.y > n.y - 14 && c.y < n.y + 4));
  const leczenie = (wiersze) => wiersze.map(([lata, mies, dose, igf1], j) => GHP(`l${j}`, j ? 'continue' : 'start', lata, mies, 20 + j, 110 + 3 * j, dose, { ...OMN, igf1 }));

  it('decyzja 2: pierwsza i ostatnia wartość podpisane także wtedy, gdy nie są największą ani najmniejszą i gdy stoją obok siebie', () => {
    const IGF = [171, 120, 140, 150, 160, 190, 230, 240, 220, 260, 291, 250];
    const falujace = podpisy(waski(leczenie(IGF.map((v, j) => [6 + Math.floor(j / 2), (j % 2) * 6, 0.03, v])), 218).el.querySelectorAll('svg')[1]).map((n) => n.t);
    expect(falujace).toEqual(expect.arrayContaining(['171', '250']));
    expect(falujace.length).toBeGreaterThan(3);
    expect(falujace.length).toBeLessThan(12);
    // dwa wyniki IGF-1 pod koniec długiego leczenia — obok siebie na osi, na różnych wysokościach
    const koniec = waski(leczenie([[6, 0, 0.03, null], [8, 0, 0.03, null], [10, 0, 0.03, null], [12, 0, 0.03, 480], [12, 4, 0.03, 210]])).el.querySelectorAll('svg')[1];
    expect(podpisy(koniec).map((n) => n.t).sort()).toEqual(['210', '480']);
    // dwa punkty w jednym miesiącu wieku (dawne dane)
    const jedenMiesiac = waski(leczenie([[9, 0, 0.02, 100], [9, 0, 0.034, 600]])).el.querySelectorAll('svg');
    expect(podpisy(jedenMiesiac[1]).map((n) => n.t).sort()).toEqual(['100', '600']);
    // szesnaście wizyt, z tego sześć w pierwszym roku — pierwszy podpis nie znika, choć miejsca przy nim jest najmniej
    const ciasno = [[4, 10, 133], [5, 1, 189], [5, 2, 245], [5, 3, 271], [5, 6, 322], [5, 7, 373], [5, 10, 436], [6, 1, 493], [6, 5, null], [6, 8, 480],
      [6, 11, 499], [7, 3, 524], [7, 9, 525], [8, 3, 590], [8, 4, 580], [8, 10, 601]].map(([lata, mies, igf1]) => [lata, mies, 0.03, igf1]);
    expect(podpisy(waski(leczenie(ciasno), 218).el.querySelectorAll('svg')[1]).map((n) => n.t)).toEqual(expect.arrayContaining(['133', '601']));
  });

  it('podpis nie zasłania innego punktu (kontrole co 1–3 miesiące na początku leczenia)', () => {
    for (const wiersze of [
      [[6, 0, 0.0204, 80], [6, 1, 0.0272, 130], [6, 3, 0.034, 220], [7, 0, 0.034, 260], [9, 0, 0.034, 280], [12, 0, 0.034, 300]],
      [[9, 0, 0.0204, 80], [9, 3, 0.0272, 130], [10, 0, 0.0272, 180], [11, 9, 0.0272, 220]],
      [[9, 0, 0.0204, 100], [9, 3, 0.0306, 240], [11, 0, 0.0323, 320], [14, 0, 0.0323, 560]], // pierwszy IGF-1 dużo niższy od największego
    ]) for (const px of [218, 258, 288, 326, 546]) {
      const { el } = waski(leczenie(wiersze), px);
      el.querySelectorAll('svg').forEach((svg) => expect(zasloniete(svg), `${px} px`).toEqual([]));
      expect(napisy(el.querySelectorAll('svg')[1]).filter((t) => t.startsWith('-')), 'oś IGF-1 od zera').toEqual([]);
      expect(podpisy(el.querySelector('svg'))[1].t, 'pierwsza dawka podpisana').toBe('60%');
    }
  });

  it('podpis stoi po tej stronie linii 100% zalecanej, po której jest dawka', () => {
    const { el } = waski(leczenie([[6, 0, 0.0289, 80], [7, 0, 0.0299, 90], [8, 0, 0.0306, 95], [9, 0, 0.0313, 99], [10, 0, 0.0374, 120], [11, 0, 0.035, 130]]));
    const svg = el.querySelector('svg'), linia = +svg.querySelector('line[stroke-width="1.4"]').getAttribute('y1');
    const strony = podpisy(svg).map((n) => [parseInt(n.t, 10) < 100 ? 'pod' : 'nad', n.y > linia ? 'pod' : 'nad']);
    expect(strony.length).toBeGreaterThan(4);
    strony.forEach(([dawka, napis]) => expect(napis).toBe(dawka));
    // zmiana leku na ostatniej wizycie: znak zmiany stoi tuż nad punktem, a „109%” i tak zostaje nad linią
    const NGENLA = leczenie([[8, 0, 0.026, 90], [8, 6, 0.029, 120], [9, 0, 0.031, 150], [9, 6, 0.032, 170], [9, 9, 0.72, 210]])
      .map((p, j) => (j < 4 ? p : { ...p, drug: 'Ngenla 60 mg', doseUnit: 'mg/kg/tydz' }));
    for (const px of [218, 288, 326, 390, 546]) {
      const wykres = waski(NGENLA, px).el.querySelector('svg'), ostatni = podpisy(wykres).find((n) => n.t === '109%');
      expect(ostatni, `${px} px`).toBeTruthy();
      expect(ostatni.y, `${px} px`).toBeLessThan(+wykres.querySelector('line[stroke-width="1.4"]').getAttribute('y1'));
    }
  });

  it('dawka zwiększona po 1–3 miesiącach: podpis pierwszej dawki pod punktem, nie na schodku', () => {
    for (const mies of [1, 3]) for (const px of [218, 288, 326]) {
      const svg = waski(leczenie([[6, 0, 0.0214, 100], [6, mies, 0.0303, 150], [8, 0, 0.0313, 200], [10, 0, 0.0323, 240]]), px).el.querySelector('svg');
      expect(podpisy(svg).find((n) => n.t === '63%').y, `${mies} mies., ${px} px`).toBeGreaterThan(kolka(svg)[0].y + 9);
    }
  });

  it('ta sama wizyta stoi w obu wykresach w jednej linii, także przy opisach osi różnej długości', () => {
    const MALE = leczenie([[4, 0, 0.028, 35], [5, 0, 0.03, 52], [6, 2, 0.033, 60]]);
    for (const p of [MALE, MALE.map((x) => ({ ...x, program: null })), MALE.map((x) => ({ ...x, igf1: x.igf1 * 30 }))]) {
      const [dawka, igf] = waski(p).el.querySelectorAll('svg').map((svg) => kolka(svg).map((c) => c.x));
      expect(igf).toEqual(dawka);
    }
  });

  it('Zakończenie i nowe Włączenie w jednym miesiącu (dawne dane) — jedna przerwa bez względu na kolejność zapisu', () => {
    const [w1, k1, z1, w2, k2, k3] = [[8, 'start'], [9, 'continue'], [10, 'end'], [10, 'start'], [11, 'continue'], [12, 'continue']]
      .map(([lata, typ], j) => GHP(`r${j}`, typ, lata, 0, 20 + j, 110 + 4 * j, 0.03, { ...OMN, igf1: 100 + 20 * j }));
    for (const lista of [[w1, k1, z1, w2, k2, k3], [w1, k1, w2, z1, k2, k3], [w2, k2, k3, w1, k1, z1]]) {
      const { el, szerokosc } = trend(lista);
      expect(lamane(el)).toEqual([3, 3]);
      szerokosc(288);
      expect(linieIgf(el.querySelectorAll('svg')[1])).toBe(4);
    }
  });

  it('krótkie leczenie (mniej niż dwa pełne lata na osi) — oś podpisana wiekiem punktów; jeden punkt na środku; brak IGF-1 — jeden wykres i „brak danych”', () => {
    const krotkie = waski([GHP('s1', 'start', 12, 1, 36, 146, 0.025, { ...OMN, igf1: 120 }), GHP('s2', 'continue', 12, 7, 38, 149, 0.034, { ...OMN, igf1: 412.5 })]).el;
    expect(napisy(krotkie.querySelector('svg')).slice(0, 2)).toEqual(['12 l. 1 mies.', '12 l. 7 mies.']);
    expect(krotkie.querySelectorAll('.vilda-kg-trend-os')).toHaveLength(0);
    expect(napisy(krotkie.querySelectorAll('svg')[1])).toContain('412,5');
    const jeden = waski([ZIGF[0]]).el;
    expect(jeden.querySelectorAll('circle')).toHaveLength(2);
    const dwaWJednymWieku = waski([ZIGF[0], { ...ZIGF[1], ageYears: 9 }]).el;
    for (const el of [krotkie, jeden, dwaWJednymWieku]) expect(drzewo(el)).not.toMatch(/NaN|Infinity|undefined/);
    const bez = waski(ZIGF.map((p) => ({ ...p, igf1: null }))).el;
    expect(bez.querySelectorAll('svg')).toHaveLength(1);
    expect(tekst(bez.querySelector('.vilda-kg-trend-brak'))).toBe('IGF-1 — brak danych');
    expect(wiersze(bez).slice(1).map((w) => w[2])).toEqual(['—', '—', '—', '—']);
  });

  it('„Pokaż typowy zakres dawki” działa też na wąskim: pas na wykresie dawki i opis w legendzie', () => {
    const { el } = waski(ZIGF, 288, { opcje: {} }); // bez modułu odcinków — dawka w mg/kg/d
    const pas = () => el.querySelectorAll('rect[fill="#E1F5EE"]').length;
    const klucze = () => el.querySelectorAll('.vilda-kg-trend-klucz').map(tekst);
    expect([pas(), klucze()]).toEqual([0, ['Omnitrope 10 mg']]);
    el.querySelector('span[role="button"]').click();
    expect([pas(), klucze()]).toEqual([1, ['Omnitrope 10 mg', 'typowy zakres']]);
    expect(el.querySelectorAll('svg')).toHaveLength(2);
  });
});

// DO13, wariant A (docs/OTYLOSC_DO_KARTY_PLAN.md, etap 1 punkt 7; docs/clinical/ALGORITHMS.md, P-OTYLOSC-JEDEN-DZIEN).
// Notatki w kolejności, w jakiej oddaje je sejf: od ostatnio zapisanej. Dorosły 170 cm, dane fikcyjne.
describe('P-OTYLOSC-JEDEN-DZIEN — wpisy z jedną datą: wejście → wynik w Karcie', () => {
  // Chwila zapisu wpisu jest w jego identyfikatorze, więc każdy wpis powstaje o innej godzinie, jak przy klikaniu.
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-01T08:00:00Z') }); });
  afterEach(() => { vi.useRealTimers(); });
  const zaMinute = () => { vi.setSystemTime(Date.now() + 60e3); return new Date(); };
  const PID = 'pacjent-fikcyjny', BEZ_LEKU = { drug: '', substance: '' }, DOM = { weightSource: 'pacjent' };
  const p = (type, dateISO, weight, lek, nad = {}) => {
    const mies = (Number(dateISO.slice(0, 4)) - 1986) * 12 + Number(dateISO.slice(5, 7)) - 1;
    return { type, dateISO, weight, height: 170, ageYears: Math.floor(mies / 12), ageMonths: mies % 12, dose: '', ...lek, ...nad };
  };
  function kartaPo(wpisy, { lista = [] } = {}) {
    const K = karta({}), D = K.okno.VildaDziennikOtylosci, notatki = [];
    wpisy.forEach((d) => {
      const teraz = zaMinute(), iso = teraz.toISOString(), plan = D.planNowego(D.zloz(notatki, lista), PID, d, { teraz });
      // Sejf oddaje notatki od ostatnio zapisanej, więc przeniesione punkty stoją w kolejności odwrotnej do listy.
      notatki.unshift(...plan.wersje.slice().reverse().map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: iso, updatedAtISO: iso })));
    });
    const k = zbuduj(lista.length ? { obesityTherapyPoints: lista } : {}, notatki, { K });
    const stan = D.zloz(notatki, lista), podzial = K.okno.VildaCykleLeczenia.podziel(stan.punkty);
    return { k, D, stan, notatki, cykle: podzial.cykle.map((c) => c.punkty.map((x) => `${{ start: 'W', continue: 'K', end: 'Z' }[x.type]}${x.weight}`).join(' ')).join(' | '), niezgodne: podzial.niezgodnosci.map((n) => n.kod) };
  }
  const werdykt = (w) => (w.k.karta.linia || '').replace(/Osiągnięto.*$|ChPL ocenia.*$|Cykl zakończony.*$|We wpisach.*$/s, '');
  const pasek = (w) => [w.k.paski[0].odznaka, w.k.paski[0].stan, w.k.paski[0].wartosci].join('; ');
  const WYSTARCZA = '✓Odpowiedź wystarczająca — kontynuować leczenie', NIE_WYSTARCZA = '✗Odpowiedź niewystarczająca — wg ChPL odstawić';
  const WEG = [p('start', '2025-10-01', 112, WEGOVY), p('continue', '2026-01-07', 106, WEGOVY)], SAX = WEG.map((d) => ({ ...d, ...SAXENDA }));
  const ZMIANA = [p('end', '2026-04-08', 104, WEGOVY), p('start', '2026-04-08', 104, SAXENDA)];
  const LETNI = [p('start', '2026-04-06', 100, SAXENDA), p('continue', '2026-06-08', 97, SAXENDA)];
  const GABINET = p('continue', '2026-08-10', 94.8, SAXENDA), DOMOWY = p('continue', '2026-08-10', 95.4, SAXENDA, DOM);

  it.each([
    // dotąd: cykl bez Włączenia, ocena niedostępna; od P-OCENA-OD-DAWKI „odstawić” wymaga dawki we wpisach
    ['K-1: zmiana leku jednego dnia', [...WEG, ZMIANA[0], { ...ZMIANA[1], dose: '3,0 mg' }, p('continue', '2026-08-12', 99, SAXENDA, { dose: '3,0 mg' })], 'W112 K106 Z104 | W104 K99', 'Saxenda; aktywne; 3,0 mg · 18 tyg. · masa −4,8%', NIE_WYSTARCZA],
    ['K-1 z pustymi dawkami', [...WEG, ...ZMIANA, p('continue', '2026-08-12', 99, SAXENDA)], 'W112 K106 Z104 | W104 K99', 'Saxenda; aktywne; 18 tyg. · masa −4,8%', '⏳Za mało danych do oceny'],
    ['K-2: ten sam lek zakończony i włączony jednego dnia', [...SAX, { ...ZMIANA[0], ...SAXENDA }, ZMIANA[1], p('continue', '2026-08-12', 98.5, SAXENDA)], 'W112 K106 Z104 | W104 K98.5', 'Saxenda; aktywne; 18 tyg. · masa −5,3%', WYSTARCZA],
    // dotąd: „aktywne”, Kontynuacja po Zakończeniu
    ['K-3: Kontynuacja i Zakończenie jednego dnia', [...WEG, p('continue', '2026-04-08', 104.4, WEGOVY), ZMIANA[0]], 'W112 K106 K104.4 Z104', 'Wegovy; leczenie zakończone; 27 tyg. · masa −7,1%', 'ℹ️Ocena kliniczna — brak twardego progu SmPC'],
    ['K-4: Kontynuacja bez leku w dniu zmiany', [...WEG, p('continue', '2026-04-08', 104.4, BEZ_LEKU), ...ZMIANA, p('continue', '2026-08-12', 98.5, SAXENDA)], 'W112 K106 K104.4 Z104 | W104 K98.5', 'Saxenda; aktywne; 18 tyg. · masa −5,3%', WYSTARCZA],
    // dotąd: −5,2% albo −4,6%, zależnie od kolejności zapisu
    ['K-5: gabinet, potem pomiar od pacjenta', [...LETNI, GABINET, DOMOWY], 'W100 K97 K95.4 K94.8', 'Saxenda; aktywne; 18 tyg. · masa −5,2%', WYSTARCZA],
    ['K-5: pomiar od pacjenta, potem gabinet', [...LETNI, DOMOWY, GABINET], 'W100 K97 K95.4 K94.8', 'Saxenda; aktywne; 18 tyg. · masa −5,2%', WYSTARCZA],
    // dotąd: −1,6%, niewystarczająca
    ['K-6: dwa pomiary z gabinetu — liczy się zapisany później', [LETNI[0], { ...GABINET, weight: 98.4 }, GABINET], 'W100 K98.4 K94.8', 'Saxenda; aktywne; 18 tyg. · masa −5,2%', WYSTARCZA],
    // dotąd: „Zapis cyklu wymaga uporządkowania”
    ['K-7: Kontynuacja w dniu Włączenia', [LETNI[0], p('continue', '2026-04-06', 99.6, SAXENDA, DOM), { ...GABINET, weight: 94 }], 'W100 K99.6 K94', 'Saxenda; aktywne; 18 tyg. · masa −6,0%', WYSTARCZA],
  ])('%s', (_nazwa, wpisy, cykle, stan, wynik) => {
    const w = kartaPo(wpisy);
    expect([w.cykle, w.niezgodne, pasek(w), werdykt(w)]).toEqual([cykle, [], `Leczenie otyłości — ${stan}`, wynik]);
  });

  it('K-8: dawna lista z samym Zakończeniem w dniu Włączenia innego leku: Zakończenie nie zamyka nowego cyklu', () => {
    const w = kartaPo([p('continue', '2026-08-12', 98.5, SAXENDA)], { lista: ZMIANA.map((d, i) => ({ id: `dawny-${i}`, ...d })) });
    expect([w.cykle, w.niezgodne, pasek(w), werdykt(w)]).toEqual(['Z104 | W104 K98.5', ['zakonczenie-bez-wizyt'], 'Leczenie otyłości — Saxenda; aktywne; 18 tyg. · masa −5,3%', WYSTARCZA]);
  });

  it.each([['Wegovy', WEGOVY], ['Saxenda', SAXENDA]])('K-8 z pomiarem z tego samego dnia (dawne Zakończenie: %s): Zakończenie nadal stoi przed Włączeniem, a pomiar da się dopisać', (_lek, lek) => {
    const lista = [{ id: 'dawny-0', ...ZMIANA[0], ...lek }, { id: 'dawny-1', ...ZMIANA[1] }], dom = p('continue', '2026-04-08', 103.6, SAXENDA, DOM);
    const oczekiwane = ['Z104 | W104 K103.6 K98.5', ['zakonczenie-bez-wizyt'], WYSTARCZA];
    const w = kartaPo([dom, p('continue', '2026-08-12', 98.5, SAXENDA)], { lista });
    expect([w.cykle, w.niezgodne, werdykt(w)]).toEqual(oczekiwane);
    const zListy = kartaPo([p('continue', '2026-08-12', 98.5, SAXENDA)], { lista: [...lista, { id: 'dawny-2', ...dom }] });
    expect([zListy.cykle, zListy.niezgodne, werdykt(zListy)]).toEqual(oczekiwane);
    const bez = kartaPo([p('continue', '2026-08-12', 98.5, SAXENDA)], { lista });
    expect(karta({}).okno.VildaCykleLeczenia.sprawdz(bez.stan.punkty, { rodzaj: 'dodaj', punkt: { ...dom } })).toMatchObject({ ok: true, cykl: { numer: 2 } });
  });

  it('podgląd w DocPro i okno wpisu w Karcie (identyfikator bez chwili) oceniają wpis tak samo jak zapis', () => {
    const C = karta({}).okno.VildaCykleLeczenia;
    const uklady = [
      [...WEG, p('continue', '2026-04-08', 104.4, BEZ_LEKU), ...ZMIANA],
      [...WEG.map((d) => ({ ...d, ...SAXENDA })), { ...ZMIANA[0], ...SAXENDA }, ZMIANA[1]],
      [ZMIANA[1]],
      [...WEG, p('continue', '2026-04-08', 104.4, BEZ_LEKU), ZMIANA[0]],
    ].map((w) => kartaPo(w).stan.punkty);
    const wynik = (lista, d) => { const x = C.sprawdz(lista, { rodzaj: 'dodaj', punkt: d }); return [x.ok, x.kod, x.cykl && x.cykl.numer, x.komunikat, x.ok && x.punkty.map((y) => (y === d ? 'nowy' : y.id))]; };
    uklady.forEach((lista) => ['start', 'continue', 'end'].forEach((t) => [WEGOVY, SAXENDA, BEZ_LEKU].forEach((lek) => {
      const d = p(t, '2026-04-08', 103.6, lek), zapis = wynik(lista, { ...d });
      ['obm-podglad', 'vdo-kandydat'].forEach((id) => expect(wynik(lista, { ...d, id })).toEqual(zapis));
    })));
    expect(wynik(uklady[0], { id: 'vdo-kandydat', ...p('continue', '2026-04-08', 103.6, SAXENDA) }).slice(0, 3)).toEqual([true, undefined, 2]);
    expect(wynik(uklady[2], { id: 'obm-podglad', ...p('end', '2026-04-08', 103.6, SAXENDA) }).slice(0, 3)).toEqual([true, undefined, 1]);
  });

  it('usunięcie Włączenia nowego cyklu, gdy przesunęłoby wizytę do poprzedniego: prawdziwy powód i wykonalna rada', () => {
    const C = karta({}).okno.VildaCykleLeczenia, lista = kartaPo([...WEG, ...ZMIANA, p('continue', '2026-04-08', 103.6, BEZ_LEKU)]).stan.punkty;
    const wlaczenie = lista.find((x) => x.type === 'start' && x.dateISO === '2026-04-08');
    expect(C.sprawdz(lista, { rodzaj: 'usun', id: wlaczenie.id }).komunikat).toBe('Bez tego wpisu Kontynuacja 08.04.2026, 103,6 kg, przeszłaby z cyklu 2 do cyklu 1. Najpierw popraw datę albo lek tamtego wpisu.');
    const bezWizyty = lista.filter((x) => x.weight !== 103.6);
    expect(C.sprawdz(bezWizyty, { rodzaj: 'usun', id: wlaczenie.id })).toMatchObject({ ok: true, uwaga: 'utrata-wlaczenia' });
  });

  it('usunięcie pierwszego Włączenia: powód wskazuje wpis, który naprawdę zmienia cykl; pomiar z dawnym lekiem zostaje przed jego Zakończeniem', () => {
    const C = karta({}).okno.VildaCykleLeczenia, masy = (r) => C.podziel(r.punkty).cykle.map((c) => c.punkty.map((x) => x.weight).join(' ')).join(' | ');
    const jeden = kartaPo([WEG[0], { ...ZMIANA[0], ...SAXENDA }, p('continue', '2026-04-08', 104.4, SAXENDA), ZMIANA[1], p('end', '2026-08-12', 98.5, SAXENDA)].map((d) => ({ ...d, ...SAXENDA }))).stan.punkty;
    expect(C.sprawdz(jeden, { rodzaj: 'usun', id: jeden[0].id }).komunikat).toBe('Bez tego wpisu Kontynuacja 08.04.2026, 104,4 kg, przeszłaby z cyklu 1 do cyklu 2. Najpierw popraw datę albo lek tamtego wpisu.');
    const dwa = kartaPo([WEG[0], ...ZMIANA, p('continue', '2026-04-08', 104.4, WEGOVY, DOM), p('continue', '2026-08-12', 98.5, SAXENDA)]).stan.punkty;
    const r = C.sprawdz(dwa, { rodzaj: 'usun', id: dwa[0].id });
    expect([r.ok, masy(r)]).toEqual([true, '104.4 104 | 104 98.5']);
  });

  it('dawna lista z samym Zakończeniem po zmianie leku: pomiar z dawnym lekiem z tego dnia da się dopisać i należy do dawnego leczenia', () => {
    const w = kartaPo([p('continue', '2026-04-08', 104.4, WEGOVY, DOM), p('continue', '2026-08-12', 98.5, SAXENDA)], { lista: ZMIANA.map((d, i) => ({ id: `dawny-${i}`, ...d })) });
    expect([w.cykle, w.niezgodne, werdykt(w)]).toEqual(['K104.4 Z104 | W104 K98.5', [], WYSTARCZA]);
  });

  it('dawna lista bez chwili zapisu w identyfikatorach: po pierwszej poprawce kolejność taka, jaką pokazał ekran', () => {
    const { D } = kartaPo([]), C = karta({}).okno.VildaCykleLeczenia, lista = [{ ...ZMIANA[0], ...SAXENDA }, ZMIANA[1], p('continue', '2026-08-12', 98.5, SAXENDA)].map((d, i) => ({ id: `dawny-${i}`, ...d }));
    const stan = D.zloz([], lista), dane = { ...lista[1], weight: 103.5 }, dzialanie = { rodzaj: 'edytuj', id: 'dawny-1', punkt: dane };
    const plan = D.planDzialania(stan, PID, { rodzaj: 'popraw', id: 'dawny-1', dane }, { teraz: new Date('2026-12-22T10:00:00Z') });
    const notatki = plan.wersje.map((v, i) => { const kiedy = new Date(Date.parse('2026-12-22T10:00:01Z') + i * 50).toISOString(); return { ...D.zakoduj(PID, v), createdAtISO: kiedy, updatedAtISO: kiedy }; });
    expect(D.zloz(notatki.reverse(), []).punkty.map((x) => x.weight)).toEqual([104, 103.5, 98.5]);
    expect(C.podziel(C.sprawdz(stan.punkty, dzialanie).punkty).punkty.map((x) => x.weight)).toEqual([104, 103.5, 98.5]);
  });

  it('lista z „Migracji z notatek” (jedna chwila dla wszystkich): kolejność listy, a nie losowa końcówka identyfikatora', () => {
    const { D } = kartaPo([]);
    [['mmmmm', 'zzzzz', 'aaaaa'], ['mmmmm', 'aaaaa', 'zzzzz']].forEach((konc) => {
      const lista = [LETNI[0], { ...GABINET, weight: 98.4 }, GABINET].map((d, i) => ({ id: `1780000000000-mig-${konc[i]}`, ...d }));
      expect(D.zloz([], lista).punkty.map((x) => x.weight)).toEqual([100, 98.4, 94.8]);
      // Zmiana leku jednego dnia: narzędzie zapisuje listę w kolejności ekranu, a podział na cykle od niej nie zależy.
      const zmiana = [...WEG, ...ZMIANA].map((d, i) => ({ id: `1780000000000-mig-${konc[i % 3]}${i}`, ...d }));
      [zmiana, [zmiana[0], zmiana[1], zmiana[3], zmiana[2]]].forEach((l) => expect(D.zloz([], l).punkty.map((x) => `${x.type} ${x.weight}`)).toEqual(['start 112', 'continue 106', 'end 104', 'start 104']));
      const samo = [ZMIANA[0], ZMIANA[1]].map((d, i) => ({ id: `1780000000000-mig-${konc[i]}`, ...d, ...SAXENDA }));
      [samo, samo.slice().reverse()].forEach((l) => expect(D.zloz([], l).punkty.map((x) => x.type)).toEqual(l.map((x) => x.type)));
      // Leczenie włączone i zakończone jednego dnia zostaje jednym zamkniętym cyklem.
      const dzien = ['start', 'continue', 'end'].map((type, i) => ({ id: `1780000000000-mig-${konc[i]}`, ...ZMIANA[0], type }));
      expect(D.zloz([], dzien).punkty.map((x) => x.type)).toEqual(['start', 'continue', 'end']);
    });
  });

  it('Kontynuacja z wcześniejszą datą nie rozdziela Włączenia i Zakończenia z jednego dnia', () => {
    const C = karta({}).okno.VildaCykleLeczenia, w = kartaPo([ZMIANA[1], { ...ZMIANA[0], ...SAXENDA }]), KON = p('continue', '2026-03-10', 105, SAXENDA);
    expect(w.cykle).toBe('W104 Z104');
    expect(C.sprawdz(w.stan.punkty, { rodzaj: 'dodaj', punkt: KON })).toMatchObject({ ok: false, kod: 'przed-wlaczeniem' });
    const z3 = kartaPo([ZMIANA[1], { ...KON, dateISO: '2026-04-08' }, { ...ZMIANA[0], ...SAXENDA }]);
    expect(C.sprawdz(z3.stan.punkty, { rodzaj: 'edytuj', id: z3.stan.punkty[1].id, punkt: { ...KON } })).toMatchObject({ ok: false, kod: 'przed-wlaczeniem' });
  });

  it('dawny zapis bez Zakończenia przy zmianie leku: pomiar z dotychczasowym lekiem z dnia zmiany da się dopisać i stoi przed nowym', () => {
    const C = karta({}).okno.VildaCykleLeczenia, lista = [...SAX, p('continue', '2026-04-08', 104, WEGOVY)].map((d, i) => ({ id: `dawny-${i}`, ...d }));
    const nowy = p('continue', '2026-04-08', 104.4, SAXENDA), r = C.sprawdz(lista, { rodzaj: 'dodaj', punkt: nowy });
    expect(r).toMatchObject({ ok: true, cykl: { numer: 1 } });
    expect(C.podziel(r.punkty).punkty.map((x) => x.weight)).toEqual([112, 106, 104.4, 104]);
    expect(C.podziel(r.punkty).niezgodnosci.map((n) => n.kod)).toEqual(['zmiana-substancji']);
  });

  it('zapis zmienia porządek listy tylko wtedy, gdy dawny czytałby się inaczej', () => {
    const C = karta({}).okno.VildaCykleLeczenia, masy = (r) => r.punkty.map((x) => x.weight);
    const lista = [LETNI[0], GABINET].map((d, i) => ({ id: `dawny-${i}`, ...d }));
    expect(masy(C.sprawdz(lista, { rodzaj: 'dodaj', punkt: { ...LETNI[1] } }))).toEqual([100, 94.8, 97]);
    expect(masy(C.sprawdz(lista, { rodzaj: 'dodaj', punkt: { ...DOMOWY } }))).toEqual([100, 95.4, 94.8]);
  });

  it('kolejność nie zależy od kolejności notatek ani od poprawek: każde urządzenie widzi to samo', () => {
    const w = kartaPo([...WEG, p('continue', '2026-04-08', 104.4, WEGOVY), ...ZMIANA, p('continue', '2026-04-08', 103.9, SAXENDA, DOM)]);
    const jak = (notatki) => w.D.zloz(notatki, []).punkty.map((x) => x.weight);
    const poprawka = w.D.planPoprawki(w.stan, PID, w.stan.punkty[2].id, { ...w.stan.punkty[2], comment: 'poprawka' }, { teraz: new Date('2026-12-05T10:00:00Z') });
    const notatki = [...w.notatki, ...poprawka.wersje.map((v) => ({ ...w.D.zakoduj(PID, v), createdAtISO: '2026-12-05T10:00:00.000Z', updatedAtISO: '2026-12-05T10:00:00.000Z' }))];
    let ziarno = 5;
    const los = (n) => { ziarno = ziarno * 16807 % 2147483647; return ziarno % n; };
    for (let i = 0; i < 200; i += 1) {
      const t = notatki.slice();
      for (let j = t.length - 1; j > 0; j -= 1) { const k = los(j + 1); [t[j], t[k]] = [t[k], t[j]]; }
      expect(jak(t)).toEqual([112, 106, 104.4, 104, 104, 103.9]);
    }
  });

  it('chwila zapisu z identyfikatora: wpis dziennika, dawny punkt i punkt przeniesiony, także kilka razy', () => {
    const C = karta({}).okno.VildaCykleLeczenia, t = Date.parse('2026-04-14T10:00:00Z');
    [`otyl-${t.toString(36)}-abcdefgh`, `${t}-ab12c`, `${t}-mig-1`, `otylm-abc1234-${t}-ab12c`, `otylm-abc1234-otylm-xyz9876-otyl-${t.toString(36)}-abcdefgh`].forEach((id) => expect(C.chwilaZId(id), id).toBe(t));
    ['', null, 'p1', 'bez-id-abc1234', 'otylm-abc1234-p1', '1234567890123-ab', 'otyl-00000001-abcdefgh'].forEach((id) => expect(C.chwilaZId(id), String(id)).toBeNull());
  });

  it('dwa Zakończenia z jednego dnia o różnej masie: dopisek w Karcie; różne leki i Kontynuacje — bez dopisku', () => {
    const dopiski = (w) => w.k.r.tresc.querySelectorAll('.vdo-dop').map(tekst);
    expect(dopiski(kartaPo([...WEG, ZMIANA[0], { ...ZMIANA[0], weight: 103.8 }]))).toEqual(['Drugie Zakończenie z 08.04.2026. Jeśli to ten sam wpis, zostaw tylko jeden.']);
    expect(dopiski(kartaPo([...WEG, ...ZMIANA, { ...ZMIANA[1], weight: 103.8 }]))).toEqual(['Drugie Włączenie z 08.04.2026. Jeśli to ten sam wpis, zostaw tylko jeden.']);
    expect(dopiski(kartaPo([...WEG, ...ZMIANA, { ...ZMIANA[0], ...SAXENDA, weight: 103.8 }]))).toEqual([]);
    expect(dopiski(kartaPo([...LETNI, GABINET, DOMOWY]))).toEqual([]);
  });

  it('dopisek o drugim Zakończeniu stoi przy wpisie, który da się usunąć — w obu kolejnościach zapisu', () => {
    const C = karta({}).okno.VildaCykleLeczenia;
    [[104, 103.8], [103.8, 104]].forEach((masy) => {
      const w = kartaPo([...WEG, ...masy.map((weight) => ({ ...ZMIANA[0], weight }))]), oznaczone = w.stan.wpisy.filter((x) => x.powtarza);
      expect(oznaczone.map((x) => [x.punkt.weight, x.powtarza.weight])).toEqual([[masy[1], masy[0]]]);
      expect(C.sprawdz(w.stan.punkty, { rodzaj: 'usun', id: oznaczone[0].punkt.id }).ok).toBe(true);
      expect(C.sprawdz(w.stan.punkty, { rodzaj: 'usun', id: oznaczone[0].powtarza.id }).ok).toBe(false);
    });
  });

  it('trzy Zakończenia i dwa Włączenia jednego dnia: dopisek przy każdym poza pierwszym na liście, niezależnie od kolejności notatek', () => {
    const { D } = kartaPo([]), C = karta({}).okno.VildaCykleLeczenia;
    [[[WEG[0], ...[104, 103.8, 103.6].map((weight) => ({ ...ZMIANA[0], weight }))], [103.8, 103.6]], [[LETNI[0], { ...LETNI[0], weight: 99 }, GABINET], [99]]].forEach(([wpisy, zDopiskiem]) => {
      const w = kartaPo(wpisy);
      [w.notatki, w.notatki.slice().reverse()].forEach((notatki) => {
        const stan = D.zloz(notatki, []);
        expect(stan.punkty.filter((x) => stan.wpisy.find((y) => y.punkt === x).powtarza).map((x) => x.weight)).toEqual(zDopiskiem);
      });
      const ostatni = w.stan.punkty.find((x) => x.weight === zDopiskiem[zDopiskiem.length - 1]), r = C.sprawdz(w.stan.punkty, { rodzaj: 'usun', id: ostatni.id });
      expect([r.ok, r.potwierdz]).toEqual([true, undefined]);
    });
    const w = kartaPo([LETNI[0], { ...LETNI[0], weight: 99 }, GABINET]); // zostaje drugie Włączenie, więc ocena nie jest wstrzymana
    expect(C.sprawdz(w.stan.punkty, { rodzaj: 'usun', id: w.stan.punkty[0].id })).not.toHaveProperty('potwierdz');
  });

  it('możliwa powtórka z innego dnia albo innego rodzaju nie jest nazywana drugim Włączeniem ani Zakończeniem', () => {
    const K = karta({}), D = K.okno.VildaDziennikOtylosci, w = kartaPo([p('start', '2026-04-06', 100, SAXENDA)]), punkt = w.stan.punkty[0];
    const notatka = (v, kiedy) => ({ ...D.zakoduj(PID, v), createdAtISO: kiedy, updatedAtISO: kiedy });
    const kopie = D.planMigracji({ niezmigrowane: [{ id: punkt.id, punkt }] }, PID);
    [{ dateISO: '2026-04-20' }, { type: 'end', dateISO: '2026-08-20' }].forEach((zmiana) => {
      const poprawiona = { ...kopie[0], id: 'otylw-poprawka-kopii', op: 'poprawka', zamiast: kopie[0].id, replaces: kopie[0].id, dane: { ...kopie[0].dane, ...zmiana, weight: 99 } };
      const notatki = [notatka(poprawiona, '2026-12-03T08:00:00.000Z'), ...kopie.map((v) => notatka(v, '2026-12-02T08:00:00.000Z')), ...w.notatki], stan = D.zloz(notatki, []);
      expect(stan.wpisy).toHaveLength(2);
      const tresc = tekst(zbuduj({}, notatki, { K: karta({}) }).r.tresc);
      expect(tresc).toContain('Możliwa powtórka wpisu z 06.04.2026');
      expect(tresc).not.toContain('Drugie ');
    });
  });

  it('Zakończenie z dnia Włączenia, którego powtórkę połączono: dopisek prosi o usunięcie, bo zamyka cykl w dniu rozpoczęcia', () => {
    const w = kartaPo([p('start', '2026-04-06', 100, SAXENDA)]), id = w.stan.punkty[0].id;
    const powtorka = w.D.planMigracji({ niezmigrowane: [{ id, punkt: w.stan.punkty[0] }] }, PID).map((v) => ({ ...w.D.zakoduj(PID, v), createdAtISO: '2026-12-02T08:00:00.000Z', updatedAtISO: '2026-12-02T08:00:00.000Z' }));
    zaMinute();
    const zak = w.D.planNowego(w.stan, PID, p('end', '2026-04-06', 100, SAXENDA), { teraz: new Date('2026-12-03T08:00:00Z') }).wersje.map((v) => ({ ...w.D.zakoduj(PID, v), createdAtISO: '2026-12-03T08:00:00.000Z', updatedAtISO: '2026-12-03T08:00:00.000Z' }));
    const zbedne = (notatki) => w.D.zloz(notatki, []).wpisy.map((x) => !!x.zbedne);
    expect(zbedne([...zak, ...powtorka, ...w.notatki])).toEqual([true, false]);
    expect(zbedne([...zak, ...w.notatki])).toEqual([false, false]);
    // Potrzebne, gdy po nim zaczyna się inny lek: bez niego dwa leczenia stałyby w jednym cyklu.
    const potem = (lek) => { const s = w.D.zloz([...zak, ...powtorka, ...w.notatki], []); return w.D.planNowego(s, PID, p('continue', '2026-08-10', 95, lek), { teraz: new Date('2026-12-04T08:00:00Z'), bezWlaczenia: true }).wersje.map((v) => ({ ...w.D.zakoduj(PID, v), createdAtISO: '2026-12-04T08:00:00.000Z', updatedAtISO: '2026-12-04T08:00:00.000Z' })); };
    expect(zbedne([...potem(SAXENDA), ...zak, ...powtorka, ...w.notatki]).filter(Boolean)).toHaveLength(1);
    expect(zbedne([...potem(WEGOVY), ...zak, ...powtorka, ...w.notatki]).filter(Boolean)).toHaveLength(0);
    expect(tekst(zbuduj({}, [...zak, ...powtorka, ...w.notatki], { K: karta({}) }).r.tresc)).toContain('Jeśli dopisano je, żeby rozdzielić powtórzone wpisy, usuń je.');
  });

  it('zbędne Zakończenie da się usunąć także wtedy, gdy są po nim wizyty — cykl i ocena wracają', () => {
    const w = kartaPo([...LETNI, GABINET]), C = karta({}).okno.VildaCykleLeczenia, id = w.stan.punkty[0].id;
    const powtorka = w.D.planMigracji({ niezmigrowane: [{ id, punkt: w.stan.punkty[0] }] }, PID).map((v) => ({ ...w.D.zakoduj(PID, v), createdAtISO: '2026-12-02T08:00:00.000Z', updatedAtISO: '2026-12-02T08:00:00.000Z' }));
    const zak = w.D.planNowego(w.stan, PID, p('end', '2026-04-06', 100, SAXENDA), { teraz: new Date('2026-12-03T08:00:00Z') }).wersje.map((v) => ({ ...w.D.zakoduj(PID, v), createdAtISO: '2026-12-03T08:00:00.000Z', updatedAtISO: '2026-12-03T08:00:00.000Z' }));
    const stan = w.D.zloz([...zak, ...powtorka, ...w.notatki], []), zbedne = stan.wpisy.find((x) => x.zbedne);
    expect(zbedne.punkt.type).toBe('end');
    const r = C.sprawdz(stan.punkty, { rodzaj: 'usun', id: zbedne.punkt.id });
    expect([r.ok, r.ok && C.podziel(r.punkty).cykle.map((c) => c.punkty.map((x) => x.weight))]).toEqual([true, [[100, 97, 94.8]]]);
    // Ocena zmienia się po usunięciu, więc najpierw pytanie — w DocPro i w Karcie to samo.
    expect(r.potwierdz).toBe('Bez tego Zakończenia cykl 1 i cykl 2 będą jednym leczeniem, a redukcja i ocena wg ChPL policzą się od Włączenia 06.04.2026. Usunąć punkt?');
    // Zakończenie, po którym jest nowe Włączenie, nadal dzieli cykle.
    const dwa = kartaPo([LETNI[0], p('end', '2026-04-06', 100, SAXENDA), { ...LETNI[0], dateISO: '2026-06-08' }]).stan.punkty;
    expect(C.sprawdz(dwa, { rodzaj: 'usun', id: dwa[1].id })).toMatchObject({ ok: false, kod: 'polaczenie-cykli' });
  });

  it('Zakończenie z dnia Włączenia, po którym leczenie idzie dalej innym lekiem: usunięcie nie łączy dwóch leczeń', () => {
    const C = karta({}).okno.VildaCykleLeczenia, lista = [LETNI[0], p('end', '2026-04-06', 100, SAXENDA), p('continue', '2026-08-10', 95, WEGOVY)].map((d, i) => ({ id: `dawny-${i}`, ...d }));
    expect(C.sprawdz(lista, { rodzaj: 'usun', id: 'dawny-1' })).toMatchObject({ ok: false, kod: 'polaczenie-cykli' });
    const tenSam = lista.map((x, i) => (i === 2 ? { ...x, ...SAXENDA } : x));
    expect(C.sprawdz(tenSam, { rodzaj: 'usun', id: 'dawny-1' })).toMatchObject({ ok: true, uwaga: 'scalenie' });
    // Włączenie bez leku: lek pierwszego leczenia zna tylko Zakończenie.
    const bezLeku = lista.map((x, i) => (i === 0 ? { ...x, ...BEZ_LEKU } : x));
    expect(C.sprawdz(bezLeku, { rodzaj: 'usun', id: 'dawny-1' })).toMatchObject({ ok: false, kod: 'polaczenie-cykli' });
    // Zmiana leku dopiero dalej była na liście już przedtem i nie wynika z tego usunięcia.
    const pozniej = [tenSam[0], tenSam[1], { ...tenSam[2], id: 'dawny-1b', dateISO: '2026-06-08', ageMonths: 5 }, { ...lista[2] }];
    expect(C.podziel(pozniej).niezgodnosci.map((n) => n.kod)).toEqual(['zmiana-substancji']);
    expect(C.sprawdz(pozniej, { rodzaj: 'usun', id: 'dawny-1' })).toMatchObject({ ok: true, uwaga: 'scalenie' });
  });

  it('dopisek o zbędnym Zakończeniu: brak, gdy lek leczenia zna tylko to Zakończenie, a po nim jest inny', () => {
    const w = kartaPo([{ ...p('start', '2026-04-06', 100, BEZ_LEKU) }]), id = w.stan.punkty[0].id;
    const zapis = (v, iso) => ({ ...w.D.zakoduj(PID, v), createdAtISO: iso, updatedAtISO: iso });
    const powtorka = w.D.planMigracji({ niezmigrowane: [{ id, punkt: w.stan.punkty[0] }] }, PID).map((v) => zapis(v, '2026-12-02T08:00:00.000Z'));
    let notatki = [...powtorka, ...w.notatki];
    const dodaj = (d, iso) => { vi.setSystemTime(new Date(iso)); notatki = [...w.D.planNowego(w.D.zloz(notatki, []), PID, d, { teraz: new Date(iso), bezWlaczenia: true }).wersje.map((v) => zapis(v, iso)), ...notatki]; };
    dodaj(p('end', '2026-04-06', 100, WEGOVY), '2026-12-03T08:00:00.000Z');
    expect(w.D.zloz(notatki, []).wpisy.filter((x) => x.zbedne)).toHaveLength(1);
    dodaj(p('continue', '2026-08-10', 94.8, SAXENDA), '2026-12-04T08:00:00.000Z');
    expect(w.D.zloz(notatki, []).wpisy.filter((x) => x.zbedne)).toHaveLength(0);
  });

  it('usunięcie wpisu, po którym w cyklu zostałoby samo Zakończenie: jest powód, bez rady nie do wykonania', () => {
    const C = karta({}).okno.VildaCykleLeczenia, lista = kartaPo([ZMIANA[1], { ...ZMIANA[0], ...SAXENDA, weight: 104.2 }, { ...WEG[0], ...SAXENDA, dateISO: '2026-02-10', ageMonths: 1, ageYears: 40 }, p('continue', '2026-08-12', 98.5, SAXENDA)]).stan.punkty;
    expect(C.sprawdz(lista, { rodzaj: 'usun', id: lista[0].id })).toMatchObject({ ok: false, komunikat: 'Bez tego wpisu w cyklu 1 zostałoby samo Zakończenie (08.04.2026).' });
    // To samo, gdy przeszłaby Kontynuacja: żadna zmiana jej daty nie odblokuje usunięcia.
    const w = (id, x) => ({ ...x, id }), k = [w('dawny-0', { ...WEG[0], ...SAXENDA, dateISO: '2026-02-10', ageMonths: 1, ageYears: 40 }), w('dawny-1', { ...ZMIANA[0], ...BEZ_LEKU }), w('dawny-2', { ...ZMIANA[0], ...WEGOVY, type: 'continue', weight: 104.2 }), w('dawny-3', p('continue', '2026-08-12', 98.5, WEGOVY))];
    expect(C.podziel(k)).toMatchObject({ niezgodnosci: [], cykle: [{}, {}] });
    expect(C.sprawdz(k, { rodzaj: 'usun', id: 'dawny-0' })).toMatchObject({ ok: false, komunikat: 'Bez tego wpisu w cyklu 1 zostałoby samo Zakończenie (08.04.2026).' });
    // Wpis z innego cyklu niż samo Zakończenie: powód wskazuje wpis, który by przeszedł, i radę, która działa.
    const inny = [w('otyl-mx4e0001-aaaaaaaa', { ...ZMIANA[1], ...WEGOVY, weight: 100 }), w('otyl-mx4f0001-aaaaaaaa', { ...ZMIANA[1], ...SAXENDA, weight: 99 }), w('otyl-mx4g0001-aaaaaaaa', { ...ZMIANA[0], ...SAXENDA, weight: 98 })];
    expect(C.sprawdz(inny, { rodzaj: 'usun', id: inny[0].id })).toMatchObject({ ok: false, komunikat: expect.stringMatching(/^Bez tego wpisu Włączenie 08\.04\.2026, 99 kg, przeszłoby z cyklu 2 do cyklu 1\. Najpierw popraw datę albo lek tamtego wpisu\.$/) });
  });

  it('pytanie o przejście do innego cyklu nazywa to, co się zmienia: datę albo lek', () => {
    const C = karta({}).okno.VildaCykleLeczenia, lista = kartaPo([...WEG, p('continue', '2026-04-08', 104.4, WEGOVY), ...ZMIANA, p('continue', '2026-08-12', 98.5, SAXENDA)]).stan.punkty;
    const k = lista.find((x) => x.weight === 104.4), pytanie = (zmiana) => C.sprawdz(lista, { rodzaj: 'edytuj', id: k.id, punkt: { ...k, ...zmiana } }).potwierdz;
    expect(pytanie(SAXENDA)).toBe('Ta zmiana przenosi punkt z cyklu 1 do cyklu 2. Zapisać zmiany?');
    expect(pytanie({ ...SAXENDA, dateISO: '2026-06-10', ageMonths: 5 })).toBe('Nowa data przenosi punkt z cyklu 1 do cyklu 2. Zapisać zmiany?');
  });

  it('Zakończenie poprzedniego leku z dnia Włączenia z połączoną powtórką jest potrzebne — bez dopisku', () => {
    const w = kartaPo([...WEG, ...ZMIANA]), nowe = w.stan.punkty.find((x) => x.type === 'start' && x.dateISO === '2026-04-08');
    const powtorka = w.D.planMigracji({ niezmigrowane: [{ id: nowe.id, punkt: nowe }] }, PID).map((v) => ({ ...w.D.zakoduj(PID, v), createdAtISO: '2026-12-02T08:00:00.000Z', updatedAtISO: '2026-12-02T08:00:00.000Z' }));
    const stan = w.D.zloz([...powtorka, ...w.notatki], []);
    expect(stan.wpisy.filter((x) => x.powtorki.length).map((x) => x.punkt.id)).toEqual([nowe.id]);
    expect(stan.wpisy.filter((x) => x.zbedne)).toEqual([]);
  });

  it('co reguły przyjmą przy zapisie, tak samo się odczyta — wszystkie układy do 3 wpisów z jedną datą', () => {
    const K = karta({}), D = K.okno.VildaDziennikOtylosci, C = K.okno.VildaCykleLeczenia, DZIEN = '2026-04-08';
    const rodzaje = ['start', 'continue', 'end'].flatMap((t) => [WEGOVY, SAXENDA, BEZ_LEKU].map((lek) => [t, lek]));
    const podzial = (punkty) => C.podziel(punkty).cykle.map((c) => c.punkty.map((x) => x.id));
    let przyjete = 0;
    const dodaj = (stan, d) => {
      const bezId = { ...d }, r1 = C.sprawdz(stan.lista, { rodzaj: 'dodaj', punkt: bezId });
      const r = r1.wybor ? C.sprawdz(stan.lista, { rodzaj: 'dodaj', punkt: bezId }, { bezWlaczenia: true }) : r1;
      if (!r.ok) return null;
      const teraz = zaMinute(), iso = teraz.toISOString(), plan = D.planNowego({ wpisy: [], punkty: [] }, PID, d, { teraz });
      return { lista: r.punkty.map((x) => (x === bezId ? { ...d, id: plan.entryId } : x)), notatki: [...plan.wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: iso, updatedAtISO: iso })), ...stan.notatki] };
    };
    const dalej = (stan, ile) => {
      if (stan.lista.length) { przyjete += 1; expect(podzial(D.zloz(stan.notatki, []).punkty)).toEqual(podzial(stan.lista)); }
      if (ile) rodzaje.forEach(([t, lek]) => { const po = dodaj(stan, p(t, DZIEN, 104, lek)); if (po) dalej(po, ile - 1); });
    };
    const PUSTY = { lista: [], notatki: [] };
    dalej(PUSTY, 3);
    dalej(WEG.reduce(dodaj, PUSTY), 3);
    expect(przyjete).toBe(363);
  });
});

// GROWTH-PRED-REINEHR, „Zero to brak danych” (zgoda właściciela 2026-12-23): „Analiza” czyta prognozy zapisane z wizytą bez przeliczenia.
// Wizyty zapisane przed poprawką „bez aktualnego wzrostu nie ma prognozy” mają Reinehra z wynikiem 0 cm: to brak wyniku.
describe('„Analiza” GH: zapisana prognoza 0 cm i wzrost rodzica 0 cm to brak danych', () => {
  const bp = { available: true, predictedAdultHeightCm: 172.4, predictionIntervalLowerCm: 167.1, predictionIntervalUpperCm: 177.7 };
  const reinehr = (cm) => ({ available: true, predictedAdultHeightCm: cm, currentHeightCm: cm === 0 ? 0 : 150, percentAdultHeight: 85.8 });
  const RODZICE = { motherHeight: '165', fatherHeight: '180' };
  function analiza(data, rodzice = RODZICE) {
    const zaawansowane = { ...rodzice, data };
    const przed = JSON.stringify(zaawansowane);
    const K = karta();
    K.okno.vildaMpSdsStats = (mph) => ({ sd: (mph - 176) / 7, percentile: 50 }); // atrapa rdzenia mpSDS
    const k = zbuduj({ plec: 'M', ghTherapyPoints: G1 }, [], { K }, { zaawansowane });
    expect(JSON.stringify(zaawansowane), 'zapis wizyty bez zmian').toBe(przed);
    return { kafel: k.kafel, tresc: tekst(k.gh.widok('analiza')) };
  }

  it.each([[0], [-5.8]])('dawny zapis „Reinehr %s cm” nie ma kafla; inne metody i MPH zostają', (cm) => {
    const a = analiza({ bayleyPinneau: bp, reinehr: reinehr(cm) });
    expect(a.kafel('Reinehr')).toBeNull();
    expect(a.kafel('Bayley-Pinneau').v).toContain('172,4');
    expect(a.kafel('Potencjał genetyczny (MPH)').v).toContain('179');
    expect(a).toEqual({ ...analiza({ bayleyPinneau: bp }), kafel: expect.any(Function) });
  });

  it('jedyną zapisaną prognozą jest 0 cm: ta sama wskazówka co bez prognozy', () => {
    expect(analiza({ reinehr: reinehr(0) }).tresc).toBe(analiza({}).tresc);
    expect(analiza({ reinehr: reinehr(0) }, {}).tresc).toContain('Prognoza pojawi się tutaj po policzeniu');
  });

  it('prawdziwa zapisana prognoza zostaje: Reinehr 174,8 cm', () => {
    expect(analiza({ reinehr: reinehr(174.8) }).kafel('Reinehr').v).toContain('174,8');
  });

  it.each([['0'], [0], ['-5']])('wzrost rodzica %s: bez MPH, mpSDS i różnicy „vs MPH”, jak przy pustym polu', (brak) => {
    for (const rodzic of ['motherHeight', 'fatherHeight']) {
      const zero = analiza({ bayleyPinneau: bp }, { ...RODZICE, [rodzic]: brak });
      expect(zero.kafel('Potencjał genetyczny (MPH)')).toBeNull();
      expect(zero.tresc).toBe(analiza({ bayleyPinneau: bp }, { ...RODZICE, [rodzic]: null }).tresc);
      expect(zero.tresc).toContain('Uzupełnij wzrost rodziców (edycja karty)');
      expect(zero.tresc).not.toContain('odniesienie do wzrostu rodziców (MPH');
    }
  });
});

// 5D 1–2 (decyzje właściciela 2026-12-23): notatka z kontroli leczenia Ngenla ma pole „IGF-1 (wynik z kontroli)” jak przy leku
// dobowym. Jednostkę w zwykłej notatce o leku wpisuje się ręcznie, więc sama „mg/kg/tydz” nie wystarcza.
describe('5D 1 — notatka z kontroli leczenia GH w edytorze notatek', () => {
  const lek = (doseUnit, extra = {}) => ({ category: 'treatment', medication: { action: 'change', doseNum: 0.66, doseUnit, ...extra } });
  const TRESC = 'Kontrola leczenia hormonem wzrostu / IGF-1.\nPreparat: Ngenla 24 mg.\nProgram: SNP.\nDawka: 0,66 mg/kg/tydz.';
  it('Ngenla: z identyfikatorem punktu albo z preparatem w treści; lek dobowy jak dotąd', () => {
    const f = notatkaKontrolna();
    expect(f({ ...lek('mg/kg/tydz'), ghPointId: 'fikc-n2', body: '' })).toBe(true);
    expect(f({ ...lek('mg/kg/tydz'), body: TRESC })).toBe(true);
    expect(f({ ...lek('mg/kg/d'), body: '' })).toBe(true);
    expect(f({ ...lek('mg/kg/d', { name: 'Somatropina' }), body: '' })).toBe(true);
  });
  it('zwykła notatka o leku tygodniowym, inne jednostki i brak danych o leku — nie', () => {
    const f = notatkaKontrolna();
    expect(f({ ...lek('mg/kg/tydz', { name: 'Metotreksat' }), body: 'Dawka raz w tygodniu.' })).toBe(false);
    expect(f({ ...lek('mg/kg/tydz', { name: 'Metotreksat' }), body: 'Preparat: Metotreksat.' })).toBe(false);
    expect(f({ ...lek('mg'), ghPointId: 'fikc-n2', body: TRESC })).toBe(false);
    for (const pusta of [null, undefined, {}, { medication: null, ghPointId: 'fikc-n2' }]) expect(f(pusta)).toBeFalsy();
  });
});

// 5D 3 (decyzja właściciela 2026-12-23): etykieta mówi, co znaczy puste pole; reguła zapisu (puste = 4 tylko przy leku
// tygodniowym) bez zmian.
describe('5D 3 — „Dni od dawki” przy wyniku IGF-1 w punkcie leczenia', () => {
  it('etykieta i reguła dniIgf mówią to samo', () => {
    const w = { document: atrapaDokumentu(), addEventListener() {} };
    loadBrowserScript('vilda_gh_punkty.js', w);
    loadBrowserScript('vilda_gh_punkt_z_wiersza.js', w);
    expect(w.VildaGhPunktZWiersza.TEKSTY.dniIgf).toBe('Dni od dawki (Ngenla: puste = 4)');
    const { dniIgf } = w.VildaGhPunkty;
    expect([dniIgf(350, null, 'mg/kg/tydz'), dniIgf(350, 2, 'mg/kg/tydz'), dniIgf(350, null, 'mg/kg/d')]).toEqual([4, 2, null]);
  });
});
