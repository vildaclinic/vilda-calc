import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// Real chart selectors and clinical projections. A read caught by a legacy
// try/catch still increments the spy. All observations and names are fictional.
const prior = {uid: 'm-test', ageMonths: 60, height: 105, weight: 16, boneAgeYears: 4.5};
const old = {ageMonths: 60, height: 96, weight: 18, boneAgeYears: 6};
const pro = {measurements: [prior], currentAgeMonths: 72, currentHeight: 109.2, currentWeight: 18};
const basic = {measurements: [old], currentAgeMonths: 72, currentHeight: 107, currentWeight: 19,
  growthVelocity: 11, isLosingGrowth: true, sourceModule: 'basicGrowth', name: 'Fikcyjny Free'};

function harness(mode = 'pro', freeData = basic) {
  const fields = {age: '6', ageMonths: '0', height: '109.2', weight: '18', sex: 'F', name: '', advName: '', basicGrowthName: 'Fikcyjny Free'};
  const access = vi.fn();
  const document = {
    addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
    getElementById(id) {
      if (/^basicGrowth/.test(id)) access(id);
      return id in fields ? {value: fields[id], addEventListener() {}} : null;
    },
  };
  const win = {
    document, addEventListener() {}, advancedGrowthData: pro, OLAF_DATA_MIN_AGE: 3,
    VildaGrowthMode: {free: () => mode === 'free', pro: () => mode === 'pro', pending: () => mode === 'pending'},
  };
  Object.defineProperty(win, 'basicGrowthData', {get() {access('global'); return freeData;}});
  win.window = win;
  const context = vm.createContext(win);
  for (const file of ['inline_index_03.js', 'inline_index_04.js', 'vilda_centile_chart_header.js']) {
    vm.runInContext(readFileSync(new URL('../../' + file, import.meta.url), 'utf8'), context, {filename: file});
  }
  for (const file of ['vilda_vault.js', 'vilda_visit_context.js', 'vilda_tempo_wzrastania.js',
    'vilda_patients_list.js', 'vilda_bone_age.js', 'vilda_kosz_zapisow.js']) loadBrowserScript(file, win);
  return {win, access, fields, change: value => {mode = value;}};
}

describe('PRO — rozdzielenie źródeł historii wzrastania', () => {
  it('ponowne obliczenie spożycia nie zamienia dwóch odrębnych pomiarów w anonimowe kopie GH', () => {
    const {win, change} = harness();
    loadBrowserScript('vilda_estimated_intake_runtime.js', win);
    const facts = {ageMonths: 60, ageYears: 5, height: 105, weight: 16};
    const rows = [{...facts, uid: 'm-test', dateISO: '2025-11-02'}, {...facts, ghId: 'gh-test'}];
    const model = {commitPlan: {action: 'commit', rows}};
    win.VildaEstimatedIntakeRuntime.commitEstimatedIntakeCalcModelWindowState(model);
    expect(win.intakeHistory).toEqual(rows);
    expect(win.intakeHistory[0]).not.toBe(rows[0]);
    change('free');
    win.VildaEstimatedIntakeRuntime.commitEstimatedIntakeCalcModelWindowState(model);
    expect(win.intakeHistory).toEqual([facts, facts]);
  });

  it.each([pro, {measurements: []}, null])('siatki i nagłówek pomijają dane Free przy stanie PRO %j', data => {
    const {win, access, fields} = harness();
    win.advancedGrowthData = data;
    expect(win.getEffectiveCentileGrowthDataState()).toEqual(data);
    expect(win.buildBasicGrowthCentileDataState()).toBeNull();
    expect(win.getCentileChartHeaderNameState().name).toBe('');
    expect(win.VildaCentileChartHeader.markNameInputEdit('basicGrowthName', 'Fikcyjny Free')).toBeNull();
    expect(win.VildaCentileChartHeader.buildHeaderNameState({effectiveDataState: basic}).name).toBe('');
    fields.name = 'Fikcyjny PRO';
    expect(win.buildCentileChartNameLabel()).toContain('Fikcyjny PRO');
    expect(access).not.toHaveBeenCalled();
  });

  it('siatka Free zachowuje dwa pomiary, dokładną parę i rozróżnia brak wyniku od tempa zero', () => {
    const source = { ...basic, growthVelocity: null, growthVelocityGapM: null, measurements: [
      { ...old, uid: 'a', dateISO: '2025-03-16' },
      { ...old, uid: 'b', dateISO: '2025-03-22' },
    ] };
    const {win} = harness('free', source);
    expect(win.getEffectiveCentileGrowthDataState()).toMatchObject({
      measurements: source.measurements, growthVelocity: null, growthVelocityGapM: null, tempo: null,
    });
    source.tempo = win.VildaTempoWzrastania.policz(source.measurements, {
      ageMonths: 72, height: 96, dateISO: '2026-03-16',
    }, 'F');
    source.growthVelocity = source.tempo.cmPerYear;
    expect(win.getEffectiveCentileGrowthDataState()).toMatchObject({
      growthVelocity: 0, tempo: { metoda: 'dni', gapDays: 365, para: { od: { uid: 'a' } } },
    });
  });

  it('Free, odnawianie uprawnień, a potem PRO nie przekazują ostatniego nazwiska ani historii', () => {
    const {win, change, access} = harness('free');
    expect(win.getEffectiveCentileGrowthDataState()).toMatchObject({measurements: [old], growthVelocity: 11});
    expect(win.getCentileChartHeaderNameState().name).toBe('Fikcyjny Free');
    win.VildaCentileChartHeader.markNameInputEdit('basicGrowthName', 'Fikcyjny Free');
    access.mockClear();
    change('pending');
    expect(win.getEffectiveCentileGrowthDataState()).toBeNull();
    change('pro');
    expect(win.getEffectiveCentileGrowthDataState()).toEqual(pro);
    expect(win.getCentileChartHeaderNameState().name).toBe('');
    expect(win.getCentileChartHeaderNameState().lastEditedInput.value).toBe('');
    expect(access).not.toHaveBeenCalled();
  });

  it.each([[], [prior], [old]])('nie czyta Basic przy liczeniu tempa przed GH, wieku kostnego, w koszu i nowej wizycie (%j)', measurements => {
    const {win, access} = harness();
    const payload = {
      user: {sex: 'F'}, advanced: {data: pro},
      ghTherapyPoints: [{type: 'start', ageYears: 6, ageMonths: 0, height: 109.2}],
    };
    Object.defineProperty(payload, 'growthBasic', {enumerable: true, get() {access('payload'); return {data: {measurements}};}});
    const stats = win.VildaPatientsList;
    expect(stats.ghPatient(payload, {tempo: win.VildaTempoWzrastania}).before).toBeCloseTo(4.2, 6);
    expect(stats.cardCompleteness(payload).measurements).toBe(true);
    expect(win.VildaBoneAge.readPayload(payload).last).toMatchObject({years: 4.5, atAgeMonths: 60});
    expect(win.VildaKoszZapisow.pomiaryZapisu(payload)).toEqual([{miesiace: 60, wzrost: 105, masa: 16}]);
    const draft = win.VildaVisitContext.profileDraft(payload, {user: {sex: 'F'}});
    expect(draft).not.toHaveProperty('growthBasic');
    expect(draft.advanced.data).toEqual(pro);
    delete payload.advanced;
    expect(stats.ghPatient(payload, {tempo: win.VildaTempoWzrastania}).before).toBeNull();
    expect(stats.cardCompleteness(payload).measurements).toBe(false);
    expect(win.VildaBoneAge.readPayload(payload).last).toBeNull();
    expect(win.VildaKoszZapisow.pomiaryZapisu(payload)).toEqual([]);
    expect(access).not.toHaveBeenCalled();
  });

  it('nie publikuje siatki Free po zmianie planu w czasie ładowania biblioteki PDF', async () => {
    const {win, change} = harness('free');
    win.vildaEnsurePdfLibraries = vi.fn(async () => { change('pro'); });
    win.open = vi.fn();
    const request = {source: 'OLAF', freeGrowthData: basic, isCurrent: () => true};
    await win.generateCentileChart(request);
    await win.generateCentileChart(request);
    expect(win.vildaEnsurePdfLibraries).toHaveBeenCalledTimes(1);
    expect(win.advancedGrowthData).toBe(pro);
    expect(win.open).not.toHaveBeenCalled();
  });

  it.each([
    ['free', {freeGrowthData: basic}, false],
    ['pro', {}, true],
    ['pro', {external: true, ageMonths: 72, height: 110, weight: 20, sex: 'F', adv: pro}, false],
  ])('druk siatki %s z opcjami %j otrzymuje właściwą decyzję o dzienniku', async (mode, options, diary) => {
    const {win, access} = harness(mode);
    const proAccess = vi.fn();
    if (mode === 'free') Object.defineProperty(win, 'advancedGrowthData', {get: proAccess, set: proAccess});
    win.collectAllAgesMonths = vi.fn(() => ({minAll: 60, maxAll: 72}));
    win.getOlafCentilePdfPageCount = () => 1;
    win.buildCentilePageCanvas = vi.fn(() => ({toDataURL: () => 'image'}));
    win.jspdf = {jsPDF: class { addImage() {} output() {return 'pdf';} }};
    const request = {source: 'OLAF', ...options, isCurrent: () => true, returnBlob: true};
    expect(await win.generateCentileChart(request)).toBe('pdf');
    const page = win.buildCentilePageCanvas.mock.calls[0][0];
    expect(page.pomiaryDziennika).toBe(diary);
    expect(win.collectAllAgesMonths).toHaveBeenCalledWith(72, mode === 'free' ? basic : pro);
    if (mode === 'free') {
      expect(page.growthData).toBe(basic);
      expect(proAccess).not.toHaveBeenCalled();
    } else {
      expect(win.advancedGrowthData).toBe(pro);
      expect(access).not.toHaveBeenCalled();
    }
  });
});
