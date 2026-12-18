import { afterEach, describe, expect, it, vi } from 'vitest';
import { oknoZSilnikiem, wczytajDoOkna } from '../support/silnik-bmi.mjs';
import { fictionalEpicrisis } from '../support/fictional-epicrisis.mjs';

// Wyłącznie dane fikcyjne. Wiek i przyrost nie zmieniają się, ale potwierdzony
// odstęp 283 dni daje 4,9 zamiast 5,1 cm/rok, po drugiej stronie progu 5.
const from = { height: 119, ageMonths: 87, weight: 25, dateISO: '2026-03-16', uid: 'pomiar-fixture-A' };
const to = { currentAgeMonths: 96, currentHeight: 122.8, currentWeight: 28, currentDateISO: '2026-12-24',
  currentUid: 'pomiar-fixture-B', sex: 'M', source: 'OLAF' };
const input = { ...to, measurements: [from] };
const period = '16.03.2026 – 24.12.2026 · 283 dni';

function environment() {
  const document = { getElementById() { return null; }, addEventListener() {},
    querySelectorAll() { return []; }, querySelector() { return null; } };
  vi.stubGlobal('document', document);
  vi.stubGlobal('KCAL_PER_KG', 7700);
  vi.stubGlobal('CHILD_AGE_MIN', 0.25);
  const win = oknoZSilnikiem({ document, bmiSource: 'OLAF', __VILDA_HOME_WORKSPACE_PREVIEW__: true,
    // Jedynie centyl wysokości jest stały. Tempo i normy HV-SDS pochodzą z silników produkcyjnych.
    advHistoryResolveMetric() { return { result: { percentile: 50, sd: 0 }, source: 'OLAF', reason: '' }; },
  });
  for (const file of ['hv_donald_data.js', 'hv_kelly_data.js', 'hv_cdgp_data.js', 'vilda_height_velocity.js',
    'vilda_tempo_wzrastania.js', 'vilda_trajectory_analysis.js', 'vilda_patient_narrative.js',
    'vilda_patient_summary_copy.js', 'vilda_diet_plan_ui.js', 'vilda_summary_cards.js']) {
    wczytajDoOkna(win, file);
  }
  return win;
}
afterEach(() => vi.unstubAllGlobals());

describe('Dwie obserwacje tempa i wspólne wyniki karty', () => {
  it('odstęp dłuższy o dzień niż zakres DONALD nie jest w opisie zaokrąglany do granicy', () => {
    const ta = environment().VildaTrajectoryAnalysis;
    const data = { ...input, currentDateISO: '2026-07-02',
      measurements: [{ ...from, dateISO: '2025-01-01', ageMonths: 78 }] };
    const tempo = ta.analyze(data).velocity;
    const tile = ta.hvSdsKafelek({ ...data, tempo });
    expect(tile.wartosc).toBeNull();
    expect(tile.szczegoly.join(' ')).toContain('18,03 mies.');
  });

  it('zmiana samego dnia przy stałym wieku zmienia wynik, alarm i strategię diety, lokalne porównanie ich nie zastępuje', () => {
    const win = environment(), ta = win.VildaTrajectoryAnalysis;
    const plan = tempo => {
      win.advancedGrowthData = { tempo, growthVelocity: 8 }; // dawny zapis nie może wygrać z modelem
      return win.energyChildGrowthOutlook({ ageYears: 8, sex: 'M', heightCm: 122.8 });
    };
    const bezDaty = ta.analyze({ ...input, currentDateISO: null }).velocity;
    expect(bezDaty).toMatchObject({ metoda: 'wiek', gapDays: null, gapM: 9, alarm: false });
    expect(plan(bezDaty).tempoCmRok).toBeCloseTo(5.07, 2);
    const przed = ta.analyze({ ...input, currentDateISO: '2026-12-16' }).velocity;
    expect(przed).toMatchObject({ metoda: 'dni', gapDays: 275, alarm: false });
    const model = ta.analyze(input), tempo = model.velocity;
    expect(tempo).toMatchObject({ metoda: 'dni', gapDays: 283, alarm: true, severity: 'danger',
      wiekSrodekMies: 91.5, para: { od: { uid: from.uid }, do: { uid: to.currentUid } } });
    expect(tempo.cmPerYear).toBeCloseTo(4.904417, 6);
    const outlook = plan(tempo);
    expect(outlook).toMatchObject({ tempoAlarm: true, tempoCmRok: tempo.cmPerYear, tempoNormaCmRok: 5, observedGrowth: true });
    const strategy = result => win.energyResolveStrategy({ ageYears: 8, outlook: result,
      state: { childObesityPlan: true, childPlanStage: 'age_6_11', bmiClass: { severe: true, obese: true } } });
    expect(strategy(outlook)).toBe('stabilization');
    expect(strategy({ ...outlook, tempoAlarm: false })).toBe('reduction');
    const local = win.VildaSummaryCards.__porownanieZPoprzednim(
      { heightCm: 117, weightKg: 25, ageMonths: 87, dateISO: from.dateISO },
      { heightCm: 122.8, weightKg: 28, ageMonths: 96, dateISO: to.currentDateISO }, { plec: 'M' });
    expect(local.wiersze[0].tempoZdanie).toContain('7,5 cm/rok');
    expect(local.wiersze[0].tempoPara).toBe(period);
    expect(win.advancedGrowthData.tempo).toEqual(ta.analyze(input).velocity);
    expect(win.energyChildGrowthOutlook({ ageYears: 8, sex: 'M', heightCm: 122.8 })).toEqual(outlook);
    expect(plan(null)).toMatchObject({ tempoCmRok: null, tempoAlarm: false, observedGrowth: false });
  });

  it('HV-SDS w opisie, podsumowaniu i karcie korzysta z dokładnie tego samego środka przedziału', () => {
    const win = environment(), ta = win.VildaTrajectoryAnalysis;
    const model = ta.analyze(input), tempo = model.velocity;
    const summary = ta.hvSdsDlaPodsumowania({ ...input, tempo, cmPerYear: tempo.cmPerYear, gapM: tempo.gapM });
    expect(summary.sds).toBeCloseTo(-1.53799351, 7);
    expect(summary.sds).toBe(ta.hvSdsDlaOpisu(tempo, model).sds);
    expect(ta.hvSdsDlaPodsumowania(input)).toEqual(summary); // jeszcze bez gotowej globalnej
    const tile = ta.hvSdsKafelek({ ...input, tempo });
    expect(tile.wartosc).toBe('−1,5');
    expect(tile.szczegoly.join(' ')).toContain(period);
    const html = ta.buildCardPanelHtml(model);
    expect(html).toContain(period);
    expect(html).toContain('4,9 cm/rok');
    expect(html).not.toContain('pomiar-fixture');
    expect(ta.buildHtml(model)).toContain(period);
    const text = win.VildaPatientNarrative.compose(model, {}).text;
    expect(text).toContain(period);
    expect(text).toContain('wynosi 4,9 cm/rok');
    expect(text).toContain('wynosi −1,5 (6 centyl)');
    const epicrisis = fictionalEpicrisis().generate({ sex: 'M', ageYears: 8, ageMonths: 0, growthVelocity: tempo.cmPerYear,
      growthVelocityMonths: tempo.gapM, growthVelocityPair: win.VildaTempoWzrastania.opisPary(tempo) }, {});
    expect(epicrisis.text).toContain('4,9 cm/rok (' + period + ')');
  });

  it('przed scaleniem wykresu rozróżnia pomiary w jednym miesiącu, a przy remisie bez dat niczego nie zgaduje', () => {
    const win = environment(), ta = win.VildaTrajectoryAnalysis;
    const later = { ...from, dateISO: '2026-03-21', uid: 'pomiar-fixture-C', height: 120 };
    for (const measurements of [[from, later], [later, from]]) {
      const model = ta.analyze({ ...input, measurements });
      expect(model.points).toHaveLength(2);
      expect(model.velocity.para.od.uid).toBe(from.uid);
      expect(ta.analyze({ ...input, measurements: measurements.map(p => ({ ...p, dateISO: null })) }).velocity).toBeNull();
    }
    const alreadyMerged = { ...input, measurements: [later], tempoMeasurements: [from, later] };
    expect(ta.analyze(alreadyMerged).velocity.para.od.uid).toBe(from.uid);
    expect(ta.analyze({ ...input, measurements: [{ ...from, uid: to.currentUid }] }).velocity).toBeNull();
  });

  it('brak wzrostu, późniejszy wiersz oraz jawny brak pary nie mogą zmienić pomiaru końcowego', () => {
    const win = environment(), ta = win.VildaTrajectoryAnalysis;
    const history = [{ ageMonths: 75, height: 113 }, from, { ageMonths: 100, height: 126, dateISO: '2027-04-24' }];
    expect(ta.analyze({ ...input, measurements: history, currentHeight: null }).velocity).toBeNull();
    expect(ta.analyze({ ...input, measurements: history }).velocity.para.do.height).toBe(to.currentHeight);
    expect(ta.analyze({ ...input, tempo: null }).velocity).toBeNull();
    expect(ta.hvSdsKafelek({ ...input, tempo: null })).toBeNull();
    expect(ta.hvSdsDlaPodsumowania({ ...input, tempo: null })).toBeNull();
    const previous = win.VildaSummaryCards.__pickLastMeasurement({ user: { age: 8, weight: 28 },
      advanced: { data: { measurements: [from] } } });
    expect(previous.heightCm).toBeNull();
    const tempo = ta.analyze(input).velocity;
    expect(ta.analyze({ ...input, tempo, measurements: [history[0]] }).velocity).toBe(tempo);
  });

  it('wpisy dziennika leczenia są na siatce, bez zastępowania pary z wierszy pomiarów', () => {
    const win = environment(), ta = win.VildaTrajectoryAnalysis;
    win.VildaDziennikOtylosci = { pomiaryStrony: () => [
      { ageMonths: 84, dateISO: '2025-12-24', height: 115, weight: 23, zrodloWzrostu: 'pacjent' }
    ] };
    const analysis = ta.analyze({ ...input, dziennikStrony: true });
    expect(analysis.points).toHaveLength(3);
    expect(analysis.velocity).toEqual(ta.analyze(input).velocity);
  });

  it('schowek korzysta z aktualnej pary karty, zachowuje daty, zero i celowy brak wyniku', () => {
    const win = environment(), ta = win.VildaTrajectoryAnalysis;
    const payload = { user: { sex: 'M', age: 8, ageMonths: 0, weight: 28, height: 122.8 },
      advanced: { data: { growthVelocity: 8, growthVelocityGapM: 12, currentAgeMonths: 96 } } };
    const copy = tempo => win.VildaPatientSummaryCopy.buildSummaryTextFromPayload(payload, { tempo });
    const text = copy(ta.analyze(input).velocity);
    expect(text).toContain('Tempo wzrastania: 4,9 cm/rok');
    expect(text).toContain('SDS tempa: −1,5');
    expect(text).toContain(period);
    expect(copy(ta.analyze({ ...input, currentHeight: from.height }).velocity)).toContain('Tempo wzrastania: 0,0 cm/rok');
    expect(copy(null)).not.toMatch(/Tempo wzrastania:|SDS tempa:|Pomiary do oceny tempa/);
    expect(payload.advanced.data.growthVelocity).toBe(8);
    const legacy = payload.advanced.data;
    const adapt = win.VildaTempoWzrastania.daneTempa;
    expect(adapt(legacy)).toBe(legacy);
    expect(adapt({ ...legacy, tempo: null })).toMatchObject({ growthVelocity: null, growthVelocityGapM: null });
    const tempo = ta.analyze(input).velocity;
    expect(adapt({ ...legacy, tempo })).toMatchObject({ growthVelocity: tempo.cmPerYear, growthVelocityGapM: tempo.gapM });
  });
});
