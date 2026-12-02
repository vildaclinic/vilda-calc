import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { afterAll, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-DO-KARTY, etap 2, krok 3 — daty kontroli. Kalendarz dni wolnych i reguły proponowanej daty kontroli karty
// GH/IGF-1 przeszły do VildaGhDaty (sekcja w vilda_gh_dawka_dane.js). Test różnicowy: prawdziwy moduł produkcyjny
// kontra wyrocznia — funkcje dat wycięte dosłownie z gh_igf_therapy.js sprzed zmiany
// (tests/fixtures/gh-daty-kontroli-przed.txt), wykonane w vm z podstawionym „dziś” (new Date() bez argumentów).
// Każdy dzień 2020–2040, o 13:37, a co 7. dzień także tuż po północy i tuż przed nią; strefy UTC i Europe/Warsaw
// (zmiana czasu). Całą kartę end-to-end sprawdza siatka kalkulatora (81 przypadków dat).

const w = {};
loadBrowserScript('vilda_gh_dawka_dane.js', w);
const D = w.VildaGhDaty;

const WYROCZNIA = readFileSync(new URL('../fixtures/gh-daty-kontroli-przed.txt', import.meta.url), 'utf8');
const ctx = vm.createContext({ Math, __teraz: 0 });
vm.runInContext(`
  const PrawdziwaData = globalThis.Date;
  class Date extends PrawdziwaData { constructor(...a) { if (a.length === 0) super(__teraz); else super(...a); } }
  ${WYROCZNIA}
  this.O = { easterDate, getPolishHolidays, isWorkingDay, findGhControlDate, findSomatrogonDates,
    findFirstInjectionStartForManual, staraKopiaIncrelex, staraKopiaGhCodziennie };
`, ctx);
const O = ctx.O;

const klucz = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const DNI = [90, 180, 87, 365];
const TZ_PRZED = process.env.TZ;
afterAll(() => { if (TZ_PRZED === undefined) delete process.env.TZ; else process.env.TZ = TZ_PRZED; });

function porownajDzien(teraz, roznice) {
  ctx.__teraz = teraz.getTime();
  const dzis = new Date(teraz.getTime());
  const opis = `${teraz.toString()}`;
  for (const dni of DNI) {
    // Trzy dawne kopie reguły dnia roboczego: findGhControlDate i dwie pętle z buildGhRecommendation.
    const b = klucz(D.kontrolaCodzienna(dzis, dni));
    for (const [nazwa, f] of [['GH', O.findGhControlDate], ['Increlex', O.staraKopiaIncrelex], ['GH zalecenia', O.staraKopiaGhCodziennie]]) {
      const a = klucz(f(dni));
      if (a !== b) roznice.push(`${opis} ${nazwa} ${dni}: ${a} ≠ ${b}`);
    }
    const n1 = O.findSomatrogonDates(dni), n2 = D.datyNgenla(dzis, dni);
    const x = klucz(n1.startDate) + '/' + klucz(n1.controlDate), y = klucz(n2.startDate) + '/' + klucz(n2.controlDate);
    if (x !== y) roznice.push(`${opis} Ngenla ${dni}: ${x} ≠ ${y}`);
  }
  // Ustalona data kontroli: przeszłość, dziś, 1–3 dni (przed dobą kontroli) i wszystkie reszty z dzielenia przez 7.
  for (const k of [-10, 0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 95, 184]) {
    const ctrl = new Date(teraz.getFullYear(), teraz.getMonth(), teraz.getDate() + k);
    const a = klucz(O.findFirstInjectionStartForManual(ctrl)), b = klucz(D.startNgenlaDlaUstalonejKontroli(dzis, ctrl));
    if (a !== b) roznice.push(`${opis} Ngenla ustalona +${k}: ${a} ≠ ${b}`);
  }
  const a = O.isWorkingDay(dzis), b = D.czyRoboczy(dzis);
  if (a !== b) roznice.push(`${opis} dzień roboczy: ${a} ≠ ${b}`);
}

describe('VildaGhDaty = dawne funkcje dat karty GH/IGF-1, dzień po dniu', () => {
  it('dni wolne 2000–2100: te same daty w tej samej kolejności (z Wigilią od 2025)', () => {
    for (let rok = 2000; rok <= 2100; rok++) {
      expect(D.swieta(rok).map(klucz), String(rok)).toEqual(O.getPolishHolidays(rok).map(klucz));
      expect(klucz(D.wielkanoc(rok))).toBe(klucz(O.easterDate(rok)));
    }
    expect(D.swieta(2024).map(klucz)).not.toContain('2024-12-24');
    expect(D.swieta(2025).map(klucz)).toContain('2025-12-24');
  });

  for (const tz of ['UTC', 'Europe/Warsaw']) {
    it(`${tz}: każdy dzień 2020–2040 — kontrola GH/Increlex, daty Ngenla i start przy ustalonej kontroli`, () => {
      process.env.TZ = tz;
      const roznice = [];
      let n = 0;
      for (let d = new Date(2020, 0, 1); d.getFullYear() <= 2040; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
        porownajDzien(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 13, 37, 0), roznice);
        if (n % 7 === 0) {
          porownajDzien(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 30), roznice);
          porownajDzien(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 30), roznice);
        }
        n++;
      }
      expect(n).toBe(7671);
      expect(roznice.slice(0, 10), `${roznice.length} różnic`).toEqual([]);
    }, 120_000);
  }

  it('własności niezależne od wyroczni (Europe/Warsaw, każdy dzień 2020–2040): Ngenla i ciągi dni wolnych', () => {
    process.env.TZ = 'Europe/Warsaw';
    const bledy = [];
    for (let d = new Date(2020, 0, 1); d.getFullYear() <= 2040; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const dzis = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 13, 37);
      for (const dni of [90, 180]) {
        const { startDate, controlDate } = D.datyNgenla(dzis, dni);
        const odDzis = Math.round((startDate - d) / 864e5);
        const oczekiwanaKontrola = klucz(D.dodajDni(startDate, 7 * (Math.ceil(dni / 7) - 1) + D.NGENLA.dobaKontroli));
        if (odDzis < 0 || odDzis > 6) bledy.push(`${klucz(d)} ${dni}: start ${odDzis} dni od dziś`);
        if (klucz(controlDate) !== oczekiwanaKontrola) bledy.push(`${klucz(d)} ${dni}: kontrola nie w dobie kontroli`);
        if (!D.czyRoboczy(controlDate)) bledy.push(`${klucz(d)} ${dni}: kontrola w dzień wolny`);
      }
    }
    expect(bledy.slice(0, 10), `${bledy.length} błędów`).toEqual([]);
    // Najdłuższy ciąg dni wolnych pod rząd (2000–2100). Przy ≤ 5 promień 7 dni w najblizszyRoboczy i ścieżka
    // rezerwowa datyNgenla nie są osiągane; zmiana kalendarza, która to zmieni, ma być świadomą decyzją.
    let ciag = 0, najdluzszy = 0;
    for (let d = new Date(2000, 0, 1); d.getFullYear() <= 2100; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      ciag = D.czyRoboczy(d) ? 0 : ciag + 1;
      najdluzszy = Math.max(najdluzszy, ciag);
    }
    expect(najdluzszy).toBeLessThanOrEqual(5);
  }, 120_000);

  it('porównanie wykrywa zmianę (kontrola dodatnia: GH +91 zamiast +90 daje różnice)', () => {
    process.env.TZ = 'Europe/Warsaw';
    let rozne = 0;
    for (let i = 0; i < 60; i++) {
      const teraz = new Date(2026, 0, 1 + i, 13, 37);
      ctx.__teraz = teraz.getTime();
      if (klucz(O.findGhControlDate(90)) !== klucz(D.kontrolaCodzienna(teraz, 91))) rozne++;
    }
    expect(rozne).toBeGreaterThan(30);
  });

  it('przypadki „wejście → oczekiwany wynik” (Europe/Warsaw)', () => {
    process.env.TZ = 'Europe/Warsaw';
    // Dziś 02.12.2026 (środa) + 90 dni = 02.03.2027 (wtorek, roboczy).
    expect(klucz(D.kontrolaCodzienna(new Date(2026, 11, 2, 10, 0), 90))).toBe('2027-3-2');
    // Dziś 01.02.2027 + 90 dni = 02.05.2027 (niedziela) → 30.04.2027 (piątek; 1 i 3 maja wolne, 2 maja niedziela).
    expect(klucz(D.kontrolaCodzienna(new Date(2027, 1, 1, 10, 0), 90))).toBe('2027-4-30');
    // Ngenla 24 mg, dziś 02.12.2026, 90 dni: start 07.12.2026 (poniedziałek), kontrola 05.03.2027 (piątek) — 4 dni po
    // ostatniej iniekcji (poniedziałek 01.03.2027; dzień iniekcji liczony jako 0).
    const n = D.datyNgenla(new Date(2026, 11, 2, 10, 0), 90);
    expect([klucz(n.startDate), klucz(n.controlDate)]).toEqual(['2026-12-7', '2027-3-5']);
    // Ustalona kontrola za 2 dni (04.12.2026): pierwsza iniekcja 07.12.2026 — ostatnia w cyklu wypada 4 dni przed
    // kontrolą (30.11 → 04.12), następna zgodna z cyklem iniekcja to 07.12.
    expect(klucz(D.startNgenlaDlaUstalonejKontroli(new Date(2026, 11, 2, 10, 0), new Date(2026, 11, 4)))).toBe('2026-12-7');
    expect(D.NGENLA.dobaKontroli).toBe(4);
    expect(D.NGENLA.zrodloDobyKontroli).toMatch(/do uzupełnienia przez właściciela/);
  });
});

describe('gh_igf_therapy.js liczy daty modułem', () => {
  const karta = readFileSync(new URL('../../gh_igf_therapy.js', import.meta.url), 'utf8');
  it('bez własnego kalendarza i pętli dnia roboczego; „dziś” = new Date()', () => {
    for (const s of ['function easterDate', 'function getPolishHolidays', 'function isWeekend', 'holidays.push(',
      'function findStartForManual', 'diffDays - 4']) expect(karta, s).not.toContain(s);
    expect(karta).toContain('return daty().kontrolaCodzienna(new Date(), days);');
    expect(karta).toContain('return daty().datyNgenla(new Date(), days);');
    expect(karta).toContain('return daty().startNgenlaDlaUstalonejKontroli(new Date(), ctrlDate);');
    expect(karta).toContain('&& daty() != null && terminarz() != null;');
  });
});
