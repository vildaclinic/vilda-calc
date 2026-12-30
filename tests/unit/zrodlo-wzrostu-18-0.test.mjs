import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { appSrc, funkcjaZ, tablica } from '../support/silnik-bmi.mjs';

// P-ZRODLO-18-0 — przez cały miesiąc 18;0 obowiązuje siatka wzrostu wybrana przez lekarza, tak jak w 17;11.
// Od 18;1 bez zmian: WHO wymuszone. Dane fikcyjne; wołane są produkcyjne funkcje i tablice.

const W18_0 = 18, W17_11 = 17 + 11 / 12, W18_1 = 18 + 1 / 12;

function formularz(zrodlo, { reczne = true } = {}) {
  const radio = (value) => ({ value, checked: zrodlo === value, disabled: false });
  const el = {
    dataToggleContainer: { dataset: reczne ? { manual: '1', preferredSource: zrodlo } : {}, style: {} },
    sourceWho: radio('WHO'), sourcePalczewska: radio('PALCZEWSKA'), sourceOlaf: radio('OLAF'),
  };
  const document = {
    getElementById: (id) => el[id] || null,
    querySelector: () => Object.values(el).find((e) => e.checked) || null,
  };
  const win = loadBrowserScript('vilda_advanced_growth.js', { document });
  const ustaw = (ageYears, proMode = true) => win.VildaAdvancedGrowth.syncGrowthDataSourceInputs({
    hasAgeSourceInput: true, ageYears, proMode, setBmiSource(v) { win.bmiSource = v; },
  });
  return { win, el, ustaw, wybrane: () => document.querySelector()?.value };
}

function silnik() {
  const win = {};
  for (const n of ['LMS_INFANT_HEIGHT_BOYS', 'LMS_INFANT_HEIGHT_GIRLS', 'LMS_HEIGHT_WHO_BOYS', 'LMS_HEIGHT_WHO_GIRLS', 'LMS_HEIGHT_BOYS', 'LMS_HEIGHT_GIRLS']) win[n] = tablica(n);
  for (const f of ['centile_data.js', 'vilda_centile_interpolation.js', 'vilda_sds_wzrostu.js']) loadBrowserScript(f, win);
  const T = win.VildaSdsWzrostu;
  T.ustawDane({ palCentyl: (plec, mies, c) => win.VildaCentileInterp.palCentileValue(plec, mies, c, 'HT') });
  return T;
}

/** Zapas z app.js (gdy modułu vilda_advanced_growth.js nie ma na stronie). */
const zapas = () => new Function(`
  const OLAF_DATA_MIN_AGE = 3, getVildaAdvancedGrowthAdapter = () => null;
  ${funkcjaZ(appSrc, 'normalizeGrowthDataSource')}
  ${funkcjaZ(appSrc, 'isGrowthDataSourceAllowed')}
  ${funkcjaZ(appSrc, 'getDefaultGrowthDataSource')}
  return { isGrowthDataSourceAllowed, getDefaultGrowthDataSource };`)();

describe('P-ZRODLO-18-0 — wybór siatki wzrostu w 18 lat 0 miesięcy', () => {
  for (const zrodlo of ['OLAF', 'PALCZEWSKA', 'WHO']) {
    it(`${zrodlo} zapisane z wizytą zostaje w 17;11 i 18;0`, () => {
      for (const wiek of [W17_11, W18_0]) {
        const f = formularz(zrodlo);
        expect(f.ustaw(wiek), String(wiek)).toBe(zrodlo);
        expect([f.wybrane(), f.win.bmiSource]).toEqual([zrodlo, zrodlo]);
        expect([f.el.sourceOlaf.disabled, f.el.sourceWho.disabled, f.el.sourcePalczewska.disabled]).toEqual([false, false, false]);
      }
    });
    it(`${zrodlo}: od 18;1 bez zmian — WHO`, () => {
      const f = formularz(zrodlo);
      expect(f.ustaw(W18_1)).toBe('WHO');
      expect(f.win.bmiSource).toBe('WHO');
    });
  }

  it('bez wyboru lekarza 18;0 dostaje domyślną siatkę OLAF jak 17;11; Palczewska bez PRO pozostaje niedostępna', () => {
    for (const wiek of [W17_11, W18_0]) {
      expect(formularz('', { reczne: false }).ustaw(wiek)).toBe('OLAF');
      const f = formularz('PALCZEWSKA');
      expect(f.ustaw(wiek, false)).toBe('OLAF');
      expect(f.el.sourcePalczewska.disabled).toBe(true);
    }
  });

  it('zapas w app.js ma tę samą granicę co moduł', () => {
    const A = zapas(), M = formularz('OLAF').win.VildaAdvancedGrowth;
    for (const wiek of [2, 2 + 11 / 12, 3, W17_11, W18_0, W18_1, 19]) for (const pro of [true, false]) {
      expect(A.getDefaultGrowthDataSource(wiek, pro), `${wiek}`).toBe(M.getDefaultGrowthDataSource(wiek, pro));
      for (const z of ['OLAF', 'WHO', 'PALCZEWSKA']) expect(A.isGrowthDataSourceAllowed(z, wiek, pro), `${z} ${wiek}`).toBe(M.isGrowthDataSourceAllowed(z, wiek, pro));
    }
    expect(A.isGrowthDataSourceAllowed('OLAF', W18_0, false)).toBe(true);
    expect(A.isGrowthDataSourceAllowed('OLAF', W18_1, true)).toBe(false);
  });

  it('wejście → wynik: hSDS i centyl w 18;0 z siatki wybranej w formularzu, bez siatki zastępczej', () => {
    const T = silnik();
    for (const [plec, wzrost, zrodlo, sds, centyl] of [
      ['M', 163, 'OLAF', -2.46, 0.7], ['M', 163, 'PALCZEWSKA', -2.48, 0.7], ['M', 163, 'WHO', -1.76, 3.9],
      ['M', 176, 'OLAF', -0.42, 34], ['M', 176, 'WHO', -0.02, 49],
      ['F', 152, 'OLAF', -2.21, 1.4], ['F', 152, 'PALCZEWSKA', -2.19, 1.4],
    ]) {
      const wybrana = formularz(zrodlo).ustaw(W18_0);
      const r = T.policz({ wzrost, plec, wiekMies: 216, zrodlo: wybrana });
      expect([r.siatka, r.fallback], `${plec} ${wzrost} ${zrodlo}`).toEqual([zrodlo, false]);
      expect(r.sds).toBeCloseTo(sds, 2);
      expect(Math.abs(r.centyl - centyl)).toBeLessThan(0.6);
    }
  });
});
