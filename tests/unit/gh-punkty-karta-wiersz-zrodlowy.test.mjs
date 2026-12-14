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
function funkcja(plik, nazwa) {
  if (!zrodla.has(plik)) {
    const tekst = readFileSync(new URL('../../' + plik, import.meta.url), 'utf8');
    zrodla.set(plik, { tekst, drzewo: parse(tekst, { ecmaVersion: 'latest', range: true }) });
  }
  const { tekst: zrodlo, drzewo } = zrodla.get(plik), znalezione = [];
  (function odwiedz(wezel) {
    if (!wezel || typeof wezel !== 'object') return;
    if (wezel.type === 'FunctionDeclaration' && wezel.id?.name === nazwa) znalezione.push(wezel);
    for (const v of Object.values(wezel)) {
      if (Array.isArray(v)) v.forEach(odwiedz); else if (v && typeof v === 'object') odwiedz(v);
    }
  })(drzewo);
  if (znalezione.length !== 1) throw new Error('Niejednoznaczna funkcja: ' + nazwa);
  return zrodlo.slice(...znalezione[0].range);
}
// Funkcje w trybie ścisłym, jak w plikach (każdy moduł zaczyna się od 'use strict').
function uruchom(kontekst, plik, nazwy) {
  vm.runInContext("'use strict';\n" + nazwy.map((n) => funkcja(plik, n)).join('\n') + '\n'
    + nazwy.map((n) => `this.${n} = ${n};`).join('\n'), kontekst);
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
  uruchom(kontekst, KARTA, ['kluczPomiaru', 'wierszZrodlowy', 'polaWierszaKarty', 'wierszChowaPunkt', 'usunWierszZrodlowy']);
  return { kontekst, w, karta, lista, kolejnosc };
}

describe('Poprawka D: wiersz ręczny chowa punkt — reguła mostka (wierszChowaPunkt)', () => {
  const { kontekst } = srodowisko();
  const chowa = (pola, punkt = PUNKT) => kontekst.wierszChowaPunkt({ ...POMIAR, ...pola }, punkt);
  it('ten sam miesiąc i pomiar — chowa; różnica do 0,11 — chowa, 0,12 — nie (decyzja 7)', () => {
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
  const znacznik = (kontekst, el, pomiar = POMIAR) => kontekst.wierszZrodlowy(pomiar, { wiersz: el, visitId: 'fikc-wizyta-d' });

  it('decyzja 4: znika kliknięty wiersz — najpierw parowanie z tabelą spożycia, potem funkcja usuwania aplikacji', () => {
    const el = wiersz(), inny = wiersz({ lata: '10', wzrost: '134.2', masa: '31.5' });
    const s = srodowisko({ wiersze: [inny, el] });
    expect(s.kontekst.usunWierszZrodlowy(znacznik(s.kontekst, el), PUNKT, GOTOWE)).toBe(true);
    expect(el.isConnected).toBe(false);
    expect(s.lista).toEqual([inny]);
    expect(s.kolejnosc).toEqual(['parowanie', 'usun:fikc-sync-1']);
    expect(s.w.vildaHandleAdvancedMeasurementRowRemove).toHaveBeenCalledWith(el);
  });
  it('wiersz z identyfikatorem lustra — bez ponownego parowania', () => {
    const el = wiersz({ syncId: 'fikc-sync-gotowy' }), s = srodowisko({ wiersze: [el] });
    expect(s.kontekst.usunWierszZrodlowy(znacznik(s.kontekst, el), PUNKT, GOTOWE)).toBe(true);
    expect(s.kolejnosc).toEqual(['usun:fikc-sync-gotowy']);
    expect(s.w.vildaEnsureAdvancedIntakePairing).not.toHaveBeenCalled();
  });
  it('decyzja 8: dwa identyczne wiersze — znika tylko kliknięty (drugi), pierwszy zostaje', () => {
    const pierwszy = wiersz({ syncId: 'fikc-sync-a' }), drugi = wiersz({ syncId: 'fikc-sync-b' });
    const s = srodowisko({ wiersze: [pierwszy, drugi] });
    expect(s.kontekst.usunWierszZrodlowy(znacznik(s.kontekst, drugi), PUNKT, GOTOWE)).toBe(true);
    expect(s.lista).toEqual([pierwszy]);
    expect(pierwszy.isConnected).toBe(true);
    expect(s.kolejnosc).toEqual(['usun:fikc-sync-b']);
  });
  it('decyzja 7: wiek albo pomiar zmieniony w oknie (punkt w innym miesiącu albo inny wzrost) — wiersz zostaje', () => {
    for (const punkt of [{ ...PUNKT, ageMonths: 3 }, { ...PUNKT, height: 129.4 }, { ...PUNKT, weight: 29.5 }]) {
      const el = wiersz(), s = srodowisko({ wiersze: [el] });
      expect(s.kontekst.usunWierszZrodlowy(znacznik(s.kontekst, el), punkt, GOTOWE)).toBe(false);
      expect(el.isConnected).toBe(true);
      expect(s.kolejnosc).toEqual([]);
    }
  });
  it('decyzja 6: wiersz ze strzałką na wykresie — zostaje', () => {
    const el = wiersz({ strzalka: true }), s = srodowisko({ wiersze: [el] });
    expect(s.kontekst.usunWierszZrodlowy(znacznik(s.kontekst, el), PUNKT, GOTOWE)).toBe(false);
    expect(el.isConnected).toBe(true);
    expect(s.kolejnosc).toEqual([]);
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
      expect(s.kontekst.usunWierszZrodlowy(zw ? zw(s.kontekst) : znacznik(s.kontekst, el), PUNKT, GOTOWE)).toBe(false);
      expect(el.isConnected).toBe(polaczony);
      expect(s.kolejnosc).toEqual([]);
    }
  });
  it('formularz wizyty niegotowy, brak danych kanału albo brak funkcji aplikacji — zostaje (bez gołego removeChild)', () => {
    let el = wiersz(), s = srodowisko({ wiersze: [el] });
    expect(s.kontekst.usunWierszZrodlowy(znacznik(s.kontekst, el), PUNKT, { startGotowy: false })).toBe(false);
    expect(s.kontekst.usunWierszZrodlowy(znacznik(s.kontekst, el), PUNKT, null)).toBe(false);
    expect(s.kontekst.usunWierszZrodlowy(null, PUNKT, GOTOWE)).toBe(false);
    expect(el.isConnected).toBe(true);
    expect(s.kolejnosc).toEqual([]);
    el = wiersz(); s = srodowisko({ wiersze: [el], funkcjeAplikacji: false });
    expect(s.kontekst.usunWierszZrodlowy(znacznik(s.kontekst, el), PUNKT, GOTOWE)).toBe(false);
    expect(el.isConnected).toBe(true);
  });
});

// zapiszKanalemWizyty: usunięcie wiersza dopiero, gdy lista punktów jest trwała (modul: true), przed mostkiem
// (importDoKarty), tylko dla punktu wstecznego ze znacznikiem i najwyżej raz. Zależności — atrapy z zapisem kolejności.
function zapisOkna({ ocena = { ok: true }, modul = true, usuwa = true } = {}) {
  const kolejnosc = [], punkt = { ...PUNKT }, dane = { startGotowy: true, pomiarOtwartej: null };
  const stuby = {
    TEKSTY: { innaLista: 'x', zablokowana: 'x', brakModulow: 'x', poprawkaBlad: 'x' }, DECYZJE: { uniewaznianieWczesniejszych: true },
    ZAPAS_MOSTKA_MS: 0,
    zal: () => ({
      A: { wczytaj: () => [], zapisz: () => { kolejnosc.push('zapisz'); return { modul }; } },
      Z: { TEKSTY: { bladZapisu: 'x' }, importDoKarty: () => { kolejnosc.push('importDoKarty'); return 0; } },
    }),
    odmowaWOknie: () => {}, tozsamoscOkna: () => null, gotoweModuly: () => true, operacjaOkna: () => ({}),
    daneKanaluWizyty: () => dane, wczesniejszePunkty: () => [],
    ocenOperacji: () => (ocena.ok ? { ok: true, punkt, lista: [punkt] } : ocena),
    rodzajListy: (r) => r, punktyZmiany: () => null, prawdziwyPomiar: () => true,
    przyciskiZmiany: () => {}, zapamietajWlasne: () => null, cofniecieWlasnych: () => { kolejnosc.push('cofniecie'); },
    odmowaPoNotatkach: () => { kolejnosc.push('odmowa'); }, cofnijPoZamknieciu: () => {}, zamknijWymuszone: () => {},
    usunWierszZrodlowy: vi.fn(() => { kolejnosc.push('usunWiersz'); return usuwa; }),
    lustraWizyty: () => { kolejnosc.push('lustra'); }, rodzajZmiany: (r) => r, kopiaDanych: (x) => JSON.parse(JSON.stringify(x)),
    zamknijOkno: () => { kolejnosc.push('zamknij'); }, poZapisieKolejnego: () => { kolejnosc.push('kolejny'); },
    zaplanujRysowanie: () => {},
    w: { VildaSaveStatusIndicator: { notifyExternalChange: () => { kolejnosc.push('wskaznik'); } } },
  };
  const kontekst = vm.createContext(stuby);
  uruchom(kontekst, KARTA, ['zapiszKanalemWizyty']);
  const zw = { wiersz: wiersz(), visitId: 'fikc-wizyta-d', odcisk: JSON.stringify(POMIAR) };
  const o = { K: { pid: 'fikc-pacjent-d', visitId: 'fikc-wizyta-d' }, dane: null, zWiersza: zw, zmiany: [], mostekDo: 0 };
  return { kontekst, kolejnosc, o, zw, punkt, dane, usun: stuby.usunWierszZrodlowy };
}

describe('Poprawka D: kolejność w zapiszKanalemWizyty', () => {
  it('punkt wsteczny zapisany: usunięcie wiersza po trwałym zapisie listy, przed mostkiem; znacznik zużyty', () => {
    const z = zapisOkna();
    z.kontekst.zapiszKanalemWizyty(z.o, 'wsteczny', false, {});
    expect(z.kolejnosc).toEqual(['zapisz', 'usunWiersz', 'importDoKarty', 'wskaznik', 'lustra', 'zamknij']);
    expect(z.usun).toHaveBeenCalledWith(z.zw, z.punkt, z.dane);
    expect(z.o.zWiersza).toBe(null);
  });
  it('„Zapisz i dodaj kolejny”: wiersz usunięty przy pierwszym punkcie — przy drugim już nie (najwyżej raz)', () => {
    const z = zapisOkna();
    z.kontekst.zapiszKanalemWizyty(z.o, 'wsteczny', true, {});
    z.kontekst.zapiszKanalemWizyty(z.o, 'wsteczny', true, {});
    expect(z.usun).toHaveBeenCalledTimes(1);
    expect(z.kolejnosc.filter((k) => k === 'usunWiersz')).toHaveLength(1);
  });
  it('wiersz został (np. inny wiek w oknie) — znacznik zostaje z oknem', () => {
    const z = zapisOkna({ usuwa: false });
    z.kontekst.zapiszKanalemWizyty(z.o, 'wsteczny', true, {});
    expect(z.o.zWiersza).toBe(z.zw);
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
