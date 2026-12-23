// Poprawka D (decyzje właściciela 5A13 4–11, 2026-12-14; plansza 5A10; P-GH-DO-KARTY-5A w docs/clinical/ALGORITHMS.md):
// „Dodaj punkt GH w Karcie pacjenta” przy wierszu ręcznym karty „Zaawansowane obliczenia wzrostowe” niesie do Karty
// kliknięty wiersz (vilda_home_growth.js → vilda_patient_treatment_ui.js → VildaGhPunktyKarta.otworzWsteczny). Po udanym
// zapisie punktu Karta usuwa DOKŁADNIE ten wiersz funkcjami aplikacji, gdy nadal ma ten sam pomiar i mostek schowałby za
// nim punkt; w pozostałych przypadkach wiersz zostaje. Test wycina produkcyjne funkcje z plików (espree) i wykonuje je
// w atrapie; kluczPomiaru i pomiarWiersza pochodzą z prawdziwego vilda_gh_punkt_z_wiersza.js. Dane wyłącznie FIKCYJNE.
// Scenariusze w przeglądarce (komputer i telefon 390 px): tests/e2e/gh-punkt-z-wiersza.spec.mjs, home-workspace-growth.spec.mjs.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const zrodla = new Map();
// Jeden węzeł pliku spełniający warunek (deklaracja funkcji, deklaracja zmiennej albo metoda obiektu API) — jego źródło.
function wezel(plik, nazwa, pasuje) {
  if (!zrodla.has(plik)) {
    const tekst = readFileSync(new URL('../../' + plik, import.meta.url), 'utf8');
    zrodla.set(plik, { tekst, drzewo: parse(tekst, { ecmaVersion: 'latest', range: true }) });
  }
  const { tekst: zrodlo, drzewo } = zrodla.get(plik), znalezione = [];
  (function odwiedz(x) {
    if (!x || typeof x !== 'object') return;
    if (pasuje(x)) znalezione.push(x);
    for (const v of Object.values(x)) {
      if (Array.isArray(v)) v.forEach(odwiedz); else if (v && typeof v === 'object') odwiedz(v);
    }
  })(drzewo);
  if (znalezione.length !== 1) throw new Error('Niejednoznaczny węzeł: ' + nazwa);
  return zrodlo.slice(...znalezione[0].range);
}
const funkcja = (plik, nazwa) => wezel(plik, nazwa, (x) => x.type === 'FunctionDeclaration' && x.id?.name === nazwa);
// Stała modułu (np. var POLA_POMIARU_OKNA = [...]) — cała deklaracja, jak w pliku.
const zmienna = (plik, nazwa) => wezel(plik, nazwa, (x) => x.type === 'VariableDeclaration'
  && x.declarations.length === 1 && x.declarations[0].id?.name === nazwa);
// Metoda obiektu API (np. otworzWsteczny: function (…) {…}) jako deklaracja var o tej nazwie.
const metoda = (plik, nazwa) => 'var ' + nazwa + ' = ' + wezel(plik, nazwa, (x) => x.type === 'Property' && x.key?.name === nazwa
  && x.value?.type === 'FunctionExpression').replace(/^[^:]+:\s*/, '') + ';';
// Funkcje w trybie ścisłym, jak w plikach (każdy moduł zaczyna się od 'use strict'). zmienne — stałe modułu, metody —
// metody obiektu API.
function uruchom(kontekst, plik, nazwy, { zmienne = [], metody = [] } = {}) {
  vm.runInContext("'use strict';\n" + zmienne.map((n) => zmienna(plik, n)).join('\n') + '\n'
    + nazwy.map((n) => funkcja(plik, n)).join('\n') + '\n' + metody.map((n) => metoda(plik, n)).join('\n') + '\n'
    + [...nazwy, ...metody].map((n) => `this.${n} = ${n};`).join('\n'), kontekst);
}
const KARTA = 'vilda_gh_punkty_karta.js';

// Prawdziwy VildaGhPunktZWiersza (pomiarWiersza, kluczPomiaru) — ten sam, którego używa Karta.
function zWiersza() {
  const w = { document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, addEventListener: () => {} },
    addEventListener: () => {} };
  for (const plik of ['vilda_gh_punkty.js', 'vilda_gh_punkt_z_wiersza.js']) loadBrowserScript(plik, w);
  return w.VildaGhPunktZWiersza;
}
const PZW = zWiersza();

// Atrapa wiersza #advMeasurements: pola jak w karcie (napisy w value), strzałka (.adv-arrow-enable), atrybuty GH.
function wiersz({ lata = '9', miesiace = '0', wzrost = '128.6', masa = '29.1', wiekKostny = '', strzalka = false, ghId = null,
  ghSync = null, klasa = 'measure-row', syncId = '' } = {}) {
  const pola = { '.adv-age-years': { value: lata }, '.adv-age-months': { value: miesiace }, '.adv-height': { value: wzrost },
    '.adv-weight': { value: masa }, '.adv-bone-age': { value: wiekKostny }, '.adv-arrow-enable': { checked: strzalka } };
  return { nodeType: 1, isConnected: true, dataset: syncId ? { advIntakeSyncId: syncId } : {}, pola,
    classList: { contains: (c) => c === klasa },
    getAttribute: (n) => (n === 'data-gh-id' ? ghId : n === 'data-gh-sync' ? ghSync : null),
    querySelector: (s) => pola[s] || null };
}
// Punkt zapisany w oknie: Kontynuacja 9 l. 0 mies., 128,6 cm, 29,1 kg (fikcyjny).
const PUNKT = Object.freeze({ id: 'fikc-d-punkt', type: 'continue', ageYears: 9, ageMonths: 0, height: 128.6, weight: 29.1 });
const POMIAR = Object.freeze({ lata: '9', miesiace: '0', wzrost: '128.6', masa: '29.1', wiekKostny: '' });
const GOTOWE = Object.freeze({ startGotowy: true });
// Okno otwarte z wiersza tej wizyty w kanale „wizyta” (K okna) — fikcyjne identyfikatory.
const K_OKNA = Object.freeze({ kanal: 'wizyta', visitId: 'fikc-wizyta-d', pid: 'fikc-pacjent-d' });
// Funkcje Karty potrzebne znacznikowi okna (po przeglądzie): pola okna z pomiaru wiersza (polaPomiaru) i pomiar z pól okna
// (pomiarZPol) — te same, którymi okno się wypełnia i z których zapis buduje punkt.
const FUNKCJE_OKNA = ['pustePole', 'liczbaPola', 'tekstPola', 'miara', 'lekKrotko', 'miaraPola', 'polaPomiaru', 'pomiarZPol',
  'odciskPomiaruOkna', 'znacznikOkna'];
const STALE_OKNA = ['ZAPIS_DZIESIETNY', 'POLA_POMIARU_OKNA'];

// Karta z wierszami w #advMeasurements; funkcje aplikacji (app.js) jako szpiedzy: parowanie nadaje identyfikator lustra,
// usuwanie odłącza wiersz (i jego lustro w tabeli spożycia — tu tylko zapis kolejności).
function srodowisko({ wiersze = [], funkcjeAplikacji = true } = {}) {
  const kolejnosc = [], lista = [...wiersze];
  const karta = { nodeType: 1, contains: (el) => lista.includes(el) };
  const w = { VildaGhPunktZWiersza: PZW };
  if (funkcjeAplikacji) {
    w.vildaEnsureAdvancedIntakePairing = vi.fn(() => {
      kolejnosc.push('parowanie');
      lista.forEach((el, i) => { if (!el.dataset.advIntakeSyncId) el.dataset.advIntakeSyncId = 'fikc-sync-' + i; });
    });
    w.vildaHandleAdvancedMeasurementRowRemove = vi.fn((el) => {
      kolejnosc.push('usun:' + (el.dataset.advIntakeSyncId || '-'));
      const i = lista.indexOf(el); if (i >= 0) lista.splice(i, 1);
      el.isConnected = false;
    });
  }
  const d = { getElementById: (id) => (id === 'advMeasurements' ? karta : null) };
  const kontekst = vm.createContext({ w, d });
  uruchom(kontekst, KARTA, ['kluczPomiaru', 'pomiarWierszaKarty', 'wierszZrodlowy', 'polaWierszaKarty', 'wierszChowaPunkt', 'usunWierszZrodlowy',
    ...FUNKCJE_OKNA], { zmienne: STALE_OKNA });
  return { kontekst, w, karta, lista, kolejnosc };
}
// Pola okna, jak je widzi lekarz: pomiar wiersza po polaPomiaru (np. „128,6”), z jego zmianami w oknie; pomiar zapisu —
// pomiarZPol tych pól (op.pomiar w zapiszKanalemWizyty).
const polaOkna = (kontekst, pomiar = POMIAR, zmiany = {}) => ({ ...kontekst.polaPomiaru(pomiar), ...zmiany });
const pomiarZapisu = (kontekst, pomiar = POMIAR, zmiany = {}) => kontekst.pomiarZPol(polaOkna(kontekst, pomiar, zmiany));

describe('Poprawka D: wiersz ręczny chowa punkt — reguła mostka (wierszChowaPunkt)', () => {
  const { kontekst } = srodowisko();
  const chowa = (pola, punkt = PUNKT) => kontekst.wierszChowaPunkt({ ...POMIAR, ...pola }, punkt);
  it('ten sam miesiąc i pomiar — chowa; różnica do 0,11 — chowa, 0,12 — nie (reguła mostka, obrona w głąb)', () => {
    expect(chowa({})).toBe(true);
    expect(chowa({ wzrost: '128.49' })).toBe(true);
    expect(chowa({ wzrost: '128.72' })).toBe(false);
    expect(chowa({ masa: '29.21' })).toBe(true);
    expect(chowa({ masa: '29.22' })).toBe(false);
  });
  it('bez zapasu zmiennoprzecinkowego, jak mostek: |128,71 − 128,6| i |24,01 − 23,9| to nieco ponad 0,11 — nie chowa', () => {
    expect(chowa({ wzrost: '128.71' })).toBe(false);
    expect(chowa({ masa: '24.01' }, { ...PUNKT, weight: 23.9 })).toBe(false);
    expect(chowa({ masa: '24' }, { ...PUNKT, weight: 23.9 })).toBe(true);
  });
  it('masa tylko w jednym z dwóch — porównanie samego wzrostu', () => {
    expect(chowa({ masa: '' })).toBe(true);
    expect(chowa({}, { ...PUNKT, weight: null })).toBe(true);
  });
  it('inny miesiąc wieku, brak wzrostu albo wieku — nie chowa', () => {
    expect(chowa({ miesiace: '3' })).toBe(false);
    expect(chowa({}, { ...PUNKT, ageMonths: 3 })).toBe(false);
    expect(chowa({ lata: '8', miesiace: '12' })).toBe(true);
    expect(chowa({ wzrost: '' })).toBe(false);
    expect(chowa({}, { ...PUNKT, height: null })).toBe(false);
    expect(chowa({ lata: '', miesiace: '' })).toBe(false);
    expect(kontekst.wierszChowaPunkt(null, PUNKT)).toBe(false);
  });
});

describe('Poprawka D: wiersz źródłowy z Startu (wierszZrodlowy)', () => {
  it('element i wizyta kliknięcia — znacznik w pamięci z odciskiem pomiaru z chwili kliknięcia', () => {
    const el = wiersz(), { kontekst } = srodowisko({ wiersze: [el] });
    const zw = kontekst.wierszZrodlowy(POMIAR, { wiersz: el, visitId: 'fikc-wizyta-d' });
    expect(zw.wiersz).toBe(el);
    expect(zw.visitId).toBe('fikc-wizyta-d');
    expect(zw.odcisk).toBe(PZW.kluczPomiaru(PZW.pomiarWiersza(POMIAR)));
    expect(zw.odcisk).toBe(JSON.stringify(POMIAR));
  });
  it('bez elementu, bez wizyty albo nie element — null (okno działa jak dotąd)', () => {
    const el = wiersz(), { kontekst } = srodowisko({ wiersze: [el] });
    expect(kontekst.wierszZrodlowy(POMIAR, undefined)).toBe(null);
    expect(kontekst.wierszZrodlowy(POMIAR, { wiersz: el, visitId: '' })).toBe(null);
    expect(kontekst.wierszZrodlowy(POMIAR, { wiersz: { nodeType: 3 }, visitId: 'fikc-wizyta-d' })).toBe(null);
    expect(kontekst.wierszZrodlowy(POMIAR, { visitId: 'fikc-wizyta-d' })).toBe(null);
  });
});

describe('Poprawka D: usunięcie wiersza źródłowego po zapisie punktu (usunWierszZrodlowy)', () => {
  // Znacznik okna tak, jak go tworzy otworzZmiane: wierszZrodlowy (klik na Starcie) → znacznikOkna (okno z polami
  // polaPomiaru tego pomiaru).
  const znacznik = (kontekst, el, pomiar = POMIAR) => kontekst.znacznikOkna('wsteczny', K_OKNA,
    kontekst.wierszZrodlowy(pomiar, { wiersz: el, visitId: 'fikc-wizyta-d' }), kontekst.polaPomiaru(pomiar));
  // Zapis bez zmian w oknie: pomiar zapisu = pomiar z otwarcia okna.
  const usun = (s, zw, punkt = PUNKT, dane = GOTOWE, pomiar = pomiarZapisu(s.kontekst)) => s.kontekst.usunWierszZrodlowy(zw, punkt, dane, pomiar);

  it('decyzja 4: znika kliknięty wiersz — najpierw parowanie z tabelą spożycia, potem funkcja usuwania aplikacji', () => {
    const el = wiersz(), inny = wiersz({ lata: '10', wzrost: '134.2', masa: '31.5' });
    const s = srodowisko({ wiersze: [inny, el] });
    expect(usun(s, znacznik(s.kontekst, el))).toBe(true);
    expect(el.isConnected).toBe(false);
    expect(s.lista).toEqual([inny]);
    expect(s.kolejnosc).toEqual(['parowanie', 'usun:fikc-sync-1']);
    expect(s.w.vildaHandleAdvancedMeasurementRowRemove).toHaveBeenCalledWith(el);
  });
  it('K13: tuż przed usunięciem wiersz oddaje powiązaną kopię ze „Spożycia” (zostaje jako kopia punktu); gdy wiersz zostaje — nie', () => {
    const el = wiersz({ syncId: 'fikc-sync-gotowy' }), s = srodowisko({ wiersze: [el] });
    s.w.vildaReleaseGrowthHistoryCopy = vi.fn((row) => { s.kolejnosc.push('oddaj:' + row.dataset.advIntakeSyncId); });
    const zw = znacznik(s.kontekst, el);
    expect(usun(s, zw, { ...PUNKT, height: PUNKT.height + 1 })).toBe(false);
    expect(s.kolejnosc).toEqual([]);
    expect(usun(s, zw)).toBe(true);
    expect(s.kolejnosc).toEqual(['oddaj:fikc-sync-gotowy', 'usun:fikc-sync-gotowy']);
  });
  it('wiersz z identyfikatorem lustra — bez ponownego parowania', () => {
    const el = wiersz({ syncId: 'fikc-sync-gotowy' }), s = srodowisko({ wiersze: [el] });
    expect(usun(s, znacznik(s.kontekst, el))).toBe(true);
    expect(s.kolejnosc).toEqual(['usun:fikc-sync-gotowy']);
    expect(s.w.vildaEnsureAdvancedIntakePairing).not.toHaveBeenCalled();
  });
  it('decyzja 8: dwa identyczne wiersze — znika tylko kliknięty (drugi), pierwszy zostaje', () => {
    const pierwszy = wiersz({ syncId: 'fikc-sync-a' }), drugi = wiersz({ syncId: 'fikc-sync-b' });
    const s = srodowisko({ wiersze: [pierwszy, drugi] });
    expect(usun(s, znacznik(s.kontekst, drugi))).toBe(true);
    expect(s.lista).toEqual([pierwszy]);
    expect(pierwszy.isConnected).toBe(true);
    expect(s.kolejnosc).toEqual(['usun:fikc-sync-b']);
  });
  it('punkt inny niż wiersz (inny miesiąc, wzrost albo masa ponad regułę mostka) — wiersz zostaje (obrona w głąb)', () => {
    for (const punkt of [{ ...PUNKT, ageMonths: 3 }, { ...PUNKT, height: 129.4 }, { ...PUNKT, weight: 29.5 }]) {
      const el = wiersz(), s = srodowisko({ wiersze: [el] });
      expect(usun(s, znacznik(s.kontekst, el), punkt)).toBe(false);
      expect(el.isConnected).toBe(true);
      expect(s.kolejnosc).toEqual([]);
    }
  });
  it('decyzja 6: wiersz z włączoną „strzałką z komentarzem” — zostaje, z wpisanym komentarzem i bez niego', () => {
    for (const komentarz of ['Fikcyjny komentarz', '']) {
      const el = wiersz({ strzalka: true }), s = srodowisko({ wiersze: [el] });
      el.pola['.adv-arrow-comment'] = { value: komentarz };
      expect(usun(s, znacznik(s.kontekst, el))).toBe(false);
      expect(el.isConnected).toBe(true);
      expect(s.kolejnosc).toEqual([]);
    }
  });
  it('wiersz zmieniony od kliknięcia, wiersz GH, odłączony, poza kartą albo nie wiersz pomiaru — zostaje', () => {
    const przypadki = [
      () => { const el = wiersz(); return { el, zw: (k) => znacznik(k, el, { ...POMIAR, wzrost: '128.60' }) }; },
      () => { const el = wiersz({ ghId: 'fikc-inny-punkt' }); return { el }; },
      () => { const el = wiersz({ ghSync: 'true' }); return { el }; },
      () => { const el = wiersz({ klasa: 'adv-row-other' }); return { el }; },
      () => { const el = wiersz(); el.isConnected = false; return { el }; },
      () => { const el = wiersz(); return { el, poza: true }; },
    ];
    for (const przypadek of przypadki) {
      const { el, zw, poza } = przypadek(), polaczony = el.isConnected;
      const s = srodowisko({ wiersze: poza ? [] : [el] });
      expect(usun(s, zw ? zw(s.kontekst) : znacznik(s.kontekst, el))).toBe(false);
      expect(el.isConnected).toBe(polaczony);
      expect(s.kolejnosc).toEqual([]);
    }
  });
  it('formularz wizyty niegotowy, brak danych kanału albo brak funkcji aplikacji — zostaje (bez gołego removeChild)', () => {
    let el = wiersz(), s = srodowisko({ wiersze: [el] });
    expect(usun(s, znacznik(s.kontekst, el), PUNKT, { startGotowy: false })).toBe(false);
    expect(usun(s, znacznik(s.kontekst, el), PUNKT, null)).toBe(false);
    expect(usun(s, null)).toBe(false);
    expect(el.isConnected).toBe(true);
    expect(s.kolejnosc).toEqual([]);
    el = wiersz(); s = srodowisko({ wiersze: [el], funkcjeAplikacji: false });
    expect(usun(s, znacznik(s.kontekst, el))).toBe(false);
    expect(el.isConnected).toBe(true);
  });
});

// Po przeglądzie (decyzja 5A13 7: „gdy lekarz przed zapisem zmieni w oknie wiek albo pomiar, wiersz zostaje”): pomiar,
// z którego powstał punkt (pola okna przy zapisie), musi być pomiarem z otwarcia okna — wiek, wzrost, masa i wiek kostny,
// bez tolerancji. Wiersz z wiekiem kostnym 8,5 l. (fikcyjny) nie znika, gdy w oknie wiek kostny wyczyszczono albo zmieniono.
describe('Poprawka D po przeglądzie (5A13 7): każda zmiana pomiaru w oknie, także wieku kostnego, zostawia wiersz', () => {
  const POMIAR_BK = Object.freeze({ ...POMIAR, wiekKostny: '8.5' });
  const PUNKT_BK = Object.freeze({ ...PUNKT, boneAge: 8.5 });
  const przypadek = (zmiany, punkt = PUNKT_BK) => {
    const el = wiersz({ wiekKostny: '8.5' }), s = srodowisko({ wiersze: [el] });
    const zw = s.kontekst.znacznikOkna('wsteczny', K_OKNA, s.kontekst.wierszZrodlowy(POMIAR_BK, { wiersz: el, visitId: 'fikc-wizyta-d' }),
      s.kontekst.polaPomiaru(POMIAR_BK));
    const wynik = s.kontekst.usunWierszZrodlowy(zw, punkt, GOTOWE, pomiarZapisu(s.kontekst, POMIAR_BK, zmiany));
    return { wynik, el, s };
  };
  it('kontrola: okno bez zmian (z wiekiem kostnym 8,5) — wiersz znika; ten sam pomiar wpisany inaczej („128,60”) też', () => {
    for (const zmiany of [{}, { wzrost: '128,60', masa: '29,10', wiekKostny: '8,50' }]) {
      const { wynik, el, s } = przypadek(zmiany);
      expect(wynik).toBe(true);
      expect(el.isConnected).toBe(false);
      expect(s.kolejnosc).toEqual(['parowanie', 'usun:fikc-sync-0']);
    }
  });
  it('wiek kostny wyczyszczony albo zmieniony 8,5 → 9,0 w oknie — wiersz zostaje razem ze swoim wiekiem kostnym', () => {
    for (const [zmiany, punkt] of [[{ wiekKostny: '' }, PUNKT], [{ wiekKostny: '9,0' }, { ...PUNKT, boneAge: 9 }]]) {
      const { wynik, el, s } = przypadek(zmiany, punkt);
      expect(wynik).toBe(false);
      expect(el.isConnected).toBe(true);
      expect(el.querySelector('.adv-bone-age').value).toBe('8.5');
      expect(s.kolejnosc).toEqual([]);
    }
  });
  it('wzrost albo masa zmienione w oknie w granicy reguły 12 A i mostka (128,6 → 128,65; 29,1 → 29,15) — wiersz zostaje', () => {
    for (const [zmiany, punkt] of [[{ wzrost: '128,65' }, { ...PUNKT_BK, height: 128.65 }], [{ masa: '29,15' }, { ...PUNKT_BK, weight: 29.15 }]]) {
      const { wynik, el, s } = przypadek(zmiany, punkt);
      expect(wynik).toBe(false);
      expect(el.isConnected).toBe(true);
      expect(s.kolejnosc).toEqual([]);
    }
  });
  it('wiek zmieniony w oknie (miesiące 0 → 3), pole nieczytelne albo brak pomiaru zapisu — wiersz zostaje', () => {
    expect(przypadek({ miesiace: '3' }, { ...PUNKT_BK, ageMonths: 3 }).wynik).toBe(false);
    expect(przypadek({ wiekKostny: '8,5,1' }).wynik).toBe(false);
    const el = wiersz({ wiekKostny: '8.5' }), s = srodowisko({ wiersze: [el] });
    const zw = s.kontekst.znacznikOkna('wsteczny', K_OKNA, s.kontekst.wierszZrodlowy(POMIAR_BK, { wiersz: el, visitId: 'fikc-wizyta-d' }),
      s.kontekst.polaPomiaru(POMIAR_BK));
    expect(s.kontekst.usunWierszZrodlowy(zw, PUNKT_BK, GOTOWE, undefined)).toBe(false);
    // Znacznik bez odcisku okna (np. z wierszZrodlowy wprost, bez okna) — nie usuwa.
    expect(s.kontekst.usunWierszZrodlowy(s.kontekst.wierszZrodlowy(POMIAR_BK, { wiersz: el, visitId: 'fikc-wizyta-d' }), PUNKT_BK, GOTOWE,
      pomiarZapisu(s.kontekst, POMIAR_BK))).toBe(false);
    expect(el.isConnected).toBe(true);
    expect(s.kolejnosc).toEqual([]);
  });
});

// Strażnicy znacznika w otworzZmiane (znacznikOkna): tylko punkt wsteczny w kanale „wizyta” i ta sama wizyta co przy kliknięciu.
describe('Poprawka D po przeglądzie: znacznik okna (znacznikOkna)', () => {
  const el = wiersz(), { kontekst } = srodowisko({ wiersze: [el] });
  const zw = kontekst.wierszZrodlowy(POMIAR, { wiersz: el, visitId: 'fikc-wizyta-d' }), pola = kontekst.polaPomiaru(POMIAR);
  it('punkt wsteczny, kanał „wizyta”, ta sama wizyta — znacznik z elementem, wizytą, odciskiem wiersza i odciskiem okna', () => {
    const z = kontekst.znacznikOkna('wsteczny', K_OKNA, zw, pola);
    expect(z.wiersz).toBe(el);
    expect(z.visitId).toBe('fikc-wizyta-d');
    expect(z.odcisk).toBe(zw.odcisk);
    expect(z.odciskOkna).toBe(JSON.stringify([9, 0, 128.6, 29.1, null]));
    expect(kontekst.znacznikOkna('wsteczny', K_OKNA, kontekst.wierszZrodlowy({ ...POMIAR, wiekKostny: '8.5' },
      { wiersz: el, visitId: 'fikc-wizyta-d' }), kontekst.polaPomiaru({ ...POMIAR, wiekKostny: '8.5' })).odciskOkna)
      .toBe(JSON.stringify([9, 0, 128.6, 29.1, 8.5]));
  });
  it('inna wizyta niż przy kliknięciu, kanał „poprawka”, edycja punktu — null (nic nie zniknie)', () => {
    expect(kontekst.znacznikOkna('wsteczny', { ...K_OKNA, visitId: 'fikc-wizyta-inna' }, zw, pola)).toBe(null);
    expect(kontekst.znacznikOkna('wsteczny', { ...K_OKNA, kanal: 'poprawka' }, zw, pola)).toBe(null);
    expect(kontekst.znacznikOkna('edycja', K_OKNA, zw, pola)).toBe(null);
  });
  it('bez znacznika ze Startu, bez elementu albo wizyty, bez pomiaru albo z polem nieczytelnym — null', () => {
    expect(kontekst.znacznikOkna('wsteczny', K_OKNA, null, pola)).toBe(null);
    expect(kontekst.znacznikOkna('wsteczny', K_OKNA, { ...zw, wiersz: null }, pola)).toBe(null);
    expect(kontekst.znacznikOkna('wsteczny', K_OKNA, { ...zw, visitId: '' }, pola)).toBe(null);
    expect(kontekst.znacznikOkna('wsteczny', K_OKNA, zw, null)).toBe(null);
    expect(kontekst.znacznikOkna('wsteczny', K_OKNA, zw, { ...pola, wzrost: '12x' })).toBe(null);
  });
});

// zapiszKanalemWizyty: usunięcie wiersza dopiero, gdy lista punktów jest trwała (modul: true), przed mostkiem
// (importDoKarty), tylko dla punktu wstecznego ze znacznikiem, z pomiarem pól okna, z którego powstał punkt (op.pomiar),
// i tylko przy pierwszym zapisanym punkcie okna. Zależności — atrapy z zapisem kolejności.
function zapisOkna({ ocena = { ok: true }, modul = true, usuwa = true } = {}) {
  const kolejnosc = [], punkt = { ...PUNKT }, dane = { startGotowy: true, pomiarOtwartej: null };
  const pomiarOkna = Object.freeze({ lata: 9, miesiace: 0, wzrost: 128.6, masa: 29.1, wiekKostny: null, niepoprawne: [], bledne: [] });
  const stuby = {
    TEKSTY: { innaLista: 'x', zablokowana: 'x', brakModulow: 'x', poprawkaBlad: 'x' }, DECYZJE: { uniewaznianieWczesniejszych: true },
    ZAPAS_MOSTKA_MS: 0,
    zal: () => ({
      A: { wczytaj: () => [], zapisz: () => { kolejnosc.push('zapisz'); return { modul }; } },
      Z: { TEKSTY: { bladZapisu: 'x' }, importDoKarty: () => { kolejnosc.push('importDoKarty'); return 0; } },
    }),
    odmowaWOknie: () => {}, tozsamoscOkna: () => null, gotoweModuly: () => true,
    operacjaOkna: (o, rodzaj) => ({ rodzaj, pomiar: pomiarOkna }),
    daneKanaluWizyty: () => dane, wczesniejszePunkty: () => [],
    ocenOperacji: () => (ocena.ok ? { ok: true, punkt, lista: [punkt] } : ocena),
    rodzajListy: (r) => r, punktyZmiany: () => null, prawdziwyPomiar: () => true,
    przyciskiZmiany: () => {}, zapamietajWlasne: () => null, cofniecieWlasnych: () => { kolejnosc.push('cofniecie'); },
    odmowaPoNotatkach: () => { kolejnosc.push('odmowa'); }, cofnijPoZamknieciu: () => {}, zamknijWymuszone: () => {},
    usunWierszZrodlowy: vi.fn(() => { kolejnosc.push('usunWiersz'); return usuwa; }),
    kostnyWierszaWizyty: () => { kolejnosc.push('kostny'); },
    lustraWizyty: () => { kolejnosc.push('lustra'); }, rodzajZmiany: (r) => r, kopiaDanych: (x) => JSON.parse(JSON.stringify(x)),
    zamknijOkno: () => { kolejnosc.push('zamknij'); }, poZapisieKolejnego: () => { kolejnosc.push('kolejny'); },
    zaplanujRysowanie: () => {},
    w: { VildaSaveStatusIndicator: { notifyExternalChange: () => { kolejnosc.push('wskaznik'); } } },
  };
  const kontekst = vm.createContext(stuby);
  uruchom(kontekst, KARTA, ['zachowajPomiaryWizyt', 'zapiszKanalemWizyty']);
  const zw = { wiersz: wiersz(), visitId: 'fikc-wizyta-d', odcisk: JSON.stringify(POMIAR) };
  const o = { K: { pid: 'fikc-pacjent-d', visitId: 'fikc-wizyta-d' }, dane: null, zWiersza: zw, zmiany: [], mostekDo: 0 };
  return { kontekst, kolejnosc, o, zw, punkt, dane, pomiarOkna, usun: stuby.usunWierszZrodlowy };
}

describe('Poprawka D: kolejność w zapiszKanalemWizyty', () => {
  it('punkt wsteczny zapisany: usunięcie wiersza po trwałym zapisie listy, przed mostkiem; znacznik zużyty', () => {
    const z = zapisOkna();
    z.kontekst.zapiszKanalemWizyty(z.o, 'wsteczny', false, {});
    expect(z.kolejnosc).toEqual(['zapisz', 'usunWiersz', 'importDoKarty', 'wskaznik', 'lustra', 'zamknij']);
    expect(z.usun).toHaveBeenCalledWith(z.zw, z.punkt, z.dane, z.pomiarOkna);
    expect(z.o.zWiersza).toBe(null);
  });
  it('„Zapisz i dodaj kolejny”: wiersz usunięty przy pierwszym punkcie — przy drugim już nie (najwyżej raz)', () => {
    const z = zapisOkna();
    z.kontekst.zapiszKanalemWizyty(z.o, 'wsteczny', true, {});
    z.kontekst.zapiszKanalemWizyty(z.o, 'wsteczny', true, {});
    expect(z.usun).toHaveBeenCalledTimes(1);
    expect(z.kolejnosc.filter((k) => k === 'usunWiersz')).toHaveLength(1);
  });
  // Po przeglądzie (decyzja 5A13 5, plansza 5A10 „tylko punkt otwarty przyciskiem”): kolejny punkt po „Zapisz i dodaj
  // kolejny” lekarz wpisuje sam — nawet z wartościami wiersza nie usuwa go, gdy pierwszy punkt wiersza nie usunął.
  it('wiersz został przy pierwszym punkcie (np. inny wiek w oknie) — znacznik i tak zużyty, drugi punkt wiersza nie usuwa', () => {
    const z = zapisOkna({ usuwa: false });
    z.kontekst.zapiszKanalemWizyty(z.o, 'wsteczny', true, {});
    expect(z.usun).toHaveBeenCalledTimes(1);
    expect(z.o.zWiersza).toBe(null);
    z.kontekst.zapiszKanalemWizyty(z.o, 'wsteczny', false, {});
    expect(z.usun).toHaveBeenCalledTimes(1);
    expect(z.kolejnosc.filter((k) => k === 'usunWiersz')).toHaveLength(1);
  });
  it('odmowa reguł Karty albo błąd zapisu listy — wiersz zostaje (bez wywołania)', () => {
    const odmowa = zapisOkna({ ocena: { ok: false, komunikat: 'fikcyjna odmowa', pola: [] } });
    odmowa.kontekst.zapiszKanalemWizyty(odmowa.o, 'wsteczny', false, {});
    expect(odmowa.kolejnosc).toEqual(['odmowa']);
    const blad = zapisOkna({ modul: false });
    blad.kontekst.zapiszKanalemWizyty(blad.o, 'wsteczny', false, {});
    expect(blad.kolejnosc).toEqual(['zapisz', 'cofniecie', 'odmowa']);
    for (const z of [odmowa, blad]) { expect(z.usun).not.toHaveBeenCalled(); expect(z.o.zWiersza).toBe(z.zw); }
  });
  it('inne zmiany (edycja) i okno bez znacznika (decyzja 5: punkt dodany w Karcie bez przycisku ze Startu) — bez wywołania', () => {
    const edycja = zapisOkna();
    edycja.kontekst.zapiszKanalemWizyty(edycja.o, 'edycja', false, {});
    const bez = zapisOkna();
    bez.o.zWiersza = null;
    bez.kontekst.zapiszKanalemWizyty(bez.o, 'wsteczny', false, {});
    for (const z of [edycja, bez]) { expect(z.usun).not.toHaveBeenCalled(); expect(z.kolejnosc).toContain('importDoKarty'); }
    // P-WIEK-KOSTNY-ZAPIS: tylko „Edytuj” przenosi wiek kostny do wiersza pomiaru, po trwałym zapisie punktu i przed mostkiem.
    expect(edycja.kolejnosc.slice(0, 3)).toEqual(['zapisz', 'kostny', 'importDoKarty']);
    expect(bez.kolejnosc).not.toContain('kostny');
  });
});

describe('Poprawka D: Start i moduł leczenia przekazują kliknięty wiersz do Karty', () => {
  it('openGhRetroInCard (vilda_home_growth.js): pomiar wiersza i { wiersz: row.node, visitId otwartej wizyty }', () => {
    const wywolania = [], node = wiersz();
    const treatment = { addGhRetroPoint: vi.fn(() => true) };
    const kontekst = vm.createContext({
      ghRetroReason: () => '', patientId: () => 'fikc-pacjent-d',
      w: { VildaHomeEncounter: { state: (id) => (id === 'fikc-pacjent-d' ? { visitId: 'fikc-wizyta-d' } : null) } },
      openCardTreatment: (f) => { wywolania.push(f(treatment, 'fikc-pacjent-d')); },
    });
    uruchom(kontekst, 'vilda_home_growth.js', ['openGhRetroInCard']);
    kontekst.openGhRetroInCard({ node, values: ['9', '0', '128.6', '29.1', ''] });
    expect(treatment.addGhRetroPoint).toHaveBeenCalledWith('fikc-pacjent-d', POMIAR, { wiersz: node, visitId: 'fikc-wizyta-d' });
    expect(wywolania).toEqual([true]);
    // Wiersz chroniony — nic.
    kontekst.openGhRetroInCard({ node, protected: true, values: ['9', '0', '128.6', '29.1', ''] });
    expect(treatment.addGhRetroPoint).toHaveBeenCalledTimes(1);
  });

  function modulLeczenia() {
    const api = { otworzWsteczny: vi.fn(() => true) };
    const kontekst = vm.createContext({ ghPointsApi: () => api, redrawGh: () => {}, Date });
    vm.runInContext('var ghJump = null, GH_JUMP_MS = 20000;', kontekst);
    uruchom(kontekst, 'vilda_patient_treatment_ui.js', ['addGhRetroPoint', 'ghJumpTake']);
    const view = { patientId: 'fikc-pacjent-d', options: { cardPresentation: 'gabinet' } };
    return { kontekst, api, view };
  }
  it('addGhRetroPoint → ghJumpTake: trzeci argument otworzWsteczny to { wiersz, visitId }', () => {
    const m = modulLeczenia(), node = wiersz();
    expect(m.kontekst.addGhRetroPoint('fikc-pacjent-d', POMIAR, { wiersz: node, visitId: 'fikc-wizyta-d' })).toBe(true);
    expect(m.kontekst.ghJumpTake(m.view, false)).toBe(false);
    expect(m.api.otworzWsteczny).toHaveBeenCalledTimes(1);
    const [pid, pomiar, zrodlo] = m.api.otworzWsteczny.mock.calls[0];
    expect(pid).toBe('fikc-pacjent-d');
    expect({ ...pomiar }).toEqual(POMIAR);
    expect(zrodlo.wiersz).toBe(node);
    expect(zrodlo.visitId).toBe('fikc-wizyta-d');
  });
  it('bez wiersza (wywołanie jak dotąd) — dwa argumenty', () => {
    const m = modulLeczenia();
    m.kontekst.addGhRetroPoint('fikc-pacjent-d', POMIAR);
    m.kontekst.ghJumpTake(m.view, false);
    expect(m.api.otworzWsteczny.mock.calls[0]).toHaveLength(2);
  });
});

// Po przeglądzie: droga znacznika wewnątrz Karty — VildaGhPunktyKarta.otworzWsteczny zapamiętuje w wsteczneZPomiarem pola
// okna (polaPomiaru) i znacznik kliknięcia (wierszZrodlowy), a dokonczWsteczny (po narysowaniu bloku) przekazuje oba do
// otworzZmiane, które tworzy z nich znacznik okna (znacznikOkna — testy wyżej).
describe('Poprawka D po przeglądzie: Karta niesie znacznik z otworzWsteczny przez dokonczWsteczny do otworzZmiane', () => {
  function karta() {
    const s = srodowisko(), k = s.kontekst;
    const przerysowani = [];
    vm.runInContext('var wsteczneZPomiarem = new Map(), SKOK_MS = 20000, okno = null;', k);
    Object.assign(k, { Date, przerysujPacjenta: (pid) => { przerysowani.push(pid); } });
    uruchom(k, KARTA, ['wstecznyPacjenta'], { metody: ['otworzWsteczny'] });
    return { k, przerysowani };
  }
  it('otworzWsteczny z wierszem Startu: pola okna z pomiaru i znacznik { wiersz, visitId, odcisk }; bez wiersza — null', () => {
    const { k, przerysowani } = karta(), el = wiersz();
    expect(k.otworzWsteczny('fikc-pacjent-d', POMIAR, { wiersz: el, visitId: 'fikc-wizyta-d' })).toBe(true);
    const x = k.wstecznyPacjenta('fikc-pacjent-d');
    expect(x.pomiar).toEqual({ lata: '9', miesiace: '0', wzrost: '128,6', masa: '29,1', wiekKostny: '' });
    expect(x.zWiersza).toEqual({ wiersz: el, visitId: 'fikc-wizyta-d', odcisk: JSON.stringify(POMIAR) });
    expect(x.zWiersza.wiersz).toBe(el);
    expect(przerysowani).toEqual(['fikc-pacjent-d']);
    expect(k.otworzWsteczny('fikc-pacjent-e', POMIAR)).toBe(true);
    expect(k.wstecznyPacjenta('fikc-pacjent-e').zWiersza).toBe(null);
  });
  it('dokonczWsteczny: okno punktu wstecznego z pomiarem i znacznikiem z wsteczneZPomiarem (wpis zużyty)', () => {
    const { k } = karta(), el = wiersz();
    k.otworzWsteczny('fikc-pacjent-d', POMIAR, { wiersz: el, visitId: 'fikc-wizyta-d' });
    const x = k.wstecznyPacjenta('fikc-pacjent-d'), przycisk = { disabled: false }, wywolania = [];
    Object.assign(k, {
      zbierz: () => ({ gotowe: true }),
      stanDzialan: () => ({ zmiany: { widoczne: true }, wsteczny: { aktywne: true } }),
      pokazZakladkeBloku: () => {},
      otworzZmiane: (...args) => { wywolania.push(args); },
    });
    uruchom(k, KARTA, ['dokonczWsteczny']);
    const c = { zniszczony: false, ctx: { isCurrent: () => true, patientId: 'fikc-pacjent-d' },
      root: { querySelector: (s) => (s === '[data-treatment-action="gh-add-retro"]' ? przycisk : null) }, slot: { isConnected: true } };
    k.dokonczWsteczny(c);
    expect(wywolania).toHaveLength(1);
    expect(wywolania[0]).toEqual([c, 'wsteczny', przycisk, null, x.pomiar, x.zWiersza]);
    expect(wywolania[0][5].wiersz).toBe(el);
    expect(k.wstecznyPacjenta('fikc-pacjent-d')).toBe(null);
  });
});
