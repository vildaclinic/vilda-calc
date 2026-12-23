import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// GROWTH-PRED-TW2 (decyzja właściciela 2026-09-12): TW Mark II (Tanner 1983, tab. 3.1a–3.1c) dla
// dziewcząt, pseudometoda „wzrost przy menarche / 0,955" (Singleton 1975; korekta Cho 2026) i profil
// „po menarche" w konsensusie (RWT i KR poza, MPH ×0,25). Przypadek właściciela (dane fikcyjne o tej
// samej strukturze): dziewczynka 8 l 9 mies., 147,3 cm, wiek kostny 12 l, menarche w 8,75 r.ż.,
// MPH 168,5 — przed zmianą aplikacja mówiła „≈ 168 cm, preferowana RWT".

function load() {
  const win = {};
  loadBrowserScript('tw2_data.js', win);
  loadBrowserScript('vilda_tw2_prediction.js', win);
  loadBrowserScript('vilda_blum_iss.js', win);
  loadBrowserScript('vilda_growth_card_c.js', win);
  return win;
}
const win = load();
const T = win.calculateTW2Prediction;
const M = win.calculateMenarcheFractionPrediction;
const C = win.VildaGrowthCardC;
const D = win.tw2PredictionData;

const row = (tab, age) => tab.rows.find((r) => Math.abs(r.rowAge - age) < 1e-9);

describe('Transkrypcja tablic TW Mark II (dziewczęta) — strażnik komórek wobec druku', () => {
  it('rozmiary i komórki rozstrzygnięte wobec OCR (8,5 wzrost +0,90; 10,5 RUS −3,13; 3.1b 15,5 RUS −0,75)', () => {
    expect(D.girls.premenarcheal.rows).toHaveLength(20);
    expect(D.girls.postmenarchealMenarcheUnknown.rows).toHaveLength(11);
    expect(D.girls.postmenarchealMenarcheKnown.rows).toHaveLength(11);
    expect(row(D.girls.premenarcheal, 8.5)).toMatchObject({ h: 0.90, ca: -1.9, rus: -2.00, konst: 82, residualSdCm: 3.4, r: 0.85 });
    expect(row(D.girls.premenarcheal, 10.5)).toMatchObject({ h: 0.91, ca: -1.7, rus: -3.13, konst: 88, residualSdCm: 3.3 });
    expect(row(D.girls.premenarcheal, 14.5)).toMatchObject({ h: 0.88, ca: -0.1, rus: -3.88, konst: 79, residualSdCm: 2.4, r: 0.95 });
    expect(row(D.girls.postmenarchealMenarcheUnknown, 11.5)).toMatchObject({ h: 0.98, ca: -2.2, rus: -1.05, konst: 49, residualSdCm: 1.9, r: 0.96 });
    expect(row(D.girls.postmenarchealMenarcheUnknown, 15.5)).toMatchObject({ h: 1.02, ca: 0.0, rus: -0.75, konst: 10, residualSdCm: 0.9 });
    expect(row(D.girls.postmenarchealMenarcheKnown, 11.5)).toMatchObject({ h: 1.05, ca: -4.4, rus: -0.12, men: 2.0, konst: 29, residualSdCm: 1.9, r: 0.96 });
    expect(row(D.girls.postmenarchealMenarcheKnown, 14.0)).toMatchObject({ h: 1.09, ca: -0.8, rus: -0.47, men: 1.3, konst: -11, residualSdCm: 1.2, r: 0.99 });
    expect(row(D.girls.postmenarchealMenarcheKnown, 16.5)).toMatchObject({ h: 1.03, ca: 0.0, rus: -2.00, men: 0.0, konst: 29, residualSdCm: 1.1 });
    expect(D.meta.doi).toBe('10.1136/adc.58.10.767');
  });
});

describe('Silnik TW Mark II — przypadek właściciela i brzegi', () => {
  const base = { sex: 'F', chronologicalAgeMonths: 105, currentHeightCm: 147.3, boneAgeYears: 12 };
  it('po menarche przed 11,5 r.ż. ze znanym wiekiem menarche: tab. 3.1c, wiersz 11,5, dwa warianty → środek 157,9 ±6,4', () => {
    const r = T({ ...base, postmenarcheal: true, menarcheAgeYears: 8.75 });
    expect(r.available).toBe(true);
    expect(r.table).toBe('3.1c');
    expect(r.rowAge).toBe(11.5);
    expect(r.extrapolatedBelowTable).toBe(true);
    expect(r.variants).toEqual({ exactCa: 161.2, clampedCa: 154.6 });
    expect(r.predictedAdultHeightCm).toBeCloseTo(157.9, 1);
    expect(r.errorBoundHalfWidthCm).toBeCloseTo(6.4, 1); // 1,645·1,9 + |161,2 − 154,6|/2
    expect(r.boneAgeSource).toBe('GP');
    expect(r.notes.join(' ')).toContain('nie były testowane w przedwczesnym dojrzewaniu');
  });
  it('bez wieku menarche: tab. 3.1b → 158,5 ±6,1 (warianty 161,5 / 155,5)', () => {
    const r = T({ ...base, postmenarcheal: true });
    expect(r.table).toBe('3.1b');
    expect(r.variants).toEqual({ exactCa: 161.5, clampedCa: 155.5 });
    expect(r.predictedAdultHeightCm).toBeCloseTo(158.5, 1);
    expect(r.errorBoundHalfWidthCm).toBeCloseTo(6.1, 1);
  });
  it('przed menarche: tab. 3.1a, wiersz 9 → 172,8 ±5,9 — sam status menarche zmienia prognozę o ~15 cm', () => {
    const r = T({ ...base, postmenarcheal: false });
    expect(r.table).toBe('3.1a');
    expect(r.rowAge).toBe(9);
    expect(r.extrapolatedBelowTable).toBe(false);
    expect(r.predictedAdultHeightCm).toBeCloseTo(172.8, 1);
    expect(r.errorBoundHalfWidthCm).toBeCloseTo(5.9, 1);
  });
  it('w zakresie tablicy: 13-latka po menarche (12,2), 158 cm, BA 13 → 163,1 ±2,8 bez ekstrapolacji', () => {
    const r = T({ sex: 'F', chronologicalAgeMonths: 156, currentHeightCm: 158, boneAgeYears: 13, postmenarcheal: true, menarcheAgeYears: 12.2 });
    expect(r.table).toBe('3.1c');
    expect(r.rowAge).toBe(13);
    expect(r.extrapolatedBelowTable).toBe(false);
    expect(r.variants).toBeNull();
    expect(r.predictedAdultHeightCm).toBeCloseTo(163.1, 1);
    expect(r.errorBoundHalfWidthCm).toBeCloseTo(2.8, 1);
  });
  it('brzegi: status nieznany, chłopiec, menarche w przyszłości, wiersz 16,5 powyżej tablicy, clamp do wzrostu', () => {
    expect(T({ ...base })).toMatchObject({ available: false, reason: 'menarche-status-unknown' });
    // GROWTH-PRED-TW2B: chłopiec liczony z tab. 2.1 niezależnie od statusu menarche (przekazany status ignorowany)
    expect(T({ ...base, sex: 'M', postmenarcheal: false })).toMatchObject({ available: true, table: '2.1', sex: 'M', postmenarcheal: null, menarcheStatusUnknown: false });
    expect(T({ ...base, sex: 'M' })).toMatchObject({ available: true, table: '2.1' });
    expect(T({ ...base, boneAgeYears: null, postmenarcheal: true })).toMatchObject({ available: false, reason: 'missing-bone-age' });
    const fut = T({ ...base, postmenarcheal: true, menarcheAgeYears: 10 });
    expect(fut.table).toBe('3.1a');
    expect(fut.postmenarcheal).toBe(false);
    const older = T({ sex: 'F', chronologicalAgeMonths: 204, currentHeightCm: 170, boneAgeYears: 18, postmenarcheal: true, menarcheAgeYears: 13 });
    expect(older.rowAge).toBe(16.5);
    expect(older.extrapolatedAboveTable).toBe(true);
    // 1,03·170 − 2,00·18 + 29 = 168,1 < 170 → obcięte do obecnego wzrostu
    expect(older.predictedAdultHeightCmRaw).toBeCloseTo(168.1, 1);
    expect(older.predictedAdultHeightCm).toBe(170);
    expect(older.clampedToCurrentHeight).toBe(true);
  });
});

describe('Pseudometoda „wzrost przy menarche / 0,955"', () => {
  it('147,3 cm przy menarche, wiek kostny 12: baza 154,2 + korekta +3,1 = 157,3 ±3,3', () => {
    const r = M({ heightAtMenarcheCm: 147.3, boneAgeAtMenarcheYears: 12, menarcheAgeYears: 8.75, currentHeightCm: 147.3 });
    expect(r.available).toBe(true);
    expect(r.baseCm).toBeCloseTo(154.2, 1);
    expect(r.boneAgeAdjustmentCm).toBeCloseTo(3.1, 1);
    expect(r.predictedAdultHeightCm).toBeCloseTo(157.3, 1);
    expect(r.errorBoundHalfWidthCm).toBeCloseTo(3.3, 1);
  });
  it('bez wieku kostnego bez korekty; korekta obcięta do [−3, +6]; bez wzrostu przy menarche — niedostępna', () => {
    expect(M({ heightAtMenarcheCm: 147.3 }).predictedAdultHeightCm).toBeCloseTo(154.2, 1);
    expect(M({ heightAtMenarcheCm: 147.3, boneAgeAtMenarcheYears: 9 }).boneAgeAdjustmentCm).toBe(6);
    expect(M({ heightAtMenarcheCm: 147.3, boneAgeAtMenarcheYears: 16 }).boneAgeAdjustmentCm).toBe(-3);
    expect(M({})).toMatchObject({ available: false, reason: 'missing-height-at-menarche' });
  });
});

describe('Karta konsensusu — profil po menarche', () => {
  const P = {
    sex: 'F', ageYears: 105 / 12, ageMonths: 105, boneAgeYears: 12, currentHeightCm: 147.3, currentWeightKg: 38.3,
    mphCm: 168.5, heightSds: 2.23, adultMedianHeightCm: 165.0, postmenarcheal: true, menarcheAgeYears: 8.75,
    heightAtMenarcheCm: 147.3, boneAgeAtMenarcheYears: 12,
    bp: { available: true, predictedAdultHeightCm: 159.8, errorBoundHalfWidthCm: 6.4, groupOverrideApplied: true },
    rwt: { available: true, predictedAdultHeightCm: 171.2, errorBoundHalfWidthCm: 5.2 },
    khamis: { available: true, predictedAdultHeightCm: 176.7, errorBoundHalfWidthCm: 4.3 },
    reliabilityModel: { entryMap: { bayleyPinneau: { levelKey: 'low' }, rwt: { levelKey: 'lowered' } } },
  };
  it('RWT i KR poza konsensusem, MPH ×0,25, TW2 3.1c orientacyjna, menarche preferowana, konsensus ≈ 158 cm (przedtem 168)', () => {
    const r = C.computeFinalHeightPrediction(P);
    expect(r.postmenarcheal).toBe(true);
    expect(r.excludedMethods.sort()).toEqual(['khamis', 'rwt']);
    expect(r.mphWeightFactor).toBeCloseTo(0.25, 6);
    expect(r.mphShare).toBeLessThan(0.06);
    const keys = r.methods.map((m) => m.key);
    expect(keys).toEqual(expect.arrayContaining(['tw2', 'menarche']));
    const tw2 = r.methods.find((m) => m.key === 'tw2');
    expect(tw2).toMatchObject({ tw2Table: '3.1c', tw2Extrapolated: true, levelKey: 'indicative', excluded: false });
    expect(tw2.cm).toBeCloseTo(157.9, 1);
    expect(r.preferredKey).toBe('menarche');
    expect(r.cm).toBeGreaterThan(157);
    expect(r.cm).toBeLessThan(159);
    expect(r.halfWidthCm).toBeCloseTo(3.3, 1);
  });
  it('karta: wiersze TW Mark II i menarche, akapity profilu, nota o tablicy „przeciętnej" BP; bez noty Bayley o przyspieszonych', () => {
    const html = C.render(P);
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text).toContain('TW Mark II 157,9 cm ±6,4');
    expect(text).toContain('Wzrost przy menarche / 0,955 157,3 cm ±3,3');
    expect(text).toContain('Profil po menarche:');
    expect(text).toContain('RWT: poza konsensusem, bo metoda nie zna statusu menarche');
    expect(text).toContain('waga ×0,25 po menarche');
    expect(text).toContain('tablica 3.1c (po menarche, ze znanym wiekiem menarche), wiersz 11,5 l; warianty: wiek dokładny 161,2 cm, wiek obcięty 154,6 cm');
    expect(text).toContain('Po menarche użyto tablicy dla dziewcząt „przeciętnych"');
    expect(text).not.toContain('dzieci przyspieszone o ponad 2 lata osiągają zwykle wzrost wyższy');
  });
  it('bez menarche (przed menarche): TW2 z tab. 3.1a, RWT w konsensusie, MPH z pełną wagą; chłopiec bez TW2', () => {
    const pre = C.computeFinalHeightPrediction({ ...P, postmenarcheal: false, menarcheAgeYears: null, heightAtMenarcheCm: null, bp: { available: true, predictedAdultHeightCm: 165.3, errorBoundHalfWidthCm: 6.4 } });
    expect(pre.postmenarcheal).toBe(false);
    expect(pre.excludedMethods).toEqual(['khamis']); // tylko bramka Δ +39
    expect(pre.methods.find((m) => m.key === 'tw2')).toMatchObject({ tw2Table: '3.1a', tw2Extrapolated: false, levelKey: 'lowered' });
    expect(pre.methods.find((m) => m.key === 'menarche')).toBeUndefined();
    expect(pre.mphWeightFactor).toBe(1);
    // GROWTH-PRED-TW2B: chłopiec dostaje wiersz TW Mark II z tab. 2.1 (silnik wołany z karty), bez profilu po menarche
    const boy = C.computeFinalHeightPrediction({ ...P, sex: 'M', postmenarcheal: null, tw2: null, menarche: null });
    expect(boy.methods.find((m) => m.key === 'tw2')).toMatchObject({ tw2Table: '2.1', tw2Extrapolated: false, levelKey: 'lowered', excluded: false });
    expect(boy.methods.find((m) => m.key === 'menarche')).toBeUndefined();
    expect(boy.postmenarcheal).toBe(false);
    expect(boy.mphWeightFactor).toBe(1);
    expect(C._gateFor('rwt', 36, { postmenarcheal: true })).toMatchObject({ excluded: true, factor: 0 });
    expect(C._gateFor('bp', 36, { postmenarcheal: true })).toMatchObject({ excluded: false, factor: 1 });
  });
});

describe('GROWTH-PRED-TW2B — chłopcy (tab. 2.1) i wzrost przy menarche z pola', () => {
  const B = (o) => T({ sex: 'M', chronologicalAgeMonths: 108, currentHeightCm: 145, boneAgeYears: 12, ...o });
  it('transkrypcja tab. 2.1: rozmiar 26 wierszy 6,0–18,5; komórki rozstrzygnięte wobec OCR (9,0 SD 4,1; 13,0 stała 99; 16,0 stała 80)', () => {
    const t = D.boys.all;
    expect(t.table).toBe('2.1');
    expect(t.rows.length).toBe(26);
    expect(t.rows[0]).toMatchObject({ rowAge: 6, h: 1.28, ca: -7.5, rus: -0.12, konst: 75, residualSdCm: 4.7, r: 0.82 });
    expect(t.rows.find((r) => r.rowAge === 9)).toMatchObject({ h: 1.16, ca: -5.0, rus: -1.30, konst: 79, residualSdCm: 4.1, r: 0.87 });
    expect(t.rows.find((r) => r.rowAge === 13)).toMatchObject({ h: 1.01, ca: -2.1, rus: -3.90, konst: 99, residualSdCm: 3.7, r: 0.89 });
    expect(t.rows.find((r) => r.rowAge === 16)).toMatchObject({ h: 0.85, ca: -0.4, rus: -2.65, konst: 80, residualSdCm: 2.9, r: 0.93 });
    expect(t.rows[25]).toMatchObject({ rowAge: 18.5, h: 0.98, ca: 0, rus: -1.90, konst: 37, residualSdCm: 1.4, r: 0.99 });
  });
  it('chłopiec 9 l, 145 cm, BA 12: 1,16·145 − 5,0·9 − 1,30·12 + 79 = 186,6 ±6,7 (1,645·4,1), poziom obniżony', () => {
    const r = B({});
    expect(r).toMatchObject({ available: true, table: '2.1', rowAge: 9, extrapolatedBelowTable: false, extrapolatedAboveTable: false, variants: null });
    expect(r.predictedAdultHeightCm).toBeCloseTo(186.6, 1);
    expect(r.errorBoundHalfWidthCm).toBeCloseTo(6.7, 1);
    expect(r.notes.join(' ')).toContain('równanie „1" (3 zmienne, tab. 2.1) bez przyrostu wzrostu w ostatnim roku (tab. 2.2 od 11. roku życia)');
    expect(r.notes.join(' ')).toContain('Greulicha');
  });
  it('brzegi chłopców: poniżej 6 lat poza zakresem; 19-latek z niezrośniętymi nasadami → ostatni wiersz 18,5 z flagą; powyżej 20 lat poza zakresem', () => {
    expect(B({ chronologicalAgeMonths: 66, currentHeightCm: 112, boneAgeYears: 5.5 })).toMatchObject({ available: false, reason: 'out-of-range' });
    const old = B({ chronologicalAgeMonths: 228, currentHeightCm: 172, boneAgeYears: 17 });
    expect(old).toMatchObject({ available: true, rowAge: 18.5, extrapolatedAboveTable: true });
    // 0,98·172 − 1,90·17 + 37 = 173,3
    expect(old.predictedAdultHeightCm).toBeCloseTo(173.3, 1);
    expect(old.notes.join(' ')).toContain('niezrośniętymi nasadami');
    expect(B({ chronologicalAgeMonths: 246 })).toMatchObject({ available: false, reason: 'out-of-range' });
  });
  it('karta: chłopiec z TW Mark II w konsensusie obok BP i RWT; akapit nazywa tablicę 2.1 i chłopców', () => {
    const boyP = { sex: 'M', ageYears: 9, ageMonths: 108, currentHeightCm: 145, boneAgeYears: 12, motherHeightCm: 165, fatherHeightCm: 185,
      bp: { available: true, predictedAdultHeightCm: 179.0, errorBoundHalfWidthCm: 5.7 },
      rwt: { available: true, predictedAdultHeightCm: 190.7, errorBoundHalfWidthCm: 4.9 },
      khamis: { available: true, predictedAdultHeightCm: 193.5, errorBoundHalfWidthCm: 5.3 } };
    const f = C.computeFinalHeightPrediction(boyP);
    const tw2 = f.methods.find((m) => m.key === 'tw2');
    expect(tw2).toMatchObject({ tw2Table: '2.1', excluded: false });
    expect(tw2.cm).toBeCloseTo(186.6, 1);
    expect(f.excludedMethods).toEqual(['khamis']);
    expect(f.postmenarcheal).toBe(false);
    const text = C.render(boyP).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text).toContain('TW Mark II 186,6 cm ±6,7');
    expect(text).toContain('równania Tannera i wsp. (1983) dla chłopców, tablica 2.1 (3 zmienne: wzrost, wiek metrykalny, wiek kostny), wiersz 9 l');
    expect(text).not.toContain('Profil po menarche:');
  });
});

describe('GROWTH-PRED-TW2C — tab. 2.2 (4 zmienne, z przyrostem wzrostu) i dobór przyrostu z historii', () => {
  const S = win.selectTW2HeightIncrement;
  it('transkrypcja tab. 2.2: 15 wierszy 11,0–18,0; komórki wobec druku (11,0; 12,0; 14,5; 16,0 przyrost 0; 18,0 SD 0,7)', () => {
    const t = D.boys.withIncrement;
    expect(t.table).toBe('2.2');
    expect(t.rows.length).toBe(15);
    expect(t.incrementWindowYears).toEqual([0.83, 1.12]);
    expect(t.rows[0]).toMatchObject({ rowAge: 11, h: 1.19, ca: -3.1, rus: -1.50, dh: -0.3, konst: 59, residualSdCm: 3.8, r: 0.89 });
    expect(t.rows.find((r) => r.rowAge === 12)).toMatchObject({ h: 1.15, ca: -2.3, rus: -2.73, dh: -1.5, konst: 73, residualSdCm: 3.2, r: 0.93 });
    expect(t.rows.find((r) => r.rowAge === 14.5)).toMatchObject({ h: 0.92, ca: -0.8, rus: -4.82, dh: -0.4, konst: 110, residualSdCm: 3.1, r: 0.92 });
    expect(t.rows.find((r) => r.rowAge === 16)).toMatchObject({ h: 0.78, ca: -0.4, rus: -2.25, dh: 0, konst: 84, residualSdCm: 2.8, r: 0.91 });
    expect(t.rows[14]).toMatchObject({ rowAge: 18, h: 1.01, ca: -0.3, rus: -0.55, dh: 0, konst: 14, residualSdCm: 0.7, r: 0.99 });
  });
  it('dobór przyrostu: okno 0,83–1,12 roku, pomiar najbliższy roku, tempo przeliczone na rok; poza oknem — niedostępny', () => {
    const r = S({ measurements: [{ ageMonths: 132, height: 144 }, { ageMonths: 120, height: 138 }, { ageMonths: 138, height: 147 }], currentAgeMonths: 144, currentHeightCm: 150 });
    expect(r).toMatchObject({ available: true, incrementCmPerYear: 6, deltaCm: 6, intervalYears: 1, intervalMonths: 12, fromAgeMonths: 132, fromHeightCm: 144 });
    const r13 = S({ measurements: [{ ageMonths: 131, height: 143.5 }], currentAgeMonths: 144, currentHeightCm: 150 });
    expect(r13).toMatchObject({ available: true, intervalMonths: 13, deltaCm: 6.5 });
    expect(r13.incrementCmPerYear).toBeCloseTo(6.0, 1); // 6,5 cm / 1,083 roku
    expect(S({ measurements: [{ ageMonths: 135, height: 146 }], currentAgeMonths: 144, currentHeightCm: 150 })).toMatchObject({ available: false, reason: 'no-measurement-in-window' });
    expect(S({ measurements: [{ ageMonths: 129, height: 146 }], currentAgeMonths: 144, currentHeightCm: 150 })).toMatchObject({ available: false, reason: 'no-measurement-in-window' }); // 15 mies. > 1,12 roku
    expect(S({ measurements: [], currentAgeMonths: 144, currentHeightCm: 150 })).toMatchObject({ available: false });
    expect(S({ measurements: [{ ageMonths: 132, height: 144 }], currentAgeMonths: null, currentHeightCm: 150 })).toMatchObject({ available: false, reason: 'missing-input' });
  });
  it('chłopiec 12 l, 150 cm, BA 12, przyrost 6 cm/rok: tab. 2.2 → 1,15·150 − 2,3·12 − 2,73·12 − 1,5·6 + 73 = 176,1 ±5,3; bez przyrostu 178,1', () => {
    const r = T({ sex: 'M', chronologicalAgeMonths: 144, currentHeightCm: 150, boneAgeYears: 12, heightIncrementCmPerYear: 6, heightIncrementIntervalYears: 1, heightIncrementFromAgeMonths: 132 });
    expect(r).toMatchObject({ available: true, table: '2.2', rowAge: 12, heightIncrementCmPerYear: 6, heightIncrementIntervalYears: 1, heightIncrementFromAgeMonths: 132, extrapolatedAboveTable: false });
    expect(r.predictedAdultHeightCm).toBeCloseTo(176.1, 1);
    expect(r.errorBoundHalfWidthCm).toBeCloseTo(5.3, 1);
    expect(r.withoutIncrementCm).toBeCloseTo(178.1, 1);
    expect(r.coefficients.dh).toBe(-1.5);
    expect(r.notes[0]).toContain('równanie „2" (4 zmienne, tab. 2.2): przyrost wzrostu 6 cm/rok z ostatnich 12 mies.');
    expect(r.notes[0]).toContain('bez przyrostu (tab. 2.1) byłoby 178,1 cm');
  });
  it('brzegi tab. 2.2: przed 11 l przyrost ignorowany (2.1); 10 l 9 mies. → wiersz 11,0; 19-latek → wiersz 18,0 z flagą; bez przyrostu od 11 l nota o braku pomiaru', () => {
    const young = T({ sex: 'M', chronologicalAgeMonths: 120, currentHeightCm: 140, boneAgeYears: 10, heightIncrementCmPerYear: 6 });
    expect(young).toMatchObject({ table: '2.1', heightIncrementCmPerYear: null, withoutIncrementCm: null });
    expect(young.notes[0]).toContain('tab. 2.2 od 11. roku życia');
    const edge = T({ sex: 'M', chronologicalAgeMonths: 129, currentHeightCm: 145, boneAgeYears: 11, heightIncrementCmPerYear: 5 });
    expect(edge).toMatchObject({ table: '2.2', rowAge: 11 });
    const old = T({ sex: 'M', chronologicalAgeMonths: 228, currentHeightCm: 172, boneAgeYears: 17, heightIncrementCmPerYear: 2 });
    expect(old).toMatchObject({ table: '2.2', rowAge: 18, extrapolatedAboveTable: true });
    // 1,01·172 − 0,3·19 − 0,55·17 + 0·2 + 14 = 172,7
    expect(old.predictedAdultHeightCm).toBeCloseTo(172.7, 1);
    const none = T({ sex: 'M', chronologicalAgeMonths: 144, currentHeightCm: 150, boneAgeYears: 12 });
    expect(none).toMatchObject({ table: '2.1' });
    expect(none.notes[0]).toContain('brak pomiaru sprzed 10–13 mies.');
  });
  it('karta: wiersz TW Mark II z tab. 2.2, akapit nazywa 4 zmienne i przyrost', () => {
    const boyP = { sex: 'M', ageYears: 12, ageMonths: 144, currentHeightCm: 150, boneAgeYears: 12, motherHeightCm: 165, fatherHeightCm: 185,
      tw2: T({ sex: 'M', chronologicalAgeMonths: 144, currentHeightCm: 150, boneAgeYears: 12, heightIncrementCmPerYear: 6, heightIncrementIntervalYears: 1 }),
      bp: { available: true, predictedAdultHeightCm: 179.4, errorBoundHalfWidthCm: 4.6 },
      rwt: { available: true, predictedAdultHeightCm: 180.3, errorBoundHalfWidthCm: 6.1 } };
    const f = C.computeFinalHeightPrediction(boyP);
    expect(f.methods.find((m) => m.key === 'tw2')).toMatchObject({ tw2Table: '2.2', excluded: false });
    const text = C.render(boyP).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text).toContain('TW Mark II 176,1 cm ±5,3');
    expect(text).toContain('tablica 2.2 (4 zmienne: wzrost, wiek metrykalny, wiek kostny, przyrost wzrostu w ostatnim roku), wiersz 12 l');
    expect(text).toContain('przyrost wzrostu 6 cm/rok z ostatnich 12 mies.');
  });
});

describe('GROWTH-PRED-TW2C — wiek kostny przy menarche z pola', () => {
  it('pseudometoda: wzrost przy menarche 147 cm i wiek kostny przy menarche 11,5 → baza 153,9 + 4,7 = 158,6 ±3,4', () => {
    const r = M({ heightAtMenarcheCm: 147, boneAgeAtMenarcheYears: 11.5, menarcheAgeYears: 8.75, currentHeightCm: 152 });
    expect(r.baseCm).toBeCloseTo(153.9, 1);
    expect(r.boneAgeAdjustmentCm).toBeCloseTo(4.7, 1);
    expect(r.predictedAdultHeightCm).toBeCloseTo(158.6, 1);
    expect(r.errorBoundHalfWidthCm).toBeCloseTo(3.4, 1);
    expect(r.notes[0]).toContain('korekta na wiek kostny przy menarche 11,5 l');
  });
});

describe('GROWTH-PRED-TW2D — równania dziewcząt z przyrostami (tab. 3.2a/3.2b/3.3a/3.3b)', () => {
  const S = win.selectTW2HeightIncrement;
  it('transkrypcja: rozmiary i komórki wobec druku (3.2a 8,0 i 12,5; 3.2b 11,5 i 16,0; 3.3a 10,0 i 14,5; 3.3b 11,5 i 13,5); okno 0,88–1,12 roku', () => {
    const g = D.girls;
    expect(g.premenarchealHeightIncrement.rows.length).toBe(10);
    expect(g.postmenarchealHeightIncrement.rows.length).toBe(10);
    expect(g.premenarchealBothIncrements.rows.length).toBe(10);
    expect(g.postmenarchealBothIncrements.rows.length).toBe(5);
    expect(g.incrementWindowYears).toEqual([0.88, 1.12]);
    expect(g.premenarchealHeightIncrement.rows[0]).toMatchObject({ rowAge: 8, h: 0.80, ca: -3.4, rus: -1.80, dh: 1.1, konst: 99, residualSdCm: 3.2, r: 0.87 });
    expect(g.premenarchealHeightIncrement.rows[9]).toMatchObject({ rowAge: 12.5, h: 0.98, ca: -1.2, rus: -3.80, dh: -0.4, konst: 80, residualSdCm: 3.0, r: 0.81 });
    expect(g.postmenarchealHeightIncrement.rows[0]).toMatchObject({ rowAge: 11.5, h: 0.99, ca: -1.5, rus: 0, dh: 0.6, konst: 20, residualSdCm: 1.5, r: 0.96, men: 0 });
    expect(g.postmenarchealHeightIncrement.rows[9]).toMatchObject({ rowAge: 16, h: 1.10, ca: 0, rus: -1.30, dh: 0, konst: 5, residualSdCm: 0.4, r: 0.99 });
    expect(g.premenarchealBothIncrements.rows[0]).toMatchObject({ rowAge: 10, h: 0.92, ca: -2.4, rus: -2.50, dh: -1.6, drus: 0.3, konst: 95, residualSdCm: 3.0, r: 0.87 });
    expect(g.premenarchealBothIncrements.rows[9]).toMatchObject({ rowAge: 14.5, h: 1.31, ca: 0, rus: -4.75, dh: -0.1, drus: 2.7, konst: 19, residualSdCm: 1.8, r: 0.95 });
    expect(g.postmenarchealBothIncrements.rows[0]).toMatchObject({ rowAge: 11.5, h: 1.11, ca: 0, rus: -0.50, dh: 0.7, drus: 2.2, konst: -14, residualSdCm: 1.2, r: 0.98 });
    expect(g.postmenarchealBothIncrements.rows[4]).toMatchObject({ rowAge: 13.5, h: 0.99, ca: 0, rus: -0.20, dh: 0.8, drus: 0.3, konst: 4, residualSdCm: 1.1, r: 0.98 });
  });
  it('dobór przyrostu: okno dziewcząt 0,88–1,12 (10 mies. poza, u chłopca w oknie); przyrost wieku kostnego z tego samego pomiaru', () => {
    const r = S({ sex: 'F', measurements: [{ ageMonths: 138, height: 148, boneAgeYears: 12 }], currentAgeMonths: 150, currentHeightCm: 155, currentBoneAgeYears: 13 });
    expect(r).toMatchObject({ available: true, incrementCmPerYear: 7, boneAgeIncrementYearsPerYear: 1, fromBoneAgeYears: 12, windowYears: [0.88, 1.12] });
    expect(S({ sex: 'F', measurements: [{ ageMonths: 140, height: 148 }], currentAgeMonths: 150, currentHeightCm: 155 })).toMatchObject({ available: false, reason: 'no-measurement-in-window' });
    expect(S({ sex: 'M', measurements: [{ ageMonths: 140, height: 148 }], currentAgeMonths: 150, currentHeightCm: 155 })).toMatchObject({ available: true, windowYears: [0.83, 1.12] });
    expect(S({ sex: 'F', measurements: [{ ageMonths: 138, height: 148 }], currentAgeMonths: 150, currentHeightCm: 155, currentBoneAgeYears: 13 })).toMatchObject({ available: true, boneAgeIncrementYearsPerYear: null, fromBoneAgeYears: null });
  });
  it('przed menarche: 9 l z przyrostem 7 cm/rok → 3.2a 164,8 ±5,3 (bez: 3.1a 168,3); z oboma przyrostami w 9 l nadal 3.2a (nota o pominięciu RUS); 12 l z oboma → 3.3a', () => {
    const a = T({ sex: 'F', chronologicalAgeMonths: 108, currentHeightCm: 135, boneAgeYears: 9, postmenarcheal: false, heightIncrementCmPerYear: 7, heightIncrementIntervalYears: 1 });
    expect(a).toMatchObject({ table: '3.2a', rowAge: 9, heightIncrementCmPerYear: 7, boneAgeIncrementYearsPerYear: null });
    // 0,95·135 − 2,9·9 − 2,15·9 − 2,0·7 + 96 = 164,8
    expect(a.predictedAdultHeightCm).toBeCloseTo(164.8, 1);
    expect(a.errorBoundHalfWidthCm).toBeCloseTo(5.3, 1);
    expect(a.withoutIncrementCm).toBeCloseTo(168.3, 1);
    expect(a.notes[0]).toContain('równanie „2" (4 zmienne, tab. 3.2a)');
    const both9 = T({ sex: 'F', chronologicalAgeMonths: 108, currentHeightCm: 135, boneAgeYears: 9, postmenarcheal: false, heightIncrementCmPerYear: 7, boneAgeIncrementYearsPerYear: 1.2 });
    expect(both9).toMatchObject({ table: '3.2a', boneAgeIncrementYearsPerYear: null });
    expect(both9.notes.join(' ')).toContain('przyrost wieku kostnego (1,2 roku/rok) pominięty — tab. 3.3 obejmuje 10,0–14,5 l');
    const b = T({ sex: 'F', chronologicalAgeMonths: 144, currentHeightCm: 150, boneAgeYears: 12, postmenarcheal: false, heightIncrementCmPerYear: 6, boneAgeIncrementYearsPerYear: 1.5, heightIncrementIntervalYears: 1 });
    expect(b).toMatchObject({ table: '3.3a', rowAge: 12, boneAgeIncrementYearsPerYear: 1.5 });
    // 0,85·150 − 1,1·12 − 3,60·12 − 0,8·6 + 1,9·1,5 + 96 = 165,15
    expect(b.predictedAdultHeightCm).toBeCloseTo(165.15, 0);
    expect(b.errorBoundHalfWidthCm).toBeCloseTo(4.3, 1);
    expect(b.coefficients.drus).toBe(1.9);
    expect(b.notes[0]).toContain('równanie „3" (5 zmiennych, tab. 3.3a): przyrost wzrostu 6 cm/rok i wieku kostnego 1,5 roku/rok');
  });
  it('przed menarche 13,5 l: sam przyrost wzrostu → 3.1a (równanie 2 gorsze, s. 774); oba przyrosty → 3.3a; 7 l → 3.1a (poza tablicami z przyrostem)', () => {
    const only = T({ sex: 'F', chronologicalAgeMonths: 162, currentHeightCm: 158, boneAgeYears: 13, postmenarcheal: false, heightIncrementCmPerYear: 5 });
    expect(only).toMatchObject({ table: '3.1a', rowAge: 13.5, heightIncrementCmPerYear: null });
    expect(only.notes[0]).toContain('w 13–14,5 l równanie 2 przewiduje gorzej niż 1');
    expect(T({ sex: 'F', chronologicalAgeMonths: 162, currentHeightCm: 158, boneAgeYears: 13, postmenarcheal: false, heightIncrementCmPerYear: 5, boneAgeIncrementYearsPerYear: 1 })).toMatchObject({ table: '3.3a', rowAge: 13.5 });
    const young = T({ sex: 'F', chronologicalAgeMonths: 84, currentHeightCm: 122, boneAgeYears: 7, postmenarcheal: false, heightIncrementCmPerYear: 6 });
    expect(young).toMatchObject({ table: '3.1a', rowAge: 7 });
    expect(young.notes[0]).toContain('poza zakresem tablic z przyrostem');
  });
  it('po menarche: 13 l z przyrostem 4 cm/rok → 3.2b 161,5 ±2,0 (bez: 3.1c 163,1); 12,5 l z oboma → 3.3b 160,0 ±1,8; 14,5 l z oboma → 3.2b (3.3b tylko 11,5–13,5); wiek menarche nieznany → 3.2b', () => {
    const a = T({ sex: 'F', chronologicalAgeMonths: 156, currentHeightCm: 158, boneAgeYears: 13, postmenarcheal: true, menarcheAgeYears: 12.2, heightIncrementCmPerYear: 4, heightIncrementIntervalYears: 1 });
    expect(a).toMatchObject({ table: '3.2b', rowAge: 13, postmenarcheal: true });
    // 1,00·158 − 0,5·13 − 0·13 + 1,0·4 + 6 = 161,5
    expect(a.predictedAdultHeightCm).toBeCloseTo(161.5, 1);
    expect(a.errorBoundHalfWidthCm).toBeCloseTo(2.0, 1);
    expect(a.withoutIncrementCm).toBeCloseTo(163.1, 1);
    expect(a.coefficients.men).toBe(0); // tab. 3.2b bez członu wieku menarche
    const b = T({ sex: 'F', chronologicalAgeMonths: 150, currentHeightCm: 155, boneAgeYears: 13, postmenarcheal: true, menarcheAgeYears: 11.5, heightIncrementCmPerYear: 7, boneAgeIncrementYearsPerYear: 1, heightIncrementIntervalYears: 1 });
    expect(b).toMatchObject({ table: '3.3b', rowAge: 12.5, boneAgeIncrementYearsPerYear: 1 });
    // 1,03·155 − 0,40·13 + 0,8·7 + 0,9·1 − 1 = 160,0
    expect(b.predictedAdultHeightCm).toBeCloseTo(160.0, 1);
    expect(b.errorBoundHalfWidthCm).toBeCloseTo(1.8, 1);
    expect(b.withoutIncrementCm).toBeCloseTo(159.2, 1);
    const c = T({ sex: 'F', chronologicalAgeMonths: 174, currentHeightCm: 162, boneAgeYears: 14.5, postmenarcheal: true, menarcheAgeYears: 12, heightIncrementCmPerYear: 2, boneAgeIncrementYearsPerYear: 1 });
    expect(c).toMatchObject({ table: '3.2b', rowAge: 14.5, boneAgeIncrementYearsPerYear: null });
    expect(c.notes.join(' ')).toContain('pominięty — tab. 3.3 obejmuje 11,5–13,5 l');
    expect(T({ sex: 'F', chronologicalAgeMonths: 144, currentHeightCm: 152, boneAgeYears: 12.5, postmenarcheal: true, heightIncrementCmPerYear: 5 })).toMatchObject({ table: '3.2b', rowAge: 12 });
  });
  it('po menarche przed 11,5 r.ż. z przyrostem (przypadek właściciela): 3.2b wiersz 11,5 w dwóch wariantach, wynik = środek, przedział rozszerzony', () => {
    const r = T({ sex: 'F', chronologicalAgeMonths: 105, currentHeightCm: 147.3, boneAgeYears: 12, postmenarcheal: true, menarcheAgeYears: 8.75, heightIncrementCmPerYear: 8, heightIncrementIntervalYears: 1 });
    expect(r).toMatchObject({ table: '3.2b', rowAge: 11.5, extrapolatedBelowTable: true });
    // dokładny: 0,99·147,3 − 1,5·8,75 + 0,6·8 + 20 = 157,5; obcięty (11,5 l): 153,4 → środek 155,4
    expect(r.variants.exactCa).toBeCloseTo(157.5, 1);
    expect(r.variants.clampedCa).toBeCloseTo(153.4, 1);
    expect(r.predictedAdultHeightCm).toBeCloseTo(155.4, 0);
    expect(r.errorBoundHalfWidthCm).toBeCloseTo(4.5, 0);
    expect(r.withoutIncrementCm).toBeCloseTo(157.9, 1); // 3.1c z tymi samymi wariantami
  });
  it('karta: akapit nazywa tablicę 3.3b (5 zmiennych) albo 3.2a (4 zmienne) i przyrosty', () => {
    const girlP = { sex: 'F', ageYears: 12.5, ageMonths: 150, currentHeightCm: 155, boneAgeYears: 13, motherHeightCm: 165, fatherHeightCm: 185, postmenarcheal: true, menarcheAgeYears: 11.5,
      tw2: T({ sex: 'F', chronologicalAgeMonths: 150, currentHeightCm: 155, boneAgeYears: 13, postmenarcheal: true, menarcheAgeYears: 11.5, heightIncrementCmPerYear: 7, boneAgeIncrementYearsPerYear: 1, heightIncrementIntervalYears: 1 }),
      bp: { available: true, predictedAdultHeightCm: 162.0, errorBoundHalfWidthCm: 3.3 } };
    const text = C.render(girlP).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text).toContain('TW Mark II 160,0 cm ±1,8');
    expect(text).toContain('tablica 3.3b (po menarche; 5 zmiennych: wzrost, wiek metrykalny, wiek kostny, przyrost wzrostu i przyrost wieku kostnego w ostatnim roku), wiersz 12,5 l');
    expect(text).toContain('przyrost wzrostu 7 cm/rok i wieku kostnego 1 roku/rok z ostatnich 12 mies.');
    const preP = { sex: 'F', ageYears: 9, ageMonths: 108, currentHeightCm: 135, boneAgeYears: 9, motherHeightCm: 165, fatherHeightCm: 185, postmenarcheal: false,
      tw2: T({ sex: 'F', chronologicalAgeMonths: 108, currentHeightCm: 135, boneAgeYears: 9, postmenarcheal: false, heightIncrementCmPerYear: 7, heightIncrementIntervalYears: 1 }),
      bp: { available: true, predictedAdultHeightCm: 166.0, errorBoundHalfWidthCm: 5.0 } };
    const t2 = C.render(preP).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(t2).toContain('tablica 3.2a (przed menarche; 4 zmienne: wzrost, wiek metrykalny, wiek kostny, przyrost wzrostu w ostatnim roku), wiersz 9 l');
    expect(t2).toContain('bez przyrostu (tab. 3.1a) byłoby 168,3 cm');
  });
});

// P-WIEK-KOSTNY-ODCZYT: przyrost wieku kostnego tylko między dwoma badaniami, przez odstęp między nimi.
describe('TW2 — przyrost wieku kostnego liczony od badania, nie od dnia wizyty', () => {
  const S = win.selectTW2HeightIncrement;
  // Dziewczynka 12 lat 6 mies. (150 mies.) po menarche, 150 cm; pomiar sprzed roku ma wiek kostny 12.
  const we = (extra) => S({ sex: 'F', currentAgeMonths: 150, currentHeightCm: 150, currentBoneAgeYears: 12,
    measurements: [{ ageMonths: 138, height: 144.5, boneAgeYears: 12 }], ...extra });

  it('badanie porównane samo ze sobą nie daje przyrostu 0; przyrost wzrostu zostaje', () => {
    const r = we({ currentBoneAgeAtMonths: 138 });
    expect(r).toMatchObject({ available: true, incrementCmPerYear: 5.5, intervalMonths: 12, fromBoneAgeYears: 12 });
    expect(r.boneAgeIncrementYearsPerYear).toBeNull();
    const wynik = (przyrost) => T({ sex: 'F', chronologicalAgeMonths: 150, currentHeightCm: 150, boneAgeYears: 12,
      postmenarcheal: true, menarcheAgeYears: 12, heightIncrementCmPerYear: 5.5, heightIncrementIntervalYears: 1,
      heightIncrementFromAgeMonths: 138, boneAgeIncrementYearsPerYear: przyrost }).predictedAdultHeightCm;
    expect(wynik(0)).toBeCloseTo(153.1, 1);
    expect(wynik(r.boneAgeIncrementYearsPerYear)).toBeCloseTo(154.8, 1);
  });

  it('czas badania nieznany (null) albo nieczytelny: bez przyrostu wieku kostnego', () => {
    expect(we({ currentBoneAgeYears: 13, currentBoneAgeAtMonths: null }).boneAgeIncrementYearsPerYear).toBeNull();
    expect(we({ currentBoneAgeYears: 13, currentBoneAgeAtMonths: '' }).boneAgeIncrementYearsPerYear).toBeNull();
  });

  it('dzieli przez odstęp między badaniami i trzyma go w oknie przyrostu wzrostu', () => {
    // Wizyta 12 mies. po tamtym pomiarze, badania co 11 mies. (0,917 roku): 1 rok / 0,917 = 1,1 na rok.
    expect(we({ currentBoneAgeYears: 13, currentBoneAgeAtMonths: 149 }).boneAgeIncrementYearsPerYear).toBeCloseTo(1.1, 5);
    // 10 mies. (0,83 roku) mieści się w oknie chłopców 0,83–1,12, a nie dziewcząt 0,88–1,12; 6 mies. w żadnym.
    expect(we({ currentBoneAgeYears: 13, currentBoneAgeAtMonths: 148 }).boneAgeIncrementYearsPerYear).toBeNull();
    expect(we({ sex: 'M', currentBoneAgeYears: 13, currentBoneAgeAtMonths: 148 }).boneAgeIncrementYearsPerYear).toBeCloseTo(1.2, 5);
    expect(we({ sex: 'M', currentBoneAgeYears: 13, currentBoneAgeAtMonths: 144 }).boneAgeIncrementYearsPerYear).toBeNull();
  });

  it('badanie z tej wizyty i dawne wywołanie bez pola dają ten sam wynik co dotąd', () => {
    expect(we({ currentBoneAgeYears: 13.2, currentBoneAgeAtMonths: 150 })).toEqual(we({ currentBoneAgeYears: 13.2 }));
    expect(we({ currentBoneAgeYears: 13.2 }).boneAgeIncrementYearsPerYear).toBeCloseTo(1.2, 5);
  });
});
