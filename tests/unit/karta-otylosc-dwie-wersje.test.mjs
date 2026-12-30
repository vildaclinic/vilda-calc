import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OTYLOSC-PORZADEK (etap 1 planu „Leczenie otyłości do Karty”): kiedy dwie wersje wpisu wstrzymują ocenę wg ChPL.
// Decyzja właściciela nr 2 z etapu 3 („werdykt wstrzymany, gdy w oknie oceny jest konflikt dwóch wersji”) zostaje.
// Dotąd Karta sprawdzała tylko datę wersji pokazanej na liście, więc liczyła ocenę także wtedy, gdy wybór drugiej wersji
// by ją zmienił: przy dwóch wersjach Włączenia (masa i wzrost odniesienia), przy drugiej wersji z datą w oknie oceny,
// z innym lekiem albo innego rodzaju. Teraz ocena liczy się na próbę z każdą wersją i czeka, gdy wynik byłby inny.
//
// Test woła PRAWDZIWE funkcje Karty wycięte z vilda_auth_ui.js (jak karta-otylosc-r6.test.mjs) z PRAWDZIWYM dziennikiem,
// modułem cykli i kryteriami ChPL. Dane wyłącznie FIKCYJNE.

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
const w = {};
loadBrowserScript('obesity_response_criteria.js', w);
loadBrowserScript('vilda_cykle_leczenia.js', w);
const D = w.VildaDziennikOtylosci;
const K = w.ObesityResponseCriteria;
const Karta = new Function('i', `${[
  fragment('function qt(', 'function '), fragment('function Ye(', 'function Mn('), fragment('function ra(', 'function wl('),
  fragment('function Fe(', 'function ui('), fragment('function Ob_ks(', 'function Ob_css('),
].join('\n')}\nreturn { Kr, Ob_cy, Ob_dzk, Ob_dzPoWpisie };`)(w);

const PID = 'fikcyjna-pacjentka';
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const SAXENDA = 'Saxenda (liraglutyd) – s.c. 1×/dobę';
const dane = (type, dateISO, ageMonths, weight, height, nad = {}) => ({ type, dateISO, ageYears: 13, ageMonths, weight, height, drug: WEGOVY, dose: '2,4 mg / tydz.', ...nad });
// 13 lat, Wegovy: okno oceny wg ChPL zaczyna się 28 tygodni od Włączenia (12 tygodni na dawce podtrzymującej).
const LECZENIE = [
  dane('start', '2026-04-06', 0, 80, 160), dane('continue', '2026-08-10', 4, 77, 161),
  dane('continue', '2026-10-26', 6, 75, 161.5), dane('continue', '2026-11-16', 7, 74, 162),
];

let zegar = Date.parse('2026-11-18T08:00:00Z');
const teraz = () => ({ teraz: new Date(zegar) });
function zapisz(plan, patientId = PID) {
  expect(plan.ok).toBe(true);
  zegar += 60e3;
  const iso = new Date(zegar).toISOString();
  return plan.wersje.map((v) => ({ ...D.zakoduj(patientId, v), createdAtISO: iso, updatedAtISO: iso }));
}
const dziennik = (leczenie) => leczenie.reduce((notatki, d) => [...notatki, ...zapisz(D.planNowego(D.zloz(notatki, []), PID, d, teraz()))], []);
/** Ta sama wersja wpisu nr `ktory` zmieniona na dwóch urządzeniach (null = usunięcie): notatki obu zmian. */
function rownolegle(notatki, leczenie, ktory, ...zmiany) {
  const s = D.zloz(notatki, []), id = s.wpisy[ktory].entryId;
  return zmiany.map((z) => zapisz(z ? D.planPoprawki(s, PID, id, { ...leczenie[ktory], ...z }, teraz()) : D.planUsuniecia(s, PID, id, teraz())));
}

/**
 * Karta po równoległej zmianie wpisu nr `ktory`: `a` na pierwszym urządzeniu, `b` na drugim (null = usunięcie).
 * Z samym `a` — poprawkę zna tylko zapis wizyty: jej notatka nie dotarła albo ją usunięto.
 */
function karta(ktory, a, b, leczenie = LECZENIE) {
  const notatki = dziennik(leczenie);
  if (a === undefined) return widok(notatki);
  if (b === undefined) return widok(notatki, D.zloz([...notatki, ...rownolegle(notatki, leczenie, ktory, a)[0]], []).punkty);
  return widok([...notatki, ...rownolegle(notatki, leczenie, ktory, a, b).flat()]);
}
function widok(notatki, lista = []) {
  const s = D.zloz(notatki, lista);
  const cykle = Karta.Ob_cy(Karta.Kr(s.punkty));
  const ocena = (cykl) => {
    const pierwszy = cykl.start || cykl.pts[0];
    const it = K.getCriterion(pierwszy.drug, pierwszy.substance, pierwszy.ageYears);
    return { od: cykl.start && K.punktOceny(it, cykl.pts.slice(cykl.pts.indexOf(pierwszy))).schematOdISO, wynik: Karta.Ob_dzk(s, cykl, it) };
  };
  return { s, cykle, ...ocena(cykle[cykle.length - 1]), cykl: (nr) => ocena(cykle[nr]).wynik };
}
const tytul = (k) => (k.wynik ? k.wynik.title : null);

// Tabela „przed → po” z docs/clinical/ALGORITHMS.md (P-OTYLOSC-PORZADEK), na danych z tej tabeli.
describe('ALGORITHMS, P-OTYLOSC-PORZADEK: przypadki PO-5, PO-6, PO-9 i PO-10', () => {
  const DZIECKO = [dane('start', '2026-04-06', 0, 80, 160), dane('continue', '2026-08-10', 4, 77, 161), dane('continue', '2026-10-26', 6, 75, 161), dane('continue', '2026-11-09', 7, 74, 161)];
  const dorosly = (type, dateISO, ageMonths, weight, dose = '3 mg / dobę') => ({ type, dateISO, ageYears: 47, ageMonths, weight, height: 170, drug: SAXENDA, dose });
  const DOROSLY = [dorosly('start', '2026-06-01', 5, 112, '0,6 mg / dobę'), dorosly('continue', '2026-07-06', 6, 108), dorosly('continue', '2026-10-05', 9, 101), dorosly('continue', '2026-11-02', 10, 99)];

  it('PO-5: Włączenie poprawione równolegle (80,2 kg i 77 kg)', () => {
    expect(karta(0, undefined, undefined, DZIECKO).wynik).toBeNull();
    expect(tytul(karta(0, { weight: 80.2 }, { weight: 77 }, DZIECKO))).toBe('Ocena wstrzymana — dwie wersje wpisu z 06.04.2026');
  });

  it('PO-6: poprawkę na 78 kg zna tylko zapis wizyty', () => {
    const k = karta(3, { weight: 78 }, undefined, DZIECKO);
    expect(k.s.punkty[3].weight).toBe(74);
    expect(tytul(k)).toBe('Ocena wstrzymana — brakuje wersji wpisu z 09.11.2026');
    expect(k.wynik.desc).toContain('(78 kg)');
  });

  // Dorosły: ocena z masy, bez okna z datą — czeka przy każdych dwóch wersjach wpisu bieżącego cyklu (jak dotąd).
  it('PO-9: dorosły, dwie wersje Kontynuacji z 5. tygodnia, choć ocenę liczy się z ostatniej', () => {
    const k = karta(1, { weight: 107.6 }, { weight: 108.4 }, DOROSLY);
    expect(k.od).toBeNull();
    expect(tytul(k)).toBe('Ocena wstrzymana — dwie wersje wpisu z 06.07.2026');
    expect(tytul(karta(1, { comment: 'kontrola' }, { comment: 'po infekcji' }, DOROSLY))).toBe('Ocena wstrzymana — dwie wersje wpisu z 06.07.2026');
  });

  it('PO-10: dorosły, inną wersję tego wpisu zna tylko zapis wizyty — ocena czeka na tych samych zasadach', () => {
    expect(karta(1, undefined, undefined, DOROSLY).wynik).toBeNull();
    expect(tytul(karta(1, { weight: 108.4 }, undefined, DOROSLY))).toBe('Ocena wstrzymana — brakuje wersji wpisu z 06.07.2026');
  });
});

describe('Karta: niepewna wersja wpisu a ocena wg ChPL (Ob_dzk)', () => {
  it('okno oceny tej pacjentki zaczyna się 2026-10-19; bez dwóch wersji nic nie jest wstrzymane', () => {
    const k = karta();
    expect(k.od).toBe('2026-10-19');
    expect(k.wynik).toBeNull();
  });

  it('jak dotąd: dwie wersje wpisu w oknie wstrzymują ocenę, a wpisu sprzed okna — nie', () => {
    const wOknie = karta(3, { weight: 74.1 }, { weight: 73.2 });
    expect(tytul(wOknie)).toBe('Ocena wstrzymana — dwie wersje wpisu z 16.11.2026');
    expect(wOknie.wynik.desc).toBe('Wpis poprawiono równolegle na dwóch urządzeniach albo w dwóch kartach (74,1 kg i 73,2 kg). '
      + 'Wybierz prawidłową wersję (przycisk „Wybierz wersję”); potem ocena policzy się sama.');
    expect(wOknie.wynik.linia, 'w „Przeglądzie” sam tytuł: zdanie stoi na pasku nad nim').toBe('');
    const przed = karta(1, { weight: 77.4 }, { weight: 76.8 });
    expect(przed.s.konflikty).toHaveLength(1);
    expect(przed.wynik).toBeNull();
    // Usunięty na jednym urządzeniu, poprawiony na drugim — sprzed okna też nie zmienia oceny.
    expect(karta(1, null, { weight: 76.8 }).wynik).toBeNull();
  });

  // Dotąd w każdym z tych przypadków ocena była liczona z wersji zapisanej później.
  const NOWE = [
    ['dwie wersje Włączenia: 80 i 77 kg (od nich liczy się cała ocena)', 0, { weight: 80.2 }, { weight: 77 }, '06.04.2026'],
    ['dwie wersje Włączenia: 160 i 158 cm', 0, { height: 158 }, { height: 160.5 }, '06.04.2026'],
    ['Włączenie usunięte na jednym urządzeniu, poprawione na drugim', 0, null, { weight: 79 }, '06.04.2026'],
    ['pokazana wersja sprzed okna, druga z datą w oknie', 1, { dateISO: '2026-10-22', weight: 74.6 }, { weight: 76.8 }, '10.08.2026'],
    ['druga wersja sprzed okna ma inny lek', 1, { drug: SAXENDA }, { weight: 76.8 }, '10.08.2026'],
    ['druga wersja sprzed okna jest Zakończeniem', 1, { type: 'end' }, { weight: 76.8 }, '10.08.2026'],
  ];
  it.each(NOWE)('%s — ocena czeka na wybór', (_nazwa, ktory, a, b, data) => {
    const k = karta(ktory, a, b);
    expect(k.s.konflikty).toHaveLength(1);
    expect(tytul(k)).toBe(`Ocena wstrzymana — dwie wersje wpisu z ${data}`);
    expect(k.wynik.cls).toBe('wait');
  });

  // Z32, poprawka z 2026-12-24: pełne 12 tygodni 2,4 mg (od 27.07.2026) minęło 19.10.2026, a 02.11.2026 dawkę zmniejszono. Zdanie
  // Karty podaje wtedy dzień i wynik tego okresu, więc ocena czeka na każdą wersję, od której one zależą.
  it('pełny okres sprzed zmniejszenia dawki: ocena czeka, gdy druga wersja zmienia ten okres albo jego wynik', () => {
    const ZMNIEJSZONA = [dane('start', '2026-04-06', 0, 80, 160, { dose: '0,25 mg' }), dane('continue', '2026-07-27', 3, 79, 161, { dose: '2,4 mg' }),
      dane('continue', '2026-10-26', 6, 78.5, 161), dane('continue', '2026-11-02', 6, 78.5, 161, { dose: '1,7 mg' }), dane('continue', '2026-11-16', 7, 78, 161, { dose: '' })];
    const okres = karta(undefined, undefined, undefined, ZMNIEJSZONA);
    expect(okres.wynik).toBeNull();
    const O = K.punktOceny(K.getCriterion(WEGOVY, '', 13), okres.s.punkty).okno;
    expect([O.stan, O.oknoOdISO, O.pelnyOkres.pomiar.dateISO]).toEqual(['nizsza-dawka', '2026-10-19', '2026-11-02']);
    for (const [ktory, a, b, data] of [
      [0, { weight: 80.2 }, { weight: 77 }, '06.04.2026'], // masa Włączenia: inny wynik okresu
      [1, { dose: '2,4 mg' }, { dose: '1,7 mg' }, '27.07.2026'], // inny początek okresu
      [1, { dose: '2,4 mg' }, { dose: '7,2 mg' }, '27.07.2026'], // ten sam dzień, inna dawka okresu
      [3, { weight: 78.4 }, { weight: 75 }, '02.11.2026'], // wpis, z którego bierze się wynik
    ]) {
      const k = karta(ktory, a, b, ZMNIEJSZONA);
      expect(tytul(k), JSON.stringify([a, b])).toBe(`Ocena wstrzymana — dwie wersje wpisu z ${data}`);
      expect(k.wynik.desc, 'o niższej dawce decyduje lekarz').not.toContain('ocena policzy się sama');
    }
    // Masa z wpisu sprzed upływu 12 tygodni niczego nie zmienia.
    expect(karta(1, { weight: 79.4 }, { weight: 78.8 }, ZMNIEJSZONA).wynik).toBeNull();
  });

  // 2,4 mg od 27.04 do 10.08.2026, czyli pełne 12 tygodni jeszcze przed oknem wg schematu (19.10.2026). Od „0 mg” albo niższej
  // dawki zależy tytuł i pigułka Karty: „Leczenie przerwano…” albo „Dawkę zmniejszono…”.
  it('po pełnym okresie jedna wersja mówi o przerwie w leczeniu, druga o niższej dawce — ocena czeka', () => {
    const PRZED_SCHEMATEM = [dane('start', '2026-04-06', 0, 80, 160, { dose: '0,25 mg' }), dane('continue', '2026-04-27', 0, 79, 161, { dose: '2,4 mg' }),
      dane('continue', '2026-08-10', 4, 78.5, 161, { dose: '1,7 mg' }), dane('continue', '2026-10-26', 6, 78, 161, { dose: '' })];
    const bez = karta(undefined, undefined, undefined, PRZED_SCHEMATEM);
    expect([bez.wynik, bez.od]).toEqual([null, '2026-10-19']);
    expect(K.punktOceny(K.getCriterion(WEGOVY, '', 13), bez.s.punkty).okno).toMatchObject({ stan: 'nizsza-dawka', oknoOdISO: '2026-07-20' });
    expect(tytul(karta(2, { dose: '0 mg' }, { dose: '1,7 mg' }, PRZED_SCHEMATEM))).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
    expect(karta(2, { dose: '1,2 mg' }, { dose: '1,7 mg' }, PRZED_SCHEMATEM).wynik, 'obie niższe').toBeNull();
    // Z tego wpisu liczy się wynik pełnych 12 tygodni, więc inna masa to inny wynik.
    expect(tytul(karta(2, { weight: 77 }, { weight: 78.5 }, PRZED_SCHEMATEM)), 'inna masa').toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
  });

  // P-OTYLOSC-PRZERWA: próg jest osiągnięty w obu wersjach (BMI −6%), ale przy „0 mg” tytuł i pigułka mówią o przerwie, a przy 1,7 mg
  // „kontynuować leczenie”. Wpis jest sprzed okna wg schematu (19.10.2026), a 2,4 mg trwało tylko 6 tygodni.
  it('próg osiągnięty: jedna wersja mówi o przerwie w leczeniu, druga o niższej dawce — ocena czeka', () => {
    const WPISY = [dane('start', '2026-04-06', 0, 80, 160, { dose: '0,25 mg' }), dane('continue', '2026-06-29', 2, 78, 160, { dose: '2,4 mg' }),
      dane('continue', '2026-08-10', 4, 76, 160, { dose: '1,7 mg' }), dane('continue', '2026-10-26', 6, 75.2, 160, { dose: '' })];
    const bez = karta(undefined, undefined, undefined, WPISY);
    expect([bez.wynik, bez.od]).toEqual([null, '2026-10-19']);
    expect(K.evaluate(K.getCriterion(WEGOVY, '', 13), { okno: K.punktOceny(K.getCriterion(WEGOVY, '', 13), bez.s.punkty).okno, bmiPct: -6 }).status).toBe('pass');
    expect(tytul(karta(2, { dose: '0 mg' }, { dose: '1,7 mg', comment: 'kontrola' }, WPISY))).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
    expect(karta(2, { dose: '0 mg' }, { dose: '0 mg / tydz.' }, WPISY).wynik, 'obie mówią o przerwie').toBeNull();
    expect(karta(2, { dose: '1,2 mg' }, { dose: '1,7 mg' }, WPISY).wynik, 'obie niższe').toBeNull();
    // Obie wersje kończą się przerwą, tylko zaczętą innego dnia: ocena jest ta sama, więc na wybór nie czeka (ograniczenie w ALGORITHMS.md).
    const DO_ZERA = [...WPISY.slice(0, 3), { ...WPISY[3], dose: '0 mg' }];
    expect(karta(2, { dose: '0 mg' }, { dose: '1,7 mg', comment: 'kontrola' }, DO_ZERA).wynik, 'inny początek przerwy').toBeNull();
    // „odstawiono” i „0 tabl.” to ta sama przerwa co „0 mg” (decyzja właściciela 2026-12-28).
    for (const zapis of ['odstawiono', '0 tabl.']) {
      expect(karta(2, { dose: '0 mg' }, { dose: zapis }, WPISY).wynik, zapis).toBeNull();
      expect(tytul(karta(2, { dose: zapis }, { dose: '1,7 mg', comment: 'kontrola' }, WPISY)), zapis).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
    }
    // P-OTYLOSC-OCENIA-LEKARZ: zapis, którego Karta nie odczyta, to trzeci tytuł („Nie odczytano dawki — ocenia lekarz”).
    for (const druga of ['0 mg', '1,7 mg'])
      expect(tytul(karta(2, { dose: 'lek odstawiono' }, { dose: druga, comment: 'kontrola' }, WPISY)), druga).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
    expect(karta(2, { dose: 'lek odstawiono' }, { dose: 'przerwa' }, WPISY).wynik, 'obie nieodczytane').toBeNull();
  });

  // Mysimba: „Próg nieosiągnięty, leczenie przerwane — ocenia lekarz” albo „wg ChPL odstawić”, zależnie od wybranej wersji. U dorosłego
  // ocena czeka na każde dwie wersje wpisu cyklu (PO-9), więc także na te.
  it('Mysimba, próg nieosiągnięty: jedna wersja mówi o przerwie, druga o dawce — ocena czeka', () => {
    const M = (type, dateISO, mies, weight, dose) => dane(type, dateISO, mies, weight, 170, { ageYears: 40, drug: 'Mysimba (naltrekson/bupropion) – p.o.', substance: 'naltrekson/bupropion', dose });
    const WPISY = [M('start', '2026-01-05', 1, 120, '1 tabl.'), M('continue', '2026-02-02', 2, 118, '4 tabl.'), M('continue', '2026-06-22', 6, 116.4, '4 tabl.')];
    expect(karta(undefined, undefined, undefined, WPISY).wynik).toBeNull();
    for (const zapis of ['0 mg', '0 tabl.', 'odstawiono'])
      expect(tytul(karta(2, { dose: zapis }, { dose: '4 tabl.' }, WPISY)), zapis).toBe('Ocena wstrzymana — dwie wersje wpisu z 22.06.2026');
  });

  // P-OTYLOSC-SAXENDA-18: wersja sprzed 18. urodzin ma zmianę bmiSDS, wersja z dnia urodzin już nie, więc ocena bywa inna.
  it('Saxenda od 17 lat: wersje wizyty sprzed i po 18. urodzinach — ocena czeka na wybór, bez „odstawić”', () => {
    const X = (type, dateISO, mies, weight, dose) => dane(type, dateISO, mies, weight, 165, { ageYears: 17, drug: SAXENDA, dose });
    const WPISY = [X('start', '2026-01-05', 7, 100, '0,6 mg'), X('continue', '2026-02-02', 8, 99, '3,0 mg'), X('continue', '2026-05-04', 11, 97, '3,0 mg')];
    expect(karta(undefined, undefined, undefined, WPISY).wynik).toBeNull();
    const k = karta(2, { dose: '3 mg' }, { dateISO: '2026-05-11', ageYears: 18, ageMonths: 0 }, WPISY);
    expect(tytul(k)).toMatch(/^Ocena wstrzymana — dwie wersje wpisu z \d\d\.05\.2026$/);
    expect(k.wynik.desc).not.toMatch(/odstawić|niewystarczając/);
  });

  it('Mysimba, wpis bez daty i 4 miesiące różnicy wieku: po wyborze wersji ocena nie policzy się sama, bo brakuje daty', () => {
    const mysimba = (type, dateISO, ageMonths, weight) => ({ type, dateISO, ageYears: 47, ageMonths, weight, height: 170, drug: 'Mysimba (naltrekson/bupropion) – p.o.', dose: '' });
    const obietnica = (mies) => {
      const { dateISO, ...punkt } = mysimba('continue', '', mies, 110);
      const przeniesiony = zapisz({ ok: true, wersje: D.planMigracji({ niezmigrowane: [{ id: '1713000000000-ab12c', punkt }] }, PID) });
      const wpisy = [mysimba('start', '2026-01-05', 0, 112)], notatki = [...dziennik(wpisy), ...przeniesiony];
      const s = D.zloz(notatki, []), ktory = s.wpisy.findIndex((x) => x.punkt.type === 'start');
      const zmiany = [{ weight: 112.4 }, { weight: 111.6 }].map((z) => zapisz(D.planPoprawki(s, PID, s.wpisy[ktory].entryId, { ...wpisy[0], ...z }, teraz()))).flat();
      const k = widok([...notatki, ...zmiany]);
      expect(tytul(k)).toBe('Ocena wstrzymana — dwie wersje wpisu z 05.01.2026');
      return k.wynik.desc.includes('potem ocena policzy się sama');
    };
    expect([obietnica(2), obietnica(4), obietnica(6)], 'za wcześnie; nie wiadomo; ocena').toEqual([true, false, true]);
  });

  // DO14 (e): liczy się wersja, która jest na urządzeniu, ale ocena czeka, dopóki zapis wizyty mówi co innego.
  it('zapis wizyty zna poprawkę, której notatki tu nie ma — ocena czeka, choć wybierać nie ma czego', () => {
    const wOknie = karta(3, { weight: 78 });
    expect(wOknie.s.konflikty).toHaveLength(0);
    expect(wOknie.wynik).toEqual({
      cls: 'wait', ic: '⏸️', title: 'Ocena wstrzymana — brakuje wersji wpisu z 16.11.2026',
      desc: 'W zapisie wizyty jest inna wersja tego wpisu (78 kg), której nie ma na tym urządzeniu. Zwykle dociera z synchronizacją. '
        + 'Jeżeli się nie pojawi, otwórz ten wpis we „Wpisy leczenia”, sprawdź go i zapisz; potem ocena policzy się sama.',
    });
    expect(tytul(karta(0, { weight: 82 }))).toBe('Ocena wstrzymana — brakuje wersji wpisu z 06.04.2026');
    const inneDni = karta(1, { dateISO: '2026-10-22' });
    expect(tytul(inneDni)).toBe('Ocena wstrzymana — brakuje wersji wpisu z 10.08.2026');
    expect(inneDni.wynik.desc).toContain('jest inna wersja tego wpisu (data: 22.10.2026), której');
    expect(karta(1, { weight: 76.8 }).wynik).toBeNull(); // sprzed okna — nie zmienia oceny
    expect(karta(3, { comment: 'po infekcji' }).wynik).toBeNull(); // te same liczby
  });

  it('zapis wizyty mówi o dwóch wersjach, a notatek tego wpisu nie ma — ocena czeka także sprzed okna, bo drugiej treści nie znamy', () => {
    const notatki = dziennik(LECZENIE);
    const lista = D.zloz([...notatki, ...rownolegle(notatki, LECZENIE, 1, { weight: 77.4 }, { weight: 76.8 }).flat()], []).punkty;
    const id = lista[1].id;
    const k = widok(notatki.filter((n) => D.odkoduj(n).entryId !== id), lista);
    expect(k.s.konflikty).toHaveLength(0);
    expect(tytul(k)).toBe('Ocena wstrzymana — brakuje wersji wpisu z 10.08.2026');
    expect(k.wynik.desc).toBe('Gdy zapisywano wizytę, ten wpis miał dwie wersje, a na tym urządzeniu jest tylko jedna (76,8 kg). '
      + 'Druga zwykle dociera z synchronizacją. Jeżeli się nie pojawi, otwórz ten wpis we „Wpisy leczenia”, sprawdź go i zapisz; potem ocena policzy się sama.');
  });

  it('nieznana wersja ostatniego wpisu poprzedniego cyklu też wstrzymuje ocenę (od niego zależy, gdzie zaczyna się cykl), wcześniejszych — nie', () => {
    const dwaCykle = [
      dane('start', '2026-01-05', 0, 84, 159), dane('continue', '2026-02-09', 1, 83, 159), dane('end', '2026-03-02', 2, 82.5, 159),
      ...LECZENIE,
    ];
    const notatki = dziennik(dwaCykle);
    const bezNotatek = (ktory) => {
      const lista = D.zloz([...notatki, ...rownolegle(notatki, dwaCykle, ktory, { weight: 81 }, { weight: 82.4 }).flat()], []).punkty;
      return widok(notatki.filter((n) => D.odkoduj(n).entryId !== lista[ktory].id), lista);
    };
    expect(tytul(bezNotatek(2))).toBe('Ocena wstrzymana — brakuje wersji wpisu z 02.03.2026');
    expect(bezNotatek(1).wynik).toBeNull();
    // Z notatkami obu wersji wiadomo, że wybór niczego nie zmieni — ocena jest.
    expect(widok([...notatki, ...rownolegle(notatki, dwaCykle, 2, { weight: 81 }, { weight: 82.4 }).flat()]).wynik).toBeNull();
  });

  // „(78 kg i 78 kg)” nie mówiło lekarzowi, co wybiera, a usuniętej wersji zdanie podawało masę, jakby wpis dalej był.
  describe('zdanie mówi, czym różnią się wersje', () => {
    const nawias = (k) => /\(([^()]*)\)/.exec(k.wynik.desc.replace(' (przycisk „Wybierz wersję”)', ''))?.[1] ?? null;
    it.each([
      ['wzrost', { height: 160 }, { height: 163 }, 'wzrost: 160 cm i 163 cm'],
      ['jedna bez wzrostu', { height: null }, { weight: 73.2 }, 'masa: 74 kg i 73,2 kg; wzrost: brak i 162 cm'],
      ['data', { dateISO: '2026-11-17' }, { dateISO: '2026-11-18' }, 'data: 17.11.2026 i 18.11.2026'],
      ['dawka', { dose: '1 mg' }, { dose: '1.7 mg' }, 'dawka: 1 mg i 1,7 mg'],
      ['lek i masa', { drug: SAXENDA }, { weight: 73.2 }, 'masa: 74 kg i 73,2 kg; lek: Saxenda i Wegovy'],
      ['rodzaj', { type: 'end' }, { comment: 'kontrola' }, 'rodzaj: Zakończenie i Kontynuacja'],
      ['sam komentarz', { comment: 'po infekcji' }, { comment: 'kontrola' }, 'różny komentarz'],
      ['samo źródło', { weightSource: 'pacjent' }, { weightSource: 'gabinet', comment: '' }, null],
    ])('%s', (_nazwa, a, b, oczekiwane) => {
      const k = karta(3, a, b);
      if (oczekiwane == null) { expect(k.wynik.desc).toContain('(różne źródło pomiaru)'); return; }
      expect(tytul(k)).toMatch(/^Ocena wstrzymana — dwie wersje wpisu z /);
      expect(nawias(k)).toBe(oczekiwane);
      expect(k.wynik.desc).toMatch(/^Wpis poprawiono równolegle/);
    });
    it('jedna wersja usunięta', () => {
      const k = karta(3, null, { weight: 73.2 });
      expect(k.wynik.desc).toMatch(/^Wpis zmieniono równolegle na dwóch urządzeniach albo w dwóch kartach \(jedna usunięta, druga 73,2 kg\)\. /);
    });
    it('trzy wersje: dwie masy i usunięcie', () => {
      const notatki = dziennik(LECZENIE);
      const k = widok([...notatki, ...rownolegle(notatki, LECZENIE, 3, { weight: 74.4 }, null, { weight: 73.2 }).flat()]);
      expect(nawias(k)).toBe('74,4 kg i 73,2 kg; jedna wersja usunięta');
    });
    it('brakująca wersja: tylko to, co jest w niej inne', () => {
      expect(karta(3, { height: 158, dose: '1 mg' }).wynik.desc).toContain('jest inna wersja tego wpisu (wzrost: 158 cm; dawka: 1 mg), której');
      expect(karta(3, { type: 'end', weight: 73 }).wynik.desc).toContain('jest inna wersja tego wpisu (masa: 73 kg; rodzaj: Zakończenie), której');
    });
  });

  it('wpis, którego nie poprawia się w Karcie (Włączenie, zmiana leku): zdanie wskazuje przycisk „Edytuj w DocPro →”', () => {
    expect(karta(0, { weight: 82 }).wynik.desc).toContain('otwórz ten wpis we „Wpisy leczenia” (przycisk „Edytuj w DocPro →”), sprawdź go i zapisz');
    expect(karta(3, { weight: 78 }).wynik.desc).not.toContain('DocPro');
  });

  it('Karta obiecuje ocenę tylko wtedy, gdy ma z czego ją policzyć', () => {
    const obietnica = (k) => k.wynik.desc.includes('potem ocena policzy się sama');
    expect(obietnica(karta(3, { weight: 74.1 }, { weight: 73.2 }))).toBe(true);
    const bezWlaczenia = LECZENIE.slice(1);
    expect(obietnica(karta(2, { weight: 74.1 }, { weight: 73.2 }, bezWlaczenia))).toBe(false);
    expect(obietnica(karta(2, { weight: 78 }, undefined, bezWlaczenia))).toBe(false);
    const dwaWlaczenia = [LECZENIE[0], { ...LECZENIE[1], type: 'start' }, LECZENIE[2], LECZENIE[3]];
    expect(obietnica(karta(3, { weight: 74.1 }, { weight: 73.2 }, dwaWlaczenia))).toBe(false);
    const nieznany = LECZENIE.map((d) => ({ ...d, drug: 'Lek fikcyjny' }));
    expect(obietnica(karta(3, { weight: 74.1 }, { weight: 73.2 }, nieznany))).toBe(false);
    // ChPL Mounjaro i Wegovy nie podają u dorosłych progu ani terminu oceny, więc po wyborze wersji nie ma czego policzyć.
    const dorosly = (drug) => LECZENIE.map((d) => ({ ...d, ageYears: 47, height: 170, drug, dose: '' }));
    for (const lek of ['Mounjaro (tirzepatyd) – s.c. 1×/tydz.', WEGOVY]) expect(obietnica(karta(3, { weight: 74.1 }, { weight: 73.2 }, dorosly(lek))), lek).toBe(false);
    expect(obietnica(karta(3, { weight: 74.1 }, { weight: 73.2 }, dorosly(SAXENDA)))).toBe(true);
    // Jedna z wersji Włączenia przypada po 18. urodzinach, a u dorosłych ChPL Wegovy progu nie podaje.
    const osiemnastka = [[0, 17, 11], [4, 18, 3], [6, 18, 5], [7, 18, 6]].map(([, ageYears, ageMonths], k) => ({ ...LECZENIE[k], ageYears, ageMonths, height: 170 }));
    const urodziny = karta(0, { ageYears: 18, ageMonths: 0 }, { weight: 80.2 }, osiemnastka);
    expect([tytul(urodziny), obietnica(urodziny)]).toEqual(['Ocena wstrzymana — dwie wersje wpisu z 06.04.2026', false]);
  });

  // Dopisek przy wpisie („Wtedy ocena policzy się sama.”, makieta K1) obiecuje to samo, co pole oceny w „Analizie”.
  it('dopisek przy wpisie z brakującą wersją obiecuje ocenę tylko wtedy, gdy czeka ona na ten wpis i na nic więcej', () => {
    const dopisek = (k) => k.s.wpisy.filter((x) => x.brakuje.length).map((x) => Karta.Ob_dzPoWpisie(k.s, x));
    expect(dopisek(karta(3, { weight: 78 }))).toEqual([true]);
    expect(dopisek(karta(0, { weight: 82 }))).toEqual([true]);
    expect(dopisek(karta(1, { weight: 76.8 })), 'sprzed okna: ocena już jest').toEqual([false]);
    expect(dopisek(karta(2, { weight: 78 }, undefined, LECZENIE.slice(1))), 'bez Włączenia').toEqual([false]);
    expect(dopisek(karta(3, { weight: 78 }, undefined, LECZENIE.map((d) => ({ ...d, drug: 'Lek fikcyjny' })))), 'lek bez kryterium').toEqual([false]);
    expect(dopisek(karta(3, { height: null })), 'w oknie jest drugi pomiar ze wzrostem').toEqual([true]);
    expect(dopisek(karta(2, { height: null }, undefined, LECZENIE.filter((_d, i) => i !== 2))), 'bez wzrostu Karta poprosi o pomiar').toEqual([false]);
    // Dwa niepewne wpisy: po zapisaniu jednego ocena poczeka jeszcze na drugi.
    const notatki = dziennik(LECZENIE);
    const lista = D.zloz([...notatki, ...rownolegle(notatki, LECZENIE, 3, { weight: 78 })[0], ...rownolegle(notatki, LECZENIE, 0, { weight: 82 })[0]], []).punkty;
    expect(dopisek(widok(notatki, lista))).toEqual([false, false]);
    const zDwiema = [...notatki, ...rownolegle(notatki, LECZENIE, 2, { weight: 75.1 }, { weight: 74.8 }).flat()];
    expect(dopisek(widok(zDwiema, D.zloz([...notatki, ...rownolegle(notatki, LECZENIE, 3, { weight: 78 })[0]], []).punkty))).toEqual([false]);
  });

  // Poprzedni cykl ma własną ocenę („Analiza” → wybór cyklu), więc dopisek pyta o cykl swojego wpisu.
  it('dopisek przy wpisie zakończonego cyklu mówi o ocenie tamtego cyklu', () => {
    const POPRZEDNI = [dane('start', '2025-02-03', 0, 88, 156, { ageYears: 12 }), dane('continue', '2025-09-15', 7, 80, 158, { ageYears: 12 }), dane('end', '2025-10-06', 8, 80, 158, { ageYears: 12 })];
    const k = karta(1, { weight: 84 }, undefined, [...POPRZEDNI, ...LECZENIE]);
    expect(k.wynik, 'ocena bieżącego cyklu nie czeka').toBeNull();
    const x = k.s.wpisy.find((y) => y.brakuje.length);
    expect([x.punkt.dateISO, tytul({ wynik: k.cykl(0) }), Karta.Ob_dzPoWpisie(k.s, x)]).toEqual(['2025-09-15', 'Ocena wstrzymana — brakuje wersji wpisu z 15.09.2025', true]);
  });

  it('samo Włączenie: nie ma czego oceniać, więc nie ma też na co czekać', () => {
    const wlaczenie = LECZENIE.slice(0, 1);
    expect(karta(0, { weight: 80.2 }, { weight: 77 }, wlaczenie).wynik).toBeNull();
    expect(karta(0, { weight: 77 }, undefined, wlaczenie).wynik).toBeNull();
  });

  // Bez progu (dorosły, Wegovy) i bez Włączenia Karta podaje zmianę masy od pierwszego punktu cyklu, np. „−1,8%”.
  it('dorosły bez Włączenia: czeka też wtedy, gdy od wyboru wersji zależy, od którego i do którego punktu liczy się zmiana masy', () => {
    const lista = [['2025-06-02', 120], ['2025-09-01', 114], ['2025-11-03', 112], ['2026-02-02', 110], ['2026-05-04', 108]];
    const dorosly = lista.map(([dateISO, weight]) => dane('continue', dateISO, 0, weight, 184, { ageYears: 47 }));
    const dwaCykle = dorosly.map((d, k) => (k === 2 ? { ...d, type: 'end' } : d));
    const kontynuacja = { type: 'continue', weight: 111.8 }, zakonczenie = { type: 'end' };
    for (const [a, b] of [[kontynuacja, zakonczenie], [zakonczenie, kontynuacja]]) {
      expect(tytul(karta(2, a, b, dorosly))).toBe('Ocena wstrzymana — dwie wersje wpisu z 03.11.2025');
    }
    expect(tytul(karta(2, kontynuacja, undefined, dwaCykle))).toBe('Ocena wstrzymana — brakuje wersji wpisu z 03.11.2025');
    // Wpis zakończonego cyklu, którego druga wersja ma datę po ostatnim wpisie bieżącego.
    expect(tytul(karta(1, { dateISO: '2026-06-01', weight: 104 }, { weight: 114.2 }, dwaCykle))).toBe('Ocena wstrzymana — dwie wersje wpisu z 01.09.2025');
    expect(karta(1, { weight: 113.8 }, { weight: 114.2 }, dwaCykle).wynik).toBeNull();
  });

  it('gdy nie da się sprawdzić, czy wybór wersji zmieni ocenę — ocena czeka', () => {
    const { evaluate } = K;
    const notatki = dziennik(LECZENIE);
    const dwie = [...notatki, ...rownolegle(notatki, LECZENIE, 1, { weight: 77.4 }, { weight: 76.8 }).flat()];
    expect(widok(dwie).wynik).toBeNull();
    w.ObesityResponseCriteria = { ...K, evaluate() { throw new Error('błąd testowy'); } };
    try { expect(tytul(widok(dwie))).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026'); } finally { w.ObesityResponseCriteria = K; }
    expect(K.evaluate).toBe(evaluate);
  });

  it('dwa niepewne wpisy w oknie — Karta mówi o późniejszym', () => {
    const notatki = dziennik(LECZENIE);
    const pozniejszy = rownolegle(notatki, LECZENIE, 3, { weight: 74.1 }, { weight: 73.2 }).flat();
    const wczesniejszy = rownolegle(notatki, LECZENIE, 2, { weight: 75.1 }, { weight: 74.8 }).flat();
    for (const zmiany of [[...pozniejszy, ...wczesniejszy], [...wczesniejszy, ...pozniejszy]]) {
      const k = widok([...notatki, ...zmiany]);
      expect(k.s.konflikty).toHaveLength(2);
      expect(tytul(k)).toBe('Ocena wstrzymana — dwie wersje wpisu z 16.11.2026');
      expect(k.wynik.desc, 'po tym wyborze ocena poczeka jeszcze na drugi wpis').toMatch(/\(przycisk „Wybierz wersję”\)\.$/);
    }
  });

  // Dawny punkt bez daty: nie wiadomo, czy leży w oknie, więc każda niezgodność wstrzymuje ocenę (jak dotąd).
  it('dwie wersje dawnego punktu bez daty (karty połączone przez „Scal pacjentów”) — ocena czeka', () => {
    const { dateISO, ...bezDaty } = LECZENIE[1];
    const przeniesiony = (weight, patientId) => zapisz({ ok: true, wersje: D.planMigracji({ niezmigrowane: [{ id: '1713000000000-ab12c', punkt: { ...bezDaty, weight } }] }, patientId) }, patientId);
    const notatki = dziennik([LECZENIE[0], LECZENIE[2], LECZENIE[3]]);
    expect(widok([...notatki, ...przeniesiony(77, PID)]).wynik).toBeNull();
    const k = widok([...notatki, ...przeniesiony(77, PID), ...przeniesiony(76.8, 'fikcyjna-druga-karta')]);
    expect(k.s.konflikty).toHaveLength(1);
    expect(tytul(k)).toBe('Ocena wstrzymana — dwie wersje wpisu z dziennika');
  });

  it('okno oceny jeszcze się nie zaczęło: inny lek albo Zakończenie w drugiej wersji też zmienia odpowiedź Karty', () => {
    // Drugi wpis (4 tygodnie leczenia) bez leku, więc kryterium ChPL i termin oceny biorą się z Włączenia.
    const bezLeku = [LECZENIE[0], { ...LECZENIE[1], dateISO: '2026-05-04', ageMonths: 0, drug: '' }];
    const lek = karta(0, { drug: SAXENDA }, { weight: 79.6 }, bezLeku);
    expect([!!lek.od, tytul(lek)]).toEqual([true, 'Ocena wstrzymana — dwie wersje wpisu z 06.04.2026']);
    expect(karta(0, { weight: 80.4 }, { weight: 79.6 }, bezLeku).wynik).toBeNull();
    expect(tytul(karta(1, { type: 'end' }, { weight: 76.8 }, LECZENIE.slice(0, 2)))).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
    expect(karta(1, { weight: 77.4 }, { weight: 76.8 }, LECZENIE.slice(0, 2)).wynik).toBeNull();
  });

  it('druga wersja Kontynuacji sprzed okna jest Włączeniem: po jej wyborze zapis cyklu byłby niezgodny z regułami — ocena czeka', () => {
    const k = karta(1, { type: 'start' }, { weight: 76.8 });
    expect(k.s.punkty.map((p) => p.type)).toEqual(['start', 'continue', 'continue', 'continue']);
    expect(tytul(k)).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
  });

  // Ocena zaokrągla czas do pełnych tygodni, więc wpis sprzed daty okna (19.10) też może być oceniany.
  it('wersja dwa dni przed datą okna już wchodzi do oceny — ocena czeka; trzy tygodnie wcześniej nie', () => {
    const doOkna = LECZENIE.slice(0, 2);
    expect(tytul(karta(1, { dateISO: '2026-10-17', weight: 74.6 }, { dateISO: '2026-10-17', weight: 77 }, doOkna))).toBe('Ocena wstrzymana — dwie wersje wpisu z 17.10.2026');
    expect(karta(1, { dateISO: '2026-09-28', weight: 74.6 }, { dateISO: '2026-09-28', weight: 77 }, doOkna).wynik).toBeNull();
  });

  it('wersja po Zakończeniu otworzyłaby nowy cykl bez Włączenia — ocena czeka', () => {
    const zakonczone = [...LECZENIE.slice(0, 3), dane('end', '2026-11-16', 7, 74, 162)];
    expect(tytul(karta(1, { dateISO: '2026-11-17', weight: 74.2 }, { weight: 76.8 }, zakonczone))).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
  });

  // Dotąd: „Brak punktu „Włączenie” — dodaj punkt”, choć brakuje go tylko dlatego, że nowsza wersja jest Zakończeniem.
  it('nowsza wersja jest Zakończeniem i reszta leczenia zostaje bez Włączenia — powodem są dwie wersje, nie brak Włączenia', () => {
    const k = karta(1, { weight: 76.8 }, { type: 'end' });
    expect(k.cykle).toHaveLength(2);
    expect(k.cykle[1].start).toBeNull();
    expect(tytul(k)).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
  });

  // P-OCENA-OD-DAWKI (Z32): okno liczy się od wpisu z dawką podtrzymującą, więc wersje różne samą dawką dają inny termin oceny.
  // Dotąd dawka wpisu sprzed okna nie zmieniała niczego.
  describe('wersje różne samą dawką, sprzed okna wg schematu', () => {
    const leczenie = (...dawki) => LECZENIE.map((d, k) => ({ ...d, dose: dawki[k] }));
    const zwolna = leczenie('0,25 mg', '1,7 mg', '2,4 mg', '2,4 mg');
    const obietnica = (k) => k.wynik.desc.includes('potem ocena policzy się sama');

    it('2,4 mg albo 1,7 mg: od tego zależy, czy 12 tygodni już minęło — ocena czeka i policzy się po wyborze', () => {
      const k = karta(1, { dose: '2,4 mg' }, { dose: '1,7 mg' }, zwolna);
      expect(k.s.konflikty).toHaveLength(1);
      expect(tytul(k)).toBe('Ocena wstrzymana — dwie wersje wpisu z 10.08.2026');
      expect(k.wynik.desc).toContain('(dawka: 2,4 mg i 1,7 mg)');
      expect(obietnica(k)).toBe(true);
    });
    it('1,2 mg albo 1,7 mg przed dawką podtrzymującą: termin ten sam — ocena nie czeka', () => {
      const k = karta(1, { dose: '1,2 mg' }, { dose: '1,7 mg' }, zwolna);
      expect(k.s.konflikty).toHaveLength(1);
      expect(k.wynik).toBeNull();
    });
    it('jedna wersja nieczytelna albo z dawką, od której ocenia lekarz: ocena czeka, ale Karta nie obiecuje, że policzy się sama', () => {
      // Masa 79 kg w ostatnim wpisie: próg nieosiągnięty (przy osiągniętym „kontynuować” nie zależy od dawki).
      const slaba = (...dawki) => leczenie(...dawki).map((d, k) => (k === 3 ? { ...d, weight: 79 } : d));
      const nieczytelna = karta(1, { dose: '2,4 mg' }, { dose: 'bez zmian' }, slaba('0,25 mg', '2,4 mg', '', ''));
      expect([tytul(nieczytelna), obietnica(nieczytelna)]).toEqual(['Ocena wstrzymana — dwie wersje wpisu z 10.08.2026', false]);
      const niska = karta(1, { dose: '2,4 mg' }, { dose: '1,7 mg' }, slaba('0,25 mg', '1,7 mg', '', ''));
      expect([tytul(niska), obietnica(niska)]).toEqual(['Ocena wstrzymana — dwie wersje wpisu z 10.08.2026', false]);
      const przedOknem = karta(1, { dose: '2,4 mg' }, { dose: 'bez zmian' }, zwolna.slice(0, 2));
      expect([tytul(przedOknem), obietnica(przedOknem)]).toEqual(['Ocena wstrzymana — dwie wersje wpisu z 10.08.2026', false]);
    });
    it('w obu wersjach jeszcze za wcześnie, ale z inną datą „oceń od” — ocena czeka', () => {
      const k = karta(1, { dose: '2,4 mg' }, { dose: '1,7 mg' }, zwolna.slice(0, 3).map((d, n) => (n === 2 ? { ...d, weight: 79 } : d)));
      expect([tytul(k), obietnica(k)]).toEqual(['Ocena wstrzymana — dwie wersje wpisu z 10.08.2026', true]);
    });
    // Decyzja nr 2 („konflikt w oknie oceny wstrzymuje werdykt”) liczy okno wg schematu: data z dawki zależy od wersji do wyboru,
    // a bez dawki podtrzymującej nie ma jej wcale i czekałby każdy konflikt.
    it('okno konfliktu liczy się wg schematu, także gdy dawki podtrzymującej nie ma albo zaczęła się później', () => {
      const niskie = leczenie('0,25 mg', '1 mg', '1,7 mg', '1,7 mg');
      expect(karta(1, { weight: 77.4 }, { weight: 76.8 }, niskie).od).toBe('2026-10-19');
      expect(karta(1, { weight: 77.4 }, { weight: 76.8 }, niskie).wynik).toBeNull();
      const pozno = LECZENIE.map((d, k) => ({ ...d, dose: ['0,25 mg', '1,7 mg', '2,4 mg', '2,4 mg'][k], weight: [80, 79.5, 79.2, 79][k] }));
      expect(tytul(karta(3, { weight: 79.1 }, { weight: 78.9 }, pozno))).toBe('Ocena wstrzymana — dwie wersje wpisu z 16.11.2026');
    });
  });

  it('ta sama reguła dla wcześniejszego cyklu, oglądanego w „Analizie”', () => {
    const dwaCykle = [
      dane('start', '2025-09-01', 5, 88, 157, { ageYears: 12 }), dane('continue', '2026-01-05', 9, 84, 158, { ageYears: 12 }), dane('end', '2026-03-30', 0, 81, 159),
      ...LECZENIE,
    ];
    const start = karta(0, { weight: 88.4 }, { weight: 87 }, dwaCykle);
    expect([start.cykl(0).title, start.cykl(1)]).toEqual(['Ocena wstrzymana — dwie wersje wpisu z 01.09.2025', null]);
    const srodek = karta(1, { weight: 84.4 }, { weight: 83 }, dwaCykle);
    expect([srodek.cykl(0), srodek.cykl(1)]).toEqual([null, null]);
    const biezacy = karta(3, { weight: 80.4 }, { weight: 79 }, dwaCykle);
    expect([biezacy.cykl(0), biezacy.cykl(1).title]).toEqual([null, 'Ocena wstrzymana — dwie wersje wpisu z 06.04.2026']);
  });

  it('dwie wersje we wcześniejszym, zakończonym cyklu nie wstrzymują oceny bieżącego', () => {
    const dwaCykle = [
      dane('start', '2026-01-05', 0, 84, 159), dane('continue', '2026-02-09', 1, 83, 159), dane('end', '2026-03-02', 2, 82.5, 159),
      ...LECZENIE,
    ];
    for (const [ktory, a, b] of [[0, { weight: 84.4 }, { weight: 83.6 }], [1, { weight: 82.9 }, { weight: 83.3 }], [2, { weight: 82.1 }, { weight: 82.8 }]]) {
      const k = karta(ktory, a, b, dwaCykle);
      expect(k.s.konflikty).toHaveLength(1);
      expect(k.wynik, `wpis ${ktory}`).toBeNull();
    }
  });
});
