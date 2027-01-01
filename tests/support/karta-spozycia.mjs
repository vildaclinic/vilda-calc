import { appSrc, funkcjaZ, oknoZSilnikiem, wczytajDoOkna, wytnij, zrodlo } from './silnik-bmi.mjs';

// Karta „Szacowane spożycie energii” bez przeglądarki, na PRAWDZIWYCH modułach. Liczy ją calcEstimatedIntake() z app.js:
// wiersze tabeli → model → stan okna → ostrzeżenia w karcie. Ten sam stan okna dostaje potem plan diety. Dane fikcyjne.
//
// Kod z app.js jest wycięty z pliku, nie przepisany. Zastąpione są tylko dokument (pola, tabela, miejsca na wynik), plan
// konta (VildaGrowthMode), dzień pomiaru (VildaDobAge), kolektor „Wzrastania” oraz oczekiwany przyrost masy. Ten ostatni
// opisuje okres w tabeli wyników i nie wchodzi do kcal/d.

const MODULY = ['vilda_estimated_intake.js', 'vilda_anorexia_risk.js', 'vilda_diet_plan_ui.js', 'vilda_estimated_intake_runtime.js',
  'vilda_estimated_intake_ui.js', 'vilda_estimated_intake_dom_mount.js', 'vilda_estimated_intake_input_model.js'];
const LISTA = /<ul class="intake-row-notes"[\s\S]*?<\/ul>/;
const REGULA = 'function rowsForCalculation(rows,visit=m.getUserBasics?.()){';

/** Fragment app.js od getUserBasics() do końca calcEstimatedIntake(): same deklaracje funkcji karty. */
function kodKarty() {
  const od = appSrc.indexOf('function getUserBasics('), ostatnia = appSrc.indexOf('function calcEstimatedIntake(', od);
  if (od < 0 || ostatnia < 0) throw new Error('app.js nie ma funkcji karty „Szacowane spożycie”');
  return appSrc.slice(od, ostatnia) + funkcjaZ(appSrc, 'calcEstimatedIntake');
}

/** Samodzielny blok (function(){…})() z app.js, który wystawia window.<nazwa>. */
function blok(nazwa) {
  const i = appSrc.search(new RegExp(`window\\.${nazwa}=(?!=)`));
  if (i < 0) throw new Error(`app.js nie wystawia window.${nazwa}`);
  return `${wytnij(appSrc, appSrc.lastIndexOf('(function(){', i))})();`;
}

const KOD = [
  kodKarty(),
  ...['vildaHasIntakeCalculationDom', 'vildaIntakeObservationMetadata', 'vildaBmiSilnik', 'vildaBmiZrodlo'].map((n) => funkcjaZ(appSrc, n)),
  blok('getBmiP50ForAgeSex'), // mediana BMI dla wieku i płci
  blok('check12mLossOrange'), // „ponad 8 kg w ok. 12 miesięcy”
].join('\n');

/** vilda_estimated_intake.js z wyłączoną regułą wyboru pomiaru: tak liczyła aplikacja przed P-SPOZYCIE-MIESIAC. */
export function zrodloBezReguly() {
  const src = zrodlo('vilda_estimated_intake.js');
  if (!src.includes(REGULA)) throw new Error('vilda_estimated_intake.js nie ma funkcji rowsForCalculation()');
  return src.replace(REGULA, `${REGULA}return rows;`);
}

const zapisane = new Map();
function ustawGlobal(nazwa, wartosc) {
  if (!zapisane.has(nazwa)) zapisane.set(nazwa, Object.getOwnPropertyDescriptor(globalThis, nazwa));
  Object.defineProperty(globalThis, nazwa, { value: wartosc, configurable: true, writable: true });
}
/** Do afterAll(): przywraca nazwy globalne, które moduły czytają wprost (na stronie wystawia je app.js). */
export function przywrocGlobalne() {
  for (const [nazwa, opis] of zapisane) { if (opis) Object.defineProperty(globalThis, nazwa, opis); else delete globalThis[nazwa]; }
  zapisane.clear();
}

function element(id = '') {
  const klasy = new Set();
  const el = { id, children: [], dataset: {}, style: {}, innerHTML: '',
    classList: { add: (...k) => k.forEach((x) => klasy.add(x)), remove: (...k) => k.forEach((x) => klasy.delete(x)), contains: (k) => klasy.has(k) },
    setAttribute() {}, appendChild(n) { el.children.push(n); return n; }, removeChild(n) { el.children = el.children.filter((x) => x !== n); },
    contains: (n) => el.children.includes(n),
    // moduły pytają tylko o ostrzeżenia dopisane do karty
    querySelector: (s) => el.children.find((x) => /^intake-alert/.test(x.className || '') && (!/data-kind/.test(s) || x.dataset.kind === '12m')) || null };
  return el;
}
const pole = (v) => ({ value: v == null ? '' : String(v) });
const miejsca = ['intakeResults', 'planResults', 'anorexiaTmpMount', 'intakeMeasurements'];

/** Wiersz tabeli „Spożycia”. Bieżący (zablokowany) nie ma ani dnia, ani identyfikatora, tak jak na stronie. */
function wiersz({ m, h, w, d, uid, gh }, biezacy = false) {
  const pola = { '.intake-ageY': pole(Math.floor(m / 12)), '.intake-ageM': pole(m % 12), '.intake-ht': pole(h), '.intake-wt': pole(w) };
  const dataset = biezacy ? { locked: 'true' } : { ...(uid && { measurementUid: uid }), ...(d && { measurementDate: d }), ...(gh && { ghId: gh }) };
  return { dataset, querySelector: (s) => pola[s] || null };
}
/** Pomiar z historii „Wzrastania”: d = dzień pomiaru, gh = identyfikator punktu terapii GH, uid = identyfikator pomiaru. */
const pomiar = ({ m, h, w, d, uid, gh }) => ({ ageYears: m / 12, ageMonths: m, height: h, weight: w, ghSync: !!gh, ghId: gh || null,
  ...(d && { dateISO: d }), ...(uid && { uid }) });

/**
 * Okno z kartą. `pro`: plan konta; `bezReguly`: wersja sprzed P-SPOZYCIE-MIESIAC (wzorzec „jak dotąd”).
 * Zwraca policz(przypadek), gdzie przypadek = { teraz, historia, wzrastanie, dzien, plec, pal, palPlanu, cel }:
 *   teraz — bieżąca wizyta {m: wiek w miesiącach, h: wzrost, w: masa}; historia — pozostałe wiersze tabeli „Spożycia”
 *   w kolejności na stronie; wzrastanie — historia „Wzrastania” w kolejności dopisywania; dzien — dzień bieżącej wizyty;
 *   pal — PAL karty; palPlanu — PAL planu diety, gdy lekarz wybrał inny;
 *   bezBiezacego — tabela bez wiersza bieżącej wizyty (tylko do budowania wzorca).
 */
export function kartaSpozycia({ pro = true, bezReguly = false } = {}) {
  let formularz = {}, wiersze = [], miejsce = {}, dzien = null;
  const doc = {
    getElementById: (id) => formularz[id] || miejsce[id] || Object.values(miejsce).flatMap((x) => x.children).find((x) => x.id === id) || null,
    querySelectorAll: (s) => (s === '#intakeMeasurements .measure-row-intake' ? wiersze : []),
    createElement: () => element(), head: element(), querySelector: () => null,
  };
  const win = oknoZSilnikiem({ document: doc });
  win.vildaLogSwallowedCatch = (plik, blad, gdzie) => { throw Object.assign(new Error(`połknięty błąd w ${plik}: ${blad?.message}`), { cause: blad, gdzie }); };
  win.VildaGrowthMode = { pro: () => pro, free: () => !pro, pending: () => false };
  win.VildaDobAge = { measurementDayForVelocity: () => dzien };
  for (const [nazwa, wartosc] of Object.entries({
    KCAL_PER_KG: 7700, CHILD_AGE_MIN: 0.25, bmiSource: 'OLAF', applyPulse() {}, clearPulse() {},
    vildaAppSetTrustedHtml: (el, html) => { el.innerHTML = html; }, vildaAppClearHtml: (el) => { el.innerHTML = ''; },
  })) ustawGlobal(nazwa, wartosc);
  if (bezReguly) new Function('window', 'globalThis', zrodloBezReguly())(win, win);
  for (const plik of MODULY) wczytajDoOkna(win, plik);

  const zApp = { window: win, globalThis: win, document: doc, energyBuildIntakeObservedState: win.energyBuildIntakeObservedState, energyIsNumeric: win.energyIsNumeric,
    expectedGainMedianHeightAware: () => 0, updatePalDescription() {}, vildaReadIntakeUserResetBasis: () => null, vildaRememberIntakeUserResetBasis() {}, vildaIntakeRestoreCalculationCommitted() {} };
  const app = new Function(...Object.keys(zApp), `${KOD}
    return { getUserBasics, readIntakeRows, vildaIntakeObservationMetadata, calcEstimatedIntake, hasPotentialIntakeAlerts, buildEstimatedIntakeCalcInputModel,
      buildEstimatedIntakeLastObservedModel, buildEstimatedIntakeLastObservedModelFallback, buildEstimatedIntakeCalculationModel };`)(...Object.values(zApp));
  Object.assign(win, { getUserBasics: app.getUserBasics, vildaIntakeObservationMetadata: app.vildaIntakeObservationMetadata });
  ustawGlobal('energyIsNumeric', win.energyIsNumeric);
  ustawGlobal('getBmiP50ForAgeSex', win.getBmiP50ForAgeSex);

  // P-SPOZYCIE-OKRES: przy różnych parach powód w banerze kończy się zdaniem „Porównano…”. Sam powód jest taki jak w planie.
  const lista = (el) => [...(el.children.find((x) => x.id === 'an-risk-banner')?.innerHTML || '').matchAll(/<li>(.*?)<\/li>/g)].map((x) => x[1].replace(/ Porównano: .*$/, ''));
  function policz({ teraz, historia = [], wzrastanie = null, dzien: dzienWizyty = null, plec = 'F', pal = 1.6, palPlanu = pal, cel = null, bezBiezacego = false }) {
    ustawGlobal('document', doc);
    dzien = dzienWizyty;
    formularz = { sex: pole(plec), age: pole(Math.floor(teraz.m / 12)), ageMonths: pole(teraz.m % 12), weight: pole(teraz.w), height: pole(teraz.h), intakePal: pole(pal), palFactor: pole(palPlanu) };
    wiersze = [...(bezBiezacego ? [] : [wiersz(teraz, true)]), ...historia.map((x) => wiersz(x))];
    miejsce = Object.fromEntries(miejsca.map((id) => [id, element(id)]));
    // Stan w pamięci mają dzieci w PRO (advancedGrowthData) i wszyscy we Free (basicGrowthData). U dorosłego w PRO zostają wiersze na stronie.
    const pomiary = (wzrastanie || []).map(pomiar), stan = wzrastanie && (!pro || teraz.m < 216) ? { measurements: pomiary } : null;
    Object.assign(win, { intakeHistory: null, intakeEstimatedKcalPerDay: null, advancedGrowthData: pro ? stan : null, basicGrowthData: pro ? null : stan, collectAdvancedMeasurements: () => (pro ? pomiary : []) });

    app.calcEstimatedIntake();
    const wejscie = app.buildEstimatedIntakeCalcInputModel({}), ostatni = app.buildEstimatedIntakeLastObservedModel(wejscie), zapas = app.buildEstimatedIntakeLastObservedModelFallback(wejscie);
    const model = app.buildEstimatedIntakeCalculationModel(wejscie, ostatni);
    miejsce.anorexiaTmpMount = element('anorexiaTmpMount');
    const plan = win.energyBuildPlanReductionState({ ageYears: teraz.m / 12, ageMonthsOpt: teraz.m % 12, sex: plec, weightKg: teraz.w, heightCm: teraz.h, palInput: palPlanu,
      history: win.intakeHistory, intakeKcalPerDay: win.intakeEstimatedKcalPerDay, customGoalKg: cel, growthEnded: true });
    return {
      kcal: win.intakeEstimatedKcalPerDay, oceniana: model.postRenderRiskPlan?.row.weight ?? null, korekta: Number(ostatni.teeFactor.toFixed(4)),
      powody: lista(miejsce.intakeResults), rok: !!miejsce.intakeResults.children.find((x) => x.dataset.kind === '12m'),
      okresy: model.intervals.map((x) => ({ od: Math.round(x.from * 12), do: Math.round(x.to * 12), kcal: x.intakePerDay })),
      rozwinieta: app.hasPotentialIntakeAlerts({ visible: true }),
      plan: { powody: plan.risk?.reasons || [], utrzymanie: plan.maintenanceKcal ?? plan.teeBaselineKcal ?? null, tempo: plan.tempoObserwowaneKgMies, alarm: plan.tempoZaSzybkie, cel: plan.customGoal || null,
        diety: (plan.diets || []).map((x) => [x.key, x.gornaKcal ?? null]), rok: win.check12mLossOrange(win.intakeHistory, 'planResults') },
      kopia: { oceniana: zapas.lastRow?.weight ?? null, korekta: Number(zapas.teeFactor.toFixed(4)) },
      zapis: win.intakeHistory,
      // P-SPOZYCIE-OKRES: lista opisów wymienia wszystkie pomiary z tabeli, dlatego jest osobno (pomiary), a nie w wyniku (strona).
      strona: miejsce.intakeResults.innerHTML.replace(LISTA, ''), pomiary: miejsce.intakeResults.innerHTML.match(LISTA)?.[0] ?? '',
    };
  }
  return { win, policz };
}
