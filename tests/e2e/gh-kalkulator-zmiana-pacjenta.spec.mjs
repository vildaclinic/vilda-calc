import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { finishDocProVisit, openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { closeChromeMenu, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-DOCPRO-PACJENT — kalkulator GH/IGF-1 w DocPro: pola robocze karty należą do wczytanego pacjenta.
// Uzupełnia strażnika P-TOZSAMOSC-RAMEK (powloka-zmiana-pacjenta.spec.mjs), który pilnuje karty SGA — ten plik
// pilnuje pól kalkulatora: #therProg, #therDrug, #therDailyDose, #therDailyDoseAbs, #therCustomDays, #manualControlDate.
// Pozostałe karty DocPro: docpro-karty-zmiana-pacjenta.spec.mjs.
//
// REGUŁA: po wczytaniu innego pacjenta kalkulator pokazuje wartości domyślne karty dla tego pacjenta, wspólna kopia
// robocza karty przeglądarki (`_vildaPersist.byId`) nie niesie pól kalkulatora, a układ strony jest domyślny — żadna
// karta modułu nie jest otwarta (K1–K5, K7). Wartości i układ tego samego pacjenta wracają po F5 (K6).
// Części poprawki: lista czyszczenia i reset pól przy wczytaniu (vilda_data_import_export.js), odrzucenie stanu kart
// innego pacjenta (docpro_state_persist.js). Testy jednostkowe: docpro-karty-reset-tozsamosci.test.mjs,
// docpro-karty-zmiana-pacjenta.test.mjs.
//
// „Wartości domyślne dla B” nie są tu przepisane z danych klinicznych: wzorcem jest stan pól po produkcyjnym
// `vildaGhIgfPersistApi.resetState()` dla bieżącej masy (tę samą funkcję, z ukryciem kart, woła reset tożsamości
// przy wczytaniu pacjenta). Wzorzec jest pobierany na końcu scenariusza, po odczytaniu tego, co zobaczył lekarz.
//
// Dane wyłącznie FIKCYJNE (tests/support/centile-live-fixture.mjs), własny sejf w efemerycznym profilu,
// wpisy prawdziwymi zdarzeniami przeglądarki.
test.use({ serviceWorkers: 'block' });

const POLA = ['therProg', 'therDrug', 'therDailyDose', 'therDailyDoseAbs', 'therCustomDays', 'manualControlDate'];
const MODUL_GH = 'Leczenie hormonem wzrostu / IGF-1';
// Wpis u A. Żadna z wartości nie jest domyślną wartością karty (domyślnie: SNP, Omnitrope 10 mg, puste „Inne dni”).
const WPIS_A = { program: 'ZT', preparat: 'Omnitrope 5 mg', dawkaPodawana: '1.9', inneDni: '37' };
const MASA_A = '46';
const MASA_B = '41';

const punktGh = (id, type, ageYears, weight, height, dose, drug, program) => ({
  id, type, ageYears, ageMonths: 0, weight, height, boneAge: null, dose, doseUnit: 'mg/kg/d',
  doseAbs: Number((dose * weight).toFixed(2)), drug, program, igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null,
});

// A: chłopiec 13 lat, 46 kg (domyślny pacjent fikstury). B: dziewczynka 14 lat, 41 kg.
// `kursy` — oboje mają kurs leczenia GH (inny program i preparat niż wpis u A).
// `obliczenieB` — zapisana wizyta B niesie własne obliczenie GH (kształt wersji 1, jaki zapisuje gh_igf_therapy.js).
function pacjenci({ kursy = false, obliczenieB = false } = {}) {
  const a = fictionalPatient();
  const b = fictionalPatient({ firstName: 'Beata', sex: 'F', age: 14, height: 150, weight: 41, note: 'E2E-LIVE-B' });
  if (kursy) {
    a.ghTherapyPoints = [
      punktGh('fikcyjny-a-start', 'start', 10, 33, 141, 0.025, 'Genotropin 12 mg', 'SNP'),
      punktGh('fikcyjny-a-kont', 'continue', 12, 40, 153, 0.03, 'Genotropin 12 mg', 'SNP'),
    ];
    b.ghTherapyPoints = [
      punktGh('fikcyjny-b-start', 'start', 9, 29.9, 135, 0.025, 'Genotropin 5,3 mg', 'SGA'),
      punktGh('fikcyjny-b-kont', 'continue', 12, 40, 153, 0.035, 'Genotropin 5,3 mg', 'SGA'),
    ];
  }
  if (obliczenieB) {
    b.ghCalculation = {
      version: 1, program: 'SGA', drug: 'Genotropin 5,3 mg', schedule: 'dobowy', doseText: '1,1 mg/d', weightKg: 41,
      perDayMg: 1.1, perWeekMg: 7.7, mgKgDay: 1.1 / 41, mgKgWeek: 7.7 / 41, days: 28, supplyText: '≈ 30,8 mg → ampułek: 6',
    };
  }
  return { a, b };
}

const kalkulator = ctx => ctx.evaluate(ids => Object.fromEntries(
  ids.map(id => [id, document.getElementById(id)?.value ?? null])), POLA);

// Karty modułów DocPro (kontenery chowane przez moduły) — „otwarta” znaczy: narysowana na stronie.
const KARTY_MODULOW = ['ghIgfTherapyCard', 'ghTherapyMonitorCard', 'antibioticTherapyCard', 'fluCard', 'obesityCard', 'hypertensionCard',
  'thyroidCancerKidsCard', 'bisphosCard', 'zscoreCard', 'sgaBirthCard', 'ghTestsLeft', 'ghTestsRight', 'ogttTestsLeft', 'ogttTestsRight',
  'acthTestsLeft', 'acthTestsRight'];
const otwarteKarty = ctx => ctx.evaluate(ids => ids.filter(id => {
  const karta = document.getElementById(id);
  return !!karta && karta.getClientRects().length > 0;
}), KARTY_MODULOW);

// Wspólna pamięć karty przeglądarki: tylko pola kalkulatora GH, które w niej są.
const pamiecKarty = ctx => ctx.evaluate(ids => {
  const byId = window.VildaPersistence.readSharedPersist({ ensurePersist: false })?.byId || {};
  return Object.fromEntries(ids.filter(id => Object.hasOwn(byId, id)).map(id => [id, byId[id]]));
}, POLA);

// Stan kalkulatora w zapisanym stanie kart DocPro (`wagaiwzrost:docproUi:v2`).
const zapisanyStanKalkulatora = ctx => ctx.evaluate(() => window.VildaPersistence.readDocproUi()?.moduleStates?.ghTherapy ?? null);

// Wzorzec wartości domyślnych: produkcyjny reset kalkulatora dla pacjenta i masy, które ma teraz strona.
async function domyslne(ctx) {
  await ctx.evaluate(() => { window.vildaGhIgfPersistApi.resetState(); });
  return kalkulator(ctx);
}

// Odtwarzanie stanu kart DocPro (docpro_state_persist.js) kończy się ok. 1,85 s po starcie strony. Przez pierwsze
// sekundy po starcie zapis stanu bywa wstrzymany (isAutosaveSuppressed) i wpis zrobiony w tym oknie nie trafia do
// zapisanego stanu kart. Lekarz nie pisze w pierwszej sekundzie po otwarciu strony — test czeka na koniec okna,
// jak readyForPatient w fiksturze.
async function docproGotowe(ctx, patientId, masa) {
  // Od P-PRO-HISTORY (#1362) DocPro odtwarza sesję dopiero przy potwierdzonym planie w swoim dokumencie
  // (VildaGrowthMode). Nowy dokument DocPro (pierwsze wejście, F5) dostaje fikcyjny plan przed czekaniem na odtworzenie.
  await useSavedFixturePlan(ctx);
  await ctx.waitForFunction(id => document.readyState === 'complete'
    && sessionStorage.getItem('vildaCurrentPatientId') === id
    && !window.VildaPanelPacjent?.nieaktualny()
    && window.VildaDocproStatePersistence?.isReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaPersistence.isClearInProgress()
    && !window.__vildaPersistRestoring, patientId, { timeout: 60_000 });
  const potwierdzenie = ctx.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  // Dawka domyślna zależy od masy — kalkulator czytamy dopiero, gdy DocPro ma masę tego pacjenta.
  await expect(ctx.locator('#weight')).toHaveValue(masa);
}

// Powłoka: DocPro z widocznego menu, jak docpro-visit-gh-checkpoint.spec.mjs.
async function docproZMenu(page, patientId, masa, tryb) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const doc = await shellFrame(page, 'DocPro');
  await docproGotowe(doc, patientId, masa);
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', tryb);
  return doc;
}

// Samodzielna strona: docpro.html otwarty adresem.
async function docproAdresem(page, patientId, masa) {
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await docproGotowe(page, patientId, masa);
}

// Otwiera moduł GH kliknięciem tylko wtedy, gdy karty nie ma na ekranie. Zwraca, czy karta była już otwarta.
async function pokazKalkulator(ctx) {
  const otwartaBezKlikniecia = await ctx.locator('#therProg').isVisible();
  if (!otwartaBezKlikniecia) await ctx.getByRole('button', { name: MODUL_GH, exact: true }).click();
  await expect(ctx.locator('#therProg')).toBeVisible();
  return otwartaBezKlikniecia;
}

// selectOption wysyła zdarzenia syntetyczne. Wybór prawdziwymi klawiszami daje zaufane input i change, jak wybór
// lekarza (ten sam sposób: chooseNativeUnit w potassium-dzm.helpers.mjs).
async function wybierzZListy(ctx, selektor, wartosc) {
  const lista = ctx.locator(selektor);
  const indeks = await lista.evaluate((wezel, oczekiwana) => [...wezel.options].findIndex(opcja => opcja.value === oczekiwana), wartosc);
  expect(indeks, `${selektor} ma opcję ${wartosc}`).toBeGreaterThanOrEqual(0);
  await lista.focus();
  await lista.press('Home');
  for (let krok = 0; krok < indeks; krok += 1) await lista.press('ArrowDown');
  await expect(lista).toHaveValue(wartosc);
}

async function nowaWizyta(ctx, patientId, masa, wzrost) {
  await openPatientOverview(ctx, patientId);
  await openVisitAnalysis(ctx, 'new');
  await ctx.locator('#weight').fill(masa);
  await ctx.locator('#height').fill(wzrost);
  await ctx.locator('#height').blur();
}

// Prawdziwe wpisy lekarza w kalkulatorze A. Program jest zablokowany, gdy pacjent ma kurs leczenia.
async function wpiszUA(ctx, { program = true } = {}) {
  await pokazKalkulator(ctx);
  if (program) await wybierzZListy(ctx, '#therProg', WPIS_A.program);
  await wybierzZListy(ctx, '#therDrug', WPIS_A.preparat);
  await ctx.locator('#therDailyDoseAbs').fill(WPIS_A.dawkaPodawana);
  await ctx.locator('#therDailyDoseAbs').blur();
  await ctx.locator('#therCustomDays').fill(WPIS_A.inneDni);
  await ctx.locator('#therCustomDays').blur();
  const wpisane = await kalkulator(ctx);
  expect(wpisane).toMatchObject({ therDrug: WPIS_A.preparat, therCustomDays: WPIS_A.inneDni });
  expect(Number(wpisane.therDailyDoseAbs)).toBeCloseTo(Number(WPIS_A.dawkaPodawana), 6);
  if (program) expect(wpisane.therProg).toBe(WPIS_A.program);
  // Stan kart DocPro zapisuje się z opóźnieniem 180 ms; to z niego wracają wartości tego samego pacjenta po F5.
  await expect.poll(async () => (await zapisanyStanKalkulatora(ctx))?.customDays, { timeout: 10_000 }).toBe(WPIS_A.inneDni);
  return wpisane;
}

async function powloka(page, opcje) {
  const { frame: start, ids } = await createFictionalVault(page,
    { shell: true, waitForAccountReadyBeforeReload: true }, pacjenci(opcje));
  await useSavedFixturePlan(page, start);
  return { start, ids };
}

// A w nowej wizycie wpisuje wartości w kalkulatorze DocPro (powłoka).
async function wpisAwPowloce(page, start, ids, opcje) {
  await nowaWizyta(start, ids.a, MASA_A, '158');
  const doc = await docproZMenu(page, ids.a, MASA_A, 'edit');
  await wpiszUA(doc, opcje);
  return doc;
}

// To, co lekarz widzi u B w DocPro: pamięć karty i otwarte karty czytane przed jakimkolwiek kliknięciem w DocPro.
async function widokB(ctx) {
  const pamiec = await pamiecKarty(ctx);
  const otwarte = await otwarteKarty(ctx);
  await pokazKalkulator(ctx);
  return { pamiec, otwarte, pola: await kalkulator(ctx) };
}

function bezWartosciA(pola, { program = true } = {}) {
  if (program) expect.soft(pola.therProg, 'program w kalkulatorze B nie jest programem wybranym dla A').not.toBe(WPIS_A.program);
  expect.soft(pola.therDrug, 'preparat w kalkulatorze B nie jest preparatem wybranym dla A').not.toBe(WPIS_A.preparat);
  expect.soft(Number(pola.therDailyDoseAbs), 'dawka podawana (mg/d) w kalkulatorze B nie jest dawką wpisaną dla A')
    .not.toBeCloseTo(Number(WPIS_A.dawkaPodawana), 6);
  expect.soft(pola.therCustomDays, '„Inne dni” w kalkulatorze B są puste').toBe('');
}

async function domyslnyKalkulatorB(ctx, widok) {
  expect.soft(widok.otwarte, 'karty modułów otwarte u B bez kliknięcia').toEqual([]);
  expect.soft(widok.pamiec, 'wspólna pamięć karty przeglądarki (byId) nie niesie pól kalkulatora GH po wczytaniu B').toEqual({});
  bezWartosciA(widok.pola);
  expect(widok.pola, 'kalkulator B pokazuje wartości domyślne karty dla B (program, preparat, dawka dla masy B, puste „Inne dni”)')
    .toEqual(await domyslne(ctx));
}

const wizyty = (ctx, patientId) => ctx.evaluate(id => window.VildaVault.getPatientVisits(id), patientId);
const wizytaOtwarta = (ctx, patientId) => ctx.evaluate(id => window.VildaHomeEncounter.state(id), patientId);

test('K1 powłoka: A wpisuje w kalkulatorze GH, wizyta odrzucona → B w nowej wizycie ma wartości domyślne, pamięć karty bez pól kalkulatora', async ({ page }) => {
  test.setTimeout(240_000);
  const { start, ids } = await powloka(page);
  await wpisAwPowloce(page, start, ids);

  await nowaWizyta(start, ids.b, MASA_B, '150'); // „Baza pacjentów” → B; okno niezapisanych danych: „Odrzuć…”
  const doc = await docproZMenu(page, ids.b, MASA_B, 'edit');
  await domyslnyKalkulatorB(doc, await widokB(doc));
});

test('K2 powłoka: wizyta A zapisana i zakończona → B w nowej wizycie ma wartości domyślne', async ({ page }) => {
  test.setTimeout(240_000);
  const { start, ids } = await powloka(page);
  const docA = await wpisAwPowloce(page, start, ids);
  const { visitId } = await wizytaOtwarta(start, ids.a);
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  const zapisana = async () => (await wizyty(start, ids.a)).find(wiersz => wiersz.visitId === visitId)?.payload.ghCalculation;
  // Własne obliczenie A zapisuje się w wizycie A jak dotąd.
  await expect.poll(zapisana, { timeout: 30_000 }).toMatchObject({ program: WPIS_A.program, drug: WPIS_A.preparat, days: 37 });
  await expect.poll(async () => (await wizytaOtwarta(start, ids.a)).busy, { timeout: 30_000 }).toBe(false);
  await closeChromeMenu(page);
  await finishDocProVisit(docA);
  await expect.poll(async () => (await wizytaOtwarta(start, ids.a)).mode, { timeout: 60_000 }).toBe('browse');
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();

  await nowaWizyta(start, ids.b, MASA_B, '150');
  const doc = await docproZMenu(page, ids.b, MASA_B, 'edit');
  await domyslnyKalkulatorB(doc, await widokB(doc));
  expect(await zapisana(), 'zapis A bez zmian').toMatchObject({ program: WPIS_A.program, drug: WPIS_A.preparat, days: 37 });
});

// 5a (E5 3–4): GH w DocPro tylko do odczytu — „Kontynuacja leczenia” w monitorze nic nie zmienia. K3 sprawdza punkt
// dodany tym przyciskiem u B, więc działa w trybie edycji DocPro (droga cofnięcia 5a do etapu 5b,
// tests/support/gh-docpro-tryb.mjs). Przełącznik daje `test` z tests/support/test-czas.mjs, więc cały plik bierze go
// stamtąd (zegar strony startuje ze wspólnej chwili 17.06.2026 — tego dnia są też pomiary fikstury). Pozostałe testy
// nie zmieniają punktów w DocPro i zostają w trybie produkcyjnym.
test.describe('„Kontynuacja leczenia” w monitorze DocPro (tryb edycji)', () => {
  test.use({ ghDocProTrybEdycji: true });

  test('K3 powłoka: oboje mają kurs GH → kalkulator B bez preparatu i dawki A; „Kontynuacja leczenia” u B nie tworzy punktu z wartościami A', async ({ page }) => {
    test.setTimeout(240_000);
    const { start, ids } = await powloka(page, { kursy: true });
    await wpisAwPowloce(page, start, ids, { program: false }); // program A ustawia i blokuje monitor (kurs SNP)

    await nowaWizyta(start, ids.b, MASA_B, '150');
    const doc = await docproZMenu(page, ids.b, MASA_B, 'edit');
    const widok = await widokB(doc);
    expect.soft(widok.otwarte, 'karty modułów otwarte u B bez kliknięcia').toEqual([]);
    expect.soft(widok.pamiec, 'wspólna pamięć karty przeglądarki (byId) nie niesie pól kalkulatora GH po wczytaniu B').toEqual({});
    bezWartosciA(widok.pola, { program: false }); // program B ustawia monitor z kursu B
    // Program kursu B (SGA) jest w karcie od jej otwarcia, z propozycją dla tego programu (P-GH-DAWKA-DOMYSLNA,
    // 2026-12-01): 0,25/7 mg/kg/d × 41 kg = 1,46 mg → krok Omnitrope 10 mg 0,1 mg → 1,5 mg/d. Dotąd karta do otwarcia
    // zakładki monitorowania pokazywała SNP i 1,0 mg/d.
    expect(widok.pola.therProg, 'program kursu B od otwarcia karty').toBe('SGA');
    expect(Number(widok.pola.therDailyDoseAbs), 'propozycja programu kursu SGA dla 41 kg od otwarcia karty').toBeCloseTo(1.5, 6);

    // „Kontynuacja leczenia” bez dotykania kalkulatora: punkt bierze preparat i dawkę podawaną z kalkulatora.
    await doc.locator('#ghTabMonBtn').click();
    // Po otwarciu zakładki monitorowania monitor ustawia program kursu B (SGA) bez zdarzenia jeszcze raz; propozycja
    // i notka zostają dla tego programu. Po części 1 P-GH-DAWKA-DOMYSLNA karta zostawała tu przy propozycji SNP
    // (1,0 mg/d) pod programem SGA, a punkt dostawał 1,5 mg/d.
    await expect.poll(async () => (await kalkulator(doc)).therProg, { timeout: 15_000 }).toBe('SGA');
    const przedKlik = await kalkulator(doc);
    expect(przedKlik.therDrug, 'preparat bez zmian po ustawieniu programu kursu').toBe(widok.pola.therDrug);
    expect(Number(przedKlik.therDailyDoseAbs), 'propozycja programu kursu SGA dla 41 kg').toBeCloseTo(1.5, 6);
    await expect(doc.locator('#therDoseNote'), 'notka dawki dla programu kursu').toContainText('dla programu SGA');
    const punkty = () => doc.evaluate(() => (window.ghTherapyPoints || []).map(punkt => ({
      id: punkt.id, type: punkt.type, weight: punkt.weight, drug: punkt.drug, doseAbs: punkt.doseAbs,
    })));
    const przed = await punkty();
    expect(przed.map(punkt => punkt.id)).toEqual(['fikcyjny-b-start', 'fikcyjny-b-kont']);
    await doc.locator('#btnGhContinue').click();
    await expect.poll(async () => (await punkty()).length, { timeout: 15_000 }).toBe(przed.length + 1);
    const nowy = (await punkty()).find(punkt => !przed.some(stary => stary.id === punkt.id));
    expect(nowy).toMatchObject({ type: 'continue', weight: Number(MASA_B) });
    expect.soft(nowy.drug, 'punkt „Kontynuacja leczenia” B nie ma preparatu wybranego dla A').not.toBe(WPIS_A.preparat);
    expect.soft(nowy.doseAbs, 'punkt „Kontynuacja leczenia” B nie ma dawki podawanej wpisanej dla A')
      .not.toBeCloseTo(Number(WPIS_A.dawkaPodawana), 6);
    expect(nowy.drug, 'punkt bierze preparat pokazany w kalkulatorze B').toBe(przedKlik.therDrug);
    expect(nowy.doseAbs, 'punkt bierze dawkę podawaną pokazaną w kalkulatorze B').toBeCloseTo(Number(przedKlik.therDailyDoseAbs), 6);
  });
});

test('K4 powłoka: B ma zapisaną wizytę z własnym obliczeniem GH → pola robocze kalkulatora B bez wartości A', async ({ page }) => {
  test.setTimeout(240_000);
  const { start, ids } = await powloka(page, { obliczenieB: true });
  await wpisAwPowloce(page, start, ids);

  await openPatientOverview(start, ids.b); // B w trybie „Tylko odczyt”: ostatnia zapisana wizyta
  const doc = await docproZMenu(page, ids.b, MASA_B, 'browse');
  const widok = await widokB(doc);
  // Własne zapisane obliczenie B jest na ekranie — pola robocze nad nim nie mogą nieść wartości A.
  await expect(doc.locator('[data-gh-visit-label]')).toHaveText('Obliczenie zapisane w tej wizycie');
  await expect(doc.locator('#ghVisitCalculation')).toContainText('Genotropin 5,3 mg · 1,1 mg/d');
  await expect(doc.locator('#ghVisitCalculation')).toContainText('Na 28 dni');
  await domyslnyKalkulatorB(doc, widok);
});

test('K5 bez powłoki: index.html → docpro.html (wpis u A) → index.html (B) → docpro.html — kalkulator B ma wartości domyślne', async ({ page }) => {
  test.setTimeout(240_000);
  const { ids } = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true }, pacjenci());
  await useSavedFixturePlan(page);
  await nowaWizyta(page, ids.a, MASA_A, '158');
  await docproAdresem(page, ids.a, MASA_A);
  await wpiszUA(page);

  await page.goto('/index.html', { waitUntil: 'load' });
  await useSavedFixturePlan(page);
  await page.waitForFunction(() => !window.VildaDataImportExport.isMainSessionRestorePending() && !window.__vildaPersistRestoring);
  await nowaWizyta(page, ids.b, MASA_B, '150');
  await docproAdresem(page, ids.b, MASA_B);
  await domyslnyKalkulatorB(page, await widokB(page));
});

test('K6 ten sam pacjent: wartości wpisane w kalkulatorze GH i otwarta karta wracają po F5 na DocPro', async ({ page }) => {
  test.setTimeout(240_000);
  const { start, ids } = await powloka(page);
  await nowaWizyta(start, ids.a, MASA_A, '158');
  const przedF5 = await wpiszUA(await docproZMenu(page, ids.a, MASA_A, 'edit'));

  await page.reload({ waitUntil: 'load' });
  await expect(page).toHaveURL(/#\/docpro$/);
  const doc = await shellFrame(page, 'DocPro');
  await docproGotowe(doc, ids.a, MASA_A);
  // Po F5 każdy dokument potwierdza PRO osobno. DocPro robi to w docproGotowe,
  // a wznowienie edycji wymaga też powłoki i ukrytego Startu z otwartą wizytą.
  await useSavedFixturePlan(page, await shellFrame(page));
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await expect(doc.locator('#therProg'), 'karta GH tego samego pacjenta wraca otwarta po F5').toBeVisible();
  expect(await otwarteKarty(doc), 'układ tego samego pacjenta wraca po F5').toContain('ghIgfTherapyCard');
  expect(await kalkulator(doc), 'wartości kalkulatora tego samego pacjenta wracają po F5').toEqual(przedF5);
});

test('K7 układ strony: A otwiera moduły bez wpisywania → u B żadna karta modułu nie jest otwarta, pola mają wartości domyślne B', async ({ page }) => {
  test.setTimeout(240_000);
  const { start, ids } = await powloka(page);
  await nowaWizyta(start, ids.a, MASA_A, '158');
  const docA = await docproZMenu(page, ids.a, MASA_A, 'edit');
  await pokazKalkulator(docA);
  await docA.locator('#toggleHypertensionTherapy').click();
  await expect(docA.locator('#hypertensionCard')).toBeVisible();
  // Otwarte moduły trafiają do zapisanego układu strony ze znacznikiem pacjenta A.
  await expect.poll(() => docA.evaluate(() => {
    const stan = window.VildaPersistence.readDocproUi();
    return { patientId: stan?.patientId ?? null, igfTherapyOpen: stan?.ui?.igfTherapyOpen ?? null, hypertensionOpen: stan?.ui?.hypertensionOpen ?? null };
  }), { timeout: 10_000 }).toEqual({ patientId: ids.a, igfTherapyOpen: true, hypertensionOpen: true });
  expect(await pamiecKarty(docA), 'bez wpisu pamięć karty nie ma pól kalkulatora').toEqual({});
  expect((await otwarteKarty(docA)).sort(), 'układ pacjenta A').toEqual(['ghIgfTherapyCard', 'hypertensionCard']);

  await nowaWizyta(start, ids.b, MASA_B, '150');
  const doc = await docproZMenu(page, ids.b, MASA_B, 'edit');
  // Układ strony jest domyślny dla każdego pacjenta: asercja „żadna karta otwarta” jest w domyslnyKalkulatorB.
  await domyslnyKalkulatorB(doc, await widokB(doc));
});
