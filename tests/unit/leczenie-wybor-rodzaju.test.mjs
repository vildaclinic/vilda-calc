// P-GH-DO-KARTY, etap 1: rejestr modułów leczenia i opis leczenia GH w sekcji „Leczenie”.
// Wszystkie punkty są fikcyjne. Test woła produkcyjne funkcje modułu Karty (describeGh) i produkcyjną regułę kursów
// GH (VildaTrajectoryAnalysis.ghKursy) — bez kopii reguł. Opis służy tylko do nazw i stanu; dawek nie liczy.
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

function browser() {
  const win = { document: { addEventListener() {}, removeEventListener() {} }, addEventListener() {}, removeEventListener() {} };
  loadBrowserScript('vilda_trajectory_analysis.js', win);
  loadBrowserScript('vilda_patient_treatment_ui.js', win);
  return win;
}
const point = (id, type, ageYears, ageMonths, extra = {}) => ({ id, type, ageYears, ageMonths, weight: 25, height: 130,
  drug: 'Omnitrope 10 mg', program: 'SNP', dose: 0.03, doseAbs: 0.75, doseUnit: 'mg/kg/d', ...extra });

describe('rejestr modułów leczenia', () => {
  it('ma trzy wpisy: leczenie GH / IGF-1, leczenie otyłości i dotychczasowe „Inne leczenie”', () => {
    const api = browser().VildaPatientTreatment;
    expect(api.modules.map(entry => [entry.id, entry.name])).toEqual([
      ['gh-igf', 'Leczenie hormonem wzrostu / IGF-1'],
      ['otylosc', 'Leczenie otyłości'],
      ['other', 'Inne leczenie'],
    ]);
    expect(Object.isFrozen(api.modules)).toBe(true);
  });
});

describe('opis leczenia GH z punktów wizyty (describeGh)', () => {
  const { describeGh } = browser().VildaPatientTreatment;

  it('bez punktów start | continue | end nie ma leczenia GH', () => {
    expect(describeGh(undefined)).toBeNull();
    expect(describeGh([])).toBeNull();
    expect(describeGh([null, { type: 'note' }])).toBeNull();
  });

  it('jeden kurs rhGH: nazwa terapii, program, liczba punktów i Włączenie wg wieku', () => {
    const gh = describeGh([point('b', 'continue', 9, 6), point('a', 'start', 9, 0)]);
    expect(gh).toMatchObject({ name: 'Leczenie hormonem wzrostu (rhGH)', active: true, program: 'SNP', count: 2, course: null });
    expect(gh.start.id).toBe('a');
    expect(gh.last.id).toBe('b');
  });

  it('Increlex daje nazwę „Leczenie IGF-1 (mekasermina)”; punkt Zakończenia — stan zakończony', () => {
    const gh = describeGh([
      point('a', 'start', 8, 0, { drug: 'Increlex', program: 'IGF-1' }),
      point('b', 'end', 9, 0, { drug: 'Increlex', program: 'IGF-1' }),
    ]);
    expect(gh).toMatchObject({ name: 'Leczenie IGF-1 (mekasermina)', active: false, program: 'IGF-1', count: 2 });
  });

  it('kilka kursów: stan, Włączenie i nazwa z bieżącego (ostatniego) kursu', () => {
    const gh = describeGh([
      point('a', 'start', 7, 0),
      point('b', 'end', 8, 0),
      point('c', 'start', 9, 0, { drug: 'Increlex', program: 'IGF-1' }),
      point('d', 'continue', 9, 6, { drug: 'Increlex', program: 'IGF-1' }),
    ]);
    expect(gh).toMatchObject({ name: 'Leczenie IGF-1 (mekasermina)', active: true, program: 'IGF-1', count: 2,
      course: { number: 2, of: 2 } });
    expect(gh.start.id).toBe('c');
  });

  it('kurs po Zakończeniu bez nowego Włączenia: aktywny, bez punktu Włączenia', () => {
    const gh = describeGh([point('a', 'start', 7, 0), point('b', 'end', 8, 0), point('c', 'continue', 9, 0)]);
    expect(gh).toMatchObject({ active: true, start: null, course: { number: 2, of: 2 } });
  });

  it('punkt bez leku: rodzaj leczenia z programu; nie zmienia listy wejściowej', () => {
    const points = [point('a', 'start', 9, 0, { drug: '', program: 'IGF-1' })];
    const copy = structuredClone(points);
    expect(describeGh(points).name).toBe('Leczenie IGF-1 (mekasermina)');
    expect(points).toEqual(copy);
  });
});
