import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { oknoZSilnikiem } from '../support/silnik-bmi.mjs';

// P-OTYLOSC-SAXENDA-18 (Z41, przyjęte przez właściciela 2026-12-28). ChPL Saxendy ocenia dzieci i młodzież według BMI LUB Z-score BMI.
// Po 18. urodzinach Karta nie liczy zmiany bmiSDS, a dotąd przy progu BMI nieosiągniętym i tak pisała „odstawić i ponownie ocenić”.
// Teraz pisze, że zmiany bmiSDS nie policzono, i zostawia ocenę lekarzowi.
//
// Testy wołają PRAWDZIWE Kl_leczenie (wycięte z vilda_auth_ui.js) z prawdziwym modułem cykli, kryteriami ChPL i silnikiem BMI
// z prawdziwymi siatkami. Dane wyłącznie FIKCYJNE. Numery S18-…: docs/clinical/ALGORITHMS.md.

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
const bledy = [];
function srodowisko(nad) {
  const w = { document: doc, ...nad };
  loadBrowserScript('vilda_cykle_leczenia.js', w); // + obesity_response_criteria.js (zależność)
  loadBrowserScript('vilda_ds_source.js', w); // populacja BMI-SDS z rekordu pacjenta Karty
  return new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn Kl_leczenie;`)(w, () => null, (g, b) => bledy.push(`${g}: ${b && b.message}`), () => {});
}
const Z_SILNIKIEM = srodowisko({ VildaBmi: oknoZSilnikiem().VildaBmi }), BEZ_SILNIKA = srodowisko({});
const tekst = (el) => (el ? el.textContent : null);

function karta(punkty, { plec = 'F', Kl = Z_SILNIKIEM } = {}) {
  bledy.length = 0;
  const r = Kl({ patientId: 'pacjent-fikcyjny', rekord: { obesityTherapyPoints: punkty }, populacja: 'OGOLNA', plec, zaawansowane: {}, siatka: null, notatki: [], user: {}, zakladka: '<span></span>', dzis: punkty[punkty.length - 1].dateISO });
  expect(bledy, 'Karta nie zgłasza błędów rysunku').toEqual([]);
  const pole = r.tresc.querySelector('.vilda-oba-verdict');
  return {
    tytul: tekst(r.tresc.querySelector('.vilda-oba-vt')),
    pigulka: tekst(r.paski.children[0].querySelector('.vilda-kl-pigulka')),
    opis: tekst(r.tresc.querySelector('.vilda-oba-vd')),
    linia: tekst(r.tresc.querySelector('.vilda-ko-werdykt')),
    kolor: ['good', 'bad', 'wait'].filter((c) => pole.className.split(' ').includes(c)).join(),
  };
}

const SAXENDA = 'Saxenda (liraglutyd) – s.c. 1×/dobę', WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
/** Cykl z wpisów [data, dawka, masa, typ?, nadpisane pola?]. `wiek` — miesiące przy Włączeniu w styczniu 2026. */
const cykl = (wiek, wpisy, drug = SAXENDA) => wpisy.map(([dateISO, dose, weight, type, nad], j) => {
  const m = wiek + Number(dateISO.slice(5, 7)) - 1;
  return { id: `s18-${j}`, type: type || (j ? 'continue' : 'start'), dateISO, ageYears: Math.floor(m / 12), ageMonths: m % 12, weight, height: 165, drug, substance: '', dose, comment: '', ...nad };
});
const START = [['2026-01-05', '0,6 mg', 100], ['2026-02-02', '3,0 mg', 99]];
/** Wizyta 04.05.2026, po pełnych 12 tygodniach 3,0 mg (27.04.2026), i to, co po niej. */
const ocena = (kg, dawka = '3,0 mg', typ, ...dalej) => [...START, ['2026-05-04', dawka, kg, typ], ...dalej];
const PRZED = 211, PO = 212; // przy Włączeniu 17 l. 7 i 8 mies., czyli na wizycie w maju 17 l. 11 mies. i 18 l. 0 mies.

const NOWY = 'Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz';
const ZSCORE = 'ChPL: BMI lub Z-score BMI o ≥ 4%. Procent Z-score jest mylący przy wartościach bliskich zera, więc aplikacja go nie rozstrzyga — decyzja lekarza.';
const REGULA = 'redukcja BMI lub Z-score BMI o ≥4% po 12 tyg. dawki 3,0 mg/d (lub maks. tolerowanej) — inaczej odstawić i ponownie ocenić.';
const ODSTAWIC = 'Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić';
const KONTYNUOWAC = 'Odpowiedź wystarczająca — kontynuować leczenie';

describe('P-OTYLOSC-SAXENDA-18: próg BMI nieosiągnięty, a zmiany bmiSDS po 18. urodzinach nie policzono', () => {
  it('S18-1: ten sam przebieg w wieku 17 l. 11 mies. i 18 l. 0 mies.', () => {
    const przed = karta(cykl(PRZED, ocena(97))), po = karta(cykl(PO, ocena(97)));
    expect(przed.tytul).toBe('Próg BMI (%) nieosiągnięty, ale bmiSDS spada — ocena kliniczna (ChPL: „BMI lub BMI z-score”)');
    expect(przed.pigulka).toBeNull();
    expect(przed.opis).toMatch(/^BMI: −3,0% po 13 tyg\. stosowania dawki podtrzymującej · ΔbmiSDS −0,\d\d\. ChPL: /);
    expect(po).toMatchObject({ tytul: NOWY, pigulka: '⚖️ ocenia lekarz', kolor: 'wait',
      opis: `BMI: −3,0% po 13 tyg. stosowania dawki podtrzymującej. ${ZSCORE} Próg (Saxenda 12–17 l.): ${REGULA}` });
    expect(po.linia.startsWith(`⚖️${NOWY}BMI: −3,0% po 13 tyg.`), po.linia).toBe(true);
  });

  it('S18-2: BMI wzrosło — przed 18. urodzinami „odstawić” jak dotąd, po nich „ocenia lekarz”', () => {
    expect(karta(cykl(PRZED, ocena(101)))).toMatchObject({ tytul: ODSTAWIC, kolor: 'bad' });
    const po = karta(cykl(PO, ocena(101)));
    expect(po).toMatchObject({ tytul: NOWY, kolor: 'wait' });
    expect(po.opis).toMatch(/^BMI: \+1,0% po 13 tyg\./);
  });

  it('S18-3: próg osiągnięty samym BMI — „kontynuować” przed i po 18. urodzinach; granica 4%', () => {
    for (const wiek of [PRZED, PO]) for (const kg of [96, 95.5]) expect(karta(cykl(wiek, ocena(kg)))).toMatchObject({ tytul: KONTYNUOWAC, pigulka: '✓ kontynuować leczenie', kolor: 'good' });
    expect(karta(cykl(PO, ocena(96.1))).tytul).toBe(NOWY);
  });

  it('S18-4: leczenie od 11 lat trwające po 18. urodzinach — ten sam tytuł, opis z grupy 6–11 lat', () => {
    const punkty = cykl(PO, ocena(97));
    Object.assign(punkty[0], { ageYears: 11, ageMonths: 6 });
    const k = karta(punkty);
    expect(k.tytul).toBe(NOWY);
    expect(k.opis).toContain('Próg (Saxenda 6–11 l. (UE/EMA)): ');
  });

  it('S18-5: ocena z wcześniejszej wizyty ze wzrostem — liczy się wiek na tej wizycie, a nie na ostatniej', () => {
    const bezWzrostu = ['2026-06-01', '3,0 mg', 97, 'continue', { height: null }];
    const przed = karta(cykl(PRZED, ocena(97, '3,0 mg', 'continue', bezWzrostu)));
    expect(przed.tytul).toContain('ale bmiSDS spada — ocena kliniczna');
    const po = karta(cykl(PO, ocena(97, '3,0 mg', 'continue', bezWzrostu)));
    expect(po.tytul).toBe(NOWY);
    expect(po.opis).toMatch(/Ocena z wpisu 04\.05\.2026 — ostatniego ze wzrostem; nowsze wpisy nie mają wzrostu\.$/);
  });

  // Przed 18. urodzinami bmiSDS brakuje tylko wtedy, gdy nie ma silnika BMI albo wieku na wizycie. Tych przypadków zgoda nie obejmuje.
  it('S18-6: brak bmiSDS przed 18. urodzinami — bez zmian „odstawić”; bez płci silnik liczy jak dla dziewczynki', () => {
    expect(karta(cykl(PRZED, ocena(97)), { Kl: BEZ_SILNIKA })).toMatchObject({ tytul: ODSTAWIC, pigulka: '✗ wg ChPL odstawić i ponownie ocenić' });
    const bezWieku = cykl(168, ocena(97));
    Object.assign(bezWieku[2], { ageYears: 0, ageMonths: 0 });
    expect(karta(bezWieku).tytul).toBe(ODSTAWIC);
    expect(karta(cykl(PRZED, ocena(97)), { plec: null })).toEqual(karta(cykl(PRZED, ocena(97))));
    expect(karta(cykl(PO, ocena(97)), { plec: null }).tytul).toBe(NOWY);
  });
});

describe('P-OTYLOSC-SAXENDA-18: przerwa, zmniejszona dawka i cykl zakończony', () => {
  const NIE_POLICZONO = `BMI −3,0% (wpis z 04.05.2026), próg 4% BMI nieosiągnięty, a zmiany bmiSDS nie policzono. ${ZSCORE}`;
  it('S18-7: „0 mg” na wizycie oceny — nowy tytuł; na następnej wizycie tytuł przerwy z wynikiem pełnych 12 tygodni', () => {
    expect(karta(cykl(PO, ocena(97, '0 mg')))).toMatchObject({ tytul: NOWY, pigulka: '⚖️ ocenia lekarz' });
    const k = karta(cykl(PO, ocena(97, '0 mg', 'continue', ['2026-06-01', 'odstawiono', 97])));
    expect(k).toMatchObject({ tytul: 'Leczenie przerwano po pełnych 12 tyg. — ocenia lekarz', pigulka: '⚖️ przerwa — ocenia lekarz' });
    expect(k.opis).toContain(NIE_POLICZONO);
  });

  it('S18-8: przerwa z progiem osiągniętym — tytuł z P-OTYLOSC-PRZERWA', () => {
    expect(karta(cykl(PO, ocena(95.5, '0 mg'))).tytul).toBe('Próg osiągnięty, leczenie przerwane — ocenia lekarz');
  });

  it('S18-9: dawka zmniejszona po pełnych 12 tygodniach i dawka, której nie osiągnięto — bez zmian', () => {
    const k = karta(cykl(PO, ocena(97, '2,4 mg', 'continue', ['2026-06-01', '2,4 mg', 97])));
    expect(k.tytul).toBe('Dawkę 3,0 mg zmniejszono — ocenia lekarz');
    expect(k.opis).toContain(NIE_POLICZONO);
    const niska = karta(cykl(PO, [START[0], ['2026-02-02', '1,8 mg', 99], ['2026-05-04', '1,8 mg', 97]]));
    expect(niska.tytul).toBe('Dawki 3,0 mg nie osiągnięto — ocenia lekarz');
    expect(niska.opis).toContain('gdy ani BMI, ani Z-score BMI nie spadły o co najmniej 4%.');
  });

  it('S18-10: cykl zakończony — nie „odpowiedź była niewystarczająca”, bez pigułki', () => {
    const k = karta(cykl(PO, ocena(97, '3,0 mg', 'end')));
    expect(k).toMatchObject({ tytul: NOWY, pigulka: null, kolor: 'wait' });
    expect(k.opis).toMatch(/^Cykl zakończony 04\.05\.2026 — ocena na dzień Zakończenia, bez zaleceń na dziś\. BMI: −3,0% po 13 tyg\./);
    expect(karta(cykl(PRZED, ocena(101, '3,0 mg', 'end'))).tytul).toBe('Cykl zakończony — odpowiedź była niewystarczająca wg ChPL');
    const poPrzerwie = karta(cykl(PO, ocena(97, '0 mg', 'continue', ['2026-06-01', '', 97, 'end'])));
    expect(poPrzerwie.tytul).toBe('Cykl zakończony — leczenie przerwano po pełnych 12 tyg.');
    expect(poPrzerwie.opis).toContain(NIE_POLICZONO);
  });

  it('S18-11: żaden tytuł ani pigułka po 18. urodzinach nie mówi „odstawić” ani „niewystarczająca” — każda dawka, masa i rodzaj wizyty', () => {
    let nowych = 0;
    for (const dawka of ['3,0 mg', '0 mg', 'odstawiono', '0 tabl.', '2,4 mg', '', '30 mg'])
      for (const kg of [90, 95.5, 96, 97, 99, 101])
        for (const typ of ['continue', 'end'])
          for (const druga of [null, '3,0 mg', '0 mg', '2,4 mg', '']) {
            const dalej = druga == null ? [] : [['2026-06-08', druga, kg, typ]];
            const k = karta(cykl(PO, ocena(kg, dawka, druga == null ? typ : 'continue', ...dalej)));
            expect(`${k.tytul} ${k.pigulka}`, `${dawka}, ${kg} kg, ${typ}, ${druga}`).not.toMatch(/odstawić|niewystarczając/);
            expect(k.opis).not.toContain('ChPL każe wtedy przerwać leczenie');
            if (k.tytul === NOWY) nowych += 1;
          }
    expect(nowych).toBeGreaterThan(20);
  });
});

describe('P-OTYLOSC-SAXENDA-18: kogo zmiana nie dotyczy', () => {
  it('S18-12: Saxenda włączona po 18. urodzinach — 5% masy, „odstawić”', () => {
    for (const wiek of [216, 480]) expect(karta(cykl(wiek, ocena(97)))).toMatchObject({ tytul: 'Odpowiedź niewystarczająca — wg ChPL odstawić', kolor: 'bad' });
  });

  it('S18-13: Wegovy włączone przed 18. urodzinami ma w ChPL samo BMI — „odstawić i ponownie ocenić” przed i po nich', () => {
    const wpisy = [['2026-01-05', '0,25 mg', 100], ['2026-04-27', '2,4 mg', 98], ['2026-07-27', '2,4 mg', 97]];
    for (const wiek of [180, 209, 210]) expect(karta(cykl(wiek, wpisy, WEGOVY)), `${wiek} mies.`).toMatchObject({ tytul: ODSTAWIC, pigulka: '✗ wg ChPL odstawić i ponownie ocenić', kolor: 'bad' });
  });
});
