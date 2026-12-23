import { afterAll, describe, expect, it } from 'vitest';
import { kartaSpozycia, przywrocGlobalne } from '../support/karta-spozycia.mjs';

// P-RYZYKO-MALE-DZIECI (decyzja właściciela 2026-12-23): od 1. do 6. urodzin liczy się zmierzony ubytek od najwyższej
// wcześniejszej masy. < 2% nic, 2–<5% informacja, od 5% ostrzeżenie. Bez −15% i bez słów o zaburzeniach odżywiania.
// Prawdziwa karta, plan i silnik BMI. Dane fikcyjne.
const { win, policz } = kartaSpozycia({ pro: true });
afterAll(przywrocGlobalne);
const karta = ([m, h, w], historia, plec = 'M', pal = 1.4) => {
  const hist = historia.map(([mm, hh, ww]) => ({ m: mm, h: hh, w: ww }));
  const r = policz({ teraz: { m, h, w }, historia: hist, wzrastanie: hist, plec, pal });
  const baner = win.document.getElementById('intakeResults').children.find((x) => x.id === 'an-risk-banner');
  return { kcal: r.kcal, korekta: r.korekta, plan: Math.round(r.plan.utrzymanie), rozwinieta: r.rozwinieta, klasa: baner?.className ?? null, tekst: (baner?.innerHTML ?? '').replace(/<\/?[a-z][^>]*>/g, ' ').replace(/\s+/g, ' ') };
};
const INFO = 'intake-alert info', CZERWONE = 'intake-alert danger';
const osoba = (m, weightKg) => ({ ageYears: Math.floor(m / 12), ageMonthsOpt: m % 12, sex: 'M', heightCm: m < 48 ? 96.5 : 112, weightKg });

describe('małe dziecko (od 1. do 6. urodzin)', () => {
  it.each([
    ['14,5 → 14,0 kg w miesiąc (3,4%)', [43, 96.5, 14], [[42, 96, 14.5]], INFO, 1037, 1159],
    ['14,5 → 13,0 kg w miesiąc (10,3%)', [43, 96.5, 13], [[42, 96, 14.5]], CZERWONE, 773, 1137],
    ['14,5 → 14,0 → 13,6 kg (razem 6,2%)', [44, 97, 13.6], [[42, 96, 14.5], [43, 96.5, 14]], CZERWONE, 1054, 1152],
    ['14,5 → 14,0, po 2 tyg. (ten sam miesiąc wieku) 13,2 kg (9,0%)', [43, 96.5, 13.2], [[42, 96, 14.5], [43, 96.5, 14]], CZERWONE, 826, 1142],
    ['16,0 → 15,0 kg w 6 mies. (6,3%)', [42, 101.3, 15], [[36, 97.5, 16]], CZERWONE, 1162, 1201],
    ['16,0 → 15,8 kg w miesiąc (1,3%)', [42, 101.3, 15.8], [[41, 100.7, 16]], null, 1169, 1218],
  ])('%s', (_, teraz, historia, klasa, kcal, plan) => {
    const k = karta(teraz, historia);
    expect(k).toMatchObject({ klasa, kcal, plan, korekta: 1, rozwinieta: klasa !== null });
    expect(k.tekst).not.toMatch(/zaburzeń odżywiania|−15%/);
    if (klasa === CZERWONE) expect(k.tekst).toMatch(/Znaczny spadek masy ciała .* mniej o .* wyklucz odwodnienie i cukrzycę/);
    if (klasa === INFO) expect(k.tekst).toMatch(/waży mniej niż wcześniej – sprawdź pomiar\. Masa ciała: wcześniej 14,5 kg \(3 l\. 6 mies\.\).* mniej o 0,5 kg \(3,4%\).* zbadaj glikemię od razu/);
  });

  it('granice: 2% i 5% włącznie, wiek od 12 do 71 miesięcy', () => {
    const poziom = (m, przed, po) => win.detectAnRisk({ ageYears: Math.floor(m / 12), ageMonthsOpt: m % 12, sex: 'M', heightCm: 112, weightKg: po }, { history: [{ ageMonths: m - 1, weight: przed }, { ageMonths: m, weight: po }] }).level;
    expect([[20, 19.7], [20, 19.6], [20, 19.1], [20, 19]].map(([a, b]) => poziom(48, a, b))).toEqual(['none', 'info', 'info', 'high']);
    expect([71, 72].map((m) => poziom(m, 21.5, 21))).toEqual(['info', 'warn']);
    const niemowle = (m) => win.detectAnRisk({ ageYears: 0, ageMonthsOpt: m, sex: 'M', heightCm: 76, weightKg: 9.7 }, { history: [{ ageMonths: m - 1, weight: 10 }, { ageMonths: m, weight: 9.7 }] }).level;
    expect([11, 12].map(niemowle)).toEqual(['warn', 'info']);
  });

  it('dziecko z nadmiarem masy: ubytek zgodny z planem bez komunikatu, szybki ostrzega', () => {
    expect(karta([42, 101.3, 19.8], [[36, 97.5, 21]]).klasa).toBeNull();
    expect(karta([42, 101.3, 20.3], [[41, 100.7, 21]]).klasa).toBe(INFO);
    expect(karta([42, 101.3, 19.8], [[41, 100.7, 21]]).klasa).toBe(CZERWONE);
  });

  it('niska masa bez spadku: ostrzeżenie zostaje, bez −15%', () => {
    const k = karta([48, 104.9, 13.1], [[46, 103.7, 13]]);
    expect(k).toMatchObject({ klasa: CZERWONE, korekta: 1 });
    expect(k.tekst).toMatch(/Niska masa ciała u małego dziecka/);
  });
});

describe('małe dziecko: karta, plan i podgląd mówią to samo', () => {
  it('konto Free: ten sam wynik, a karta z informacją się rozwija', () => {
    const free = kartaSpozycia({ pro: false }), historia = [{ m: 42, h: 96, w: 14.5 }];
    const r = free.policz({ teraz: { m: 43, h: 96.5, w: 14 }, historia, wzrastanie: historia, plec: 'M', pal: 1.4 });
    expect([r.kcal, r.korekta, r.rozwinieta, Math.round(r.plan.utrzymanie)]).toEqual([1037, 1, true, 1159]);
  });

  it('informacja nie barwi i nie pulsuje karty; zostaje także w karcie planu', () => {
    const k = karta([43, 96.5, 14], [[42, 96, 14.5]]), wynik = win.document.getElementById('intakeResults');
    expect([k.klasa, wynik.classList.contains('bmi-danger'), wynik.classList.contains('bmi-warning')]).toEqual([INFO, false, false]);
    expect(karta([43, 96.5, 13], [[42, 96, 14.5]]).klasa).toBe(CZERWONE);
    expect(win.document.getElementById('intakeResults').classList.contains('bmi-danger')).toBe(true);
    win.anorexiaRiskAdjust({ user: osoba(43, 14), reeKcal: 828, teeRawKcal: 1159, pal: 1.4, history: [{ ageMonths: 42, weight: 14.5 }, { ageMonths: 43, weight: 14 }], mountId: 'planResults' });
    expect(win.document.getElementById('planResults').children.map((x) => x.className)).toEqual([INFO]);
  });
});

describe('małe dziecko: przypadki z niezależnej kontroli', () => {
  it('niska masa i ubytek 2–<5%: ostrzeżenie podaje ubytek i każe wykluczyć odwodnienie i cukrzycę', () => {
    const k = karta([48, 104.9, 12.6], [[47, 104.3, 13.1]], 'M', 1.6);
    expect(k).toMatchObject({ klasa: CZERWONE, korekta: 1 });
    expect(k.tekst).toMatch(/Niska masa ciała i spadek masy .* mniej o 0,5 kg \(3,8%\).* wyklucz odwodnienie i cukrzycę/);
  });

  it('dziecko z nadmiarem masy, szybki ubytek po kawałku: liczy się suma, nie ostatni miesiąc', () => {
    const k = karta([42, 101.3, 19.6], [[40, 100, 21], [41, 100.7, 20.3]]);
    expect(k.klasa).toBe(CZERWONE);
    expect(k.tekst).toMatch(/wcześniej 21,0 kg \(3 l\. 4 mies\.\).* mniej o 1,4 kg \(6,7%\)/);
  });

  it('próg liczy się od procentu, który widzi lekarz; niemowlęcy wiek bez „0 l.”', () => {
    expect(karta([54, 108.4, 17.2], [[53, 107.8, 18.1]]).klasa).toBe(CZERWONE); // 4,97% → „5,0%”
    expect(karta([13, 76.9, 9.5], [[11, 75, 10]]).tekst).toMatch(/wcześniej 10,0 kg \(11 mies\.\)/);
  });

  it('powrót do masy po chorobie: tekst mówi, że masa rośnie', () => {
    expect(karta([44, 97, 13.6], [[42, 96, 14.5], [43, 96.5, 13]]).tekst).toMatch(/od poprzedniego pomiaru masa wzrosła o 0,6 kg/);
  });
});

describe('małe dziecko: treść komunikatu zgadza się z danymi', () => {
  const ocena = (m, w, historia, dane = {}, zmiana = {}) => win.detectAnRisk({ ...osoba(m, w), ...zmiana }, { history: historia.map(([ageMonths, weight]) => ({ ageMonths, weight })), ...dane });
  const tresc = (m, w, historia, dane = {}) => win.VildaAnorexiaRisk.previewRiskAdjustment({ user: osoba(m, w), reeKcal: dane.bmr ?? 800, pal: 1.4, history: historia.map(([ageMonths, weight]) => ({ ageMonths, weight })), ...dane }).html;

  it('masa z dwoma miejscami po przecinku jest taka, jak ją wpisano', () => {
    expect(tresc(43, 13.85, [[42, 14.25], [43, 13.85]])).toContain('wcześniej 14,25 kg (3 l. 6 mies.), ostatnio 13,85 kg (3 l. 7 mies.): mniej o 0,4 kg (2,8%)');
  });

  it('przy dwóch równych najwyższych masach podany jest późniejszy pomiar', () => {
    expect(tresc(43, 14, [[36, 14.5], [42, 14.5], [43, 14]])).toContain('wcześniej 14,5 kg (3 l. 6 mies.)');
  });

  it('bardzo duża otyłość, ubytek 2–<5% i niskie szacowane spożycie: ostrzeżenie nie pisze o niskiej masie', () => {
    const html = tresc(60, 43.1, [[59, 45], [60, 43.1]], { bmr: 1308, intakeKcalPerDay: 1200 });
    expect(html).toContain('<strong>Spadek masy ciała u małego dziecka – wymaga oceny lekarskiej.</strong>');
    expect(html).toContain('mniej o 1,9 kg (4,2%)');
    expect(html).not.toContain('Niska masa');
  });

  it('braki w danych: bez wzrostu ubytek od 5% nadal ostrzega, a wiersz bez wieku lub masy nie jest najwyższą masą', () => {
    expect(ocena(43, 13, [[42, 14.5], [43, 13]], {}, { heightCm: '' })).toMatchObject({ any: true, level: 'high', notice: null });
    expect(ocena(43, 14.5, [[null, 20], [41, null], [42, 14.5], [43, 14.5]])).toMatchObject({ any: false, level: 'none', notice: null });
    for (const historia of [null, [], [{}], [{ ageMonths: 43, weight: 14 }]]) expect(win.detectAnRisk(osoba(43, 14), { history: historia })).toMatchObject({ any: false, level: 'none', notice: null });
  });
});

describe('od 6. urodzin bez zmian', () => {
  it.each([
    ['12 lat 10 mies., 42 → 36 kg w 4 mies.', [154, 153, 36], [[150, 152, 42]], 'F', 1.6, 1280],
    ['8 lat, 27,6 → 26,6 kg w miesiąc', [96, 130.5, 26.6], [[95, 130, 27.6]], 'M', 1.6, 1290],
  ])('%s', (_, teraz, historia, plec, pal, kcal) => {
    const k = karta(teraz, historia, plec, pal);
    expect(k).toMatchObject({ klasa: CZERWONE, korekta: 0.85, rozwinieta: true });
    expect(k.kcal).toBe(kcal);
    expect(k.tekst).toMatch(/Wykryto ryzyko zaburzeń odżywiania .*−15%.*≥ 20% w 6 mies/);
  });
});
