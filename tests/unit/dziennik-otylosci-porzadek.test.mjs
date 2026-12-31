import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dziennik, krok, urzadzenie, ustawZegar, wymiana, wyslij } from '../support/flota-dziennika.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OTYLOSC-PORZADEK (docs/OTYLOSC_DO_KARTY_PLAN.md, etap 1; decyzja właściciela 2026-12-22: „zrób to automatycznie,
// bez raportu”). Dziennik leczenia otyłości porządkuje się sam przy odczycie, tak samo na każdym urządzeniu:
//   • LUSTRO — punkt listy z zapisu wizyty, który jest odbiciem wpisu dziennika. Na urządzeniu bez notatek działa jak
//     zwykły wpis i nigdy nie przenosi się do dziennika drugi raz;
//   • POWTÓRKA — wpis, który wcześniejsza wersja aplikacji przeniosła z takiego lustra (albo ten sam dawny punkt
//     przeniesiony na dwóch kartach połączonych przez „Scal pacjentów”). Liczy się raz; notatki nikt nie zmienia ani nie
//     usuwa; para niepewna zostaje dwoma wpisami.
// Najważniejszy warunek: żadna decyzja lekarza (masa, data, usunięcie) nie znika po cichu. Pilnują go przypadki niżej
// i losowa flota z osobnym modelem na końcu pliku.
//
// Testy wołają PRODUKCYJNY moduł (vilda_cykle_leczenia.js), a w części „sejf” także PRAWDZIWY sejf. Dane wyłącznie FIKCYJNE.

function modul() {
  const win = {};
  loadBrowserScript('obesity_response_criteria.js', win);
  loadBrowserScript('vilda_cykle_leczenia.js', win);
  return win;
}
const okno = modul();
const D = okno.VildaDziennikOtylosci;
const PID = 'fikcyjny-pacjent-1';
const DRUGA_KARTA = 'fikcyjny-pacjent-2';
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const dane = (nad = {}) => ({
  type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 7, weight: 74.6, weightSource: 'pacjent',
  height: null, drug: WEGOVY, dose: '2,4 mg / tydz.', comment: 'waga domowa', ...nad,
});
/** Dawny punkt monitora: stoi tylko w zapisie wizyty, sprzed dziennika. */
const PUNKT = { id: '1713000000000-ab12c', type: 'start', ageYears: 13, ageMonths: 0, weight: 80, height: 160, drug: WEGOVY, dose: '0,25 mg', dateISO: '2026-04-14' };
const kopia = (x) => JSON.parse(JSON.stringify(x));

// Urządzenie na samym module: zbiór notatek i lista punktów z ostatniego zapisu wizyty.
let chwila = Date.parse('2026-11-10T19:00:00.000Z');
const minuta = (n = 1) => { chwila += n * 60e3; return new Date(chwila); };
function nowe(notatki = [], lista = []) { return { notatki: notatki.slice(), lista: kopia(lista) }; }
const stan = (U, notatki = U.notatki) => D.zloz(notatki, U.lista);
function zapisz(U, plan, patientId = PID) {
  expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true);
  (U.jedenWiersz ? poDawnemu(U, plan) : plan).wersje.forEach((v) => {
    if (U.notatki.some((n) => n.id === v.id)) return; // zapis jednorazowy: ta sama notatka już jest
    const iso = new Date(chwila).toISOString();
    U.notatki.push({ ...D.zakoduj(patientId, v), createdAtISO: iso, updatedAtISO: iso, rev: 1 });
  });
  return plan.entryId;
}
const dodaj = (U, d) => zapisz(U, D.planNowego(stan(U), PID, d, { teraz: minuta(), urzadzenie: 'test' }));
const dzialaj = (U, rodzaj, id, zmiany) => {
  const p = stan(U).punkty.find((x) => x.id === id);
  return zapisz(U, D.planDzialania(stan(U), PID, { rodzaj, id, dane: zmiany && { ...p, ...zmiany } }, { teraz: minuta(), urzadzenie: 'test' }));
};
// Aplikacja sprzed porządku: lekarz działa na jednym wierszu i widzi wyłącznie wersje o tym entryId, a zapis wskazuje
// tylko bieżące wersje tego wiersza.
const wiersz = (U, entryId) => ({ notatki: U.notatki.filter((n) => D.odkoduj(n).entryId === entryId), lista: [], jedenWiersz: true });
const poDawnemu = (U, plan) => {
  const biezace = stan(U).wpisy[0].liscie.map((v) => v.id);
  return { ...plan, wersje: plan.wersje.map((v) => ({ ...v, parents: v.parents.filter((id) => biezace.includes(id)) })) };
};
function wWierszu(U, entryId, rodzaj, zmiany) {
  const w = wiersz(U, entryId);
  dzialaj(w, rodzaj, entryId, zmiany);
  U.notatki.push(w.notatki[w.notatki.length - 1]);
}
/** Powtórki, które robiła wcześniejsza wersja aplikacji: każdy punkt listy bez notatek przeniesiony jak dawny punkt. */
function powtorz(U, lista, patientId = PID) {
  minuta();
  const plan = D.planMigracji({ niezmigrowane: lista.map((p) => ({ id: String(p.id), punkt: p })) }, patientId);
  zapisz(U, { ok: true, wersje: plan }, patientId);
  return plan.map((v) => v.entryId);
}
/** Notatki kilku urządzeń po synchronizacji. */
const razem = (...urz) => nowe([...new Map(urz.flatMap((U) => U.notatki).map((n) => [n.id, n])).values()]);
const widac = (s) => s.punkty.map((p) => `${p.type} ${p.dateISO} ${p.weight} ${p.weightSource}${p.comment ? ' „' + p.comment + '”' : ''}${p.dziennik.konflikt ? ' [dwie wersje]' : ''}${p.dziennik.brakuje ? ' [brakuje wersji]' : ''}`).sort();
/** Same notatki, w obu kolejnościach dotarcia. */
const obieKolejnosci = (U) => [widac(D.zloz(U.notatki, [])), widac(D.zloz(U.notatki.slice().reverse(), []))];
const wersje = (s) => s.konflikty.map((x) => x.liscie.map((v) => (v.retracted ? 'usunięty' : v.dane.weight)).sort());
function permutacje(t) {
  if (t.length < 2) return [t];
  return t.flatMap((x, i) => permutacje([...t.slice(0, i), ...t.slice(i + 1)]).map((r) => [x, ...r]));
}

describe('lustro bez notatek na urządzeniu', () => {
  const A = nowe();
  dodaj(A, dane({ type: 'start', dateISO: '2026-06-01', ageMonths: 1, weight: 80, height: 160, weightSource: 'gabinet', comment: '' }));
  const id = dodaj(A, dane());
  const lustra = kopia(stan(A).punkty);

  it('jest zwykłym wpisem: własne źródło i komentarz, nic do przeniesienia', () => {
    const s = D.zloz([], lustra);
    expect(s.niezmigrowane).toEqual([]);
    expect(s.maDziennik).toBe(true);
    expect(s.wpisy.map((x) => x.stan)).toEqual(['ok', 'ok']);
    expect(s.punkty).toEqual(stan(A).punkty);
  });

  it('nowy wpis na takim urządzeniu to jedna notatka; po dotarciu pozostałych nie ma powtórek', () => {
    const B = nowe([], lustra);
    dodaj(B, dane({ dateISO: '2026-11-17', weight: 74, comment: '' }));
    expect(B.notatki).toHaveLength(1);
    for (const n of permutacje([...A.notatki, ...B.notatki])) {
      expect(widac(stan(B, n))).toEqual(['continue 2026-11-10 74.6 pacjent „waga domowa”', 'continue 2026-11-17 74 pacjent', 'start 2026-06-01 80 gabinet']);
    }
  });

  it('„Popraw” i „Usuń” zapisują następną wersję tego samego wpisu — w dowolnej kolejności dotarcia notatek', () => {
    const P = nowe([], lustra), U = nowe([], lustra);
    dzialaj(P, 'popraw', id, { weight: 74.1 });
    dzialaj(U, 'usun', id);
    expect(P.notatki.map((n) => D.odkoduj(n).entryId)).toEqual([id]);
    for (const n of permutacje([...A.notatki, ...P.notatki])) expect(widac(stan(P, n)), 'poprawka').toEqual(['continue 2026-11-10 74.1 pacjent „waga domowa”', 'start 2026-06-01 80 gabinet']);
    for (const n of permutacje([...A.notatki, ...U.notatki])) expect(widac(stan(U, n)), 'usunięcie').toEqual(['start 2026-06-01 80 gabinet']);
  });

  it('poprawka zapisana na samym lustrze trzeciej wersji: pierwsza ani środkowa wersja nie wracają', () => {
    const X = nowe(A.notatki);
    dzialaj(X, 'popraw', id, { weight: 74.4 });
    dzialaj(X, 'popraw', id, { weight: 74.2 });
    const B = nowe([], stan(X).punkty);
    dzialaj(B, 'popraw', id, { weight: 73.9 });
    const zeSrodka = X.notatki.filter((n) => D.odkoduj(n).entryId === id);
    for (const n of permutacje([...zeSrodka, ...B.notatki])) {
      const s = stan(B, n);
      expect(s.punkty.filter((p) => p.id === id).map((p) => [p.weight, p.dziennik.konflikt])).toEqual([[73.9, false]]);
    }
  });

  it('lustro starsze niż ostatnia poprawka: decyduje lekarz („Wybierz wersję”), nic nie znika', () => {
    const stare = kopia(lustra);
    const X = nowe(A.notatki);
    dzialaj(X, 'popraw', id, { weight: 74.1 });
    const B = nowe([], stare);
    dzialaj(B, 'popraw', id, { weight: 75.0 });
    expect(wersje(stan(B, [...X.notatki, ...B.notatki]))).toEqual([[74.1, 75]]);
  });

  it('lustro z samym identyfikatorem (zapis wizyty z wcześniejszej wersji aplikacji) też nie jest dawnym punktem', () => {
    const bezPol = lustra.map((p) => { const q = kopia(p); delete q.dziennik; return q; });
    expect(D.zloz([], bezPol).niezmigrowane).toEqual([]);
    const przeniesiony = { ...bezPol[1], id: 'otylm-abc1234-1713000000000-ab12c' };
    expect(D.zloz([], [przeniesiony]).niezmigrowane).toEqual([]);
    // Prawdziwy dawny punkt przenosi się jak dotąd.
    expect(D.zloz([], [{ ...bezPol[1], id: '1713000000000-ab12c' }]).niezmigrowane).toHaveLength(1);
  });

  it('dawny punkt i lustro jego powtórki to jeden wiersz niezależnie od kolejności na liście', () => {
    const [powtorka] = powtorz(nowe(), [PUNKT]);
    const [kopiaKopii] = powtorz(nowe(), [{ ...PUNKT, id: powtorka }]);
    for (const nr of [powtorka, kopiaKopii]) {
      const lustro = { ...PUNKT, id: nr, weightSource: 'gabinet', dziennik: { entryId: nr, versionId: nr, konflikt: false } };
      for (const lista of [[PUNKT, lustro], [lustro, PUNKT]]) {
        const s = D.zloz([], kopia(lista));
        expect(widac(s), nr).toEqual(['start 2026-04-14 80 gabinet']);
        expect(s.niezmigrowane, nr).toEqual([]);
      }
    }
  });

  it('gdy notatki są na urządzeniu, lustro (także starsze i sprzed usunięcia) nic nie zmienia', () => {
    const X = nowe(A.notatki);
    dzialaj(X, 'popraw', id, { weight: 74.1 });
    expect(stan(nowe(X.notatki, lustra))).toEqual(stan(nowe(X.notatki)));
    dzialaj(X, 'usun', id);
    expect(stan(nowe(X.notatki, lustra))).toEqual(stan(nowe(X.notatki)));
  });

  it('wizyta zna poprawkę, której notatki tu nie ma: liczy się wersja z notatek, a wpis jest oznaczony (DO14 e)', () => {
    const X = nowe(A.notatki);
    dzialaj(X, 'popraw', id, { weight: 74.1 });
    const B = nowe(A.notatki, stan(X).punkty); // notatka poprawki nie dotarła albo ją usunięto
    const s = stan(B), wpis = D.wpisPoId(s, id);
    expect(widac(s)).toEqual(['continue 2026-11-10 74.6 pacjent „waga domowa” [brakuje wersji]', 'start 2026-06-01 80 gabinet']);
    expect([wpis.stan, s.konflikty.length, wpis.brakuje.map((v) => v.dane.weight)]).toEqual(['ok', 0, [74.1]]); // nie ma czego wybierać
    // Sam zapis wizyty niczego nie rozstrzyga: lista niesie numer brakującej wersji i oznaczenie zostaje — do dotarcia
    // notatki albo do zapisu tego wpisu przez lekarza.
    const brakujaca = D.odkoduj(X.notatki[2]).id;
    expect(s.punkty[1].dziennik).toEqual({ entryId: id, versionId: id, konflikt: false, brakuje: true, inne: [brakujaca] });
    const poWizycie = nowe(A.notatki, s.punkty);
    expect(stan(poWizycie).punkty).toEqual(s.punkty);
    for (const l of [B.lista, s.punkty]) expect(stan(nowe(X.notatki, l))).toEqual(stan(nowe(X.notatki)));
    dzialaj(poWizycie, 'popraw', id, {});
    expect(widac(stan(poWizycie))).toEqual(widac(stan(A)));
    // Różnica samego komentarza, starsze lustro i lustro bez numeru wersji nie wstrzymują niczego.
    dzialaj(X, 'popraw', id, { weight: 74.6, comment: 'inny' });
    const bezNumeru = kopia(stan(X).punkty).map((p) => ({ ...p, weight: p.weight - 1, dziennik: { entryId: null, versionId: null, migawka: true } }));
    for (const l of [stan(X).punkty, lustra, bezNumeru]) expect(widac(stan(nowe(A.notatki, l)))).toEqual(widac(stan(A)));
    // Zapis mimo braku nie zastępuje po cichu wersji, której lekarz nie widział, a jej treść zostaje w notatce. Lekarz
    // sprawdził jednak wpis, więc ocena nie czeka dłużej — także przy tej samej liście i po zapisie bez żadnej zmiany.
    const U = nowe(B.notatki, B.lista), Z = nowe(B.notatki, B.lista);
    dzialaj(U, 'usun', id);
    dzialaj(Z, 'popraw', id, {});
    expect(widac(stan(Z))).toEqual(widac(stan(A)));
    expect(wersje(stan(nowe([...Z.notatki, X.notatki[2]])))).toEqual([[74.1, 74.6]]);
    dzialaj(B, 'popraw', id, { weight: 73.9 });
    expect(widac(stan(B))).toEqual(['continue 2026-11-10 73.9 pacjent „waga domowa”', 'start 2026-06-01 80 gabinet']);
    expect(wersje(stan(nowe([...B.notatki, X.notatki[2]])))).toEqual([[73.9, 74.1]]);
    expect(wersje(stan(nowe([...U.notatki, X.notatki[2]])))).toEqual([[74.1, 'usunięty']]);
    for (const Y of [B, U]) expect(Y.notatki[2].body).toContain('\nPoprzednio (z listy w zapisie wizyty): Kontynuacja 10.11.2026 · masa 74,1 kg (pacjent)');
  });

  it('wizyta mówi o dwóch wersjach, a notatek nie ma: bez pustego pytania, a po dotarciu notatek — jedno', () => {
    const p = kopia(lustra[1]); p.dziennik.konflikt = true;
    const B = nowe([], [p]), s = stan(B);
    expect([s.konflikty.length, s.wpisy[0].stan, s.wpisy[0].brakuje.length]).toEqual([0, 'ok', 1]);
    expect(widac(s)).toEqual(['continue 2026-11-10 74.6 pacjent „waga domowa” [brakuje wersji]']);
    expect(widac(stan(nowe([], s.punkty)))).toEqual(widac(s)); // zapis wizyty niczego nie rozstrzyga
    dzialaj(B, 'popraw', id, { weight: 74.4 });
    const X = nowe(A.notatki);
    dzialaj(X, 'popraw', id, { weight: 74.1 });
    expect(wersje(stan(nowe([...X.notatki, ...B.notatki])))).toEqual([[74.1, 74.4]]);
  });

  it('poprawka punktu znanego tylko z wizyty zapisuje w notatce jego poprzednią treść', () => {
    const B = nowe([], lustra);
    dzialaj(B, 'popraw', id, { weight: 72, comment: '' });
    expect(B.notatki).toHaveLength(1);
    const linie = B.notatki[0].body.split('\n');
    expect(linie[1]).toBe('Poprzednio (z listy w zapisie wizyty): Kontynuacja 10.11.2026 · masa 74,6 kg (pacjent) · wzrost — · Wegovy (semaglutyd) 2,4 mg / tydz. · waga domowa');
    expect(D.odkoduj(B.notatki[0]).dane.weight).toBe(72);
    // Gdy poprzednia wersja jest w dzienniku, ślad już jest — notatka zostaje taka jak dotąd.
    const X = nowe(A.notatki, lustra);
    dzialaj(X, 'popraw', id, { weight: 72 });
    expect(X.notatki[2].body).not.toContain('Poprzednio');
    // Usunięcie samo niesie usuniętą treść.
    const U = nowe([], lustra);
    dzialaj(U, 'usun', id);
    expect(U.notatki[0].body).toContain('Usunięty z dziennika: Kontynuacja 10.11.2026 · masa 74,6 kg (pacjent)');
    expect(U.notatki[0].body).not.toContain('Poprzednio');
  });
});

describe('powtórka z wcześniejszej wersji aplikacji', () => {
  // Każdy przypadek: wpis na A, powtórka z lustra na B, potem działania w pojedynczych wierszach (jak dotąd widział je lekarz).
  const przypadki = [
    ['nikt niczego nie zmieniał', () => {}, ['continue 2026-11-10 74.6 pacjent „waga domowa”'], []],
    ['poprawiony wpis', (U, w) => { wWierszu(U, w, 'popraw', { weight: 74.1 }); }, ['continue 2026-11-10 74.1 pacjent „waga domowa”'], []],
    ['poprawiona tylko powtórka — to następna wersja wpisu, ze źródłem i komentarzem wpisu', (U, w, p) => { wWierszu(U, p, 'popraw', { weight: 74.2 }); },
      ['continue 2026-11-10 74.2 pacjent „waga domowa”'], []],
    ['poprawione oba tak samo', (U, w, p) => { wWierszu(U, w, 'popraw', { weight: 74.2 }); wWierszu(U, p, 'popraw', { weight: 74.2 }); },
      ['continue 2026-11-10 74.2 pacjent „waga domowa”'], []],
    ['poprawione oba różnie — wybiera lekarz', (U, w, p) => { wWierszu(U, w, 'popraw', { weight: 74.1 }); wWierszu(U, p, 'popraw', { weight: 74.2 }); },
      ['continue 2026-11-10 74.2 pacjent „waga domowa” [dwie wersje]'], [[74.1, 74.2]]],
    ['powtórka poprawiona, a wpis później wrócił do dawnej masy — wybiera lekarz', (U, w, p) => {
      wWierszu(U, w, 'popraw', { weight: 74.1 }); wWierszu(U, p, 'popraw', { weight: 74.2 }); wWierszu(U, w, 'popraw', { weight: 74.6 });
    }, ['continue 2026-11-10 74.6 pacjent „waga domowa” [dwie wersje]'], [[74.2, 74.6]]],
    ['wpis wrócił do dawnej masy jeszcze przed poprawką powtórki — też wybiera lekarz', (U, w, p) => {
      wWierszu(U, w, 'popraw', { weight: 74.1 }); wWierszu(U, w, 'popraw', { weight: 74.6 }); wWierszu(U, p, 'popraw', { weight: 74.2 });
    }, ['continue 2026-11-10 74.2 pacjent „waga domowa” [dwie wersje]'], [[74.2, 74.6]]],
    ['powtórka usunięta i przywrócona, wpis poprawiony — wybiera lekarz', (U, w, p) => {
      wWierszu(U, p, 'usun');
      const x = wiersz(U, p); zapisz(x, D.planPrzywrocenia(stan(x), PID, p, { teraz: minuta(), urzadzenie: 'test' })); U.notatki.push(x.notatki[x.notatki.length - 1]);
      wWierszu(U, w, 'popraw', { weight: 74.1 });
    }, ['continue 2026-11-10 74.1 pacjent „waga domowa” [dwie wersje]'], [[74.1, 74.6]]],
    ['usunięta powtórka', (U, w, p) => { wWierszu(U, p, 'usun'); }, ['continue 2026-11-10 74.6 pacjent „waga domowa”'], []],
    ['usunięty wpis przy żywej powtórce — pomiar zostaje widoczny, jak dotąd, ze swoim źródłem i komentarzem', (U, w) => { wWierszu(U, w, 'usun'); },
      ['continue 2026-11-10 74.6 pacjent „waga domowa”'], []],
    ['powtórka przerobiona na inny dzień i usunięta — zostaje osobnym usuniętym wpisem', (U, w, p) => { wWierszu(U, p, 'popraw', { dateISO: '2026-11-24', weight: 74 }); wWierszu(U, p, 'usun'); },
      ['continue 2026-11-10 74.6 pacjent „waga domowa”'], []],
    ['usunięte oba', (U, w, p) => { wWierszu(U, w, 'usun'); wWierszu(U, p, 'usun'); }, [], []],
    ['powtórka przerobiona na inny dzień — dwa pomiary', (U, w, p) => { wWierszu(U, p, 'popraw', { dateISO: '2026-11-24', weight: 74 }); },
      ['continue 2026-11-10 74.6 pacjent „waga domowa”', 'continue 2026-11-24 74 gabinet'], []],
    ['wpis przerobiony na inny dzień — dwa pomiary', (U, w) => { wWierszu(U, w, 'popraw', { dateISO: '2026-11-24', weight: 74 }); },
      ['continue 2026-11-10 74.6 pacjent „waga domowa”', 'continue 2026-11-24 74 pacjent „waga domowa”'], []],
    ['powtórka zmieniona na inny rodzaj — dwa wpisy', (U, w, p) => { wWierszu(U, p, 'popraw', { type: 'end' }); },
      ['continue 2026-11-10 74.6 pacjent „waga domowa”', 'end 2026-11-10 74.6 gabinet'], []],
    ['oba przerobione na ten sam inny dzień — jeden pomiar', (U, w, p) => { wWierszu(U, w, 'popraw', { dateISO: '2026-11-11' }); wWierszu(U, p, 'popraw', { dateISO: '2026-11-11' }); },
      ['continue 2026-11-11 74.6 pacjent „waga domowa”'], []],
    ['inny komentarz na powtórce i na wpisie — nie znika żaden', (U, w, p) => { wWierszu(U, p, 'popraw', { weight: 74.2, comment: 'z gabinetu' }); },
      ['continue 2026-11-10 74.2 pacjent „z gabinetu” [dwie wersje]'], [[74.2, 74.6]]],
  ];

  it.each(przypadki)('%s', (_nazwa, dzialania, oczekiwane, doWyboru) => {
    const A = nowe(); const w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    dzialania(A, w, p);
    const przed = kopia(A.notatki);
    const kolejnosci = A.notatki.length < 6 ? permutacje(A.notatki) : [A.notatki, A.notatki.slice().reverse()];
    for (const n of kolejnosci) {
      const s = D.zloz(n, []);
      expect(widac(s)).toEqual(oczekiwane);
      expect(wersje(s)).toEqual(doWyboru);
    }
    expect(A.notatki).toEqual(przed); // odczyt niczego nie zapisuje ani nie usuwa
  });

  it('zanim dotrą wszystkie notatki, późniejsza decyzja we wpisie nie ustępuje wcześniejszej poprawce powtórki', () => {
    const A = nowe(); const w = dodaj(A, dane({ weight: 75 }));
    wWierszu(A, w, 'popraw', { weight: 74.6 });
    const [p] = powtorz(A, stan(A).punkty);
    wWierszu(A, p, 'popraw', { weight: 74.2 });
    wWierszu(A, w, 'popraw', { weight: 74.1 }); wWierszu(A, w, 'popraw', { weight: 74.6 });
    expect(A.notatki).toHaveLength(6);
    // Bez drugiej i trzeciej wersji wpisu (notatki 1 i 4) i z kompletem — ten sam wybór dla lekarza.
    expect(wersje(D.zloz(A.notatki.filter((n, i) => i !== 1 && i !== 4), []))).toEqual([[74.2, 74.6]]);
    expect(wersje(D.zloz(A.notatki, []))).toEqual([[74.2, 74.6]]);
  });

  it('wybór wersji, poprawka i usunięcie obejmują wpis razem z powtórką — na stałe', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    wWierszu(A, w, 'popraw', { weight: 74.1 }); wWierszu(A, p, 'popraw', { weight: 74.2 });
    const x = stan(A).konflikty[0];
    const id = zapisz(A, D.planRozstrzygniecia(stan(A), PID, x.entryId, x.liscie.find((v) => v.dane.weight === 74.1).id, { teraz: minuta() }));
    expect(id).toBe(w);
    expect(widac(stan(A))).toEqual(['continue 2026-11-10 74.1 pacjent „waga domowa”']);
    dzialaj(A, 'popraw', w, { weight: 73.8, dateISO: '2026-11-09' });
    expect(widac(stan(A))).toEqual(['continue 2026-11-09 73.8 pacjent „waga domowa”']);
    dzialaj(A, 'usun', w);
    expect(widac(stan(A))).toEqual([]);
    zapisz(A, D.planPrzywrocenia(stan(A), PID, w, { teraz: minuta() }));
    expect(widac(stan(A))).toEqual(['continue 2026-11-09 73.8 pacjent „waga domowa”']);
  });

  it('raz rozdzielone wiersze zostają dwoma, także gdy jeden wróci na dzień albo rodzaj drugiego', () => {
    for (const [zmiana, powrot] of [
      [{ dateISO: '2026-11-12', weight: 76.4 }, { dateISO: '2026-11-10' }],
      [{ type: 'end', weight: 76.4 }, { type: 'continue' }],
    ]) for (const przerobiony of [0, 1]) {
      const A = nowe(); const w = dodaj(A, dane());
      const id = [w, ...powtorz(A, stan(A).punkty)][przerobiony];
      wWierszu(A, id, 'popraw', zmiana);
      const osobny = 'continue 2026-11-10 74.6 pacjent „waga domowa”';
      expect(widac(stan(A))).toHaveLength(2);
      expect(widac(stan(A))).toContain(osobny);
      dzialaj(A, 'popraw', id, powrot);
      const dwa = [osobny, `continue 2026-11-10 76.4 ${przerobiony ? 'gabinet' : 'pacjent „waga domowa”'}`];
      expect(obieKolejnosci(A), JSON.stringify([powrot, przerobiony])).toEqual([dwa, dwa]);
      dzialaj(A, 'usun', id);
      expect(widac(stan(A)), 'usunięty jeden, drugi zostaje').toEqual([osobny]);
      zapisz(A, D.planPrzywrocenia(stan(A), PID, id, { teraz: minuta() }));
      expect(widac(stan(A)), 'a „Cofnij” oddaje właśnie ten').toEqual(dwa);
      dzialaj(A, 'popraw', id, { weight: 74.6 });
      expect(stan(A).punkty, 'ten sam pomiar liczy się raz').toHaveLength(1);
    }
  });

  it('raz rozdzielone zostają dwoma także na urządzeniu bez notatki pierwszej wersji wpisu albo powtórki', () => {
    const A = nowe(); const w = dodaj(A, dane({ comment: '' }));
    const [p] = powtorz(A, stan(A).punkty);
    wWierszu(A, p, 'popraw', { weight: 74.2 });
    wWierszu(A, w, 'popraw', { dateISO: '2026-11-12', weight: 75.1 });
    for (const [brak, notatka] of [['komplet', null], ['bez pierwszej wersji wpisu', w], ['bez pierwszej wersji powtórki', p]]) {
      const B = nowe(A.notatki.filter((n) => n.id !== notatka));
      expect(widac(stan(B)), brak).toEqual(['continue 2026-11-10 74.2 gabinet', 'continue 2026-11-12 75.1 pacjent']);
      dzialaj(B, 'popraw', w, { dateISO: '2026-11-10' });
      const dwa = ['continue 2026-11-10 74.2 gabinet', 'continue 2026-11-10 75.1 pacjent'];
      expect(obieKolejnosci(B), brak).toEqual([dwa, dwa]);
    }
  });

  it('raz rozdzielone zostają dwoma także, gdy zegar urządzenia się spóźnia i poprawka ma wcześniejszą godzinę niż wpis', () => {
    const A = nowe(); const w = dodaj(A, dane());
    powtorz(A, stan(A).punkty);
    minuta(-180);
    wWierszu(A, w, 'popraw', { dateISO: '2026-11-12', weight: 76.4 });
    minuta(180);
    dzialaj(A, 'popraw', w, { dateISO: '2026-11-10' });
    const dwa = ['continue 2026-11-10 74.6 pacjent „waga domowa”', 'continue 2026-11-10 76.4 pacjent „waga domowa”'];
    expect(obieKolejnosci(A)).toEqual([dwa, dwa]);
  });

  it('wiersz usunięty, gdy drugi dostał ten sam dzień i masę, to dalej inna wizyta: po „Przywróć” są dwie', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    wWierszu(A, w, 'popraw', { dateISO: '2026-11-12' });
    wWierszu(A, w, 'usun');
    wWierszu(A, p, 'popraw', { dateISO: '2026-11-12' });
    wWierszu(A, p, 'popraw', { weight: 78 });
    const x = wiersz(A, w); zapisz(x, D.planPrzywrocenia(stan(x), PID, w, { teraz: minuta(), urzadzenie: 'test' })); A.notatki.push(x.notatki[x.notatki.length - 1]);
    expect(obieKolejnosci(A)).toEqual(Array(2).fill(['continue 2026-11-12 74.6 pacjent „waga domowa”', 'continue 2026-11-12 78 gabinet']));
  });

  it('dzień albo rodzaj poprawiony tam i z powrotem, zanim powstała powtórka, też niczego nie rozdziela', () => {
    for (const [tam, zPowrotem] of [[{ dateISO: '2026-11-12' }, { dateISO: '2026-11-10' }], [{ type: 'end' }, { type: 'continue' }]]) for (const nowa of [true, false]) {
      const A = nowe(); const w = dodaj(A, dane());
      wWierszu(A, w, 'popraw', tam); wWierszu(A, w, 'popraw', zPowrotem);
      powtorz(A, stan(A).punkty);
      if (nowa) dzialaj(A, 'popraw', w, { weight: 78 }); else wWierszu(A, w, 'popraw', { weight: 78 });
      for (const n of permutacje(A.notatki)) expect(widac(D.zloz(n, [])), JSON.stringify([tam, nowa])).toEqual(['continue 2026-11-10 78 pacjent „waga domowa”']);
    }
  });

  it('dzień albo rodzaj zmieniony i cofnięty: lekarz widział znów dwa jednakowe wiersze, więc obok poprawionej masy nie zostaje dawna', () => {
    for (const [tam, zPowrotem] of [[{ dateISO: '2026-11-12' }, { dateISO: '2026-11-10' }], [{ type: 'end' }, { type: 'continue' }]]) for (const cofniety of ['wpis przed powtórką', 'wpis', 'powtórka']) for (const poprawiony of ['wpis', 'powtórka']) {
      const A = nowe(); const w = dodaj(A, dane());
      const tamIZPowrotem = (id) => { wWierszu(A, id, 'popraw', tam); wWierszu(A, id, 'popraw', zPowrotem); };
      if (cofniety === 'wpis przed powtórką') tamIZPowrotem(w);
      const [p] = powtorz(A, stan(A).punkty);
      if (cofniety !== 'wpis przed powtórką') tamIZPowrotem(cofniety === 'wpis' ? w : p);
      wWierszu(A, poprawiony === 'wpis' ? w : p, 'popraw', { weight: 78 });
      // Zmieniono obie strony — pyta; tylko jedną — liczy się poprawka.
      const pyta = cofniety.startsWith('wpis') !== (poprawiony === 'wpis');
      for (const n of permutacje(A.notatki)) {
        const s = D.zloz(n, []), opis = JSON.stringify([tam, cofniety, poprawiony]);
        expect(widac(s), opis).toEqual([`continue 2026-11-10 78 pacjent „waga domowa”${pyta ? ' [dwie wersje]' : ''}`]);
        expect(wersje(s), opis).toEqual(pyta ? [[74.6, 78]] : []);
      }
    }
  });

  it('oba wiersze przeniesione na ten sam dzień albo rodzaj to dalej jeden pomiar', () => {
    for (const z of [{ dateISO: '2026-11-09' }, { type: 'end' }]) for (const [wpis, powtorka] of [[74.6, 74.6], [78, 74.6], [74.6, 78], [78, 78], [78, 78.4]]) {
      const A = nowe(); const w = dodaj(A, dane());
      const [p] = powtorz(A, stan(A).punkty);
      for (const id of [p, w]) wWierszu(A, id, 'popraw', z);
      if (wpis !== 74.6) wWierszu(A, w, 'popraw', { weight: wpis });
      if (powtorka !== 74.6) wWierszu(A, p, 'popraw', { weight: powtorka });
      for (const n of permutacje(A.notatki)) {
        const s = D.zloz(n, []), opis = JSON.stringify([z, wpis, powtorka]);
        expect(s.punkty.map((q) => [q.dateISO, q.type]), opis).toEqual([[z.dateISO || '2026-11-10', z.type || 'continue']]);
        expect(wersje(s), opis).toEqual(wpis === powtorka ? [] : [[wpis, powtorka].sort()]);
        if (wpis === powtorka) expect(s.punkty[0].weight, opis).toBe(wpis);
      }
    }
  });

  it('nie ma tu notatki wersji, z której powstała powtórka: dzień pierwszej wersji wpisu nie robi z nich dwóch wizyt', () => {
    const A = nowe(); const w = dodaj(A, dane({ dateISO: '2026-11-12' })); // literówka, poprawiona przed powstaniem powtórki
    wWierszu(A, w, 'popraw', { dateISO: '2026-11-10' });
    const zrodlo = A.notatki[1].id;
    powtorz(A, stan(A).punkty);
    wWierszu(A, w, 'popraw', { weight: 78 });
    expect(obieKolejnosci(A)).toEqual(Array(2).fill(['continue 2026-11-10 78 pacjent „waga domowa”']));
    const bez = nowe(A.notatki.filter((n) => n.id !== zrodlo));
    expect(obieKolejnosci(bez)).toEqual(Array(2).fill(['continue 2026-11-10 78 pacjent „waga domowa” [dwie wersje]']));
  });

  it('wszystkie krótkie historie obu wierszy we wcześniejszej wersji: pomiar nie znika bez pytania i dawna masa nie zostaje obok', () => {
    // Wyrocznia nie zna wersji ani powiązań. Wie tylko, co po każdej zmianie stało w wierszu wpisu i w wierszu powtórki.
    const MASY = [74.6, 78, 76.2], bledy = [];
    let ile = 0;
    const tresc = (w) => `${w.type} ${w.dateISO} ${w.weight}`, dzien = (w) => `${w.type} ${w.dateISO}`;
    const oczekiwane = (widziane) => {
      const teraz = widziane[widziane.length - 1], zywe = teraz.filter((w) => w.jest);
      if (zywe.length < 2 || dzien(zywe[0]) !== dzien(zywe[1])) return { wiersze: zywe.map(tresc).sort() };
      if (tresc(zywe[0]) === tresc(zywe[1])) return { wiersze: [tresc(zywe[0])] };
      // Ten sam dzień, inna masa: rozstrzyga, co lekarz widział później — dwie różne wizyty czy dwa jednakowe wiersze.
      const jednakowe = widziane.findLastIndex(([a, b]) => a.jest && b.jest && tresc(a) === tresc(b));
      if (widziane.slice(jednakowe).some(([a, b]) => dzien(a) !== dzien(b))) return { wiersze: zywe.map(tresc).sort() };
      const zmieniono = (i, od) => widziane.slice(od).some((para, j, r) => j > 0 && para[i] !== r[j - 1][i]);
      const po = [0, 1].filter((i) => zmieniono(i, jednakowe));
      if (po.length === 2) return { pytanie: teraz.map((w) => w.weight).sort() };
      // Pytanie nie jest konieczne, ale wolno je zadać, gdy drugi wiersz też kiedyś zmieniano albo ten usunięto i przywrócono.
      return { wiersze: [tresc(teraz[po[0]])], mozePytac: zmieniono(1 - po[0], 0) || widziane.some((para) => !para[po[0]].jest) };
    };
    const sprawdz = (A, widziane, opis) => {
      ile += 1;
      const o = oczekiwane(widziane);
      for (const n of [A.notatki, A.notatki.slice().reverse()]) {
        const s = D.zloz(n, []), wiersze = s.punkty.map(tresc).sort(), pyta = wersje(s);
        const dobrze = o.pytanie ? wiersze.length === 1 && JSON.stringify(pyta) === JSON.stringify([o.pytanie])
          : JSON.stringify(wiersze) === JSON.stringify(o.wiersze) && (!pyta.length || (o.mozePytac && pyta.length === 1));
        if (!dobrze) bledy.push(`${opis} → ${JSON.stringify(wiersze)} ${JSON.stringify(pyta)}, a powinno być ${JSON.stringify(o)}`);
      }
    };
    for (const inny of [{ dateISO: '2026-11-12' }, { type: 'end' }]) {
      const [pole] = Object.keys(inny), zwykly = dane()[pole];
      const zmiany = (w) => (w.jest ? [['popraw', { [pole]: w[pole] === zwykly ? inny[pole] : zwykly }], ['popraw', { weight: MASY[(MASY.indexOf(w.weight) + 1) % 3] }], ['usun', { jest: false }]] : [['przywroc', { jest: true }]]);
      const wykonaj = (A, id, [ruch, z]) => {
        const U = nowe(A.notatki);
        if (ruch !== 'przywroc') wWierszu(U, id, ruch, ruch === 'popraw' ? z : undefined);
        else { const w = wiersz(U, id); zapisz(w, D.planPrzywrocenia(stan(w), PID, id, { teraz: minuta(), urzadzenie: 'test' })); U.notatki.push(w.notatki[w.notatki.length - 1]); }
        return U;
      };
      const dalej = (A, ids, widziane, opis, ileJeszcze) => {
        sprawdz(A, widziane, opis);
        if (ileJeszcze) for (const i of [0, 1]) for (const zmiana of zmiany(widziane[widziane.length - 1][i])) {
          const para = widziane[widziane.length - 1].slice(); para[i] = { ...para[i], ...zmiana[1] };
          dalej(wykonaj(A, ids[i], zmiana), ids, [...widziane, para], `${opis}; ${['wpis', 'powtórka'][i]} ${JSON.stringify(zmiana)}`, ileJeszcze - 1);
        }
      };
      const A = nowe(), id = dodaj(A, dane()), w = { type: 'continue', dateISO: '2026-11-10', weight: 74.6, jest: true };
      for (const przed of [null, ...zmiany(w).slice(0, 2)]) {
        const P = przed ? wykonaj(A, id, przed) : nowe(A.notatki), a = { ...w, ...(przed || ['', {}])[1] };
        const ids = [id, ...powtorz(P, stan(P).punkty)];
        dalej(P, ids, [[a, { ...a }]], `wpis ${JSON.stringify(przed)}, powtórka`, 3);
      }
    }
    expect(bledy.slice(0, 5)).toEqual([]);
    expect(ile).toBe(1194);
  });

  it('dzień albo rodzaj poprawiony we wpisie, zanim powstała powtórka, niczego nie rozdziela: dawna masa nie zostaje obok', () => {
    for (const [literowka, dobrze] of [[{ dateISO: '2026-11-09' }, { dateISO: '2026-11-10' }], [{ type: 'end' }, { type: 'continue' }]]) for (const zmieniony of [0, 1]) {
      const A = nowe(); const w = dodaj(A, dane(literowka));
      wWierszu(A, w, 'popraw', dobrze);
      const id = [w, ...powtorz(A, stan(A).punkty)][zmieniony];
      wWierszu(A, id, 'popraw', { weight: 78 });
      for (const n of permutacje(A.notatki)) expect(widac(D.zloz(n, [])), JSON.stringify([literowka, zmieniony])).toEqual(['continue 2026-11-10 78 pacjent „waga domowa”']);
    }
  });

  it('okno otwarte na powtórce, zanim dołączyła do wpisu, zapisuje zmianę we wpisie', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    expect(D.wpisPoId(stan(A), p).entryId).toBe(w);
    const plan = D.planPoprawki(stan(A), PID, p, dane({ weight: 73.5 }));
    expect(plan.entryId).toBe(w);
  });

  it('kopia kopii i dwie powtórki, z których poprawiono jedną — jeden wpis, bez pytania, w każdej kolejności', () => {
    const A = nowe(); dodaj(A, dane());
    const lista = stan(A).punkty;
    const [p1] = powtorz(A, lista);
    const [p2] = powtorz(A, lista, DRUGA_KARTA);
    const [pp] = powtorz(A, stan(nowe(A.notatki.filter((n) => n.id === p1))).punkty);
    expect(pp).toMatch(/^otylm-[0-9a-z]{7}-otylm-/);
    expect(D.zloz(A.notatki, []).wpisy).toHaveLength(1);
    for (const ktora of [p1, p2, pp]) {
      const B = nowe(A.notatki);
      wWierszu(B, ktora, 'popraw', { weight: 74.2 });
      for (const n of permutacje(B.notatki)) expect(widac(D.zloz(n, [])), ktora).toEqual(['continue 2026-11-10 74.2 pacjent „waga domowa”']);
    }
  });

  it('ten sam dawny punkt przeniesiony na dwóch kartach („Scal pacjentów”) — jeden wpis; różne punkty zostają osobno', () => {
    const DAWNE = [
      { id: '1713000000000-ab12c', type: 'start', ageYears: 13, ageMonths: 0, weight: 80, height: 160, drug: WEGOVY, dose: '0,25 mg', dateISO: '2026-04-14' },
      { id: '1726000000000-zz9', type: 'continue', ageYears: 13, ageMonths: 6, weight: 75.2, height: 162.9, drug: WEGOVY, dose: '2,4 mg', dateISO: '2026-10-13' },
      // Ten sam dzień i masa, ale osobny punkt — powtórki nie zgadujemy z samej treści.
      { id: '1726000000001-zz8', type: 'continue', ageYears: 13, ageMonths: 6, weight: 75.2, height: 162.9, drug: WEGOVY, dose: '2,4 mg', dateISO: '2026-10-13' },
    ];
    const A = nowe([], DAWNE);
    powtorz(A, DAWNE); powtorz(A, DAWNE, DRUGA_KARTA);
    const s = stan(A);
    expect(A.notatki).toHaveLength(6);
    expect(s.niezmigrowane).toEqual([]);
    expect(widac(s)).toEqual(['continue 2026-10-13 75.2 gabinet', 'continue 2026-10-13 75.2 gabinet', 'start 2026-04-14 80 gabinet']);
  });

  it('„– wybierz –” zamiast leku to brak leku, a nie druga wersja', () => {
    const A = nowe(); dodaj(A, dane({ drug: '– wybierz –', substance: '– wybierz –' }));
    powtorz(A, stan(A).punkty.map((p) => ({ ...p, drug: '', substance: '' })));
    expect(D.zloz(A.notatki, []).konflikty).toEqual([]);
    expect(D.zloz(A.notatki, []).punkty).toHaveLength(1);
  });

  it('dwa urządzenia poprawiły albo usunęły ten sam wpis tak samo — nie ma o co pytać', () => {
    for (const [co, zmiany, zostaje] of [['popraw', { weight: 74.1 }, 1], ['usun', null, 0]]) {
      const A = nowe(); const w = dodaj(A, dane());
      const B = nowe(A.notatki);
      dzialaj(A, co, w, zmiany); dzialaj(B, co, w, zmiany);
      const s = D.zloz([...A.notatki, B.notatki[B.notatki.length - 1]], []);
      expect(s.konflikty, co).toEqual([]);
      expect(s.punkty, co).toHaveLength(zostaje);
    }
    // Usunięcie na jednym i poprawka na drugim to nadal dwie różne decyzje.
    const A = nowe(); const w = dodaj(A, dane()); const B = nowe(A.notatki);
    dzialaj(A, 'usun', w); dzialaj(B, 'popraw', w, { weight: 74.1 });
    expect(wersje(D.zloz([...A.notatki, B.notatki[1]], []))).toEqual([[74.1, 'usunięty']]);
  });
});

describe('ten sam dawny punkt z dwiema treściami (karty połączone przez „Scal pacjentów”, dwa urządzenia)', () => {

  it('dziennika jeszcze nie ma: obie masy zostają na liście i przechodzą do dziennika, powtórzona bez zmian — raz', () => {
    const A = nowe([], [PUNKT, { ...PUNKT, weight: 80.4 }, { ...PUNKT }, { ...PUNKT, weight: 80.4 }]);
    const obie = ['start 2026-04-14 80 gabinet', 'start 2026-04-14 80.4 gabinet'];
    expect(widac(stan(A))).toEqual(obie);
    const druga = stan(A).punkty.find((p) => p.weight === 80.4);
    dodaj(A, dane());
    expect(A.notatki).toHaveLength(3);
    expect(widac(stan(A))).toEqual(['continue 2026-11-10 74.6 pacjent „waga domowa”', ...obie]);
    // Wiersz sprzed zapisu działa także wtedy, gdy to on zaczyna dziennik.
    const B = nowe([], A.lista);
    dzialaj(B, 'usun', druga.id);
    expect(widac(stan(B))).toEqual([obie[0]]);
  });

  it('dwie treści pod tym samym numerem wersji: zapisuje się wybrana, a ocena sprawdza na próbę drugą', () => {
    const A = nowe(); dodaj(A, dane({ weight: 74 }));
    const zPolem = stan(A).punkty[0], bezPola = kopia(zPolem);
    delete bezPola.dziennik; // punkt z DocPro zapisany tylko w wizycie
    for (const p of [zPolem, bezPola]) for (const lista of [[p, { ...p, weight: 78 }], [{ ...p, weight: 78 }, p]]) {
      const s = D.zloz([], kopia(lista)), x = s.konflikty[0];
      expect(wersje(s)).toEqual([[74, 78]]);
      expect(D.zInnaWersja(s, x).map((l) => l.map((y) => y.weight))).toEqual([[x.punkt.weight === 78 ? 74 : 78]]);
      for (const v of x.liscie) {
        const plan = D.planRozstrzygniecia(s, PID, x.entryId, v, { teraz: minuta() });
        expect(plan.wersje.at(-1).dane.weight).toBe(v.dane.weight);
        expect(widac(stan(nowe(plan.wersje.map((y) => D.zakoduj(PID, y)), lista)))).toEqual([`continue 2026-11-10 ${v.dane.weight} pacjent „waga domowa”`]);
      }
    }
  });

  it('masa z listy zgodna z innym wpisem z tego samego dnia nie zasłania brakującej poprawki (uwaga recenzji #1389)', () => {
    const A = { ...PUNKT, type: 'continue', dateISO: '2026-08-10', id: '1775000000000-aaaaa', weight: 100 }, B = { ...A, id: '1775000000001-bbbbb', weight: 95 };
    const U = nowe([], [A, B]); powtorz(U, [A, B]);
    const brak = (lista) => stan({ ...U, lista }).wpisy.map((x) => [x.punkt.weight, x.brakuje.map((v) => v.dane.weight)]);
    expect(brak([{ ...A, weight: 95 }, B])).toEqual([[100, [95]], [95, []]]);
    expect(brak([{ ...A, weight: 97 }, B])).toEqual([[100, [97]], [95, []]]);
    expect(brak([A, B])).toEqual([[100, []], [95, []]]);
  });

  it('w dzienniku jest inna masa niż na liście z wizyty: liczy się dziennik, a wpis jest oznaczony (DO14 e)', () => {
    const inna = [{ ...PUNKT, weight: 80.4 }];
    const A = nowe([], [PUNKT]); const w = powtorz(A, [PUNKT])[0];
    A.lista = inna;
    expect(widac(stan(A))).toEqual(['start 2026-04-14 80 gabinet [brakuje wersji]']);
    expect(stan(A).wpisy[0].brakuje.map((v) => v.dane.weight)).toEqual([80.4]);
    // To samo, gdy drugie urządzenie zdążyło zapisać wizytę ze swoją treścią pod tym samym identyfikatorem.
    const B = nowe(); powtorz(B, inna);
    const lustro = stan(B).punkty;
    expect(widac(D.zloz(A.notatki, lustro))).toEqual(['start 2026-04-14 80 gabinet [brakuje wersji]']);
    // Lekarz sprawdził wpis i zapisał go (tu: bez zmian) — lista zostaje ta sama, a ocena już nie czeka.
    for (const l of [inna, lustro]) {
      const Z = nowe(A.notatki, l);
      dzialaj(Z, 'popraw', w, {});
      expect(widac(stan(Z))).toEqual(['start 2026-04-14 80 gabinet']);
      expect(Z.notatki[1].body).toContain('\nPoprzednio (z listy w zapisie wizyty): Włączenie 14.04.2026 · masa 80,4 kg (gabinet)');
    }
    // Zwykła lista sprzed poprawki, inny zapis dawki i wpis, którego pierwszej wersji tu nie ma — bez oznaczenia.
    A.lista = [{ ...PUNKT, dose: '0.25' }];
    expect(widac(stan(A))).toEqual(['start 2026-04-14 80 gabinet']);
    dzialaj(A, 'popraw', w, { weight: 79.5 });
    expect(widac(stan(A))).toEqual(['start 2026-04-14 79.5 gabinet']);
    A.notatki.shift(); A.lista = [PUNKT];
    expect(widac(stan(A))).toEqual(['start 2026-04-14 79.5 gabinet']);
  });
});

describe('drugie urządzenie ma jeszcze wcześniejszą wersję aplikacji: decyzja z nowej jest ostateczna', () => {
  it('usunięty albo poprawiony pomiar nie wraca z powtórką, którą zrobi dopiero ze starej listy', () => {
    for (const [co, zmiany, zostaje] of [
      ['usun', null, []],
      ['popraw', { weight: 74.1 }, ['continue 2026-11-10 74.1 pacjent „waga domowa”']],
      ['popraw', { dateISO: '2026-11-12' }, ['continue 2026-11-12 74.6 pacjent „waga domowa”']],
    ]) {
      const A = nowe(); const w = dodaj(A, dane());
      const B = nowe([], stan(A).punkty);
      dzialaj(A, co, w, zmiany);
      const [p] = powtorz(B, B.lista); // B: wcześniejsza wersja, na liście pomiar sprzed zmiany
      powtorz(B, stan(nowe(B.notatki.filter((n) => n.id === p))).punkty); // i jeszcze raz — z własnej listy
      expect(B.notatki).toHaveLength(2);
      expect(obieKolejnosci(razem(A, B)), co + JSON.stringify(zmiany)).toEqual([zostaje, zostaje]);
    }
  });

  it('dawny punkt zmieniony prosto z listy nie wraca z powtórką zrobioną z wizyty, w której był już wpisem', () => {
    const dawny = { id: '1713000000000-ab12c', type: 'start', ageYears: 13, ageMonths: 0, weight: 80, height: 160, drug: WEGOVY, dose: '0,25 mg', dateISO: '2026-04-14' };
    for (const [co, zmiany, zostaje] of [['usun', null, []], ['popraw', { dateISO: '2026-04-16' }, ['start 2026-04-16 80 gabinet']]]) {
      const A = nowe([], [dawny]), C = nowe([], [dawny]);
      powtorz(C, C.lista); // C przeniosło punkt do dziennika i zapisało wizytę
      const B = nowe([], stan(C).punkty);
      dzialaj(A, co, dawny.id, zmiany);
      powtorz(B, B.lista); // B: wcześniejsza wersja, zna tylko wizytę z C
      expect(obieKolejnosci(razem(A, B, C)), co).toEqual([zostaje, zostaje]);
    }
  });

  it('jest tylko powtórka, bo notatki wpisu jeszcze nie dotarły — usunięcie i nowa data obejmują cały pomiar', () => {
    for (const poprawiony of [false, true]) { // powtórka z pierwszej wersji wpisu albo z poprawionej
      for (const [co, zmiany, zostaje] of [['usun', null, []], ['popraw', { dateISO: '2026-11-12' }, ['continue 2026-11-12 74.6 pacjent „waga domowa”']]]) {
        const A = nowe(); const w = dodaj(A, dane(poprawiony ? { weight: 75 } : {}));
        if (poprawiony) dzialaj(A, 'popraw', w, { weight: 74.6 });
        const B = nowe([], stan(A).punkty);
        const [p] = powtorz(B, B.lista);
        const C = nowe(B.notatki);
        dzialaj(C, co, p, zmiany);
        expect(obieKolejnosci(razem(A, B, C)), co + poprawiony).toEqual([zostaje, zostaje]);
      }
    }
  });

  it('powtórka poprawiona z własnym komentarzem nie zasłania komentarza wpisu, którego lekarz przy niej nie widział', () => {
    for (const poprawiony of [false, true]) {
      const A = nowe(); const w = dodaj(A, dane(poprawiony ? { weight: 75 } : {}));
      if (poprawiony) dzialaj(A, 'popraw', w, { weight: 74.6 });
      const B = nowe([], stan(A).punkty);
      const [p] = powtorz(B, B.lista);
      for (const [co, zmiany, zostaje, konflikty] of [
        ['popraw', { weight: 74.1, comment: 'po wizycie' }, ['continue 2026-11-10 74.1 pacjent „po wizycie” [dwie wersje]'], [[74.1, 74.6]]],
        ['popraw', { weight: 74.1 }, ['continue 2026-11-10 74.1 pacjent „waga domowa”'], []],
        ['usun', null, [], []],
      ]) {
        const C = nowe(B.notatki);
        dzialaj(C, co, p, zmiany);
        const R = razem(A, B, C);
        expect(obieKolejnosci(R), co + poprawiony).toEqual([zostaje, zostaje]);
        expect(wersje(stan(R))).toEqual(konflikty);
        if (konflikty.length) { // potem tę powtórkę usunięto — usunięcie obejmuje cały wpis, komentarz go nie zatrzyma
          dzialaj(C, 'usun', p);
          expect(obieKolejnosci(razem(A, B, C))).toEqual([[], []]);
        }
      }
    }
  });

  // Bez powtórki te same dwa działania to dwie wersje. Powtórka niczego tu nie zmienia: usuwający widział ten sam pomiar.
  it('poprawka wpisu i równoległe usunięcie, gdy usuwający miał tylko powtórkę: „Wybierz wersję” — także bez pierwszej wersji wpisu', () => {
    for (const [zmiany, tresc, masy] of [
      [{ weight: 74.1 }, '74.1 pacjent „waga domowa”', [74.1, 'usunięty']],
      [{ comment: 'waga szpitalna' }, '74.6 pacjent „waga szpitalna”', [74.6, 'usunięty']],
    ]) {
      for (const najpierwUsun of [true, false]) {
        const A = nowe(); const w = dodaj(A, dane());
        const B = nowe([], stan(A).punkty);
        const [p] = powtorz(B, B.lista);
        const C = nowe(B.notatki);
        if (najpierwUsun) dzialaj(C, 'usun', p);
        dzialaj(A, 'popraw', w, zmiany);
        if (!najpierwUsun) dzialaj(C, 'usun', p);
        const R = razem(A, B, C), dwie = [`continue 2026-11-10 ${tresc} [dwie wersje]`];
        expect(obieKolejnosci(R)).toEqual([dwie, dwie]);
        expect(wersje(stan(R))).toEqual([masy]);
        // Bez pierwszej wersji nie widać, że poprawka zostawiła ten sam pomiar: późniejsze usunięcie obejmuje ją, aż notatka dotrze.
        const bezPierwszej = zmiany.weight || najpierwUsun ? dwie : [];
        expect(obieKolejnosci(nowe(R.notatki.filter((n) => n.id !== w)))).toEqual([bezPierwszej, bezPierwszej]);
        const bezPowtorki = nowe(A.notatki.slice(0, 1)); dzialaj(bezPowtorki, 'usun', w);
        expect(wersje(stan(razem(A, bezPowtorki))), 'to samo bez powtórki').toEqual([masy]);
        for (const v of stan(R).konflikty[0].liscie) { // wybór kończy sprawę
          const W = nowe(R.notatki);
          zapisz(W, D.planRozstrzygniecia(stan(W), PID, w, v.id, { teraz: minuta() }));
          expect(obieKolejnosci(W)).toEqual(v.retracted ? [[], []] : [[`continue 2026-11-10 ${tresc}`], [`continue 2026-11-10 ${tresc}`]]);
        }
      }
    }
  });

  it('usunięcie wpisu i równoległa poprawka powtórki: „Wybierz wersję”, gdy usuwający widział wpis razem z powtórką', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    const B = nowe(A.notatki);
    dzialaj(A, 'usun', w);
    wWierszu(B, p, 'popraw', { weight: 74.5 }); // wcześniejsza wersja aplikacji
    const R = razem(A, B), dwie = ['continue 2026-11-10 74.5 pacjent „waga domowa” [dwie wersje]'];
    expect(obieKolejnosci(R)).toEqual([dwie, dwie]);
    expect(wersje(stan(R))).toEqual([[74.5, 'usunięty']]);
    const bezPowtorki = [nowe(A.notatki.slice(0, 1)), nowe(A.notatki.slice(0, 1))];
    dzialaj(bezPowtorki[0], 'usun', w); dzialaj(bezPowtorki[1], 'popraw', w, { weight: 74.5 });
    expect(wersje(stan(razem(...bezPowtorki))), 'to samo bez powtórki').toEqual([[74.5, 'usunięty']]);
  });

  it('wersja, którą zastąpiła już poprawka wpisu, nie wraca, gdy powtórkę usunięto bez jej znajomości', () => {
    for (const nowa of [true, false]) {
      const A = nowe(); const w = dodaj(A, dane());
      const B = nowe([], stan(A).punkty);
      const [p] = powtorz(B, B.lista);
      const C = nowe(B.notatki);
      wWierszu(B, p, 'popraw', { weight: 74.5 });
      const R = razem(A, B);
      expect(widac(stan(R))).toEqual(['continue 2026-11-10 74.5 pacjent „waga domowa”']);
      dzialaj(R, 'popraw', w, { weight: 78 });
      if (nowa) dzialaj(C, 'usun', p); else wWierszu(C, p, 'usun');
      const S = razem(R, C), zostaje = [`continue 2026-11-10 78 pacjent „waga domowa”${nowa ? ' [dwie wersje]' : ''}`];
      expect(obieKolejnosci(S), 'nowa aplikacja: ' + nowa).toEqual([zostaje, zostaje]);
      expect(wersje(stan(S))).toEqual(nowa ? [[78, 'usunięty']] : []);
      expect(stan(S).wpisy.filter((x) => x.stan === 'usuniety').map((x) => x.biezaca.dane.weight)).toEqual(nowa ? [] : [74.6]);
    }
  });

  it('wersja powtórki zastąpiona poprawką wpisu nie wraca także przy następnej zmianie, usunięciu i „Cofnij”', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const B = nowe([], stan(A).punkty);
    const [p] = powtorz(B, B.lista);
    const C = nowe(B.notatki);
    wWierszu(B, p, 'popraw', { weight: 74.5 });
    const R = razem(A, B);
    dzialaj(R, 'popraw', w, { weight: 78 });      // lekarz zastępuje 74,5
    wWierszu(C, p, 'usun');                       // wcześniejsza wersja usuwa powtórkę 74,6 — ma ona teraz własny, usunięty wiersz
    const S = razem(R, C);
    for (const [co, zmiany, zostaje] of [
      ['popraw', { weight: 78.5 }, ['continue 2026-11-10 78.5 pacjent „waga domowa”']],
      ['popraw', { comment: 'po rozmowie' }, ['continue 2026-11-10 78 pacjent „po rozmowie”']],
      ['usun', null, []],
    ]) {
      const T = nowe(S.notatki);
      dzialaj(T, co, w, zmiany);
      expect(obieKolejnosci(T), co).toEqual([zostaje, zostaje]);
      if (co !== 'usun') continue;
      zapisz(T, D.planPrzywrocenia(stan(T), PID, w, { teraz: minuta() }));
      const wraca = ['continue 2026-11-10 78 pacjent „waga domowa”'];
      expect(obieKolejnosci(T), 'Cofnij').toEqual([wraca, wraca]);
    }
  });

  it('powtórka przeniesiona na inny dzień nie przynosi ze sobą wersji, którą lekarz już zastąpił', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const B = nowe([], stan(A).punkty);
    const [p] = powtorz(B, B.lista);
    const C = nowe(B.notatki);
    wWierszu(B, p, 'popraw', { weight: 74.5 });
    const R = razem(A, B);
    dzialaj(R, 'popraw', w, { weight: 78 });
    wWierszu(C, p, 'popraw', { dateISO: '2026-11-12' });
    const dwa = ['continue 2026-11-10 78 pacjent „waga domowa”', 'continue 2026-11-12 74.6 gabinet'];
    expect(obieKolejnosci(razem(R, C))).toEqual([dwa, dwa]);
  });

  it('wpis usunięty we wcześniejszej wersji przy dwóch wierszach: drugi wiersz zostaje, choć dawniejsza poprawka go obejmowała', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const B = nowe([], stan(A).punkty);
    dzialaj(A, 'popraw', w, { weight: 74.1 }); // nowa wersja: obejmuje z góry powtórkę, której jeszcze nie ma
    powtorz(B, B.lista);
    const R = razem(A, B);
    wWierszu(R, w, 'usun'); // wcześniejsza wersja: lekarz widzi 74,1 i 74,6, usuwa 74,1
    const zostaje = ['continue 2026-11-10 74.6 pacjent „waga domowa”'];
    expect(obieKolejnosci(R)).toEqual([zostaje, zostaje]);
  });

  // Granica: we wcześniejszej wersji decyzja o wpisie znanym tylko z listy objęła jego powtórkę. Nie wiadomo, czy lekarz
  // usuwał powtórkę, czy pomiar, więc pomiar zostaje widoczny, jak dotąd. Usunięty jeszcze raz — nie wraca.
  it('usunięcie albo nowa data zapisane we wcześniejszej wersji na samej liście z wizyty nie chowają pomiaru', () => {
    for (const [co, zmiany, zostaje] of [
      ['usun', null, []],
      ['popraw', { dateISO: '2026-11-12' }, ['continue 2026-11-12 74.6 gabinet']], // źródła wcześniejsza wersja nie przenosiła
    ]) {
      const A = nowe(); const w = dodaj(A, dane());
      const B = nowe([], stan(A).punkty);
      const [p] = powtorz(B, B.lista);
      wWierszu(B, p, co, zmiany);
      const R = razem(A, B), pomiar = 'continue 2026-11-10 74.6 pacjent „waga domowa”';
      expect(obieKolejnosci(R), co).toEqual([[pomiar, ...zostaje], [pomiar, ...zostaje]]);
      dzialaj(R, 'usun', w);
      expect(obieKolejnosci(R), co).toEqual([zostaje, zostaje]);
    }
  });

  it('powtórka usunięta we wcześniejszej wersji nie zabiera poprawki, której usuwający nie widział', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const B = nowe([], stan(A).punkty);
    const [p] = powtorz(B, B.lista);
    const C = nowe(B.notatki);
    dzialaj(A, 'popraw', w, { weight: 74.1 });
    wWierszu(C, p, 'usun');
    expect(obieKolejnosci(razem(A, B, C))).toEqual([['continue 2026-11-10 74.1 pacjent „waga domowa”'], ['continue 2026-11-10 74.1 pacjent „waga domowa”']]);
  });

  it('powtórka usunięta w nowej aplikacji nie wraca jako kopia kopii, choć sam wpis usunięto wcześniej gdzie indziej', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const B = nowe([], stan(A).punkty);
    const [p] = powtorz(B, B.lista);
    wWierszu(B, p, 'popraw', { weight: 74.2 });
    wWierszu(A, w, 'usun');
    const C = razem(A, B); // widzi usunięty wpis i żywą powtórkę
    expect(widac(stan(C))).toEqual(['continue 2026-11-10 74.2 gabinet']);
    const E = nowe([], stan(C).punkty); // wcześniejsza wersja dostaje samą wizytę i robi z niej kopię kopii
    dzialaj(C, 'usun', p);
    const [pp] = powtorz(E, E.lista);
    expect(pp).toMatch(/^otylm-[0-9a-z]{7}-otylm-/);
    expect(obieKolejnosci(razem(C, E))).toEqual([[], []]);
  });

  it('dwa widoczne wiersze to dwa pomiary — decyzja o jednym nie rusza drugiego', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    wWierszu(A, p, 'popraw', { dateISO: '2026-11-24', weight: 74 });
    const pierwszy = 'continue 2026-11-10 74.6 pacjent „waga domowa”', drugi = 'continue 2026-11-24 74 gabinet';
    expect(widac(stan(A))).toEqual([pierwszy, drugi]);
    for (const [id, zostaje] of [[w, drugi], [p, pierwszy]]) {
      const B = nowe(A.notatki);
      dzialaj(B, 'usun', id);
      expect(obieKolejnosci(B)).toEqual([[zostaje], [zostaje]]);
      zapisz(B, D.planPrzywrocenia(stan(B), PID, id, { teraz: minuta() }));
      expect(widac(stan(B))).toEqual([pierwszy, drugi]);
    }
  });
});

// Lekarz działa na jednym wierszu. Pozostałe wiersze mają zostać takie, jakie były, a „Cofnij” ma oddać dokładnie to, co
// usunięto — także u pacjentów, u których wcześniejsza wersja aplikacji zostawiła powtórki i zmiany w pojedynczych wierszach.
describe('decyzja o jednym wierszu nie zmienia innych, a „Cofnij” oddaje usuniętą treść', () => {
  const przywroc = (U, id) => zapisz(U, D.planPrzywrocenia(stan(U), PID, id, { teraz: minuta(), urzadzenie: 'test' }));
  const usuniete = (U) => stan(U).wpisy.filter((x) => x.stan === 'usuniety').map((x) => `${x.biezaca.dane.dateISO} ${x.biezaca.dane.weight}`).sort();

  // Wpis z 10.11 i jego powtórka z drugiego urządzenia; `zmiana` — co zrobiono w pojedynczych wierszach przed aktualizacją.
  const przedAktualizacja = [
    ['wpis przeniesiony na 12.11, powtórka bez zmian', (U, w) => { wWierszu(U, w, 'popraw', { dateISO: '2026-11-12' }); },
      ['continue 2026-11-10 74.6 pacjent „waga domowa”', 'continue 2026-11-12 74.6 pacjent „waga domowa”']],
    ['wpis przeniesiony na 12.11, powtórka poprawiona', (U, w, p) => { wWierszu(U, w, 'popraw', { dateISO: '2026-11-12' }); wWierszu(U, p, 'popraw', { weight: 74.1 }); },
      ['continue 2026-11-10 74.1 gabinet', 'continue 2026-11-12 74.6 pacjent „waga domowa”']],
    ['wpis usunięty, powtórka poprawiona', (U, w, p) => { wWierszu(U, p, 'popraw', { weight: 74.1 }); wWierszu(U, w, 'usun'); },
      ['continue 2026-11-10 74.1 gabinet']],
    ['wpis zmieniony na Zakończenie, powtórka została Kontynuacją', (U, w) => { wWierszu(U, w, 'popraw', { type: 'end' }); },
      ['continue 2026-11-10 74.6 pacjent „waga domowa”', 'end 2026-11-10 74.6 pacjent „waga domowa”']],
    ['powtórka przeniesiona na 12.11', (U, w, p) => { wWierszu(U, p, 'popraw', { weight: 74.1, dateISO: '2026-11-12' }); },
      ['continue 2026-11-10 74.6 pacjent „waga domowa”', 'continue 2026-11-12 74.1 gabinet']],
  ];
  it.each(przedAktualizacja)('%s: usunięcie, „Cofnij” i poprawka każdego z wierszy', (_nazwa, zmiana, wiersze) => {
    const A = nowe(); const w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    zmiana(A, w, p);
    expect(widac(stan(A))).toEqual(wiersze);
    const usunietePrzed = usuniete(A);
    stan(A).punkty.forEach((punkt) => {
      const opis = `${punkt.type} ${punkt.dateISO}`, pozostale = wiersze.filter((x) => !x.startsWith(opis));
      const B = nowe(A.notatki);
      const id = dzialaj(B, 'usun', punkt.id);
      expect(widac(stan(B)), opis).toEqual(pozostale);
      expect(usuniete(B), opis).toEqual([...usunietePrzed, `${punkt.dateISO} ${punkt.weight}`].sort());
      przywroc(B, id);
      expect(widac(stan(B)), 'Cofnij: ' + opis).toEqual(wiersze);
      expect(usuniete(B)).toEqual(usunietePrzed);
      const C = nowe(A.notatki);
      dzialaj(C, 'popraw', punkt.id, { weight: 71.5 });
      expect(widac(stan(C)), 'poprawka: ' + opis).toEqual([...pozostale, wiersze.find((x) => x.startsWith(opis)).replace(` ${punkt.weight} `, ' 71.5 ')].sort());
    });
  });

  it('„Przywróć” obok widocznego pomiaru z tego samego dnia: „Wybierz wersję”, a widoczny pomiar nie znika', () => {
    for (const strona of ['wpis', 'powtórka']) for (const zmiana of [{ weight: 75.1 }, { dose: '1,7 mg / tydz.' }]) {
      const A = nowe(); const w = dodaj(A, dane({ comment: '' }));
      const [p] = powtorz(A, stan(A).punkty), id = strona === 'wpis' ? w : p, opis = JSON.stringify([strona, zmiana]);
      wWierszu(A, id, 'popraw', zmiana); wWierszu(A, id, 'usun'); // wcześniejsza wersja: drugi wiersz zostaje na liście
      expect(widac(stan(A)), opis).toEqual(['continue 2026-11-10 74.6 pacjent']);
      expect(usuniete(A), opis).toEqual([`2026-11-10 ${zmiana.weight || 74.6}`]);
      przywroc(A, id);
      const bezUsuniecia = A.notatki.filter((n) => !D.odkoduj(n).retracted); // notatka usunięcia jeszcze tu nie dotarła
      for (const n of [A.notatki, A.notatki.slice().reverse(), ...(strona === 'wpis' ? [bezUsuniecia] : [])]) {
        const s = D.zloz(n, []);
        expect(s.punkty, opis).toHaveLength(1);
        expect(s.konflikty.map((x) => x.liscie.map((v) => `${v.dane.weight} ${v.dane.dose}`).sort()), opis)
          .toEqual([[`${zmiana.weight || 74.6} ${zmiana.dose || '2,4 mg / tydz.'}`, '74.6 2,4 mg / tydz.'].sort()]);
      }
    }
  });

  it('to samo po „Scal pacjentów”, gdy ten sam dawny punkt na jednej karcie usunięto, a na drugiej został', () => {
    const lista = [PUNKT, { ...PUNKT, id: '1715000000000-cd34e', type: 'continue', dateISO: '2026-05-14', ageMonths: 1, weight: 79 }];
    for (const [pierwsza, druga] of [[PID, DRUGA_KARTA], [DRUGA_KARTA, PID]]) {
      const zmien = (U, karta, masa, akcja) => zapisz(U, D.planDzialania(stan(U), karta, { id: stan(U).punkty.find((x) => x.weight === masa).id, ...akcja(stan(U).punkty.find((x) => x.weight === masa)) }, { teraz: minuta() }), karta);
      const A = nowe([], lista), B = nowe([], lista);
      zmien(A, pierwsza, 79, (x) => ({ rodzaj: 'popraw', dane: { ...x, weight: 78.5 } }));
      zmien(A, pierwsza, 78.5, () => ({ rodzaj: 'usun' }));
      zmien(B, druga, 80, (x) => ({ rodzaj: 'popraw', dane: { ...x, comment: 'z drugiej karty' } }));
      const R = nowe(razem(A, B).notatki, lista), start = 'start 2026-04-14 80 gabinet „z drugiej karty”';
      expect(widac(stan(R))).toEqual(['continue 2026-05-14 79 gabinet', start]);
      const x = stan(R).wpisy.find((y) => y.stan === 'usuniety');
      expect(x.biezaca.dane.weight).toBe(78.5);
      zapisz(R, D.planPrzywrocenia(stan(R), pierwsza, x.entryId, { teraz: minuta() }), pierwsza);
      expect(wersje(stan(R)), pierwsza).toEqual([[78.5, 79]]);
      expect(widac(stan(R))).toEqual(['continue 2026-05-14 78.5 gabinet [dwie wersje]', start]);
    }
  });

  it('wpis usunięty, przywrócony i poprawiony, a niezmieniona powtórka z drugiej karty doszła później: liczy się poprawka, bez pytania', () => {
    const A = nowe([], [PUNKT]); const [w] = powtorz(A, [PUNKT]);
    dzialaj(A, 'usun', w); przywroc(A, w);
    powtorz(A, [PUNKT], DRUGA_KARTA);
    wWierszu(A, w, 'popraw', { weight: 78 });
    expect(obieKolejnosci(A)).toEqual([['start 2026-04-14 78 gabinet'], ['start 2026-04-14 78 gabinet']]);
  });

  it('dwa wiersze znane tylko z zapisu wizyty: decyzja o powtórce nie zabiera wpisu — także po dotarciu notatek', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    wWierszu(A, w, 'popraw', { dateISO: '2026-11-12', weight: 74.1 });
    // Tak zapisywała wizytę wcześniejsza wersja: każdy wiersz ze swoją treścią (powtórka była bez źródła i komentarza).
    const lista = [w, p].map((id) => stan(wiersz(A, id)).punkty[0]);
    const wpis = 'continue 2026-11-12 74.1 pacjent „waga domowa”';
    for (const notatki of [[], A.notatki.filter((n) => n.id === p)]) {
      for (const [co, zmiany, zostaje] of [['usun', null, [wpis]], ['popraw', { weight: 74.5 }, ['continue 2026-11-10 74.5 gabinet', wpis]]]) {
        const U = nowe(notatki, lista);
        expect(widac(stan(U))).toEqual(['continue 2026-11-10 74.6 gabinet', wpis]);
        const id = dzialaj(U, co, p, zmiany);
        expect(widac(stan(U)), co).toEqual(zostaje);
        expect(widac(D.zloz(U.notatki, stan(U).punkty)), co + ' i zapis wizyty').toEqual(zostaje);
        expect(widac(D.zloz(razem(U, A).notatki, stan(U).punkty)), co + ' i pozostałe notatki').toEqual(zostaje);
        if (co === 'usun') { przywroc(U, id); expect(widac(stan(U))).toEqual(['continue 2026-11-10 74.6 gabinet', wpis]); }
      }
    }
  });

  it('usunięcie powtórki w osobnym wierszu nie rozstrzyga za lekarza o wpisie, który obok czeka na „Wybierz wersję”', () => {
    // Tutaj wpis usunięto, a wizyta z drugiej karty wciąż go ma; wcześniejsza wersja zrobiła z tej wizyty powtórkę.
    const A = nowe([], [PUNKT]), B = nowe([], [PUNKT]); const [w] = powtorz(A, [PUNKT], DRUGA_KARTA);
    wWierszu(A, w, 'usun');
    powtorz(B, [PUNKT]);
    A.lista = kopia(stan(B).punkty);
    const [p] = powtorz(A, A.lista, DRUGA_KARTA), wpis = 'start 2026-04-14 80 gabinet [dwie wersje]';
    expect(widac(stan(A))).toEqual(['start 2026-04-14 80 gabinet', wpis]);
    zapisz(A, D.planUsuniecia(stan(A), DRUGA_KARTA, p, { teraz: minuta() }), DRUGA_KARTA);
    expect(widac(stan(A))).toEqual([wpis]);
    expect(wersje(stan(A))).toEqual([[80, 'usunięty']]);
  });

  it('dawny punkt na liście i jego powtórka w dzienniku to jeden wiersz: usunięty raz, nie wraca', () => {
    const A = nowe([], [PUNKT]); powtorz(A, [PUNKT]);
    const B = nowe([], stan(A).punkty); powtorz(B, B.lista); // druga osoba: sama wizyta, wcześniejsza wersja
    const C = nowe(B.notatki, [PUNKT]);                      // ma notatki drugiej osoby i wizytę sprzed dziennika
    expect(widac(stan(C))).toEqual(['start 2026-04-14 80 gabinet']);
    expect(stan(C).niezmigrowane).toEqual([]);
    const id = dzialaj(C, 'usun', stan(C).punkty[0].id);
    expect(widac(stan(C))).toEqual([]);
    expect(widac(D.zloz(razem(A, B, C).notatki, [PUNKT]))).toEqual([]);
    przywroc(C, id);
    expect(widac(stan(C))).toEqual(['start 2026-04-14 80 gabinet']);
  });

  it('dawny punkt stoi na liście dwa razy z różną masą, a jeden już jest w dzienniku: drugi zostaje osobno', () => {
    const drugi = { ...PUNKT, weight: 80.4 }, pierwszy = 'start 2026-04-14 80 gabinet', inny = 'start 2026-04-14 80.4 gabinet';
    for (const lista of [[PUNKT, drugi], [drugi, PUNKT]]) {
      const A = nowe([], [PUNKT]); const [w] = powtorz(A, [PUNKT]);
      A.lista = kopia(lista);
      expect(widac(stan(A))).toEqual([pierwszy, inny]);
      expect(stan(A).niezmigrowane).toHaveLength(1);
      for (const [co, zmiany, zostaje] of [['popraw', { weight: 79.5 }, ['start 2026-04-14 79.5 gabinet', inny]], ['usun', null, [inny]]]) {
        const B = nowe(A.notatki, lista);
        dzialaj(B, co, w, zmiany);
        expect(widac(stan(B)), co).toEqual(zostaje);
        dodaj(B, dane({ comment: '' })); // zapis czegokolwiek przenosi drugi punkt do dziennika
        expect(widac(stan(B)), co).toEqual(['continue 2026-11-10 74.6 pacjent', ...zostaje]);
        expect(widac(D.zloz(B.notatki, stan(B).punkty)), co + ' i zapis wizyty').toEqual(['continue 2026-11-10 74.6 pacjent', ...zostaje]);
      }
    }
  });

  it('dawny punkt z różną masą w dziennikach obu połączonych kart: jeden wpis z wyborem wersji, bez drugiego Włączenia', () => {
    const drugi = { ...PUNKT, weight: 80.4 };
    const A = nowe(); powtorz(A, [PUNKT]);
    const B = nowe(); powtorz(B, [drugi], DRUGA_KARTA);
    for (const lista of [[PUNKT, drugi], [drugi, PUNKT], [PUNKT], [drugi]]) {
      const C = nowe(razem(A, B).notatki, lista);
      expect(stan(C).niezmigrowane).toEqual([]);
      expect(stan(C).punkty).toHaveLength(1);
      expect(wersje(stan(C))).toEqual([[80, 80.4]]);
      for (const masa of [80, 80.4]) {
        const D2 = nowe(C.notatki, lista), k = stan(D2).konflikty[0];
        zapisz(D2, D.planRozstrzygniecia(stan(D2), PID, k.entryId, k.liscie.find((v) => v.dane.weight === masa).id, { teraz: minuta() }));
        expect(widac(stan(D2)), 'po „Wybierz wersję”').toEqual([`start 2026-04-14 ${masa} gabinet`]);
        expect(widac(D.zloz(D2.notatki, stan(D2).punkty)), 'po zapisie wizyty').toEqual([`start 2026-04-14 ${masa} gabinet`]);
      }
    }
  });

  it('dawny punkt na liście z inną masą niż w dzienniku: oznaczenie nie zależy od kolejności ani od tego, czy są notatki', () => {
    const A = nowe([], [PUNKT]); powtorz(A, [PUNKT]); const lustro = stan(A).punkty;
    const B = nowe(); powtorz(B, [PUNKT], DRUGA_KARTA);
    const oczekiwane = ['start 2026-04-14 80 gabinet [brakuje wersji]'], inny = { ...PUNKT, weight: 80.4 };
    for (const n of permutacje(razem(A, B).notatki)) expect(widac(D.zloz(n, [inny]))).toEqual(oczekiwane);
    for (const lista of [[inny, ...lustro], [...lustro, inny]]) {
      expect(widac(D.zloz([], lista)), 'bez notatek').toEqual(oczekiwane);
      expect(widac(D.zloz(A.notatki, lista)), 'z notatkami').toEqual(oczekiwane);
    }
  });

  it('zmiana z własnym komentarzem przy samej powtórce: po dotarciu wpisu wybiera lekarz, także gdy zmieniono datę albo rodzaj', () => {
    for (const [zmiany, wiersz1, konflikt] of [
      [{ dateISO: '2026-11-12' }, 'continue 2026-11-12 74.6 pacjent „waga domowa”', false],
      [{ dateISO: '2026-11-12', comment: 'po wizycie' }, 'continue 2026-11-12 74.6 pacjent „po wizycie” [dwie wersje]', true],
      [{ type: 'end' }, 'end 2026-11-10 74.6 pacjent „waga domowa”', false],
      [{ type: 'end', comment: 'po wizycie' }, 'end 2026-11-10 74.6 pacjent „po wizycie” [dwie wersje]', true],
      [{ comment: 'po wizycie' }, 'continue 2026-11-10 74.6 pacjent „po wizycie” [dwie wersje]', true],
    ]) {
      const A = nowe(); dodaj(A, dane());
      const B = nowe([], stan(A).punkty); const [p] = powtorz(B, B.lista);
      dzialaj(B, 'popraw', p, zmiany);
      for (const n of permutacje(razem(A, B).notatki)) {
        expect(widac(D.zloz(n, [])), JSON.stringify(zmiany)).toEqual([wiersz1]);
        expect(D.zloz(n, []).konflikty).toHaveLength(konflikt ? 1 : 0);
      }
    }
  });

  it('dwa niezależne usunięcia, jedno po poprawce: „Przywróć” oddaje poprawioną masę', () => {
    const A = nowe(); const w = dodaj(A, dane()); const B = nowe(A.notatki);
    dzialaj(A, 'popraw', w, { weight: 74.1 }); dzialaj(A, 'usun', w); dzialaj(B, 'usun', w);
    const C = razem(A, B);
    expect(widac(stan(C))).toEqual([]);
    expect(usuniete(C)).toEqual(['2026-11-10 74.1']);
    przywroc(C, w);
    expect(widac(stan(C))).toEqual(['continue 2026-11-10 74.1 pacjent „waga domowa”']);
  });

  it('wpis usunięty tutaj, a wizyta z innego urządzenia ma go po przywróceniu i poprawce: wybiera lekarz', () => {
    const A = nowe(); const w = dodaj(A, dane()); dzialaj(A, 'usun', w);
    const B = nowe(A.notatki); przywroc(B, w); dzialaj(B, 'popraw', w, { weight: 78 });
    A.lista = stan(B).punkty; // dotarł sam zapis wizyty
    expect(wersje(stan(A))).toEqual([[78, 'usunięty']]);
    // Lista sprzed usunięcia niczego nie wznawia.
    expect(widac(D.zloz(A.notatki, kopia(stan(nowe([A.notatki[0]])).punkty)))).toEqual([]);
    // Lista z dwoma wierszami tego pomiaru (powtórkę przerobiono na Zakończenie): wynik nie zależy od ich kolejności.
    const E = nowe(); dodaj(E, dane()); const F = nowe([], stan(E).punkty);
    const [p] = powtorz(F, F.lista); const G = nowe(F.notatki);
    wWierszu(G, p, 'usun'); wWierszu(F, p, 'popraw', { type: 'end', weight: 75 });
    const lista = stan(razem(E, F)).punkty;
    expect(lista).toHaveLength(2);
    const wyniki = [lista, lista.slice().reverse()].map((l) => { const s = D.zloz(G.notatki, kopia(l)); return [widac(s), wersje(s)]; });
    expect(wyniki[1]).toEqual(wyniki[0]);
    expect(wyniki[0][1]).toEqual([[74.6, 75, 'usunięty']]);
  });

  it('zapis wizyty mówi o dwóch wersjach, a dotarła jedna albo żadna: ocena czeka, aż dojdzie druga albo lekarz zapisze wpis', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const B = nowe(A.notatki), C = nowe(A.notatki);
    dzialaj(B, 'popraw', w, { weight: 78 }); dzialaj(C, 'popraw', w, { weight: 74 });
    const obie = razem(B, C), lista = stan(obie).punkty;
    for (const U of [B, C, A, nowe()]) {
      const s = D.zloz(U.notatki, lista);
      expect(s.konflikty).toEqual([]);
      expect(s.punkty.map((p) => !!p.dziennik.brakuje)).toEqual([true]);
      // Ta wiedza przechodzi do następnego zapisu wizyty: na trzecim urządzeniu ocena też czeka.
      expect(D.zloz(U.notatki, s.punkty).punkty.map((p) => !!p.dziennik.brakuje)).toEqual([true]);
      expect(wersje(D.zloz(obie.notatki, s.punkty))).toEqual([[74, 78]]);
      const Z = nowe(U.notatki, s.punkty); dzialaj(Z, 'popraw', w, { comment: 'sprawdzone' });
      expect(D.zloz(Z.notatki, Z.lista).punkty.map((p) => !!p.dziennik.brakuje), 'po zapisie wpisu').toEqual([false]);
    }
  });
});

describe('wersja środkowa nie dotarła, dawna lista bez numerów', () => {
  it('poprawka zastępuje też wersję, którą zna tylko z zapisu poprzedniczki: trzecie urządzenie nie pyta o wybór', () => {
    const A = nowe(), id = dodaj(A, dane({ weight: 75 }));
    const [v1] = A.notatki;
    dzialaj(A, 'popraw', id, { weight: 74.5 }); const v2 = A.notatki.at(-1);
    dzialaj(A, 'popraw', id, { weight: 74.2 }); const v3 = A.notatki.at(-1);
    const B = nowe([v1, v3]); // v2 tu nie dotarła
    dzialaj(B, 'popraw', id, { weight: 74 }); const v4 = B.notatki.at(-1);
    const C = nowe([v1, v2, v4]); // a tu nie dotarła v3
    expect(stan(C).wpisy.map((x) => [x.stan, x.punkt.weight])).toEqual([['ok', 74]]);
    expect(stan(razem(A, B)).wpisy.map((x) => [x.stan, x.punkt.weight])).toEqual([['ok', 74]]);
  });

  it('obie wersje są na miejscu, a lista z wizyty mówi tylko „konflikt”: jest wybór wersji i niczego nie brakuje', () => {
    const A = nowe(), id = dodaj(A, dane({ weight: 75 })), B = nowe(A.notatki);
    dzialaj(A, 'popraw', id, { weight: 74.5 });
    dzialaj(B, 'popraw', id, { weight: 76 });
    const R = razem(A, B);
    R.lista = kopia(stan(R).punkty).map((p) => { delete p.dziennik.inne; return p; }); // tak zapisywała wcześniejsza wersja
    expect(R.lista[0].dziennik.konflikt).toBe(true);
    const [wpis] = stan(R).wpisy;
    expect([wpis.stan, wpis.brakuje.length, wpis.punkt.dziennik.brakuje]).toEqual(['konflikt', 0, undefined]);
  });

  it('ta sama poprawka na dwóch urządzeniach, a lista z wizyty mówi „konflikt”: gdy obie notatki są na miejscu, niczego nie brakuje', () => {
    const A = nowe(), id = dodaj(A, dane({ weight: 75 })), B = nowe(A.notatki);
    dzialaj(A, 'popraw', id, { weight: 74.1 });
    dzialaj(B, 'popraw', id, { weight: 74.1 });
    const R = razem(A, B), [pierwsza, poprawkaA, poprawkaB] = R.notatki;
    const wpis = (notatki, versionId) => {
      const lista = kopia(stan(R).punkty).map((p) => ({ ...p, dziennik: { entryId: id, versionId, konflikt: true } })); // tak zapisywała wcześniejsza wersja
      const [w] = D.zloz(notatki, lista).wpisy;
      return [w.stan, w.punkt.weight, w.brakuje.length];
    };
    for (const v of [poprawkaA, poprawkaB]) {
      expect(wpis([pierwsza, poprawkaA, poprawkaB], v.id)).toEqual(['ok', 74.1, 0]);
      expect(wpis([pierwsza, v], v.id), 'druga notatka jeszcze nie dotarła').toEqual(['ok', 74.1, 1]);
    }
  });
});

describe('lista na ekranie monitora starsza niż dziennik (wskazanyWpis)', () => {
  const cel = (U, widziane, id, zmiany) => {
    const r = D.wskazanyWpis(stan(U), widziane, id, zmiany && { ...widziane.find((p) => p.id === id), ...zmiany });
    return r && `${r.wpis.entryId === id ? 'ten wiersz' : 'inny wiersz'}, ${r.zgodny ? 'zapisz' : 'odśwież listę'}`;
  };

  it('lista taka jak dziennik: każdą zmianę wolno zapisać; numer spoza dziennika to nie wpis', () => {
    const A = nowe(); const w = dodaj(A, dane()); const lista = stan(A).punkty;
    expect(cel(A, lista, w)).toBe('ten wiersz, zapisz');
    expect(cel(A, lista, w, { weight: 74.1 })).toBe('ten wiersz, zapisz');
    expect(cel(A, lista, w, { dateISO: '2026-11-12', type: 'end' })).toBe('ten wiersz, zapisz');
    expect(cel(A, [...lista, { ...lista[0], id: 'nowy-punkt' }], 'nowy-punkt')).toBe(null);
  });

  it('wpis i jego powtórka to dwa wiersze jednego pomiaru: ✕ i nowa data czekają na odświeżoną listę, sama masa — nie', () => {
    const A = nowe(); const w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    const lista = [w, p].map((id) => stan(wiersz(A, id)).punkty[0]); // tak zapisała wizytę wcześniejsza wersja
    for (const id of [w, p]) {
      const ten = id === w ? 'ten wiersz' : 'inny wiersz';
      expect(cel(A, lista, id), '✕').toBe(`${ten}, odśwież listę`);
      expect(cel(A, lista, id, { dateISO: '2026-11-12' }), 'inny dzień').toBe(`${ten}, odśwież listę`);
      expect(cel(A, lista, id, { type: 'end' }), 'inny rodzaj').toBe(`${ten}, odśwież listę`);
      expect(cel(A, lista, id, { weight: 74.1 }), 'sama masa').toBe(`${ten}, zapisz`);
    }
  });

  it('wpis zmieniono tymczasem gdzie indziej: decyzja o dawnej treści nie cofa zmiany, której lekarz nie widział', () => {
    const A = nowe(); const w = dodaj(A, dane()); const przed = stan(A).punkty;
    dzialaj(A, 'popraw', w, { weight: 73.9 });
    expect(cel(A, przed, w)).toBe('ten wiersz, odśwież listę');
    expect(cel(A, przed, w, { comment: 'po wizycie' })).toBe('ten wiersz, odśwież listę');
    expect(cel(A, przed, w, { weight: 73.9 }), 'ta sama poprawka').toBe('ten wiersz, zapisz');
    dzialaj(A, 'usun', w);
    expect(cel(A, przed, w)).toBe('ten wiersz, odśwież listę');
    expect(cel(A, przed, w, { weight: 74.1 })).toBe('ten wiersz, odśwież listę');
  });

  it('dwie wersje: zapis i tak wymaga „Wybierz wersję”, więc lista nie ma znaczenia', () => {
    const A = nowe(); const w = dodaj(A, dane()); const B = nowe(A.notatki); const przed = stan(A).punkty;
    dzialaj(A, 'popraw', w, { weight: 74.1 }); dzialaj(B, 'popraw', w, { weight: 73.2 });
    expect(cel(razem(A, B), przed, w)).toBe('ten wiersz, zapisz');
  });

  it('dawny numer punktu na liście, a w dzienniku ten punkt już jest wpisem', () => {
    const A = nowe([], [PUNKT]); powtorz(A, [PUNKT]);
    expect(cel(A, [PUNKT], PUNKT.id)).toBe('inny wiersz, zapisz');
    expect(cel(A, [{ ...PUNKT, weight: 79 }], PUNKT.id)).toBe('inny wiersz, odśwież listę');
    expect(cel(nowe([], [PUNKT]), [PUNKT], PUNKT.id), 'dziennika jeszcze nie ma').toBe('inny wiersz, zapisz');
  });

  it('lek z przycisku „Ustaw” jest tylko na liście: nie blokuje zapisu, a inny lek niż w dzienniku — tak', () => {
    const A = nowe(); const w = dodaj(A, dane({ drug: '' })); const lista = stan(A).punkty;
    expect(cel(A, [{ ...lista[0], drug: WEGOVY, substance: 'semaglutyd' }], w)).toBe('ten wiersz, zapisz');
    const B = nowe(); const v = dodaj(B, dane());
    expect(cel(B, [{ ...stan(B).punkty[0], drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę' }], v)).toBe('ten wiersz, odśwież listę');
  });
});

// Monitor DocPro stawia nowy punkt na liście, zanim dziennik go zapisze. Zapis wizyty może wziąć tę listę wcześniej, a na inne
// urządzenie dotrzeć sam. Punkt ma od razu numer swojego wpisu (nowyId), więc wszędzie jest tym samym wpisem.
describe('punkt z DocPro w zapisie wizyty, zanim trafił do dziennika', () => {
  const NUMER = D.nowyId();
  const nowyPunkt = { ...dane({ height: 162, weightSource: 'gabinet', comment: '' }), id: NUMER };
  const dopisz = (U, opcje = { id: NUMER }) => zapisz(U, D.planNowego(stan(U), PID, nowyPunkt, { teraz: minuta(), urzadzenie: 'test', ...opcje }));
  const start = 'start 2026-04-14 80 gabinet', nowy = 'continue 2026-11-10 74.6 gabinet';

  it('jest jednym wpisem: tu, na urządzeniu z samą wizytą i po dotarciu notatek', () => {
    const A = nowe([], [PUNKT, nowyPunkt]);
    expect(widac(stan(A)), 'dziennik jeszcze go nie ma').toEqual([nowy, start]);
    const B = nowe([], A.lista);
    expect(dopisz(A)).toBe(NUMER);
    expect(widac(stan(A))).toEqual([nowy, start]);
    expect(A.notatki.map((n) => D.odkoduj(n)).map((v) => [v.op, v.legacyPointId])).toEqual([['migracja', PUNKT.id], ['zapis', null]]);
    for (const [co, zostaje] of [
      [(U) => dodaj(U, dane({ dateISO: '2026-11-24', weight: 74, comment: '' })), [nowy, 'continue 2026-11-24 74 pacjent', start]],
      [(U) => dzialaj(U, 'popraw', NUMER, { weight: 78 }), ['continue 2026-11-10 78 gabinet', start]],
      [(U) => dzialaj(U, 'usun', NUMER), [start]],
    ]) {
      const C = nowe([], B.lista); co(C);
      expect(widac(stan(C)), 'sama wizyta').toEqual(zostaje);
      const R = razem(A, C);
      expect(obieKolejnosci(R), 'po synchronizacji').toEqual([zostaje, zostaje]);
      expect(widac(D.zloz(R.notatki, A.lista)), 'z listą z tamtej wizyty').toEqual(zostaje);
      expect(stan(R).konflikty).toEqual([]);
    }
  });

  it('powtórka, którą z takiej listy zrobi wcześniejsza wersja aplikacji, liczy się raz', () => {
    const A = nowe([], [PUNKT, nowyPunkt]), B = nowe([], A.lista);
    dopisz(A); powtorz(B, B.lista);
    expect(obieKolejnosci(razem(A, B))).toEqual([[nowy, start], [nowy, start]]);
  });

  it('dawny numer punktu nie zostaje numerem wpisu: punkt przenosi się jak każdy dawny punkt', () => {
    const stary = { ...nowyPunkt, id: '1713000000009-zz99z' };
    const plan = D.planNowego(D.zloz([], [PUNKT]), PID, stary, { teraz: minuta(), id: stary.id });
    expect(plan.entryId).toMatch(/^otyl-/);
    expect(plan.wersje.map((v) => v.op)).toEqual(['migracja', 'zapis']);
  });
});

// Makieta K1–K3 (zaakceptowana 2026-12-22): zdania w Karcie sprawdza karta-leczenie.test.mjs, tu — z czego powstają.
describe('co Karta mówi o wersjach i o możliwej powtórce', () => {
  /** Ta sama wersja wpisu zmieniona na kilku urządzeniach naraz (null = usunięcie). */
  function rownolegle(...zmiany) {
    const A = nowe(), w = dodaj(A, dane());
    const urzadzenia = zmiany.map((z) => { const U = nowe(A.notatki); dzialaj(U, z ? 'popraw' : 'usun', w, z); return U; });
    return razem(...urzadzenia);
  }
  const wybor = (U) => { const x = stan(U).konflikty[0]; return { wersji: x.liscie.length, doWyboru: D.doWyboru(x).map((v) => (v.retracted ? 'usunięty' : v.dane.weight)), roznice: D.roznice(D.doWyboru(x)) }; };

  it('ta sama zmiana z dwóch urządzeń jest do wyboru raz, a wybór obejmuje wszystkie wersje', () => {
    const U = rownolegle({ weight: 74.1 }, { weight: 74.4 }, { weight: 74.1 });
    expect(wybor(U)).toEqual({ wersji: 3, doWyboru: [74.4, 74.1], roznice: '74,4 kg i 74,1 kg' });
    expect(wybor(rownolegle(null, { weight: 74.4 }, null))).toEqual({ wersji: 3, doWyboru: [74.4, 'usunięty'], roznice: 'jedna usunięta, druga 74,4 kg' });
    for (const v of D.doWyboru(stan(U).konflikty[0])) {
      const po = nowe(U.notatki);
      zapisz(po, D.planRozstrzygniecia(stan(po), PID, stan(po).konflikty[0].entryId, v.id, { teraz: minuta() }));
      expect(stan(po).konflikty).toEqual([]);
      expect(stan(po).punkty.map((p) => p.weight)).toEqual([v.dane.weight]);
    }
  });

  it('trzy i więcej wersji: przecinki, a przy wersjach takich samych w wymienionych polach — powód', () => {
    const roznice = (...zmiany) => wybor(rownolegle(...zmiany)).roznice;
    expect(roznice({ weight: 74.1 }, { weight: 74.4 }, { weight: 74.7 }, { weight: 75 })).toBe('74,1 kg, 74,4 kg, 74,7 kg i 75 kg');
    expect(roznice({ weight: 74.1 }, { weight: 74.4 }, { weight: 74.4, comment: 'kontrola' })).toMatch(/^74,\d kg i 74,\d kg; różny komentarz$/);
    expect(roznice(null, { comment: 'kontrola' }, { comment: 'po infekcji' })).toBe('różny komentarz; jedna wersja usunięta');
    expect(roznice(null, { weight: 74.1 }, { weight: 74.4 })).toMatch(/^74,\d kg i 74,\d kg; jedna wersja usunięta$/);
  });

  it('dopisek o możliwej powtórce stoi przy jednym z dwóch wpisów, nigdy przy obu', () => {
    // Ten sam dawny punkt pod dwoma numerami („Scal pacjentów”), a jeden z wpisów ma jeszcze dwie wersje.
    const A = nowe(), w = dodaj(A, dane());
    const kopia = { ...stan(A).punkty[0], id: `${w}-kopia` };
    const B = nowe(A.notatki);
    zapisz(B, { ok: true, wersje: D.planMigracji({ niezmigrowane: [{ id: kopia.id, punkt: kopia }] }, PID) });
    const T = nowe(B.notatki);
    dzialaj(B, 'popraw', w, { comment: 'kontrola' });
    dzialaj(T, 'popraw', w, { comment: 'po infekcji' });
    for (const notatki of [razem(B, T).notatki, razem(B, T).notatki.slice().reverse()]) {
      const s = D.zloz(notatki, []), zDopiskiem = s.wpisy.filter((x) => x.powtarza);
      expect(s.wpisy.filter((x) => x.punkt)).toHaveLength(2);
      expect(zDopiskiem).toHaveLength(1);
      expect(zDopiskiem[0].powtarza).not.toBe(zDopiskiem[0].punkt);
    }
  });

  it('różnice względem pokazanej wersji: tylko to, co jest w niej inne', () => {
    const pokazana = stan(rownolegle({ weight: 74.1, height: 162 })).punkty[0];
    const inna = (nad) => D.roznice([{ dane: { ...dane({ weight: 74.1, height: 162 }), ...nad } }], pokazana);
    expect(inna({})).toBe('');
    expect(inna({ weight: 78 })).toBe('78 kg');
    expect(inna({ weight: 74.14 })).toBe('74,14 kg');
    expect(inna({ height: 158, dose: '1.7 mg' })).toBe('wzrost: 158 cm; dawka: 1,7 mg');
    expect(inna({ comment: 'inny komentarz' }), 'komentarz nie zmienia oceny ani listy').toBe('');
  });

  const dopiski = (s) => s.wpisy.filter((x) => x.powtarza).map((x) => `${x.punkt.dateISO} ${x.punkt.type} ${x.punkt.weight} ← ${x.powtarza.dateISO} ${x.powtarza.type} ${x.powtarza.weight}`);

  it('możliwa powtórka: osobny wpis wspólnego pochodzenia wskazuje pierwszy z widocznych, a nie usunięty', () => {
    const A = nowe(), w = dodaj(A, dane());
    const [p] = powtorz(A, stan(A).punkty);
    expect(dopiski(stan(A)), 'połączona powtórka nie jest osobnym wpisem').toEqual([]);
    wWierszu(A, p, 'popraw', { dateISO: '2026-11-24', weight: 74 });
    for (const n of [A.notatki, A.notatki.slice().reverse()]) expect(dopiski(D.zloz(n, []))).toEqual(['2026-11-24 continue 74 ← 2026-11-10 continue 74.6']);
    const bezWpisu = nowe(A.notatki); dzialaj(bezWpisu, 'usun', w);
    const bezPowtorki = nowe(A.notatki); dzialaj(bezPowtorki, 'usun', p);
    expect([bezWpisu, bezPowtorki].map((U) => [stan(U).punkty.length, dopiski(stan(U))])).toEqual([[1, []], [1, []]]);
    wWierszu(A, p, 'popraw', { type: 'end' });
    expect(dopiski(stan(A))).toEqual(['2026-11-24 end 74 ← 2026-11-10 continue 74.6']);
  });

  it('możliwa powtórka bez wspólnego pochodzenia: te same data, rodzaj, masa i wzrost; dopisek nie zmienia listy ani oceny', () => {
    const A = nowe(); dodaj(A, dane({ height: 162 })); dodaj(A, dane({ height: 162, comment: 'drugi zapis', drug: '' }));
    const s = stan(A);
    expect(dopiski(s)).toEqual(['2026-11-10 continue 74.6 ← 2026-11-10 continue 74.6']);
    expect(s.punkty).toHaveLength(2);
    expect([s.konflikty, s.punkty.map((p) => Object.keys(p.dziennik)), JSON.stringify(s.punkty).includes('powtarza')]).toEqual([[], Array(2).fill(['entryId', 'versionId', 'konflikt']), false]);
    for (const inny of [{ weight: 74.7 }, { height: null }, { type: 'end' }, { dateISO: '2026-11-11' }]) {
      const B = nowe(); dodaj(B, dane({ height: 162 })); dodaj(B, dane({ height: 162, ...inny }));
      expect(dopiski(stan(B)), JSON.stringify(inny)).toEqual([]);
    }
    // Różne leki to nie powtórka (decyzja właściciela 2026-12-31); inny preparat tej samej substancji nadal może nią być.
    for (const [lek, ile] of [[{ drug: 'Mounjaro', substance: 'tirzepatyd' }, 0], [{ drug: 'Ozempic', substance: 'semaglutyd' }, 1]]) {
      for (const type of ['start', 'continue', 'end']) {
        const B = nowe(); dodaj(B, dane({ type, height: 162 })); dodaj(B, dane({ type, height: 162, ...lek }));
        expect(dopiski(stan(B)), `${type} ${lek.drug}`).toHaveLength(ile);
        expect(stan(B).punkty, 'oba wpisy zostają').toHaveLength(2);
      }
    }
    // Dawne punkty bez daty: bez dnia nie wiadomo, czy to ten sam pomiar.
    const bezDaty = { ...PUNKT, dateISO: '' };
    expect(dopiski(D.zloz([], [bezDaty, { ...bezDaty, id: '1713000000001-cd34e' }]))).toEqual([]);
    expect(dopiski(D.zloz([], [PUNKT, { ...PUNKT, id: '1713000000001-cd34e' }])), 'z samej listy wizyty').toEqual(['2026-04-14 start 80 ← 2026-04-14 start 80']);
  });
});

describe('ocena wg ChPL i cykle: powtórki nie zmieniają wyniku (wejście → oczekiwany wynik)', () => {
  // 13 lat, Wegovy (docs/clinical/ALGORITHMS.md, P-OTYLOSC-PORZADEK). Dotąd: (1) „dwa Włączenia” i ocena wstrzymana,
  // (2) i (3) ocena liczona ze starej masy z powtórki, (4) osobny „cykl” z samym Zakończeniem.
  const LECZENIE = [
    dane({ type: 'start', dateISO: '2026-04-06', ageMonths: 0, weight: 80, height: 160 }), dane({ dateISO: '2026-08-10', ageMonths: 4, weight: 77, height: 161 }),
    dane({ dateISO: '2026-10-26', ageMonths: 6, weight: 75, height: 161 }), dane({ dateISO: '2026-11-09', ageMonths: 7, weight: 74, height: 161 }),
  ];
  function ocena(notatki) {
    const podzial = okno.VildaCykleLeczenia.podziel(D.zloz(notatki, []).punkty), K = okno.ObesityResponseCriteria;
    const c = podzial.cykle[podzial.cykle.length - 1], start = c.wlaczenie;
    const kryterium = K.getCriterion(start.drug, start.substance, 13);
    const o = K.punktOceny(kryterium, c.punkty.slice(c.punkty.indexOf(start)));
    const bmi = (p) => p.weight / (p.height / 100) ** 2;
    const zmiana = (bmi(o.punkt) - bmi(start)) / bmi(start) * 100;
    return {
      punktow: podzial.cykle.reduce((n, x) => n + x.punkty.length, 0), cykli: podzial.cykle.length, niezgodnosci: podzial.niezgodnosci.length,
      masa: o.punkt.weight, tygodnie: o.tygodnie, bmi: +zmiana.toFixed(1),
      // `okno` — jak w Karcie od P-OCENA-OD-DAWKI (Z32): „niewystarczająca” wymaga 12 tyg. dawki z wpisów.
      wynik: K.evaluate(kryterium, { weeks: o.tygodnie, bmiPct: zmiana, massPct: (o.punkt.weight - start.weight) / start.weight * 100, okno: o.okno }).status,
    };
  }
  const urzadzenieZ = (leczenie) => { const U = nowe(); return { U, id: leczenie.map((d) => dodaj(U, d)) }; };

  it('(1) powtórzone wszystkie wpisy — wynik jak bez powtórek: −8,6% BMI w 31. tygodniu, odpowiedź wystarczająca', () => {
    const { U } = urzadzenieZ(LECZENIE);
    const bez = ocena(U.notatki);
    powtorz(U, stan(U).punkty);
    expect(U.notatki).toHaveLength(8);
    expect(ocena(U.notatki)).toEqual({ punktow: 4, cykli: 1, niezgodnosci: 0, masa: 74, tygodnie: 31, bmi: -8.6, wynik: 'pass' });
    expect(ocena(U.notatki)).toEqual(bez);
  });

  it.each([
    ['(2) masa 74 poprawiona na 78 kg: −3,7% BMI, odpowiedź niewystarczająca', 74, 78, -3.7, 'fail-stop'],
    ['(3) masa 78 poprawiona na 74 kg: −8,6% BMI, odpowiedź wystarczająca', 78, 74, -8.6, 'pass'],
  ])('%s — liczy się poprawka lekarza, a nie powtórka', (_nazwa, bylo, jest, bmi, wynik) => {
    const { U, id } = urzadzenieZ([...LECZENIE.slice(0, 3), { ...LECZENIE[3], weight: bylo }]);
    powtorz(U, [stan(U).punkty[3]]);
    wWierszu(U, id[3], 'popraw', { weight: jest });
    expect(ocena(U.notatki)).toEqual({ punktow: 4, cykli: 1, niezgodnosci: 0, masa: jest, tygodnie: 31, bmi, wynik });
  });

  it.each([
    ['datę', { dateISO: '2026-11-19' }, { dateISO: '2026-11-09' }], ['rodzaj', { type: 'end' }, { type: 'continue' }],
  ])('(2) także wtedy, gdy %s wpisu wcześniej zmieniono i przywrócono', (_nazwa, tam, zPowrotem) => {
    const { U, id } = urzadzenieZ(LECZENIE);
    wWierszu(U, id[3], 'popraw', tam); wWierszu(U, id[3], 'popraw', zPowrotem);
    powtorz(U, [stan(U).punkty.find((x) => x.id === id[3])]);
    wWierszu(U, id[3], 'popraw', { weight: 78 });
    expect(ocena(U.notatki)).toEqual({ punktow: 4, cykli: 1, niezgodnosci: 0, masa: 78, tygodnie: 31, bmi: -3.7, wynik: 'fail-stop' });
  });

  it('(4) powtórzone Zakończenie — jeden zamknięty cykl', () => {
    const { U } = urzadzenieZ([...LECZENIE.slice(0, 3), { ...LECZENIE[3], type: 'end', weight: 74.5 }]);
    powtorz(U, [stan(U).punkty[3]]);
    expect(ocena(U.notatki)).toEqual({ punktow: 4, cykli: 1, niezgodnosci: 0, masa: 74.5, tygodnie: 31, bmi: -8, wynik: 'pass' });
  });

  // Karta liczy ocenę „na próbę” z każdą z wersji, zanim ją wstrzyma. Zakończenie i nowe Włączenie mogą mieć tę samą
  // datę, a wtedy o podziale na cykle decyduje kolejność na liście — ma być taka, jaka będzie po wyborze.
  it('lista na próbę z inną wersją wpisu jest taka sama, jak po jej wybraniu — także przy dwóch wpisach z jednego dnia', () => {
    const DWA_CYKLE = [
      LECZENIE[0], dane({ type: 'start', dateISO: '2026-08-10', ageMonths: 4, weight: 77, height: 161 }), dane({ type: 'end', dateISO: '2026-08-10', ageMonths: 4, weight: 77, height: 161 }), LECZENIE[2], LECZENIE[3],
    ];
    const bezNumerow = (punkty) => punkty.map(({ dziennik: _d, ...p }) => p);
    const odNajnowszej = (U) => stan(U, U.notatki.slice().reverse()); // tak podaje notatki sejf
    let sprawdzonych = 0;
    DWA_CYKLE.forEach((wpis, i) => [
      [{ weight: 77.4 }, { weight: 76.6 }], [{ weight: 77.4 }, { dateISO: '2026-08-17' }], [{ dateISO: '2026-08-10' }, { comment: 'inny' }], [{ weight: 77.4 }, null], [null, { dateISO: '2026-08-17' }],
    ].forEach((zmiany) => {
      const { U, id } = urzadzenieZ(DWA_CYKLE), T = nowe(U.notatki);
      [U, T].forEach((X, k) => dzialaj(X, zmiany[k] ? 'popraw' : 'usun', id[i], zmiany[k]));
      const razem = nowe([...U.notatki, T.notatki.at(-1)]), s = odNajnowszej(razem), x = D.wpisPoId(s, id[i]);
      if (x.stan !== 'konflikt') return;
      const inne = x.liscie.filter((v) => v.id !== x.punkt.dziennik.versionId), proby = D.zInnaWersja(s, x);
      expect(proby).toHaveLength(inne.length);
      inne.forEach((v, k) => {
        const po = nowe(razem.notatki);
        zapisz(po, D.planRozstrzygniecia(s, PID, x.entryId, v.id, { teraz: minuta() }));
        expect(bezNumerow(proby[k]), JSON.stringify([wpis.type, zmiany])).toEqual(bezNumerow(odNajnowszej(po).punkty));
        sprawdzonych += 1;
      });
    }));
    expect(sprawdzonych).toBeGreaterThan(20);
  });
});

describe('sejf: kilka urządzeń, przerwany zapis, usunięte notatki', () => {
  beforeEach(ustawZegar);
  afterEach(() => { vi.useRealTimers(); });
  const PACJENTKA = { name: 'Fikcyjna Zuzanna', user: { sex: 'F', age: 13, height: 160, weight: 80 } };
  const punkty = (s) => s.punkty.map((p) => [p.dateISO, p.weight, p.weightSource]);

  it('druga osoba z samą wizytą dopisuje, poprawia i usuwa — po synchronizacji obie widzą to samo, bez powtórek', async () => {
    const A = await urzadzenie('A'); const B = await urzadzenie('B');
    krok(); const pid = (await A.vault.savePatient(PACJENTKA, { dedup: false })).patientId;
    await wyslij(A, B);
    const wpisz = async (U, lista, d) => { krok(); const p = U.D.planNowego(await dziennik(U, pid, lista), pid, d); await U.D.zapisz(pid, p.wersje, { vault: U.vault }); return p.entryId; };
    const wlaczenie = await wpisz(A, [], dane({ type: 'start', dateISO: '2026-06-01', weight: 80, height: 160, weightSource: 'gabinet', comment: '' }));
    const kontynuacja = await wpisz(A, [], dane());
    const literowka = await wpisz(A, [], dane({ dateISO: '2026-11-12', weight: 47.6 }));
    const lista = kopia((await dziennik(A, pid)).punkty); // zapis wizyty dotarł na B przed notatkami
    await wpisz(B, lista, dane({ dateISO: '2026-11-17', weight: 74 }));
    for (const [rodzaj, id, zmiany] of [['popraw', kontynuacja, { weight: 74.4 }], ['usun', literowka, null]]) {
      krok();
      const s = await dziennik(B, pid, lista);
      const p = B.D.planDzialania(s, pid, { rodzaj, id, dane: zmiany && { ...s.punkty.find((x) => x.id === id), ...zmiany } });
      expect(p.wersje).toHaveLength(1);
      await B.D.zapisz(pid, p.wersje, { vault: B.vault });
    }
    await wymiana([A, B]);
    for (const U of [A, B]) {
      const s = await dziennik(U, pid, lista);
      expect(punkty(s), U.nazwa).toEqual([['2026-06-01', 80, 'gabinet'], ['2026-11-10', 74.4, 'pacjent'], ['2026-11-17', 74, 'pacjent']]);
      expect([s.wpisy.length, s.konflikty.length, s.niezmigrowane.length], U.nazwa).toEqual([4, 0, 0]);
    }
    expect((await dziennik(A, pid)).wpisy.map((x) => x.entryId)).toContain(wlaczenie);
  });

  it('zapis przerwany w połowie i ponowiony tym samym planem — jeden wpis, bez powtórki', async () => {
    const A = await urzadzenie('A');
    krok(); const pid = (await A.vault.savePatient(PACJENTKA, { dedup: false })).patientId;
    const lista = [{ id: 'p-start', type: 'start', ageYears: 13, ageMonths: 0, weight: 80, height: 160, drug: WEGOVY, dose: '0,25 mg', dateISO: '2026-04-14' }];
    const plan = A.D.planDzialania(await dziennik(A, pid, lista), pid, { rodzaj: 'popraw', id: 'p-start', dane: { ...lista[0], weight: 81 } });
    expect(plan.wersje.map((v) => v.op)).toEqual(['migracja', 'poprawka']);
    let zapisow = 0;
    const psujacy = { listPatientNotesForPatient: (id) => A.vault.listPatientNotesForPatient(id), savePatientNoteOnce: (n) => { zapisow += 1; if (zapisow === 2) return Promise.reject(new Error('przerwany zapis (test)')); return A.vault.savePatientNoteOnce(n); } };
    await expect(A.D.zapisz(pid, plan.wersje, { vault: psujacy })).rejects.toThrow('przerwany zapis');
    expect(punkty(await dziennik(A, pid, lista))).toEqual([['2026-04-14', 80, 'gabinet']]);
    krok(); await A.D.zapisz(pid, plan.wersje, { vault: A.vault });
    krok(); await A.D.zapisz(pid, plan.wersje, { vault: A.vault }); // potwierdzenie zginęło — drugie ponowienie
    const s = await dziennik(A, pid, lista);
    expect(punkty(s)).toEqual([['2026-04-14', 81, 'gabinet']]);
    expect(s.wpisy).toHaveLength(1);
  });

  it('usunięta notatka przeniesionego punktu nie blokuje następnych zapisów w dzienniku', async () => {
    const A = await urzadzenie('A');
    krok(); const pid = (await A.vault.savePatient(PACJENTKA, { dedup: false })).patientId;
    const lista = [{ id: 'p-start', type: 'start', ageYears: 13, ageMonths: 0, weight: 80, height: 160, drug: WEGOVY, dose: '0,25 mg', dateISO: '2026-04-14' }];
    const pierwszy = A.D.planNowego(await dziennik(A, pid, lista), pid, dane());
    await A.D.zapisz(pid, pierwszy.wersje, { vault: A.vault });
    krok(); await A.vault.removePatientNote(pierwszy.wersje[0].id);
    krok();
    const drugi = A.D.planNowego(await dziennik(A, pid, lista), pid, dane({ dateISO: '2026-11-17', weight: 74 }));
    expect(drugi.wersje.map((v) => v.op)).toEqual(['migracja', 'zapis']);
    const w = await A.D.zapisz(pid, drugi.wersje, { vault: A.vault });
    expect(w.pominiete).toHaveLength(1);
    expect(punkty(await dziennik(A, pid, lista))).toEqual([['2026-04-14', 80, 'gabinet'], ['2026-11-10', 74.6, 'pacjent'], ['2026-11-17', 74, 'pacjent']]);
    // Odmowa dotycząca samego wpisu lekarza jest nadal błędem.
    krok(); await A.vault.removePatientNote(drugi.entryId);
    await expect(A.D.zapisz(pid, drugi.wersje, { vault: A.vault })).rejects.toThrow();
  });
});

// ── Losowa flota z niezależnym modelem ───────────────────────────────────────────────────────────────────────
//
// Model nie zna reguł modułu. Zapamiętuje tylko, co lekarz miał przed oczami, gdy coś zapisywał: wiersz, na którym
// działał, i wszystko, co te wersje zastąpiły wcześniej. Decyzja, której nikt później nie widział, jest „żywa” i musi być
// widoczna na każdym urządzeniu. Część urządzeń działa jak wcześniejsza aplikacja: z lustra robi powtórki i pokazuje
// każdą jako osobny wiersz.
//
// Po każdym działaniu w nowej aplikacji sprawdza też to, co lekarz widzi od razu: pozostałe wiersze są takie same, jego
// wiersz ma to, co zapisał, a „Cofnij” po usunięciu oddaje usuniętą treść.

const losowy = (ziarno) => { let z = ziarno | 0; return () => { z = z + 0x6D2B79F5 | 0; let t = Math.imul(z ^ z >>> 15, 1 | z); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

function flota(ziarno) {
  const r = losowy(ziarno), wybierz = (t) => t[Math.floor(r() * t.length)];
  const decyzje = new Map(); // id wersji → { pomiar, tresc | null (usunięcie), widziane: [id…] }
  const zrodla = new Map();  // id powtórki → id wersji, z której lustra powstała
  const zrodlo = (id) => (zrodla.has(id) ? zrodlo(zrodla.get(id)) : id);
  const tresc = (v) => [v.type, v.dateISO, v.weight].join(' ');
  const urz = ['A', 'B', 'C'].map((nazwa) => ({ ...nowe(), nazwa, dawna: r() < 0.4 }));
  const bledy = [];
  let zmian = 0, cofniec = 0;
  let nr = 0;
  const nowyWpis = (U) => {
    nr += 1;
    const przed = U.notatki.length;
    // Dawna aplikacja przeniosła już swoje lustra (niżej), więc zapisuje sam nowy wpis.
    dodaj(U.dawna ? { notatki: U.notatki, lista: [] } : U, dane({ dateISO: `2026-0${1 + nr % 9}-1${nr % 10}`, weight: 70 + nr, comment: '' }));
    zapamietaj(U, przed, []);
  };

  const zapamietaj = (U, przed, pokazane) => {
    U.notatki.slice(przed).map((n) => D.odkoduj(n)).forEach((v) => {
      // „Usuń” na samej powtórce we wcześniejszej aplikacji nie usuwa wpisu: lekarz mógł usuwać jeden z dwóch widocznych
      // wierszy. W nowej wpis i powtórka to jeden wiersz, więc usunięcie obejmuje oba — także wpis, który dopiero dotrze.
      const osobno = (id) => U.dawna || stan(U).wpisy.some((x) => x.wersje.some((w) => w.id === id) && !x.liscie.some((w) => w.id === v.id));
      const widziane = pokazane.flatMap((id) => (v.retracted && osobno(zrodlo(id)) ? [id] : [id, zrodlo(id)]));
      decyzje.set(v.id, { pomiar: pokazane.length ? decyzje.get(zrodlo(pokazane[0])).pomiar : v.id, tresc: v.retracted ? null : tresc(v.dane), widziane, nowa: !U.dawna });
    });
  };
  // Wiersze widoczne na urządzeniu: nowa aplikacja — wpisy; wcześniejsza — każdy entryId osobno.
  const wiersze = (U) => {
    if (!U.dawna) return stan(U).wpisy.map((x) => ({ x, widok: U }));
    return [...new Set(U.notatki.map((n) => D.odkoduj(n).entryId))].map((id) => { const widok = wiersz(U, id); return { x: stan(widok).wpisy[0], widok }; });
  };
  const pokazane = (x) => {
    const ids = x.liscie.map((v) => v.id);
    // Powtórka tej samej wersji, dołączona po cichu, należy do tego samego wiersza.
    const znane = przodkowie(ids.flatMap((id) => [id, zrodlo(id)]));
    return [...ids, ...[x, ...x.powtorki].flatMap((c) => c.wersje).filter((v) => zrodla.has(v.id) && znane.has(zrodlo(v.id))).map((v) => v.id)];
  };
  const opis = (x) => (x.punkt ? tresc(x.punkt) + ' ' + x.punkt.weightSource + (x.stan === 'konflikt' ? ' | ' + x.liscie.map((v) => (v.retracted ? 'usunięty' : tresc(v.dane))).sort() : '') : 'usunięty: ' + tresc(x.biezaca.dane));
  // Usunięty wiersz o tej samej treści, co właśnie usuwany (wpis usunięto wcześniej, teraz jego powtórkę), łączy się z nim.
  const pozostale = (s, x, ruch) => s.wpisy.filter((y) => y !== D.wpisPoId(s, x.entryId)).map(opis).filter((y) => ruch !== 'usun' || y !== 'usunięty: ' + tresc(x.punkt)).sort();
  /** Co widać zaraz po działaniu w nowej aplikacji. `chciane` — treść, którą lekarz zapisał (null = usunięcie). */
  const sprawdzRuch = (U, przedtem, x, ruch, chciane) => {
    const potem = stan(U), y = D.wpisPoId(potem, x.entryId), co = `${ruch} ${opis(x)} → ${chciane || 'usunięty'}`;
    const inneB = pozostale(przedtem, x, ruch), innePo = pozostale(potem, x, ruch);
    const bez = (t, u) => u.reduce((w, e) => { const i = w.indexOf(e); return i < 0 ? w : [...w.slice(0, i), ...w.slice(i + 1)]; }, t);
    zmian += 1;
    // „Przywróć” na powtórce, gdy jej wpis jest widoczny: jeden wiersz, a gdy treść jest inna — „Wybierz wersję”.
    const dolaczone = bez(inneB, innePo), wWierszu = y.liscie.map((v) => (v.retracted ? null : tresc(v.dane)));
    if (bez(innePo, inneB).length || dolaczone.some((w) => ruch !== 'przywroc' || !wWierszu.some((v) => v && w.startsWith(v + ' ')))) bledy.push(`${co}: zmienił się inny wiersz: ${inneB} → ${innePo}`);
    if (!wWierszu.includes(chciane) || (wWierszu.length > 1 && !dolaczone.length)) bledy.push(`${co}: widać ${opis(y)}`);
    if (ruch !== 'usun') return;
    const Z = nowe(U.notatki, U.lista), ile = (s) => s.punkty.filter((p) => tresc(p) === tresc(x.punkt)).length;
    zapisz(Z, D.planPrzywrocenia(stan(Z), PID, x.entryId, { teraz: minuta() }));
    cofniec += 1;
    if (ile(stan(Z)) !== ile(przedtem)) bledy.push(`${co}: „Cofnij” nie oddaje usuniętej treści: ${stan(Z).wpisy.map(opis)}`);
  };
  const przodkowie = (ids) => { const w = new Set(); const stos = [...ids]; while (stos.length) { const id = stos.pop(); if (!w.has(id)) { w.add(id); stos.push(...((decyzje.get(id) || {}).widziane || [])); } } return w; };

  // Początek jak między dwiema osobami: pierwsze urządzenie ma wpisy i zapis wizyty, na pozostałe dotarł sam zapis wizyty.
  urz[0].dawna = false;
  nowyWpis(urz[0]); nowyWpis(urz[0]);
  urz.forEach((U) => { U.lista = kopia(stan(urz[0]).punkty); });
  for (let k = 0; k < 14; k += 1) {
    minuta(1 + Math.floor(r() * 300));
    const U = wybierz(urz), co = r();
    if (U.dawna && co < 0.6) {
      const znane = new Set(U.notatki.flatMap((n) => { const v = D.odkoduj(n); return [v.entryId, v.legacyPointId]; }));
      const lustra = U.lista.filter((p) => !znane.has(p.id));
      powtorz(U, lustra).forEach((id, i) => { if (!zrodla.has(id)) zrodla.set(id, lustra[i].dziennik.versionId); });
    }
    const przed = U.notatki.length;
    const w = wiersze(U).filter(({ x }) => x);
    if (co < 0.2) {
      nowyWpis(U);
    } else if (co < 0.6 && w.length) {
      const { x, widok } = wybierz(w), ile = widok.notatki.length, o = { teraz: minuta() };
      const lista = x.punkt ? ['popraw', 'popraw', 'usun'] : ['przywroc'];
      const ruch = x.stan === 'konflikt' ? 'wybierz' : wybierz(lista);
      const widzial = pokazane(x), przedtem = stan(U);
      const zmiany = ruch !== 'popraw' ? null : r() < 0.75 ? { weight: +(x.punkt.weight + wybierz([-0.5, 0.5, 0.3])).toFixed(1) } : { dateISO: `2026-1${Math.floor(r() * 3)}-0${1 + Math.floor(r() * 9)}` };
      const wybrana = ruch === 'wybierz' ? wybierz(x.liscie) : x.biezaca;
      if (ruch === 'wybierz') zapisz(widok, D.planRozstrzygniecia(stan(widok), PID, x.entryId, wybrana.id, o));
      else if (ruch === 'przywroc') zapisz(widok, D.planPrzywrocenia(stan(widok), PID, x.entryId, o));
      else dzialaj(widok, ruch, x.entryId, zmiany);
      if (!U.dawna) sprawdzRuch(U, przedtem, x, ruch, ruch === 'usun' || (ruch === 'wybierz' && wybrana.retracted) ? null : tresc({ ...(ruch === 'popraw' ? x.punkt : wybrana.dane), ...zmiany }));
      if (widok !== U) U.notatki.push(...widok.notatki.slice(ile));
      zapamietaj(U, przed, widzial);
      // Przywrócenie pokazuje treść usuniętej wersji, więc lekarz widział też jej źródło.
      if (ruch === 'przywroc') decyzje.get(U.notatki[przed].id).widziane.push(...[...przodkowie(widzial)].map(zrodlo));
    } else if (co < 0.78) {
      U.lista = kopia(D.zloz(U.notatki, U.lista).punkty);
    } else {
      const Z = wybierz(urz);
      if (r() < 0.4) U.lista = kopia(Z.lista);
      else Z.notatki.forEach((n) => { if (r() < 0.8 && !U.notatki.some((m) => m.id === n.id)) U.notatki.push(n); });
    }
  }

  const razem = [...new Map(urz.flatMap((U) => U.notatki).map((n) => [n.id, n])).values()];
  const wynik = D.zloz(razem, []);
  const obraz = (s) => JSON.stringify([...s.punkty].map((p) => JSON.stringify(p)).sort());
  // Każde urządzenie, w każdej kolejności notatek i z każdą listą, widzi to samo.
  urz.forEach((U) => {
    const inaczej = razem.slice().sort(() => r() - 0.5);
    if (obraz(D.zloz(inaczej, U.lista)) !== obraz(wynik)) bledy.push(`${U.nazwa}: inny wynik na tych samych notatkach`);
  });
  const nadpisane = new Set();
  razem.forEach((n) => { if (decyzje.has(n.id)) przodkowie(decyzje.get(n.id).widziane).forEach((id) => nadpisane.add(id)); });
  const zywe = razem.filter((n) => decyzje.has(n.id) && !nadpisane.has(n.id)).map((n) => decyzje.get(n.id));
  const wersjeWidoczne = wynik.wpisy.filter((x) => x.punkt).map((x) => ({ pomiar: decyzje.get(zrodlo(x.liscie[0].id)).pomiar, x, tresci: x.liscie.filter((v) => !v.retracted).map((v) => tresc(v.dane)) }));
  zywe.forEach((d) => {
    const pomiar = wersjeWidoczne.filter((w) => w.pomiar === d.pomiar);
    if (d.tresc && !pomiar.some((w) => w.tresci.includes(d.tresc))) bledy.push(`zgubiony pomiar: ${d.tresc}`);
    // Jedna żywa decyzja i nikt nie zmieniał dnia → dokładnie jeden wpis z tą masą, bez pytania.
    const rodzina = [...decyzje.values()].filter((e) => e.pomiar === d.pomiar && e.tresc);
    const jedenDzien = new Set(rodzina.map((e) => e.tresc.split(' ')[1])).size === 1;
    if (jedenDzien && d.tresc && zywe.filter((e) => e.pomiar === d.pomiar).length === 1
      && !(pomiar.length === 1 && pomiar[0].x.stan === 'ok' && tresc(pomiar[0].x.punkt) === d.tresc)) bledy.push(`oczekiwany jeden wpis: ${d.tresc}`);
  });
  // Pomiar usunięty w nowej aplikacji nie wraca — ani z powtórką, ani z wpisem, który dotarł później. Wyjątek: ta sama
  // treść zapisana dwa razy (masa poprawiona i cofnięta) to osobna decyzja, więc wiersz może zostać.
  let usuniete = 0;
  new Set([...decyzje.values()].map((d) => d.pomiar)).forEach((pomiar) => {
    const moje = zywe.filter((d) => d.pomiar === pomiar), tresci = [...decyzje.values()].filter((d) => d.pomiar === pomiar && d.tresc).map((d) => d.tresc);
    if (!moje.length || !moje.every((d) => !d.tresc && d.nowa) || new Set(tresci).size !== tresci.length) return;
    usuniete += 1;
    if (wersjeWidoczne.some((w) => w.pomiar === pomiar)) bledy.push(`wrócił usunięty pomiar: ${tresci[0]}`);
  });
  return { bledy, powtorek: zrodla.size, konfliktow: wynik.konflikty.length, razem: razem.length, usuniete, zmian, cofniec };
}

describe('losowa flota: żadna decyzja lekarza nie znika, usunięty pomiar nie wraca, zmiana jednego wiersza nie rusza innych, każde urządzenie widzi to samo', () => {
  it('200 losowych historii (część urządzeń ze wcześniejszą wersją aplikacji)', () => {
    let powtorek = 0, konfliktow = 0, usuniete = 0, zmian = 0, cofniec = 0;
    for (let ziarno = 1; ziarno <= 200; ziarno += 1) {
      const w = flota(ziarno);
      expect(w.bledy, `ziarno ${ziarno}`).toEqual([]);
      powtorek += w.powtorek; konfliktow += w.konfliktow; usuniete += w.usuniete; zmian += w.zmian; cofniec += w.cofniec;
    }
    // Kontrola, że historie są treściwe: bez powtórek i sprzecznych wersji próba niczego by nie sprawdzała.
    expect(powtorek).toBeGreaterThan(150);
    expect(konfliktow).toBeGreaterThan(100);
    expect(usuniete).toBeGreaterThan(40);
    expect(zmian).toBeGreaterThan(400);
    expect(cofniec).toBeGreaterThan(80);
  });
});
