import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { oknoZSilnikiem } from '../support/silnik-bmi.mjs';

// P-OTYLOSC-OCENIA-LEKARZ (Z44 a, d; Z46; przyjęte przez właściciela 2026-12-30): kiedy Karta nie pisze ani „kontynuować leczenie”, ani „odstawić”.
// Prawdziwe Kl_leczenie z vilda_auth_ui.js, moduł cykli, kryteria ChPL i silnik BMI z siatkami. Dane wyłącznie FIKCYJNE. Numery OL-…: ALGORITHMS.md.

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
function srodowisko(nad, zRozpoznaniami = true) {
  const w = { document: doc, ...nad };
  loadBrowserScript('vilda_cykle_leczenia.js', w); // + obesity_response_criteria.js (zależność)
  if (zRozpoznaniami) loadBrowserScript('vilda_ds_source.js', w); // populacja BMI-SDS z rekordu pacjenta Karty
  return new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn Kl_leczenie;`)(w, () => null, (g, b) => bledy.push(`${g}: ${b && b.message}`), () => {});
}
const Z_SILNIKIEM = srodowisko({ VildaBmi: oknoZSilnikiem().VildaBmi }), INNA_STRONA = srodowisko({ VildaBmi: oknoZSilnikiem().VildaBmi }, false); // Terminarz, Notatki, Ustawienia: bez vilda_ds_source.js
const tekst = (el) => (el ? el.textContent : null);

function karta(punkty, { plec = 'F', Kl = Z_SILNIKIEM, populacja = Kl === INNA_STRONA ? null : 'OGOLNA' } = {}) { // populacja: Ob_populacja Karty; null bez vilda_ds_source.js
  bledy.length = 0;
  const r = Kl({ patientId: 'pacjent-fikcyjny', populacja, rekord: { obesityTherapyPoints: punkty }, plec, zaawansowane: {}, siatka: null, notatki: [], user: {}, zakladka: '<span></span>', dzis: punkty[punkty.length - 1].dateISO });
  expect(bledy, 'Karta nie zgłasza błędów rysunku').toEqual([]);
  const pole = r.tresc.querySelector('.vilda-oba-verdict');
  return {
    tytul: tekst(r.tresc.querySelector('.vilda-oba-vt')),
    pigulka: tekst(r.paski.children[0].querySelector('.vilda-kl-pigulka')),
    opis: tekst(r.tresc.querySelector('.vilda-oba-vd')),
    kafle: tekst(r.tresc),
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

const NIE_POLICZONO = 'Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz', LEKARZ = '⚖️ ocenia lekarz';
const KLINICZNA = 'Próg BMI (%) nieosiągnięty, ale bmiSDS spada — ocena kliniczna (ChPL: „BMI lub BMI z-score”)';
const ODSTAWIC = 'Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić', KONTYNUOWAC = 'Odpowiedź wystarczająca — kontynuować leczenie';
const PRZERWA_NIE = 'Próg nieosiągnięty, leczenie przerwane — ocenia lekarz', NIEODCZYTANA = 'Nie odczytano dawki — ocenia lekarz';
const L14 = 168, L40 = 480, SPOSOB = 'Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.';
const WEG = (dawka, kg) => cykl(164, [['2026-01-05', '0,25 mg', 100], ['2026-04-27', '2,4 mg', 99], ['2026-07-27', dawka, kg]], WEGOVY);
const MYS = (dawka, kg) => cykl(L40, [['2026-01-05', '1 tabl.', 100], ['2026-02-02', '4 tabl.', 99], ['2026-05-04', dawka, kg]], 'Mysimba (naltrekson/bupropion) – p.o.');

describe('P-OTYLOSC-OCENIA-LEKARZ: zmiany bmiSDS nie policzono (Saxenda 6–17 l.)', () => {
  it('OL-1: Karta na stronie bez modułu rozpoznań — „ocenia lekarz” i skąd wziąć wynik; w Gabinecie „ocena kliniczna”', () => {
    expect(karta(cykl(L14, ocena(97))).tytul).toBe(KLINICZNA);
    const k = karta(cykl(L14, ocena(97)), { Kl: INNA_STRONA });
    expect(k).toMatchObject({ tytul: NIE_POLICZONO, pigulka: LEKARZ, kolor: 'wait' });
    expect(k.opis).toMatch(/^BMI: −3,0% po 13 tyg\. stosowania dawki podtrzymującej\. Na tej stronie aplikacja nie liczy bmiSDS\. Otwórz Kartę w Gabinecie\. ChPL: /);
    expect(k.linia).toContain('Otwórz Kartę w Gabinecie.');
    expect(k.linia).not.toContain('Procent Z-score');
  });

  it('OL-2: wpis bez wieku', () => {
    const wpisy = cykl(L14, ocena(97));
    Object.assign(wpisy[2], { ageYears: 0, ageMonths: 0 });
    const k = karta(wpisy);
    expect(k.tytul).toBe(NIE_POLICZONO);
    expect(k.opis).toContain(' Wpis z 04.05.2026 nie ma wieku pacjenta, więc aplikacja nie liczy bmiSDS. ChPL: ');
  });

  it('OL-3: bez płci — nie jak dziewczynka, tylko „ocenia lekarz” i prośba o płeć', () => {
    const wpisy = cykl(L14, ocena(99));
    expect(karta(wpisy, { plec: 'F' }).tytul).toBe(KLINICZNA);
    expect(karta(wpisy, { plec: 'M' }).tytul).toBe(ODSTAWIC);
    for (const plec of ['', null, 'nieznana']) {
      const k = karta(wpisy, { plec });
      expect(k, String(plec)).toMatchObject({ tytul: NIE_POLICZONO, pigulka: LEKARZ });
      expect(k.opis).toContain(' W kartotece nie ma płci, więc aplikacja nie liczy bmiSDS. Uzupełnij płeć w kartotece. ChPL: ');
      expect(k.linia).toContain('Uzupełnij płeć w kartotece.');
      expect(k.kafle).not.toMatch(/ΔbmiSDS|bmiSDS [+−]|Odpowiedź \(ΔBMI-SDS\)/);
    }
    for (const plec of ['K', 'k', 'kobieta', 'dziewczynka']) expect(karta(wpisy, { plec }), plec).toEqual(karta(wpisy, { plec: 'F' }));
    for (const plec of ['m', 'chłopiec']) expect(karta(wpisy, { plec }), plec).toEqual(karta(wpisy, { plec: 'M' }));
  });

  it('OL-3a: zakończony cykl — ten sam tytuł i powód, bez pigułki i bez rady', () => {
    for (const [o, powod] of [[{ plec: '' }, 'W kartotece nie ma płci, więc'], [{ Kl: INNA_STRONA }, 'Na tej stronie']]) {
      const k = karta(cykl(L14, ocena(97, '3,0 mg', 'end')), o);
      expect(k).toMatchObject({ tytul: NIE_POLICZONO, pigulka: null });
      expect(k.opis).toContain(` ${powod} aplikacja nie liczy bmiSDS. ChPL: `);
      expect(k.opis + k.linia).not.toMatch(/Uzupełnij|Otwórz/);
    }
  });

  it('OL-4: próg osiągnięty samym BMI — „kontynuować”, także bez płci i na innej stronie', () => {
    expect(karta(cykl(L14, ocena(95)), { plec: '' }).tytul).toBe(KONTYNUOWAC);
    expect(karta(cykl(L14, ocena(95)), { Kl: INNA_STRONA }).tytul).toBe(KONTYNUOWAC);
  });

  it('OL-5: niższa dawka — opis mówi, że zmiany bmiSDS nie policzono; z bmiSDS bez zmian', () => {
    const NISKA = [['2026-01-05', '0,6 mg', 100], ['2026-02-02', '1,8 mg', 99], ['2026-05-04', '1,8 mg', 97]];
    const po = karta(cykl(212, NISKA));
    expect(po.tytul).toBe('Dawki 3,0 mg nie osiągnięto — ocenia lekarz');
    expect(po.opis).toMatch(/^Dawka 1,8 mg we wpisach od 02\.02\.2026 \(13 tyg\.\), BMI −3,0%, zmiany bmiSDS nie policzono\. Jeśli /);
    expect(karta(cykl(L14, NISKA)).opis).toMatch(/BMI −3,0%, ΔbmiSDS −0,\d\d\. /);
  });
});

describe('P-OTYLOSC-OCENIA-LEKARZ: przerwa wpisana na wizycie oceny', () => {
  it('OL-6: Wegovy 13–14 l. i Saxenda, próg nieosiągnięty', () => {
    expect(karta(WEG('2,4 mg', 98)).tytul).toBe(ODSTAWIC);
    for (const zapis of ['0 mg', 'odstawiono', '0 tabl.']) for (const [wpisy, data] of [[WEG(zapis, 98), '27.07.2026'], [cykl(L14, ocena(102, zapis)), '04.05.2026'], [cykl(L40, ocena(98, zapis)), '04.05.2026']]) {
      const k = karta(wpisy);
      expect(k, zapis).toMatchObject({ tytul: PRZERWA_NIE, pigulka: '⚖️ przerwa — ocenia lekarz', kolor: 'wait' });
      expect(k.opis.endsWith(` Leczenie przerwane we wpisach od ${data}.`), k.opis).toBe(true);
    }
  });

  it('OL-7: przerwa i brak bmiSDS razem — tytuł o bmiSDS, zdanie o przerwie; Zakończenie z „0 mg” jak dotąd', () => {
    const k = karta(cykl(L14, ocena(98, '0 mg')), { plec: '' });
    expect(k.tytul).toBe(NIE_POLICZONO);
    expect(k.opis.endsWith(' Leczenie przerwane we wpisach od 04.05.2026.'), k.opis).toBe(true);
    expect(karta(cykl(L40, ocena(98, '0 mg', 'end'))).tytul).toBe('Cykl zakończony — odpowiedź była niewystarczająca wg ChPL');
  });
});

describe('P-OTYLOSC-OCENIA-LEKARZ: ostatniej dawki nie odczytano', () => {
  const ZAPISY = ['lek odstawiono', '0 mg (przerwa)', 'przerwa', 'nie przyjmuje', 'odstawiono 22.06', 'bez zmian'];
  it.each(ZAPISY)('OL-8: „%s” — ani „kontynuować”, ani „odstawić” przy każdym leku', (zapis) => {
    for (const wpisy of [cykl(L14, ocena(90, zapis)), cykl(L14, ocena(102, zapis)), cykl(L40, ocena(90, zapis)), cykl(L40, ocena(98, zapis)), WEG(zapis, 90), WEG(zapis, 98), MYS(zapis, 90), MYS(zapis, 98)]) {
      const k = karta(wpisy), data = wpisy[2].dateISO.split('-').reverse().join('.');
      expect(k, JSON.stringify(wpisy[2])).toMatchObject({ tytul: NIEODCZYTANA, pigulka: LEKARZ, kolor: 'wait' });
      expect(k.opis.endsWith(` Nie odczytano dawki „${zapis}” z wpisu ${data}. ${SPOSOB}`), k.opis).toBe(true);
      expect(k.linia).toContain(SPOSOB);
    }
  });

  it('OL-9: puste pole po takim zapisie nic nie zmienia; późniejsza zwykła dawka przywraca ocenę', () => {
    const dalej = (d) => karta(cykl(L40, [['2026-01-05', '1 tabl.', 100], ['2026-02-02', '4 tabl.', 99], ['2026-05-04', 'lek odstawiono', 90], ['2026-06-08', d, 90]], 'Mysimba (naltrekson/bupropion) – p.o.'));
    expect(dalej('').tytul).toBe(NIEODCZYTANA);
    expect(dalej('4 tabl.').tytul).toBe(KONTYNUOWAC);
  });

  it('OL-10: tabletki Mysimby to zwykły zapis; puste pole, „30 mg” i Zakończenie — jak dotąd', () => {
    for (const d of ['4 tabl.', '2 tabl. rano + 2 tabl. wieczorem', '2x2', '8/90 mg 2 tabl. 2×/dobę', '']) expect(karta(MYS(d, 90)).tytul, d).toBe(KONTYNUOWAC);
    expect(karta(MYS('2 tabl. rano + 1 tabl. wieczorem', 98)).tytul).toBe('Odpowiedź niewystarczająca — wg ChPL odstawić');
    for (const d of ['', '30 mg']) expect(karta(cykl(L40, ocena(90, d))).tytul, d).toBe(KONTYNUOWAC);
    expect(karta(cykl(L40, ocena(90, 'lek odstawiono', 'end'))).tytul).toBe('Cykl zakończony — odpowiedź była wystarczająca wg ChPL');
  });

  it('OL-11: Saxenda bez bmiSDS i z nieodczytaną dawką — tytuł o bmiSDS, zdanie o dawce', () => {
    const k = karta(cykl(L14, ocena(98, 'przerwa')), { plec: '' });
    expect(k.tytul).toBe(NIE_POLICZONO);
    expect(k.opis).toContain('Nie odczytano dawki „przerwa” z wpisu 04.05.2026.');
  });
});
