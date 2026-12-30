import { expect, test } from '@playwright/test';

// Testy regresyjne poprawek logicznych modułu „Zalecenia dietetyczne"
// (naprawa etap 1). Wołają PRAWDZIWE funkcje produkcyjne
// (window.generateDietRecommendations = pe w vilda_diet_recommendations.js)
// na realnej stronie index.html z wypełnionym formularzem (AGENTS.md §3.5).
//
// Przypadki syntetyczne (wejście → oczekiwany wynik):
//  DIET-SEX-HYDRATION: dziewczynka 10 lat z otyłością + flaga nawodnienia →
//    norma płynów 1,9 l (nie męskie 2,1 l; pasmo 10–12 lat wg norm polskich) i „płci żeńskiej" w tekście.
//  DIET-ADULT-UNDERWEIGHT: dorosły BMI ~17,5 z alertem WHR → zalecenia
//    niedowagi (odżywczo gęste posiłki, ocena przyczyn), BEZ deficytu,
//    tempa redukcji i celu „niedopuszczenie do dalszego wzrostu masy".
//  DIET-CHILD-NORM-WHR: dziecko z BMI w normie (ścieżka WHR) → komunikat
//    „w granicach normy", BEZ „zredukować … 0,0 kg", BEZ „wyrośnie z nadwagi".

async function openWithDietModule(page) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.energyBuildPlanReductionState === 'function');
  // Moduł diety jest ładowany leniwie — doładuj produkcyjny plik wprost.
  await page.addScriptTag({ url: '/vilda_diet_recommendations.js' });
  await page.waitForFunction(() => typeof window.generateDietRecommendations === 'function');
  // …a za nim moduł raportu pacjenta, z którego dieta korzysta (patientReportFormatAge,
  // patientReportFormatIssueList i dalsze). Na stronie oba idą LENIWIE i SEKWENCYJNIE
  // (dieta → raport) dopiero po pierwszym dotknięciu strony, więc bez tego kroku test
  // wołał zalecenia w oknie, w którym raportu jeszcze nie ma. Na obciążonej maszynie
  // okno się poszerza i test się wywracał — zmierzone przy zrównoleglaniu zestawu.
  await page.addScriptTag({ url: '/vilda_patient_report.js' });
  await page.waitForFunction(() => typeof window.patientReportFormatIssueList === 'function');
}

async function generate(page, { ageYears, ageMonths = 0, sex, weightKg, heightCm, vitD = false, hydration = false }) {
  return page.evaluate(({ ageYears, ageMonths, sex, weightKg, heightCm, vitD, hydration }) => {
    const set = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.value = String(value);
    };
    window.professionalMode = true;
    set('age', ageYears);
    set('ageMonths', ageMonths);
    set('sex', sex);
    set('weight', weightKg);
    set('height', heightCm);
    const setFlag = (id, checked) => {
      const el = document.getElementById(id);
      if (el) el.checked = checked;
    };
    setFlag('vitDSuppFlag', vitD);
    setFlag('hydrationFlag', hydration);
    const reduce = document.getElementById('reduceToggle');
    if (reduce) reduce.checked = true;
    const stab = document.getElementById('stabilizationToggle');
    if (stab) stab.checked = false;
    const result = window.generateDietRecommendations();
    return result && result.textOutput ? result.textOutput : '';
  }, { ageYears, ageMonths, sex, weightKg, heightCm, vitD, hydration });
}

test('DIET-ADULT-UNDERWEIGHT: niedowaga z alertem WHR bez planu redukcyjnego', async ({ page }) => {
  test.setTimeout(90_000);
  await openWithDietModule(page);
  // Dorosła 30 lat, 170 cm, 50,5 kg → BMI ~17,5 (niedowaga). Alert WHR
  // symulowany tak, jak widzi go moduł: widoczny #whrInfo z klasą ostrzeżenia.
  const text = await page.evaluate(() => {
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.value = String(value); };
    window.professionalMode = true;
    set('age', 30); set('ageMonths', 0); set('sex', 'F');
    set('weight', 50.5); set('height', 170);
    const whr = document.getElementById('whrInfo');
    if (whr) { whr.style.display = 'block'; whr.classList.add('whr-warning'); }
    const dietLevel = document.getElementById('dietLevel');
    if (dietLevel && typeof window.fillDietSelect === 'function') window.fillDietSelect();
    const result = window.generateDietRecommendations();
    if (whr) { whr.style.display = 'none'; whr.classList.remove('whr-warning'); }
    return result && result.textOutput ? result.textOutput : '';
  });
  expect(text).toContain('niedowag');
  // Zalecenia właściwe dla niedowagi muszą być obecne:
  expect(text).toMatch(/gęstych posiłków|oceny przyczyn/);
  // Sprzeczne treści redukcyjne nie mogą wystąpić:
  expect(text).not.toContain('tempu redukcji');
  expect(text).not.toContain('deficytowi energetycznemu');
  expect(text).not.toContain('niedopuszczenie do dalszego wzrostu masy');
  // Etap 6 (decyzja właściciela): przy niedowadze nie pada cel zmniejszania talii:
  expect(text).not.toContain('Dodatkowym celem');
  expect(text).not.toContain('zmniejszenie obwodu talii');
});

test('DIET-CHILD-NORM-WHR: dziecko z BMI w normie nie dostaje narracji redukcyjnej', async ({ page }) => {
  test.setTimeout(90_000);
  await openWithDietModule(page);
  // Chłopiec 10 lat, 140 cm, 30 kg → BMI ~15,3 (norma). Wywołanie wprost
  // (jak przy widoczności wymuszonej alertem WHR).
  const text = await generate(page, {
    ageYears: 10, sex: 'M', weightKg: 30, heightCm: 140,
  });
  expect(text).toContain('w granicach normy');
  expect(text).not.toContain('0,0 kg');
  expect(text).not.toContain('0,0 kg');
  expect(text).not.toMatch(/wyrośnie|wyrosn/u);
  expect(text).not.toContain('deficyt');
  // P-DIETA-NIEDOWAGA rata A (decyzja właściciela 2026-09-21): lista „na talerzu" to lista
  // restrykcyjna dla otyłości („należy ograniczać…") i pada WYŁĄCZNIE przy nadmiarze.
  // P-DIETA-UTRZYMANIE rata B: dziecko w normie dostaje łagodny talerz (regularne posiłki) i ruch.
  expect(text).not.toMatch(/ogranicza(ć|j) (tłuste|fast)/u);
  expect(text).not.toContain('żółty ser');
  expect(text).toMatch(/regularne posiłki/u);
  expect(text).toMatch(/60 minut/);
});

// ── Etap 3 (plan SMART, mity) usunięty w P-DIETA-AUDYT rata F (2026-09-21): plan SMART i jego raporty
//    zniknęły z aplikacji (generowały zalecenia otyłościowe niezależnie od stanu odżywienia).
//    Strażnicy nowego stanu: tests/e2e/audyt-zalecen.spec.mjs.

// ── Etap 4: growthEnded a stabilizacja, spójność kcal, dopełnienie planu do 2 celów ──

// DIET-KCAL-CONSISTENT: jeden dokument = jedna kaloryczność planu. Narracja
// („zalecana kaloryczność … ok. X kcal/dzień") i normy żywieniowe („Normy
// żywieniowe dla planu około Y kcal/d") muszą podawać tę samą liczbę,
// zaokrągloną do 100 kcal (przedtem: 2200 vs 2237).
test('DIET-KCAL-CONSISTENT: narracja i normy podają tę samą kaloryczność planu', async ({ page }) => {
  test.setTimeout(120_000);
  await openWithDietModule(page);
  const text = await page.evaluate(() => {
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.value = String(value); };
    window.professionalMode = true;
    set('age', 35); set('ageMonths', 0); set('sex', 'M');
    set('weight', 105); set('height', 175);
    window.ensureDietRecommendationsElements();
    const flag = (id, on) => { const el = document.getElementById(id); if (el) el.checked = on; };
    flag('reduceToggle', true); flag('stabilizationToggle', false);
    flag('nutritionNormsFlag', true);
    const dl = document.getElementById('dietLevel');
    if (dl && !Array.from(dl.options).some((o) => o.value === 'moderate')) {
      const opt = document.createElement('option');
      opt.value = 'moderate';
      opt.textContent = 'dieta umiarkowana';
      dl.appendChild(opt);
    }
    if (dl) dl.value = 'moderate';
    const result = window.generateDietRecommendations();
    return result && result.textOutput ? result.textOutput : '';
  });
  const digits = (s) => Number(String(s).replace(/[^\d]/g, ''));
  // P-DIETA rata Z: u dorosłego kaloryczność jako górna granica dnia („nie więcej niż N kcal dziennie”, w dół do 50)
  const narration = text.match(/nie więcej niż ([\d\s\u00A0\u202F]+) kcal dziennie — to górna granica dnia/u);
  const norms = text.match(/Przy planie żywieniowym zakładającym około ([\d\s\u00A0\u202F]+) kcal dziennie/u);
  expect(narration).not.toBeNull();
  expect(norms).not.toBeNull();
  const narrationKcal = digits(narration[1]);
  const normsKcal = digits(norms[1]);
  expect(narrationKcal % 50).toBe(0);
  expect(normsKcal).toBe(narrationKcal);
  // Etap 5: etykieta aktywności pochodzi ze wspólnego słownika karty planu
  // i jest cytowana jawnie („na poziomie „X” (PAL y)”; ENERGY-REC-4: polski cudzysłów zamykający):
  expect(text).toMatch(/deklarowaną aktywność na poziomie „[^”]+” \(PAL \d,\d\)/u);
});

// ── Etap 5: walidacja danych wejściowych PDF i transliteracja nazw plików ──

// DIET-PDF-VALIDATION: generator PDF odmawia pracy na danych bez sensu zamiast
// produkować raport-atrapę (chip „0 lat 0 mies.", „BMI 24221,5").
test('DIET-PDF-VALIDATION: generator PDF odrzuca brak wieku i błędne jednostki', async ({ page }) => {
  test.setTimeout(120_000);
  await openWithDietModule(page);
  const results = await page.evaluate(async () => {
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.value = String(value); };
    window.professionalMode = true;
    const tryCollect = async () => {
      try {
        await window.dietRecommendationsCollectPdfPages({ mode: 'full' });
        return '';
      } catch (err) {
        return err && err.message ? err.message : 'unknown';
      }
    };
    // Scenariusz 1: puste pola wieku (interpretowane jako 0 lat).
    set('age', ''); set('ageMonths', '');
    set('sex', 'M'); set('weight', 70); set('height', 170);
    const noAge = await tryCollect();
    // Scenariusz 2: wzrost wpisany w metrach → absurdalne BMI.
    set('age', 30); set('ageMonths', 0);
    set('weight', 70); set('height', 1.7);
    const metersHeight = await tryCollect();
    return { noAge, metersHeight };
  });
  expect(results.noAge).toContain('wieku');
  expect(results.metersHeight).toContain('centymetrach');
});

// ── Etap 6 (decyzje właściciela): cele Palczewskiej metodą BMI jak OLAF; talia przy WHR ──

// DIET-WHR-WAIST-GATE: kontrola warunku — dorosły z nadwagą/otyłością i alertem
// WHR nadal dostaje cel zmniejszenia obwodu talii (gate wycina go tylko przy
// niedowadze, sprawdzanej w rozszerzonym DIET-ADULT-UNDERWEIGHT).
test('DIET-WHR-WAIST-GATE: otyły dorosły z alertem WHR zachowuje cel obwodu talii', async ({ page }) => {
  test.setTimeout(90_000);
  await openWithDietModule(page);
  const text = await page.evaluate(() => {
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.value = String(value); };
    window.professionalMode = true;
    set('age', 35); set('ageMonths', 0); set('sex', 'M');
    set('weight', 105); set('height', 175);
    const whr = document.getElementById('whrInfo');
    if (whr) { whr.style.display = 'block'; whr.classList.add('whr-warning'); }
    const result = window.generateDietRecommendations();
    if (whr) { whr.style.display = 'none'; whr.classList.remove('whr-warning'); }
    return result && result.textOutput ? result.textOutput : '';
  });
  expect(text).toContain('Dodatkowym celem');
  expect(text).toContain('zmniejszenie obwodu talii');
});

// ── Etap 7 (decyzja właściciela): dyskleimer <10 lat i zalecenie konsultacji emitowane zawsze ──

// DIET-UNDER10-DISCLAIMER: otyłe dziecko 8 lat w trybie profesjonalnym dostaje
// dyskleimer „plan ma charakter poglądowy" (konsultacja z dietetykiem lub
// endokrynologiem dziecięcym) oraz zalecenie konsultacji z dietetykiem lub
// psychologiem dziecięcym — przedtem oba teksty były martwe (emitowane tylko
// poza trybem profesjonalnym, w którym moduł nie jest osiągalny). Dziecko 12 lat
// bez kryteriów (umiarkowane BMI) nie dostaje dyskleimera.
test('DIET-UNDER10-DISCLAIMER: dyskleimer poniżej 10 lat pada w trybie profesjonalnym', async ({ page }) => {
  test.setTimeout(120_000);
  await openWithDietModule(page);
  const young = await generate(page, {
    ageYears: 8, sex: 'F', weightKg: 45, heightCm: 130,
  });
  // ENERGY-REC-3: przy nadwadze/otyłości „wymaga konsultacji dietetyka lub endokrynologa dziecięcego” (dopełniacz)
  expect(young).toMatch(/endokrynolog(iem|a) dziecięc/u);
  expect(young).toContain('poglądowy');
  expect(young).toContain('psychologiem dziecięcym');
  const older = await generate(page, {
    ageYears: 12, sex: 'F', weightKg: 55, heightCm: 152,
  });
  expect(older).not.toContain('poglądowy');
  expect(older).not.toMatch(/endokrynolog/u);
  // Uwaga z przeglądu PR #109: dziecko <10 lat z BMI w NORMIE nie dostaje fałszywej klasyfikacji
  // „z nadwagą lub otyłością". P-DIETA-UTRZYMANIE rata B (decyzja właściciela 2026-09-21): dziecko
  // w normie nie dostaje też dyskleimera „plan ma charakter poglądowy" ani zalecenia konsultacji —
  // przedmowa pada tylko przy nadmiarze i niedowadze.
  const normalBmi = await generate(page, {
    ageYears: 8, sex: 'F', weightKg: 26, heightCm: 130,
  });
  expect(normalBmi).not.toContain('poglądowy');
  expect(normalBmi).not.toMatch(/endokrynolog/u);
  expect(normalBmi).not.toContain('z nadwagą lub otyłością');
  expect(normalBmi).toContain('w granicach normy');
  expect(normalBmi).toContain('spokojnej atmosferze');
});

// ── Prognoza wzrostu ostatecznego (konsensus metod) w zaleceniach dietetycznych ──
// Decyzja właściciela 2026-08-11: gdy karta „Zaawansowane obliczenia wzrostowe"
// ma ≥1 metodę prognozy (RWT/BP/KR/Reinehr), pozostały wzrost w zaleceniach
// liczony jest z ważonego konsensusu metod (advancedGrowthData.finalHeightPrediction),
// a MPH zostaje wyłącznie fallbackiem. Wpływa to też na dostępność stabilizacji.

async function openWithGrowthAndDiet(page) {
  await openWithDietModule(page);
  await page.waitForFunction(() => typeof window.calculateGrowthAdvanced === 'function');
}

// DIET-FINAL-HEIGHT-CONSENSUS: pełne dane karty (rodzice + wiek kostny) →
// zalecenia cytują prognozę (konsensus 3 metod), pozostały wzrost = prognoza −
// obecny wzrost; po usunięciu prognozy fallback MPH wraca („na podstawie
// wzrostu rodziców"). Dane fikcyjne.
test('DIET-FINAL-HEIGHT-CONSENSUS: pozostały wzrost z konsensusu metod, MPH jako fallback', async ({ page }) => {
  test.setTimeout(120_000);
  await openWithGrowthAndDiet(page);
  const result = await page.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    window.professionalMode = true;
    set('age', 10); set('ageMonths', 0); set('sex', 'F');
    set('height', 145); set('weight', 55);
    set('advMotherHeight', 165); set('advFatherHeight', 178); set('advBoneAge', 9);
    window.calculateGrowthAdvanced();
    const d = window.advancedGrowthData || {};
    const fhp = d.finalHeightPrediction || null;
    const flag = (id, on) => { const el = document.getElementById(id); if (el) el.checked = on; };
    flag('reduceToggle', true); flag('stabilizationToggle', false); flag('growthEndedFlag', false);
    const out = window.generateDietRecommendations();
    const withPrediction = out && out.textOutput ? out.textOutput : '';
    delete d.finalHeightPrediction;
    const out2 = window.generateDietRecommendations();
    const mphFallback = out2 && out2.textOutput ? out2.textOutput : '';
    return { fhp, withPrediction, mphFallback };
  });
  expect(result.fhp).not.toBeNull();
  expect(result.fhp.methodCount).toBeGreaterThanOrEqual(2);
  expect(result.fhp.cm).toBeGreaterThanOrEqual(result.fhp.minCm);
  expect(result.fhp.cm).toBeLessThanOrEqual(result.fhp.maxCm);
  // Tekst cytuje prognozę, nie MPH:
  expect(result.withPrediction).toContain('prognozowany wzrost ostateczny');
  // GROWTH-PRED-DOBOR/UI2: etykieta źródła to konsensus („konsensus N metod i MPH"); od 2026-09-11
  // nagłówek i `cm` to zawsze konsensus ważony (metoda preferowana nie zastępuje nagłówka).
  expect(result.fhp.sourceLabel).toMatch(/^konsensus \d+ metod/);
  // ENERGY-REC-KROTKO (2026-09-13, decyzja właściciela): narracja podaje samą prognozę,
  // bez nazwy metody i odsyłacza do karty — skąd liczba pochodzi, mówi karta wzrostowa.
  expect(result.withPrediction).not.toContain(result.fhp.sourceLabel);
  expect(result.withPrediction).not.toContain('karty zaawansowanych obliczeń wzrostowych');
  expect(result.withPrediction).toMatch(
    new RegExp(`prognozowany wzrost ostateczny to ok\\. ${result.fhp.cm.toFixed(1).replace('.', ',')}[\\s\u00A0]cm`, 'u'),
  );
  expect(result.withPrediction).not.toContain('na podstawie wzrostu rodziców');
  // Pozostały wzrost = prognoza − obecny wzrost (co do 0,1 cm):
  const remaining = (result.fhp.cm - 145).toFixed(1).replace('.', ',');
  expect(result.withPrediction).toContain(`urosnąć ok. ${remaining} cm`);
  // Fallback MPH bez prognozy — dotychczasowe brzmienie:
  expect(result.mphFallback).toContain('na podstawie wzrostu rodziców');
  expect(result.mphFallback).not.toContain('prognozowany wzrost ostateczny');
});

// DIET-STAB-FINAL-HEIGHT: prognoza zmienia decyzję o stabilizacji. Dziewczynka
// 11 lat, 150 cm / 58 kg, niskie MPH (152 cm), opóźniony wiek kostny (9 lat) →
// konsensus ~166,6 cm: przy prognozie stabilizacja DOSTĘPNA (dziecko zdąży
// wyrosnąć do normy), przy samym MPH — ZABLOKOWANA. Dane fikcyjne.
test('DIET-STAB-FINAL-HEIGHT: prognoza ostateczna steruje dostępnością stabilizacji', async ({ page }) => {
  test.setTimeout(120_000);
  await openWithGrowthAndDiet(page);
  const result = await page.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    window.professionalMode = true;
    set('age', 11); set('ageMonths', 0); set('sex', 'F');
    set('height', 150); set('weight', 58);
    set('advMotherHeight', 152); set('advFatherHeight', 165); set('advBoneAge', 9);
    window.calculateGrowthAdvanced();
    const d = window.advancedGrowthData || {};
    const stab = document.getElementById('stabilizationToggle');
    const withPrediction = {
      cm: d.finalHeightPrediction ? d.finalHeightPrediction.cm : null,
      mph: d.targetHeight,
      possible: window.isStabilizationPossibleForCurrentData(),
      disabled: stab ? stab.disabled : null,
    };
    delete d.finalHeightPrediction;
    window.updateStabilizationEligibility();
    const mphOnly = {
      possible: window.isStabilizationPossibleForCurrentData(),
      disabled: stab ? stab.disabled : null,
    };
    return { withPrediction, mphOnly };
  });
  expect(result.withPrediction.cm).toBeGreaterThan(160);
  expect(result.withPrediction.mph).toBe(152);
  expect(result.withPrediction.possible).toBe(true);
  expect(result.withPrediction.disabled).toBe(false);
  expect(result.mphOnly.possible).toBe(false);
  expect(result.mphOnly.disabled).toBe(true);
});

// ── Język zaleceń energetycznych (2026-08-12; P-DIETA-REJESTR rata G 2026-09-21: tryb „Dla pacjenta"
//    usunięty, zostaje standardowy, neutralny zapis kliniczny) ──

// ── Ruch jako akcelerator + spójność wzrost/redukcja (2026-08-12, decyzje właściciela) ──

