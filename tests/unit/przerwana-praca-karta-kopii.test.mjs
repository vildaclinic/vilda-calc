import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-PRZERWANA-PRACA, karta kopii roboczej (2026-12-07). Prawdziwy vilda_persistence_adapter.js w kilku kontekstach
// przeglądania z jednym localStorage (aplikacja z ekranu początkowego). Kopia robocza niesie kartę i numer
// uruchomienia z licznika urządzenia. Odczyt przyjmuje kopię tej karty; kopię innej karty ze starszego albo tego
// samego uruchomienia usuwa, a kopii nowszego nie usuwa i nie nadpisuje. Kopia bez znacznika jest przyjmowana tylko
// w kontekście sprzed tej wersji. „Przywróć” przejmuje kopie karty koperty i kopie bez znacznika. Dane fikcyjne.

const ZNACZNIK = 'vilda-przerwana-praca-kontekst-v1';
const URUCHOMIENIE = 'vilda-przerwana-praca-uruchomienie-v1';
const LICZNIK = '__vilda_przerwana_praca_licznik_v1';
const KARTA = 'vildaTabIdV1';
const REKORD = 'vilda-vault-session-v2';
const KOPERTA = 'vilda-przerwana-praca-v1::';
const DOCPRO_UI = 'wagaiwzrost:docproUi:v2';
const START = '2020-01-01T08:00:00.000Z';

function magazyn(poczatek = {}) {
  const m = Object.assign(Object.create(null), poczatek);
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
    clear: () => { for (const k of Object.keys(m)) delete m[k]; },
    key: (i) => Object.keys(m)[i] ?? null,
    get length() { return Object.keys(m).length; },
  };
}

/** Dokument kontekstu: własny sessionStorage, wspólny localStorage; domyślnie aplikacja z ekranu początkowego. */
function dokument(localStorage, sesja = {}, { standalone = true } = {}) {
  const sluchacze = [];
  const win = {
    navigator: standalone ? { standalone: true } : {}, crypto: globalThis.crypto,
    localStorage, sessionStorage: magazyn(sesja),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener(typ, fn) { sluchacze.push([typ, fn]); }, removeEventListener() {},
    document: { documentElement: { classList: { add() {}, remove() {}, contains: () => false } }, addEventListener() {}, removeEventListener() {} },
  };
  win.window = win; win.self = win; win.top = win; win.name = '';
  win.storageEvent = (key, newValue, storageArea = localStorage) => sluchacze
    .filter(([t]) => t === 'storage').forEach(([, fn]) => fn({ key, newValue, storageArea }));
  loadBrowserScript('vilda_persistence_adapter.js', win);
  return win;
}

/** Kontekst tej wersji z nadanym numerem uruchomienia (zegar podany osobno, żeby sprawdzić, że nie decyduje). */
const kontekst = (wspolny, karta, numer, start = START) =>
  dokument(wspolny, { [KARTA]: karta, [ZNACZNIK]: start, [URUCHOMIENIE]: String(numer) });
/** Kontekst, który zaczął się przed tą wersją: ma znacznik kontekstu, nie ma numeru uruchomienia. */
const dawnyKontekst = (wspolny, karta) => dokument(wspolny, { [KARTA]: karta, [ZNACZNIK]: START });

const ANTONI = { name: 'Fikcyjny Antoni', height: '154',
  _vildaPersist: { byId: { lastName: 'Fikcyjny', firstName: 'Antoni', height: '154' },
    globals: { loadedComparisonData: { visit: { patientId: 'p-fikcyjny' } } } } };
const DOCPRO = { version: 2, patientId: 'p-fikcyjny', controls: { lab: { kind: 'text', value: '7.1' } } };
const kopia = (wspolny, klucz = 'sharedUserData') => JSON.parse(wspolny.getItem(klucz));

describe('P-PRZERWANA-PRACA: kopia robocza należy do karty, która ją zapisała', () => {
  it('nowy kontekst dostaje kolejny numer uruchomienia z licznika urządzenia', () => {
    const wspolny = magazyn({ [LICZNIK]: '6' });
    const nowe = dokument(wspolny);
    expect(nowe.sessionStorage.getItem(URUCHOMIENIE)).toBe('7');
    expect(wspolny.getItem(LICZNIK)).toBe('7');
    // F5 i ramki tej samej karty zachowują numer.
    expect(dokument(wspolny, { [KARTA]: 'x', [ZNACZNIK]: START, [URUCHOMIENIE]: '7' }).sessionStorage.getItem(URUCHOMIENIE)).toBe('7');
    expect(wspolny.getItem(LICZNIK)).toBe('7');
  });

  it('kopia zapisana przez kartę starszego uruchomienia po starcie nowego nie trafia do odczytu nowego', () => {
    const wspolny = magazyn({ [LICZNIK]: '1' });
    const stare = kontekst(wspolny, 't-stara', 1);
    const nowe = dokument(wspolny);
    expect(nowe.sessionStorage.getItem(URUCHOMIENIE)).toBe('2');
    expect(stare.VildaPersistence.writeShared(structuredClone(ANTONI), { force: true })).toBe(true);
    expect(stare.VildaPersistence.writeDocproUi(structuredClone(DOCPRO), { force: true })).toBe(true);
    expect(kopia(wspolny)._vildaKarta).toEqual({ t: 't-stara', n: 1 });
    expect(kopia(wspolny, DOCPRO_UI)._vildaKarta).toEqual({ t: 't-stara', n: 1 });

    const p = nowe.VildaPersistence;
    expect(p.readShared({ ensurePersist: false })).toEqual({});
    const persist = p.readSharedPersist();
    expect([persist.byId, persist.globals]).toEqual([{}, {}]);
    expect(p.readDocproUi()).toBeNull();
    expect(wspolny.getItem('sharedUserData')).toBeNull();
    expect(wspolny.getItem(DOCPRO_UI)).toBeNull();
  });

  it('dokument starszego uruchomienia nie czyta, nie nadpisuje i nie czyści kopii nowszego', () => {
    const wspolny = magazyn();
    const stare = kontekst(wspolny, 't-stara', 1);
    const nowe = kontekst(wspolny, 't-nowa', 2);
    expect(nowe.VildaPersistence.writeShared({ height: '120' }, { force: true })).toBe(true);
    expect(nowe.VildaPersistence.writeDocproUi({ ...DOCPRO, patientId: 'p-nowy' }, { force: true })).toBe(true);
    const wspolnaNowego = wspolny.getItem('sharedUserData'), docproNowego = wspolny.getItem(DOCPRO_UI);
    const s = stare.VildaPersistence;
    expect(s.readShared({ ensurePersist: false })).toEqual({});
    expect(s.readDocproUi()).toBeNull();
    stare.storageEvent('sharedUserData', wspolnaNowego);
    stare.storageEvent(DOCPRO_UI, docproNowego);
    expect(s.writeShared(structuredClone(ANTONI), { force: true })).toBe(false);
    expect(s.writeDocproUi(structuredClone(DOCPRO), { force: true })).toBe(false);
    s.clearShared();
    s.clearDocproUi();
    s.clearUserState({ includeModuleState: false, includeSessions: false, dispatchEvent: false });
    expect([wspolny.getItem('sharedUserData'), wspolny.getItem(DOCPRO_UI)]).toEqual([wspolnaNowego, docproNowego]);
    expect(nowe.VildaPersistence.readShared().height).toBe('120');
    expect(nowe.VildaPersistence.readDocproUi().patientId).toBe('p-nowy');
  });

  it('kolejność uruchomień wyznacza licznik, nie zegar urządzenia', () => {
    const wspolny = magazyn();
    // Zegar cofnięty między uruchomieniami: starsze ma późniejszy czas startu.
    const stare = kontekst(wspolny, 't-stara', 4, '2020-01-01T10:00:00.000Z');
    const nowe = kontekst(wspolny, 't-nowa', 5, '2020-01-01T09:00:00.000Z');
    stare.VildaPersistence.writeShared(structuredClone(ANTONI), { force: true });
    expect(nowe.VildaPersistence.readShared({ ensurePersist: false })).toEqual({});
    expect(wspolny.getItem('sharedUserData')).toBeNull();
    expect(nowe.VildaPersistence.writeShared({ height: '120' }, { force: true })).toBe(true);
    expect(nowe.VildaPersistence.readShared().height).toBe('120');
  });

  it('kopia innej karty z tym samym numerem uruchomienia nie jest czytana', () => {
    const wspolny = magazyn();
    kontekst(wspolny, 't-pierwsza', 3).VildaPersistence.writeShared(structuredClone(ANTONI), { force: true });
    const druga = kontekst(wspolny, 't-druga', 3);
    expect(druga.VildaPersistence.readShared({ ensurePersist: false })).toEqual({});
    expect(wspolny.getItem('sharedUserData')).toBeNull();
  });

  it('kopia bez znacznika: odrzucona w kontekście tej wersji, przyjęta w kontekście sprzed niej', () => {
    const bezZnacznika = JSON.stringify(ANTONI);
    const wspolny = magazyn();
    const nowe = dokument(wspolny);
    wspolny.setItem('sharedUserData', bezZnacznika);
    wspolny.setItem(DOCPRO_UI, JSON.stringify(DOCPRO));
    expect(nowe.VildaPersistence.readShared({ ensurePersist: false })).toEqual({});
    expect(nowe.VildaPersistence.readDocproUi()).toBeNull();
    expect([wspolny.getItem('sharedUserData'), wspolny.getItem(DOCPRO_UI)]).toEqual([null, null]);

    const dawny = magazyn({ sharedUserData: bezZnacznika });
    const kontekstDawny = dawnyKontekst(dawny, 't-dawna');
    expect(kontekstDawny.sessionStorage.getItem(URUCHOMIENIE)).toBeNull();
    expect(kontekstDawny.VildaPersistence.readSharedPersist().byId.height).toBe('154');
    // Pierwszy zapis tej wersji w takim kontekście nadaje numer z dopiskiem i oznacza kopię.
    expect(kontekstDawny.VildaPersistence.writeShared({ height: '155' }, { force: true })).toBe(true);
    expect(kontekstDawny.sessionStorage.getItem(URUCHOMIENIE)).toMatch(/^\d+~$/);
    expect(kopia(dawny)._vildaKarta.t).toBe('t-dawna');
  });

  it('zdarzenie storage usuwa od razu starszą obcą kopię; własna i zdarzenie z sessionStorage zostają', () => {
    const wspolny = magazyn();
    const stare = kontekst(wspolny, 't-stara', 1);
    const nowe = kontekst(wspolny, 't-nowa', 2);
    stare.VildaPersistence.writeShared(structuredClone(ANTONI), { force: true });
    const obca = wspolny.getItem('sharedUserData');
    nowe.storageEvent('sharedUserData', obca, nowe.sessionStorage);
    expect(wspolny.getItem('sharedUserData')).toBe(obca);
    nowe.storageEvent('sharedUserData', obca);
    expect(wspolny.getItem('sharedUserData')).toBeNull();
    stare.VildaPersistence.writeDocproUi(structuredClone(DOCPRO), { force: true });
    nowe.storageEvent(DOCPRO_UI, wspolny.getItem(DOCPRO_UI));
    expect(wspolny.getItem(DOCPRO_UI)).toBeNull();
    nowe.VildaPersistence.writeShared({ height: '120' }, { force: true });
    nowe.storageEvent('sharedUserData', wspolny.getItem('sharedUserData'));
    expect(nowe.VildaPersistence.readShared().height).toBe('120');
  });

  it('ta sama karta (F5, ramki) czyta i zapisuje swoją kopię; stan kart DocPro tak samo', () => {
    const wspolny = magazyn();
    const karta = kontekst(wspolny, 't-ta-sama', 1);
    karta.VildaPersistence.writeShared(structuredClone(ANTONI), { force: true });
    karta.VildaPersistence.writeDocproUi(structuredClone(DOCPRO), { force: true });
    const ramka = kontekst(wspolny, 't-ta-sama', 1);
    expect(ramka.VildaPersistence.readShared().name).toBe('Fikcyjny Antoni');
    expect(ramka.VildaPersistence.readSharedPersist().byId.height).toBe('154');
    expect(ramka.VildaPersistence.readDocproUi().patientId).toBe('p-fikcyjny');
    expect(ramka.VildaPersistence.writeShared({ height: '155' }, { force: true })).toBe(true);
  });

  it('zwykła karta przeglądarki i tryby w pamięci karty: kopia bez znacznika, jak dotąd', () => {
    const zwykla = dokument(magazyn(), {}, { standalone: false });
    zwykla.VildaPersistence.writeShared({ height: '154' }, { force: true });
    expect(zwykla.sessionStorage.getItem('sharedUserData')).not.toContain('_vildaKarta');
    expect(zwykla.VildaPersistence.readShared().height).toBe('154');
    expect(zwykla.sessionStorage.getItem(URUCHOMIENIE)).toBeNull();
    for (const wlacz of ['setEphemeralMode', 'setCloudOnlyMode']) {
      const wspolny = magazyn();
      const win = dokument(wspolny);
      win.VildaPersistence[wlacz](true);
      win.VildaPersistence.writeShared({ height: '154' }, { force: true });
      expect(win.VildaPersistence.readShared().height).toBe('154');
      expect(JSON.stringify(win.VildaPersistence.readShared())).not.toContain('_vildaKarta');
      expect(wspolny.getItem('sharedUserData')).toBeNull();
    }
  });

  it('migracja zwykłej karty nie przenosi oznaczonej kopii aplikacji z ekranu początkowego', () => {
    const znak = { t: 't-stara', n: 1 };
    const win = dokument(magazyn({ sharedUserData: JSON.stringify({ ...ANTONI, _vildaKarta: znak }),
      [DOCPRO_UI]: JSON.stringify({ ...DOCPRO, _vildaKarta: znak }) }), {}, { standalone: false });
    expect(win.localStorage.getItem('sharedUserData')).toBeNull();
    expect(win.sessionStorage.getItem('sharedUserData')).toBeNull();
    expect(win.sessionStorage.getItem(DOCPRO_UI)).toBeNull();
    expect(win.VildaPersistence.readShared({ ensurePersist: false })).toEqual({});
    const bezZnacznika = JSON.stringify({ height: '130' });
    const dawna = dokument(magazyn({ sharedUserData: bezZnacznika }), {}, { standalone: false });
    expect(dawna.sessionStorage.getItem('sharedUserData')).toBe(bezZnacznika);
  });
});

describe('P-PRZERWANA-PRACA: „Przywróć” przejmuje kopię karty koperty albo bez znacznika', () => {
  const KLUCZ = KOPERTA + 'u-a::t-stara';
  const ZAPISANO = '2026-12-07T08:10:00.000Z';
  function uruchom(scopedShared) {
    const rekord = JSON.stringify({ v: 3, userId: 'u-a', label: 'Fikcyjne konto', savedAtISO: new Date().toISOString(),
      expiresAtISO: new Date(Date.now() + 600000).toISOString() });
    const koperta = JSON.stringify({ v: 1, userId: 'u-a', sourceTabId: 't-stara', capturedAtISO: ZAPISANO,
      expiresAtISO: new Date(Date.now() + 600000).toISOString(), iv: 'aXY=', data: 'ZGFuZQ==' });
    const odtworz = { v: 1, userId: 'u-a', tabId: 't-nowa', patientId: 'p-fikcyjny', envelopeKey: KLUCZ,
      envelopeCapturedAtISO: ZAPISANO, createdAtISO: new Date().toISOString(),
      session: { vildaCurrentPatientId: 'p-fikcyjny' }, scoped: { sharedUserData: scopedShared } };
    const wspolny = magazyn({ [KLUCZ]: koperta });
    const win = dokument(wspolny, { [KARTA]: 't-nowa', [ZNACZNIK]: START, [URUCHOMIENIE]: '2', [REKORD]: rekord });
    win.VildaVault = { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'u-a' }) };
    return { win, wspolny, ok: win.VildaPersistence.applyConfirmedInterruptedWork(odtworz) };
  }

  it('kopia karty koperty wraca i należy już do nowej karty', () => {
    const { win, wspolny, ok } = uruchom(JSON.stringify({ ...ANTONI, _vildaKarta: { t: 't-stara', n: 1 } }));
    expect(ok).toBe(true);
    expect(kopia(wspolny)._vildaKarta).toEqual({ t: 't-nowa', n: 2 });
    expect(win.VildaPersistence.readSharedPersist().byId.height).toBe('154');
  });

  it('kopia innej karty zapieczętowana w kopercie nie wraca', () => {
    const { win, wspolny, ok } = uruchom(JSON.stringify({ ...ANTONI, _vildaKarta: { t: 't-obca', n: 1 } }));
    expect(ok).toBe(true);
    expect(wspolny.getItem('sharedUserData')).toBeNull();
    expect(win.VildaPersistence.readShared({ ensurePersist: false })).toEqual({});
  });

  it('kopia bez znacznika (koperta sprzed tej wersji) wraca i dostaje znacznik nowej karty', () => {
    const { win, wspolny, ok } = uruchom(JSON.stringify(ANTONI));
    expect(ok).toBe(true);
    expect(kopia(wspolny)._vildaKarta).toEqual({ t: 't-nowa', n: 2 });
    expect(win.VildaPersistence.readSharedPersist().byId.height).toBe('154');
  });
});
