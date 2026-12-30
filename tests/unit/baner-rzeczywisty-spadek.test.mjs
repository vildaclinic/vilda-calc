import { afterAll, describe, expect, it } from 'vitest';
import { kartaSpozycia, przywrocGlobalne } from '../support/karta-spozycia.mjs';

// P-BANER-RZECZYWISTY-SPADEK (decyzja właściciela 2026-12-29): powód w banerze podaje zmierzony ubytek i czas między
// pomiarami, a nie „≥ 20% w 6 mies.” przeliczone z tempa. Progi i poziom ostrzeżenia bez zmian. Prawdziwe moduły, dane fikcyjne.
const { win } = kartaSpozycia({ pro: true });
afterAll(przywrocGlobalne);

/** Ryzyko dziecka: [wiek w mies., wzrost, masa przedtem, masa teraz, odstęp w mies.]. */
const ryzyko = ([m, heightCm, przed, teraz, mies], historia = [{ ageMonths: m - mies, weight: przed }, { ageMonths: m, weight: teraz }]) =>
  win.detectAnRisk({ ageYears: Math.floor(m / 12), ageMonthsOpt: m % 12, sex: 'M', heightCm, weightKg: teraz }, { history: historia });
const ubytki = (r) => r.reasons.filter((x) => /^(Szybka utrata masy(?! >)|Ostry spadek)/.test(x)).map((x) => x.replace(/\u00A0/g, ' '));

describe('baner ryzyka podaje rzeczywisty spadek masy i czas', () => {
  it.each([
    ['10 l., 62 → 55 kg w 2 mies.', [120, 140, 62, 55, 2], 'Szybka utrata masy: 11,3% w 2 miesiące.', 'high'],
    ['10 l., 62 → 55 kg w 3 mies.', [120, 140, 62, 55, 3], 'Szybka utrata masy: 11,3% w 3 miesiące.', 'high'],
    ['10 l., 62 → 50 kg w 5 mies.', [120, 140, 62, 50, 5], 'Szybka utrata masy: 19,4% w 5 miesięcy.', 'high'],
    ['10 l., 62 → 59 kg w miesiąc', [120, 140, 62, 59, 1], 'Szybka utrata masy: 4,8% w 1 miesiąc.', 'high'],
    ['10 l., 90 → 45 kg w 12 mies.', [120, 140, 90, 45, 12], 'Szybka utrata masy: 50,0% w 12 miesięcy.', 'high'],
    ['10 l., 62 → 60 kg w pół miesiąca', [120, 140, 62, 60, 0.5], 'Szybka utrata masy: 3,2% w 15 dni.', 'high'],
    ['10 l., 62 → 58 kg w 1,5 miesiąca', [120, 140, 62, 58, 1.5], 'Szybka utrata masy: 6,5% w 46 dni.', 'high'],
  ])('%s', (_, dane, tekst, poziom) => {
    const r = ryzyko(dane);
    expect(ubytki(r)).toEqual([tekst]);
    expect(r).toMatchObject({ any: true, level: poziom });
    expect(r.reasons.join(' ')).not.toMatch(/w [36] mies\./);
  });

  it('pomiary z datami: dni do miesiąca, 1 dzień w liczbie pojedynczej', () => {
    const daty = (dni) => ubytki(ryzyko([120, 140, 62, 55, 0], [{ t: 1e12, weight: 62 }, { t: 1e12 + dni * 864e5, weight: 55 }]))[0];
    expect([1, 24, 30, 61].map(daty)).toEqual(['1 dzień', '24 dni', '1 miesiąc', '2 miesiące'].map((x) => `Szybka utrata masy: 11,3% w ${x}.`));
  });

  it('trzy pomiary: ważenie sprzed mniej niż 14 dni jest pomijane, procent i czas pochodzą z tej samej pary', () => {
    const dzien = (n, weight) => ({ t: 1e12 + n * 864e5, weight });
    expect(ubytki(ryzyko([120, 140, 62, 55, 0], [dzien(0, 62), dzien(60, 56), dzien(68, 55)]))).toEqual(['Szybka utrata masy: 11,3% w 68 dni.']);
  });

  it('dwa ważenia z tego samego miesiąca wieku: tekst nie podaje okresu, którego nie znamy', () => {
    expect(ubytki(ryzyko([120, 140, 62, 61, 0]))).toEqual(['Szybka utrata masy: 1,6% między dwoma ostatnimi pomiarami.']);
  });

  it('progi bez zmian: 20% na pół roku jako tempo, poziom przy szybkim ubytku pozostaje wysoki', () => {
    // 20% w 182,62 dnia: przy odstępie 2 mies. (60,88 dnia) to 6,667%.
    expect([93.34, 93.33].map((teraz) => ubytki(ryzyko([120, 140, 100, teraz, 2])).length)).toEqual([0, 1]);
    // Jedno zdanie zamiast dwóch nie obniża poziomu: samo tempo daje czerwone ostrzeżenie.
    expect(ryzyko([120, 140, 62, 55, 2]).reasons).toHaveLength(2);
    expect(ryzyko([120, 140, 62, 55, 2]).level).toBe('high');
  });

  it('od 1. do 6. urodzin własny tekst bez zmian', () => {
    const r = ryzyko([43, 96.5, 14.5, 13, 1]);
    expect(ubytki(r)).toEqual([]);
    expect(r.reasons.join(' ').replace(/\u00A0/g, ' ')).toContain('Masa ciała: wcześniej 14,5 kg (3 l. 6 mies.), ostatnio 13,0 kg (3 l. 7 mies.): mniej o 1,5 kg (10,3%).');
  });
});
