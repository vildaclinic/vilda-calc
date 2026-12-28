import { beforeAll, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// Z30 (P-OTYLOSC-CHPL-3, przyjęte przez właściciela 2026-12-23): panel badań „Otyłość” u dzieci podaje próg oceny
// osobno dla Wegovy (BMI ≥ 5%) i Saxendy (BMI lub Z-score BMI ≥ 4%). Źródło: ChPL Wegovy 26.10.2026 i Saxenda
// 31.07.2025, pkt 4.1 (młodzież). Test czyta dane, które panel wyświetla, i porównuje progi z modułem kryteriów.

const teksty = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(teksty) : []);

let zdania, kryteria;
beforeAll(() => {
  const okno = loadBrowserScript('lab_clinical_panels.js', {});
  zdania = teksty(okno.LabClinicalPanels.data).filter((t) => /Ocena po 12 tyg/.test(t));
  kryteria = loadBrowserScript('obesity_response_criteria.js', {}).ObesityResponseCriteria;
});

describe('Z30 — panel „Otyłość” u dzieci: ocena po 12 tygodniach', () => {
  it('trzy miejsca panelu podają próg osobno dla każdego leku', () => {
    expect(zdania).toHaveLength(3);
    for (const t of zdania) {
      expect(t, 'panel nie zamienia gwiazdek na pogrubienie').not.toContain('**');
      expect(t).toMatch(/Wegovy/);
      expect(t).toMatch(/Saxenda/);
      expect(t).toMatch(/BMI (nie zmniejszyło się )?o ≥ 5%/);
      expect(t).toMatch(/BMI lub Z-score BMI o ≥ 4%/);
      expect(t).toMatch(/przerwać i ocenić/);
      expect(t).toMatch(/maksymalnej tolerowanej|maks\. dawka tolerowana/);
    }
  });

  it('Saxenda od 12 lat: BMI według IOTF, nie 95. percentyl (Z36; ChPL Saxendy pkt 4.1, tabela 1)', () => {
    const okno = loadBrowserScript('lab_clinical_panels.js', {});
    const kwalifikacja = teksty(okno.LabClinicalPanels.data).filter((t) => /[Ll]iraglutyd.*młodzież?y? ≥ 12|Liraglutyd: EMA/.test(t) && /60 kg/.test(t));
    expect(kwalifikacja).toHaveLength(2);
    for (const t of kwalifikacja) {
      expect(t).toMatch(/BMI odpowiadającym ≥ 30 kg\/m² u dorosłych \(punkty odcięcia IOTF\)/);
      expect(t).not.toMatch(/percentyl/);
    }
  });

  it('dawnego wspólnego progu 5% nie ma w żadnym tekście paneli', () => {
    const wszystkie = teksty(loadBrowserScript('lab_clinical_panels.js', {}).LabClinicalPanels.data).join('\n');
    expect(wszystkie).not.toMatch(/redukcji BMI ≥ 5%/);
  });

  it('progi są te same co w module kryteriów (14 lat)', () => {
    const prog = (lek) => kryteria.getCriterion(lek, null, 14).group;
    expect(prog('Wegovy')).toMatchObject({ metric: 'bmiPct', thresholdPct: 5, windowWeeks: 12 });
    expect(prog('Saxenda')).toMatchObject({ metric: 'bmiPctOrZscore', thresholdPct: 4, windowWeeks: 12 });
  });
});
