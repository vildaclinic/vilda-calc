import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-GH-EDYCJA-KARTA (2026-12-01) — edycja punktu GH w monitorze nie zmienia karty terapii (kalkulatora) poza programem.
// „Edytuj” (O() w gh_therapy_monitor.js) wpisuje do karty tylko program punktu (#therProg, zablokowany — zapis edycji
// bierze go stąd, P-GH-PROGRAM-EDYCJA). Dotąd O() wpisywało też lek, dawkę na kg i dawkę podawaną edytowanego punktu
// (kotwica „podawana”, jak wpis lekarza) i nic ich nie przywracało: po końcu edycji następny punkt „Kontynuacja
// leczenia” z karty, obliczenie „Do zapisu w tej wizycie” i stan karty zapisany w DocPro (wraca po F5) brały lek
// i dawkę edytowanego punktu. Zasada właściciela: edycja nie zmienia danych, których lekarz nie dotknął.
//
// Prawdziwy DocPro w powłoce, fikcyjny sejf jak K3 w gh-kalkulator-zmiana-pacjenta.spec.mjs: pacjentka B, 14 lat,
// 41 kg, 150 cm. Kurs SGA: W (9 l., 29,9 kg, Genotropin 5,3 mg 0,025 mg/kg/d) i K (12 l., 40 kg, Genotropin 5,3 mg
// 0,035). Karta: SGA, Omnitrope 10 mg, propozycja 1,5 mg/d (0,25/7 mg/kg/d × 41 kg, krok 0,1 mg). Przed poprawką
// (zmierzone): E1 → Kontynuacja Genotropin 5,3 mg 0,75 mg/d, E2 → 0,75 zamiast wpisanych 1,2, E3 → 0,75 po F5,
// E4 (kurs I→G) → Genotropin 5,3 mg 1,05 mg/d zamiast wpisanych 1,2 mg/d Omnitrope 10 mg.
//
// Dane wyłącznie FIKCYJNE (tests/support/centile-live-fixture.mjs), własny sejf w efemerycznym profilu; zegar strony
// od wspólnej chwili (tests/support/czas.mjs — dzień pomiaru w fiksturze); wpisy lekarza w karcie prawdziwymi klawiszami
// (zaufane zdarzenia przeglądarki).
// 5a (E5 3–4): monitor GH w DocPro jest tylko do odczytu; test sprawdza logikę edycji punktu w monitorze (droga
// cofnięcia do etapu 5b), więc biegnie w trybie edycji DocPro.
test.use({ serviceWorkers: 'block', ghDocProTrybEdycji: true });

const MODUL_GH = 'Leczenie hormonem wzrostu / IGF-1';
const MASA_B = '41';
const W = 'fikcyjny-b-start';

const punktGh = (id, type, ageYears, weight, height, dose, drug, program) => ({
  id, type, ageYears, ageMonths: 0, weight, height, boneAge: null, dose, doseUnit: 'mg/kg/d',
  doseAbs: Number((dose * weight).toFixed(2)), drug, program, igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null,
});

// A: domyślny pacjent fikstury (bez kursu). B: dziewczynka 14 lat, 41 kg, z kursem GH.
// `sga` — kurs SGA (jak K3); `ig` — kurs I→G: W Increlex 40 mg (IGF-1), K Genotropin 5,3 mg (SNP).
function pacjenci(kurs) {
  const a = fictionalPatient();
  const b = fictionalPatient({ firstName: 'Beata', sex: 'F', age: 14, height: 150, weight: 41, note: 'E2E-LIVE-B' });
  b.ghTherapyPoints = kurs === 'ig' ? [
    punktGh(W, 'start', 9, 30, 135, 0.16, 'Increlex 40 mg', 'IGF-1'),
    punktGh('fikcyjny-b-kont', 'continue', 12, 40, 153, 0.035, 'Genotropin 5,3 mg', 'SNP'),
  ] : [
    punktGh(W, 'start', 9, 29.9, 135, 0.025, 'Genotropin 5,3 mg', 'SGA'),
    punktGh('fikcyjny-b-kont', 'continue', 12, 40, 153, 0.035, 'Genotropin 5,3 mg', 'SGA'),
  ];
  return { a, b };
}

// Jak w gh-kalkulator-zmiana-pacjenta.spec.mjs: odtwarzanie stanu kart DocPro kończy się ok. 1,85 s po starcie strony.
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
  await expect(ctx.locator('#weight')).toHaveValue(masa);
}

async function pokazKalkulator(ctx) {
  if (!(await ctx.locator('#therProg').isVisible()) && !(await ctx.locator('#ghTabMonPanel').isVisible())) {
    await ctx.getByRole('button', { name: MODUL_GH, exact: true }).click();
  }
  await expect(ctx.locator('#ghTabRecBtn')).toBeVisible();
}

// Zakładka karty: 'rec' — „Leczenie” (kalkulator), 'mon' — „Monitorowanie” (punkty i edycja).
async function zakladka(ctx, ktora) {
  await ctx.locator(ktora === 'mon' ? '#ghTabMonBtn' : '#ghTabRecBtn').click();
  await expect(ctx.locator(ktora === 'mon' ? '#ghTabMonPanel' : '#ghTabRecPanel')).toBeVisible();
}

// Pola karty terapii, kotwica dawki, podsumowanie i obliczenie karty (window.ghTherapyCalc).
const karta = ctx => ctx.evaluate(() => {
  const pole = id => document.getElementById(id)?.value ?? null;
  const c = window.ghTherapyCalc;
  return {
    therProg: pole('therProg'), therProgZablokowany: document.getElementById('therProg')?.disabled ?? null,
    therDrug: pole('therDrug'), therDailyDose: pole('therDailyDose'), therDailyDoseAbs: pole('therDailyDoseAbs'),
    kotwica: document.getElementById('therDailyDoseAbs')?.dataset?.vildaDawka ?? null,
    podsumowanie: (document.getElementById('therSummary')?.textContent || '').replace(/\s+/g, ' ').trim(),
    obliczenie: c ? { drug: c.drug, perDayMg: c.perDayMg } : null,
  };
});

const punkty = ctx => ctx.evaluate(() => (window.ghTherapyPoints || []).map(p => ({
  id: p.id, type: p.type, weight: p.weight, drug: p.drug, doseAbs: p.doseAbs, program: p.program,
})));

const zapisanyStan = ctx => ctx.evaluate(() => {
  const stan = window.VildaPersistence.readDocproUi()?.moduleStates || {};
  return { ghTherapy: stan.ghTherapy ?? null, edytowany: stan.ghMonitor?.currentEditingId ?? null };
});

// Dawka podawana (mg/d) wpisana przez lekarza prawdziwymi klawiszami: zaznaczenie, wpis, Tab (zaufane input i change).
async function wpiszDawkePodawana(ctx, wartosc) {
  const pole = ctx.locator('#therDailyDoseAbs');
  await pole.click();
  await pole.press('ControlOrMeta+A');
  await pole.pressSequentially(wartosc);
  await pole.press('Tab');
  await expect(pole).toHaveValue(wartosc);
  await expect(pole).toHaveAttribute('data-vilda-dawka', 'podawana');
}

// „Edytuj” w wierszu punktu i „Rozumiem” w nakładce „Edytujesz punkt leczenia”.
async function otworzEdycje(ctx, id) {
  await ctx.locator(`.edit-gh-pt-btn[data-id="${id}"]`).click();
  await ctx.locator('#ghEditOverlay button', { hasText: 'Rozumiem' }).click();
  await expect(ctx.locator('#ghTherapyEditContainer')).toBeVisible();
}

// Zapis edycji bez zmian w formularzu przyciskiem rodzaju punktu (W — #btnGhStart).
async function zapiszEdycje(ctx, przycisk) {
  const przed = await punkty(ctx);
  await ctx.locator(przycisk).click();
  await expect(ctx.locator('#ghTherapyEditContainer')).toBeHidden({ timeout: 15_000 });
  const po = await punkty(ctx);
  expect(po.map(p => [p.id, p.type]), 'edycja W bez zmian: te same punkty, W zostaje Włączeniem').toEqual(przed.map(p => [p.id, p.type]));
}

// „Kontynuacja leczenia” z karty (bez otwartej edycji): zwraca dopisany punkt.
async function kontynuacja(ctx) {
  const przed = await punkty(ctx);
  await ctx.locator('#btnGhContinue').click();
  await expect.poll(async () => (await punkty(ctx)).length, { timeout: 15_000 }).toBe(przed.length + 1);
  return (await punkty(ctx)).find(p => !przed.some(s => s.id === p.id));
}

async function przygotuj(page, kurs = 'sga') {
  const bledy = [];
  page.on('pageerror', e => bledy.push(String(e?.message)));
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, pacjenci(kurs));
  await useSavedFixturePlan(page, start);
  await openPatientOverview(start, ids.b);
  await openVisitAnalysis(start, 'new');
  await start.locator('#weight').fill(MASA_B);
  await start.locator('#height').fill('150');
  await start.locator('#height').blur();
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const doc = await shellFrame(page, 'DocPro');
  await docproGotowe(doc, ids.b, MASA_B);
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit');
  await pokazKalkulator(doc);
  return { doc, ids, bledy };
}

// Zakładka „Monitorowanie”: monitor ustawia program kursu bez zdarzenia (jak w K3) — karta czytana po tym kroku.
async function monitor(ctx, program) {
  await zakladka(ctx, 'mon');
  await expect.poll(async () => (await karta(ctx)).therProg, { timeout: 15_000 }).toBe(program);
  return karta(ctx);
}

const PROPOZYCJA_SGA = { therProg: 'SGA', therProgZablokowany: true, therDrug: 'Omnitrope 10 mg', therDailyDoseAbs: '1.5', kotwica: 'kg' };

test('E1 edycja W bez zmian i zapis → karta bez zmian; „Kontynuacja leczenia” z karty: Omnitrope 10 mg 1,5 mg/d (propozycja), obliczenie wizyty też', async ({ page }) => {
  test.setTimeout(240_000);
  const { doc, bledy } = await przygotuj(page);
  const przed = await monitor(doc, 'SGA');
  expect(przed, 'karta przed edycją: propozycja SGA dla 41 kg').toMatchObject(PROPOZYCJA_SGA);

  await otworzEdycje(doc, W);
  // Program punktu W (SGA) jest programem karty; lek i dawka karty zostają (dotąd: Genotropin 5,3 mg, 0,75, „podawana”).
  expect.soft(await karta(doc), 'karta w trakcie edycji W').toEqual(przed);
  await zapiszEdycje(doc, '#btnGhStart');
  expect.soft(await karta(doc), 'karta po zapisie edycji W taka jak przed edycją').toEqual(przed);

  const nowy = await kontynuacja(doc);
  // Lek i dawka podawana nowego punktu: propozycja karty, nie lek i dawka W (Genotropin 5,3 mg, 0,75 mg/d).
  expect(nowy).toMatchObject({ type: 'continue', weight: 41, program: 'SGA', drug: 'Omnitrope 10 mg', doseAbs: expect.closeTo(1.5, 6) });

  // „Do zapisu w tej wizycie” po zaufanym wpisie lekarza w karcie („Inne dni” 28): lek i dawka karty
  // (dotąd: Genotropin 5,3 mg · 0,75 mg/d, ampułek: 4).
  await zakladka(doc, 'rec');
  const dni = doc.locator('#therCustomDays');
  await dni.click();
  await dni.press('ControlOrMeta+A');
  await dni.pressSequentially('28');
  await dni.press('Tab');
  await expect(doc.locator('#ghVisitCalculation')).toContainText('Omnitrope 10 mg · 1,5 mg/d');
  await expect(doc.locator('#ghVisitCalculation')).toContainText('Na 28 dni');
  expect(bledy).toEqual([]);
});

test('E2 lekarz wpisał w karcie 1,2 mg/d, potem edycja W bez zmian i zapis → „Kontynuacja leczenia”: Omnitrope 10 mg 1,2 mg/d', async ({ page }) => {
  test.setTimeout(240_000);
  const { doc, bledy } = await przygotuj(page);
  await zakladka(doc, 'rec');
  await wpiszDawkePodawana(doc, '1.2');
  const przed = await monitor(doc, 'SGA');
  expect(przed, 'wpis lekarza w karcie').toMatchObject({ therProg: 'SGA', therDrug: 'Omnitrope 10 mg', therDailyDoseAbs: '1.2', kotwica: 'podawana' });

  await otworzEdycje(doc, W);
  expect.soft(await karta(doc), 'karta w trakcie edycji W: wpis lekarza zostaje').toEqual(przed);
  await zapiszEdycje(doc, '#btnGhStart');
  expect.soft(await karta(doc), 'karta po zapisie edycji W: wpis lekarza zostaje').toEqual(przed);

  const nowy = await kontynuacja(doc);
  // Wpis lekarza, nie lek i dawka W (Genotropin 5,3 mg, 0,75 mg/d).
  expect(nowy).toMatchObject({ type: 'continue', weight: 41, program: 'SGA', drug: 'Omnitrope 10 mg', doseAbs: expect.closeTo(1.2, 6) });
  expect(bledy).toEqual([]);
});

test('E3 edycja W bez zmian i zapis → F5 → „Kontynuacja leczenia”: Omnitrope 10 mg 1,5 mg/d (zapisany stan karty bez leku i dawki W)', async ({ page }) => {
  test.setTimeout(300_000);
  const { doc, ids, bledy } = await przygotuj(page);
  const przed = await monitor(doc, 'SGA');
  expect(przed).toMatchObject(PROPOZYCJA_SGA);

  await otworzEdycje(doc, W);
  // Stan kart DocPro zapisuje się z opóźnieniem (ok. 220 ms po kliknięciu) razem z otwartą edycją monitora.
  await expect.poll(async () => (await zapisanyStan(doc)).edytowany, { timeout: 15_000 }).toBe(W);
  await zapiszEdycje(doc, '#btnGhStart');
  // Kolejny zapis stanu kart: edycja zamknięta — ten zapis niesie też stan karty po edycji.
  await expect.poll(async () => (await zapisanyStan(doc)).edytowany, { timeout: 15_000 }).toBeNull();
  expect.soft((await zapisanyStan(doc)).ghTherapy, 'zapisany stan karty bez leku i dawki W')
    .toMatchObject({ program: 'SGA', drug: 'Omnitrope 10 mg', dailyDoseAbs: '' });

  await page.reload({ waitUntil: 'load' });
  await expect(page).toHaveURL(/#\/docpro$/);
  const doc2 = await shellFrame(page, 'DocPro');
  await docproGotowe(doc2, ids.b, MASA_B);
  // Po F5 każdy dokument potwierdza PRO osobno. DocPro robi to w docproGotowe,
  // a wznowienie edycji wymaga też powłoki i ukrytego Startu z otwartą wizytą.
  await useSavedFixturePlan(page, await shellFrame(page));
  await expect(doc2.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await pokazKalkulator(doc2);
  const poF5 = await monitor(doc2, 'SGA');
  expect.soft(poF5, 'karta po F5 taka jak przed edycją').toEqual(przed);

  const nowy = await kontynuacja(doc2);
  // Po F5 propozycja karty, nie lek i dawka W (Genotropin 5,3 mg, 0,75 mg/d).
  expect(nowy).toMatchObject({ type: 'continue', weight: 41, program: 'SGA', drug: 'Omnitrope 10 mg', doseAbs: expect.closeTo(1.5, 6) });
  expect(bledy).toEqual([]);
});

test('E4 kurs I→G (W Increlex IGF-1, K Genotropin SNP), wpis lekarza 1,2 mg/d, edycja W bez zmian i zapis → „Kontynuacja leczenia”: Omnitrope 10 mg 1,2 mg/d', async ({ page }) => {
  test.setTimeout(240_000);
  const { doc, bledy } = await przygotuj(page, 'ig');
  await zakladka(doc, 'rec');
  await wpiszDawkePodawana(doc, '1.2');
  const przed = await monitor(doc, 'SNP');
  expect(przed, 'wpis lekarza w karcie (program kursu: SNP)').toMatchObject({ therProg: 'SNP', therProgZablokowany: true, therDrug: 'Omnitrope 10 mg', therDailyDoseAbs: '1.2', kotwica: 'podawana' });

  await otworzEdycje(doc, W);
  // W trakcie edycji karta pokazuje (zablokowany) program punktu W — z niego zapis edycji bierze program
  // (P-GH-PROGRAM-EDYCJA). Lek i dawka karty zostają (dotąd: lek pusty — Increlex spoza listy rhGH — i 2,4 „podawana”).
  expect.soft(await karta(doc), 'karta w trakcie edycji W Increlex').toEqual({ ...przed, therProg: 'IGF-1' });
  await zapiszEdycje(doc, '#btnGhStart');
  expect.soft(await karta(doc), 'karta po zapisie edycji W: program kursu i wpis lekarza').toEqual(przed);
  expect((await punkty(doc)).find(p => p.id === W), 'W bez zmian programu i leku').toMatchObject({ program: 'IGF-1', drug: 'Increlex 40 mg' });

  const nowy = await kontynuacja(doc);
  // Wpis lekarza (dotąd: Genotropin 5,3 mg 1,05 mg/d — lek kursu i propozycja po kaskadzie zdarzeń karty).
  expect(nowy).toMatchObject({ type: 'continue', weight: 41, program: 'SNP', drug: 'Omnitrope 10 mg', doseAbs: expect.closeTo(1.2, 6) });
  expect(bledy).toEqual([]);
});
