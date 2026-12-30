import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-STRATEGIA-DOMYSLNA (docs/clinical/ALGORITHMS.md): nowe wyniki wzrastania, z których plan bierze strategię domyślną,
// od razu przeliczają plan. Prawdziwe zatwierdzanie wyników z vilda_advanced_growth.js. Dane wyłącznie fikcyjne.
const win = {};
loadBrowserScript('vilda_advanced_growth.js', win);
const { commitAdvancedGrowthCalculationState: zatwierdz, clearAdvancedGrowthDataPayload: wyczysc } = win.VildaAdvancedGrowth;
const wynik = (zmiany = {}) => ({ measurements: [{ ageMonths: 84, height: 128, weight: 42 }], targetHeight: 159.5,
  finalHeightPrediction: { cm: 153 }, tempo: { cmPerYear: 2, alarm: true, severity: 'danger', normLabel: '≥ 5 cm/rok' }, ...zmiany });
const TEMPO = wynik().tempo;

describe('P-STRATEGIA-DOMYSLNA', () => {
  beforeEach(() => { win.advancedGrowthData = null; win.debouncedUpdate = undefined; zatwierdz(wynik(), { global: win }); win.debouncedUpdate = vi.fn(); });

  it.each([
    ['pomiar usunięty (brak tempa)', { tempo: null }],
    ['pomiar poprawiony (inne tempo)', { tempo: { ...TEMPO, cmPerYear: 7, alarm: false, severity: null } }],
    ['to samo tempo, inna ocena (np. pokwitanie)', { tempo: { ...TEMPO, alarm: false, severity: 'warn' } }],
    ['inna sama wartość tempa', { tempo: { ...TEMPO, cmPerYear: 3 } }],
    ['sam alarm', { tempo: { ...TEMPO, alarm: false } }],
    ['sam poziom oceny', { tempo: { ...TEMPO, severity: 'warn' } }],
    ['sama norma tempa', { tempo: { ...TEMPO, normLabel: '≥ 4 cm/rok' } }],
    ['sam próg tempa', { tempo: { ...TEMPO, threshold: { threshold: 4 } } }],
    ['tempo z dawnego zapisu', { growthVelocity: 2 }],
    ['inna sama masa dawnego pomiaru (ostrzeżenia o ubytku masy)', { measurements: [{ ageMonths: 84, height: 128, weight: 95 }] }],
    ['dawny pomiar bez wpływu na tempo', { measurements: [] }],
    ['inna prognoza wzrostu', { finalHeightPrediction: { cm: 150 } }],
    ['inny wzrost docelowy', { targetHeight: 165 }],
  ])('przelicza plan: %s', (_, zmiany) => {
    zatwierdz(wynik(zmiany), { global: win });
    expect(win.debouncedUpdate).toHaveBeenCalledTimes(1);
    // Przeliczenie planu liczy wzrastanie jeszcze raz. Te same wyniki nie zamawiają następnego.
    zatwierdz(wynik(zmiany), { global: win });
    expect(win.debouncedUpdate).toHaveBeenCalledTimes(1);
    expect(win.advancedGrowthData).toMatchObject(zmiany);
  });

  it('nie przelicza, gdy zmieniły się tylko dane, których plan nie czyta', () => {
    zatwierdz(wynik({ name: 'Fikcyjna Kontrolna' }), { global: win });
    expect(win.debouncedUpdate).not.toHaveBeenCalled();
  });

  it('wyczyszczenie wyników też przelicza plan, a strona bez planu (np. DocPro) działa bez zmian', () => {
    wyczysc({ global: win });
    expect(win.debouncedUpdate).toHaveBeenCalledTimes(1);
    delete win.debouncedUpdate;
    zatwierdz(wynik(), { global: win });
    expect(win.advancedGrowthData.tempo.cmPerYear).toBe(2);
  });
});
