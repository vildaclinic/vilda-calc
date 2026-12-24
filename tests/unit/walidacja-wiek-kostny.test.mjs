import { beforeAll, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-WIEK-KOSTNY-ODCZYT w „Walidacji prognoz": punkt osi czasu to jeden pomiar, a jego wiek kostny rozstrzyga
// wspólna reguła (VildaTempoWzrastania.badaniaZapisu). Prawdziwy sejf, silnik tempa i silniki prognoz. Dane fikcyjne.
const tryb = { free: false };
let win, M;
beforeAll(() => {
  win = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: { pro: () => !tryb.free, free: () => tryb.free, pending: () => false } });
  for (const f of ['vilda_tempo_wzrastania.js', 'bayley_pinneau_data.js', 'reinehr_cdgp_data.js', 'rwt_data.js', 'tw2_data.js',
    'vilda_tw2_prediction.js', 'vilda_blum_iss.js', 'advanced_growth_kowd.js', 'vilda_khamis_roche.js', 'vilda_advanced_growth.js',
    'vilda_growth_card_c.js', 'vilda_puberty_profile.js', 'vilda_growth_prediction_validation_model.js']) loadBrowserScript(f, win);
  M = win.VildaGrowthPredictionValidationModel;
});

const VID = '11111111-2222-4333-8444-555555555555', UID = 'm-visit-' + VID;
const st = (years, atAgeMonths, source = 'measured') => ({ years, atAgeMonths, dateISO: null, source });
const row = (ageMonths, boneAgeYears, e = {}) => ({ uid: 'm-' + ageMonths, ageMonths, height: 100 + ageMonths / 4, weight: 26.5,
  ...(boneAgeYears == null ? {} : { boneAgeYears }), ...e });
const gh = (id, m, boneAge, e = {}) => ({ id, type: 'continue', ageYears: Math.floor(m / 12), ageMonths: m % 12,
  height: 100 + m / 4, weight: 26.5, boneAge, ...e });
// Wizyta: dziewczynka 11 lat 6 mies. (138 mies.), 138 cm, 29,5 kg.
const karta = ({ rows = [], points = [], current = null, last = null, bezKontekstu = false, user = {}, advanced = {}, payload = {} } = {}) => ({
  visit: { version: 1, visitId: VID, patientId: null, clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T08:00:00.000Z', origin: 'explicit' },
  user: { sex: 'F', age: 11, ageMonths: 6, height: 138, weight: 29.5, measuredAtISO: '2026-06-17', ...user },
  advanced: { motherHeight: 163, fatherHeight: 178, ...(bezKontekstu ? {} : { boneAgeContext: { version: 1, current, last } }), ...advanced,
    data: { measurements: rows } },
  ghTherapyPoints: points, ...payload,
});
const licz = (opis) => M.policzDlaPayloadu(karta(opis));
const punkt = (opis, mies) => licz(opis).points.find((p) => p.ageMonths === mies);
const kostny = (opis, mies) => punkt(opis, mies).boneAgeYears;

describe('Walidacja — jeden pomiar na miesiąc, bez mieszania pól różnych pomiarów', () => {
  it('dwa dni jednego miesiąca: punkt ma wzrost, masę i wiek kostny tego samego pomiaru', () => {
    const opis = { rows: [row(120), row(126, null, { height: 131.5, dateISO: '2025-06-05' })],
      points: [gh('a', 126, 9.5, { height: 132.4, weight: 27.4, dateISO: '2025-06-25' })] };
    expect(licz(opis).points.filter((p) => p.ageMonths === 126)).toHaveLength(1);
    expect(punkt(opis, 126)).toMatchObject({ height: 132.4, weight: 27.4, boneAgeYears: 9.5 });
  });

  it('bez różnicy w wieku kostnym zostaje pomiar z późniejszego dnia, niezależnie od kolejności wierszy', () => {
    const dwa = [row(126, 9, { height: 131, dateISO: '2025-06-20', uid: 'm-b' }), row(126, 9, { height: 130, dateISO: '2025-06-05', uid: 'm-a' })];
    for (const rows of [dwa, [...dwa].reverse()]) expect(punkt({ rows: [row(120), ...rows] }, 126).height).toBe(131);
  });
});

describe('Walidacja — dawna wartość bez daty należy do pierwszego pomiaru, przy którym stoi', () => {
  // Zapis starszej wersji: sama liczba albo liczba w kontekście bez daty badania.
  const DAWNE = [
    ['dawna wartość karty bez kontekstu', { bezKontekstu: true, advanced: { boneAgeYears: 10 } }],
    ['dawna wartość w kontekście', { current: st(10, 138, 'legacy'), advanced: { boneAgeYears: 10 } }],
  ];
  const bezPrognozyBP = (p) => {
    expect(p.boneAgeYears).toBeNull();
    expect(p.preds.bp).toBeUndefined();
    expect(p.konsensus).toBeTruthy();
  };

  it.each(DAWNE)('%s, historia do sprawdzenia: punkt wizyty bez wieku kostnego i bez Bayley–Pinneau', (_, opis) => {
    // Do czasu „Sprawdź pomiary” nie wiadomo, z którego pomiaru jest ta wartość.
    bezPrognozyBP(punkt({ rows: [row(126)], ...opis, payload: { growthHistoryReviewRequired: true } }, 138));
  });

  it.each(DAWNE)('%s stoi też przy wcześniejszym pomiarze: wiek kostny i Bayley–Pinneau tylko przy nim', (_, opis) => {
    const karta = { rows: [row(120), row(126, 10), row(132, 10)], ...opis };
    expect(licz(karta).points.map((p) => [p.ageMonths, p.boneAgeYears])).toEqual([[120, null], [126, 10], [132, null], [138, null]]);
    expect(punkt(karta, 126).preds.bp.publikacja).toBe(153.5);
    for (const mies of [132, 138]) bezPrognozyBP(punkt(karta, mies));
  });

  it.each(DAWNE)('%s stoi tylko przy wizycie: badanie z tej wizyty, wynik jak dotąd', (_, opis) => {
    const p = punkt({ rows: [row(126)], ...opis }, 138);
    expect([p.boneAgeYears, p.preds.bp.publikacja]).toEqual([10, 158.5]);
    expect(p).toEqual(punkt({ rows: [row(126)], current: st(10, 138), advanced: { boneAgeYears: 10 } }, 138));
  });

  it('kopia tej wartości w starszych wierszach nie jest badaniem i nie rusza innych badań', () => {
    const opis = { rows: [row(120, 8), row(126, 10), row(132, 10)], current: st(10, 138, 'legacy') };
    expect([120, 126, 132].map((mies) => kostny(opis, mies))).toEqual([8, 10, null]);
  });

  it('liczba skasowana przy pierwszym pomiarze: kopie zostają bez wieku kostnego', () => {
    const wpis = (mies) => ({ uid: 'm-' + mies, atAgeMonths: mies });
    const undated = [{ years: 10, atAgeMonths: 132, copies: [wpis(126), wpis(132)], first: [wpis(126)], named: [] }];
    const opis = { rows: [row(126), row(132, 10)], advanced: { boneAgeContext: { version: 1, current: null, last: st(10, 132, 'legacy'), undated } } };
    expect(licz(opis).points.map((p) => p.boneAgeYears)).toEqual([null, null, null]);
  });

  it('kopia i wartość bez czasu nie przełączają karty w tryb walidacji: 14 lat, 152 cm, wartość 15 bez daty', () => {
    const user = { age: 14, ageMonths: 0, height: 152, weight: 45 }, advanced = { boneAgeYears: 15 }, rows = [row(144, 12, { height: 145 }), row(156, 13, { height: 149 })];
    const kopia = [rows[0], row(156, 15, { height: 149 })];
    expect(licz({ rows: kopia, user, bezKontekstu: true, advanced }).mode).toBe('prognosis');
    expect(licz({ rows, user, bezKontekstu: true, advanced, payload: { growthHistoryReviewRequired: true } }).mode).toBe('prognosis');
    // Kontrola: 15 oznaczone przy tej wizycie albo zapisane tylko przy niej jest końcem wzrastania jak dotąd.
    expect(licz({ rows, user, current: st(15, 168) }).mode).toBe('validation');
    expect(licz({ rows, user, bezKontekstu: true, advanced }).mode).toBe('validation');
  });
});

describe('Walidacja — wartości sprzeczne, nieprawdziwe i punkt leczenia tej wizyty', () => {
  it('niezgodne punkty jednego pomiaru: pomiar zostaje, bez wieku kostnego', () => {
    const p = punkt({ rows: [row(120, 8), row(130)], points: ['a', 'b'].map((id, i) => gh(id, 130, 9 + i, { measurementUid: 'm-130' })) }, 130);
    expect(p).toMatchObject({ height: 132.5, boneAgeYears: null });
  });

  it('wiersz różny od swojego punktu GH: liczy się wiersz', () => {
    expect(kostny({ rows: [row(130, 9)], points: [gh('a', 130, 9.5, { measurementUid: 'm-130' })] }, 130)).toBe(9);
  });

  it('wartość spoza zakresu (95) nie wypiera prawdziwej z punktu leczenia', () => {
    expect(kostny({ rows: [row(130, 95)], points: [gh('a', 130, 9.5, { measurementUid: 'm-130' })] }, 130)).toBe(9.5);
    expect(kostny({ rows: [row(120), row(130, 95)] }, 130)).toBeNull();
  });

  it('liczba zapisana tekstem z przecinkiem jest liczbą', () => {
    expect(kostny({ rows: [row(120)], points: [gh('a', 130, '9,5')] }, 130)).toBe(9.5);
  });

  it.each([
    ['z identyfikatorem wizyty', { measurementUid: UID }],
    ['z identyfikatorem, po korekcie miesiąca w punkcie', { measurementUid: UID, ageYears: 11, ageMonths: 5 }],
    ['dawny, równy pomiarowi wizyty', {}],
  ])('punkt leczenia tej wizyty daje jej wiek kostny: %s', (_, e) => {
    const m = licz({ rows: [row(126, 8.5)], points: [gh('n', 138, 9.5, { height: 138, weight: 29.5, ...e })] });
    expect(m.points.map((p) => [p.ageMonths, p.boneAgeYears])).toEqual([[126, 8.5], [138, 9.5]]);
    expect(m.points[1]).toMatchObject({ height: 138, weight: 29.5, biezacy: true });
  });

  it('starsze badanie nie przechodzi na wizytę bez własnego badania', () => {
    expect(kostny({ rows: [row(126, 8.5)], last: st(8.5, 126) }, 138)).toBeNull();
  });

  it('usunięty wiersz i unieważniony punkt nie są punktami', () => {
    const m = licz({ rows: [row(120), row(126, 9, { deletedAtISO: '2026-01-01' })], points: [gh('a', 130, 9, { invalidatedAtISO: '2026-01-01' })] });
    expect(m.points.map((p) => p.ageMonths)).toEqual([120, 138]);
  });
});

describe('Walidacja — odczyt niczego nie zmienia', () => {
  it('zapis po policzeniu jest taki sam', () => {
    const p = karta({ rows: [row(126, 10), row(132, 10)], points: [gh('a', 130, 9.5)], current: st(10, 138, 'legacy') }), przed = structuredClone(p);
    M.policzDlaPayloadu(p);
    expect(p).toEqual(przed);
  });

  it('tryb Free liczy jak dotąd, także wartość bez czasu oznaczenia', () => {
    tryb.free = true;
    try {
      expect(kostny({ rows: [row(126)], bezKontekstu: true, advanced: { boneAgeYears: 10 } }, 138)).toBe(10);
    } finally { tryb.free = false; }
  });
});
