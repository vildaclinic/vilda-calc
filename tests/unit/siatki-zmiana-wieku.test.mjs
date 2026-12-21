import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

function form(source = 'WHO') {
  const elements = {
    dataToggleContainer: { dataset: {} },
    sourceWho: { checked: source === 'WHO', value: 'WHO' },
    sourcePalczewska: { checked: source === 'PALCZEWSKA', value: 'PALCZEWSKA' },
    sourceOlaf: { checked: source === 'OLAF', value: 'OLAF' },
  };
  const doc = {
    getElementById: key => elements[key],
    querySelector: () => Object.values(elements).find(item => item.checked),
  };
  const win = loadBrowserScript('vilda_advanced_growth.js', { document: doc });
  const api = win.VildaAdvancedGrowth;
  const sync = (opts = {}) => api.syncGrowthDataSourceInputs({
    hasAgeSourceInput: true, ageYears: 1.25, proMode: false,
    setBmiSource(value) { win.bmiSource = value; }, ...opts,
  });
  const choices = [];
  win.calculateGrowthAdvanced = vi.fn(options => {
    choices.push([doc.querySelector().value, win.bmiSource]);
    options.vildaPersistScheduleSave();
  });
  win.vildaPersistScheduleSave = vi.fn();
  // Same format as Fp, including the selected source before any fallback.
  win.advancedGrowthData = { calculationFingerprint: 'F~1~3~78~10~~165~180~~~~' + source + '~~~' };
  return { win, api, elements, sync, choices };
}

describe('Wspólna siatka w formularzu i obliczeniach zaawansowanych', () => {
  it('zmiana trybu wyników przelicza istniejący model raz, po ustawieniu źródła, bez zapisu', () => {
    const { win, sync, choices } = form();
    sync({ proMode: true });
    sync({ proMode: true });
    expect(choices).toEqual([['PALCZEWSKA', 'PALCZEWSKA']]);
    expect(win.vildaPersistScheduleSave).not.toHaveBeenCalled();
  });

  it('sama zmiana siatki nie nadpisuje tabeli pomiarów ani historii spożycia', () => {
    const { win, sync } = form();
    const refreshIntake = vi.fn();
    const basicHook = vi.fn();
    Object.defineProperty(win, 'syncAdvancedGrowthRowsToBasic', { get: basicHook });
    win.calculateGrowthAdvanced.mockImplementation(options => {
      expect(options).not.toHaveProperty('syncAdvancedGrowthRowsToBasic');
      (options.refreshEstimatedIntakeVisibility || refreshIntake)({ recalcIfOpen: true });
    });
    sync({ proMode: true });
    expect(win.calculateGrowthAdvanced).toHaveBeenCalledOnce();
    expect(basicHook).not.toHaveBeenCalled();
    expect(refreshIntake).not.toHaveBeenCalled();
  });

  it('po wyczyszczeniu wieku uzgadnia pusty model z przywróconą siatką, bez zapisu', () => {
    const { api, elements, win, choices } = form('WHO');
    elements.dataToggleContainer.style = {};
    win.advancedGrowthData = { calculationFingerprint: 'M~~~~~~~~~~~WHO~~~' };
    const state = api.updateGrowthDataSourceControls(null, { age: 0 });
    expect(state.action).toBe('empty-age-default-olaf');
    expect(choices).toEqual([['OLAF', 'OLAF']]);
    expect(win.vildaPersistScheduleSave).not.toHaveBeenCalled();
    const manual = form('WHO');
    manual.elements.dataToggleContainer.dataset = { manual: '1', preferredSource: 'WHO' };
    manual.sync({ hasAgeSourceInput: false });
    expect(manual.choices).toEqual([]);
  });

  it('pozostawia ważny wybór ręczny i przywraca go po powrocie do właściwego wieku', () => {
    const { sync, elements, choices } = form('OLAF');
    elements.dataToggleContainer.dataset = { manual: '1', preferredSource: 'OLAF' };
    expect(sync()).toBe('WHO');
    expect(sync({ ageYears: 3 })).toBe('OLAF');
    expect(elements.dataToggleContainer.dataset.preferredSource).toBe('OLAF');
    const manual = form('WHO');
    manual.elements.dataToggleContainer.dataset = { manual: '1', preferredSource: 'WHO' };
    expect(manual.sync({ ageYears: 3 })).toBe('WHO');
    expect(manual.choices).toEqual([]);
    expect(choices[0]).toEqual(['WHO', 'WHO']);
  });

  it('nie dubluje przeliczenia pola wieku ani wczytywania wizyty', () => {
    const { sync, win, choices } = form('OLAF');
    expect(sync({ beforeGrowthInput: true })).toBe('WHO');
    win.__vildaPersistRestoring = true;
    expect(sync({ proMode: true })).toBe('PALCZEWSKA');
    expect(choices).toEqual([]);
  });

  it('czyta źródło z odcisku produkcyjnego, także gdy istnieją pomiary historyczne', () => {
    const { api } = form('WHO');
    vi.stubGlobal('document', { getElementById: key => ({ value: key === 'sex' ? 'F' : '' }) });
    vi.stubGlobal('advHistoryGetPreferredSource', () => 'WHO');
    vi.stubGlobal('collectAdvancedMeasurements', () => [{ height: 74, ageMonths: 12 }]);
    try {
      const data = { calculationFingerprint: api.advGrowthBuildCalculationFingerprint() };
      expect(api.calculationSourceConflict(data, 'OLAF')).toBe(true);
      expect(api.calculationSourceConflict(data, 'WHO')).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('rozpoznaje potwierdzony konflikt, dopuszcza zastępcze normy i dawne kopie bez odcisku', () => {
    const { api, win } = form('OLAF');
    const data = { ...win.advancedGrowthData, adultHeightLMS: { siatka: 'PALCZEWSKA' } };
    expect(api.calculationSourceConflict(data, 'OLAF')).toBe(false);
    expect(api.calculationSourceConflict(data, 'WHO')).toBe(true);
    for (const source of [null, 'DS', '', 'nieznana']) expect(api.calculationSourceConflict(data, source)).toBe(false);
    for (const calculationFingerprint of [null, '', 'F~1~3~WHO', 'starszy format', 12]) {
      expect(api.calculationSourceConflict({ calculationFingerprint }, 'OLAF')).toBe(false);
    }
  });
});
