// P-GH-DO-KARTY, krok 5a (decyzje właściciela E5 3–10 i 5A 1–12, 2026-12-12/13; makieta etapu 4c, plansze E5-5 – E5-10,
// 5A1 – 5A8): GH w DocPro tylko do odczytu, punkty leczenia, dawka i skoki w Karcie pacjenta. Tryb produkcyjny — bez
// przełącznika ghDocProTrybEdycji (testy logiki edycji DocPro, czyli drogi cofnięcia 5a, działają w trybie edycji).
// Dane wyłącznie fikcyjne, sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { DIALOG, analysis, encounter, finishVisit, newVisit, quiet, setup as setupKarta } from '../support/gh-punkty-karta-r3.mjs';
import { bezPrzewijaniaWBok, kartaGh, widokGh } from '../support/karta-leczenie.mjs';

const NATIVE = '.vhome-native-patient-card';
const GH = `${NATIVE} [data-treatment-root] [data-treatment-module="gh-igf"]`;
const BLOCK = `${GH} .vpt-ghp`;
const CARD = '.vilda-auth-card[role="dialog"]:has(.vhome-native-patient-card)';
const CGH = `${CARD} [data-treatment-root] [data-treatment-module="gh-igf"]`;
const POWOD = 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.';
const TERMINARZ = 'Wizytę kontrolną dodasz w Karcie pacjenta: „Wydanie leku” › „Zaplanuj kontrolę”.';
const BELKA = 'Leczenie hormonem wzrostu prowadzisz w Karcie pacjenta. Tu dane są tylko do odczytu — punkty dodasz i poprawisz '
  + 'w Karcie pacjenta w Gabinecie, w otwartej wizycie.';
const SKOK_BRAK = 'Tego punktu leczenia nie ma już na liście — mógł zostać usunięty albo unieważniony.';
const STOPKA_OKNA = 'Dawkę obliczysz w Karcie pacjenta w Gabinecie, w otwartej wizycie.';

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const PUNKTY = [point('fikc-5a-a1', 'start', 9, 3, 26, 130, 0.8), point('fikc-5a-a2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-5a-a3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-5a-a4', 'continue', 12, 3, 38, 149, 1.1)];
const IDS = PUNKTY.map(p => p.id);

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-12T10:00:00Z' });

async function measure(frame, height, weight) {
  await frame.locator('#weight').fill(weight); await frame.locator('#weight').dispatchEvent('change');
  await frame.locator('#height').fill(height); await frame.locator('#height').dispatchEvent('change');
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
}
// Powłoka: pacjent z 4 punktami GH, otwarty w Gabinecie (domyślnie z nową wizytą i pomiarem).
async function setupShell(page, firstName, { visit = true } = {}) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const record = fictionalPatient({ firstName, age: 12, height: 150, weight: 39 });
  record.ghTherapyPoints = PUNKTY;
  const id = await fixture.frame.evaluate(async r => (await window.VildaVault.savePatient(r, { dedup: false })).patientId, record);
  const start = fixture.frame;
  await openPatientOverview(start, id);
  if (visit) {
    await openVisitAnalysis(start, 'new');
    await measure(start, '152.0', '40.2');
  }
  return { start, id };
}
async function openDocPro(page) {
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="docpro.html"]').click();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  await docpro.waitForFunction(() => window.VildaInit?.isInitialized('app:professional-module'));
  const confirm = docpro.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await docpro.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
  await docpro.waitForFunction(() => typeof window.ghAddRetroPoint === 'function'
    && Array.isArray(window.ghTherapyPoints) && window.ghTherapyPoints.length === 4, null, { timeout: 60_000 });
  return docpro;
}
// Nieaktywny przycisk z dymkiem: aria-disabled, aria-describedby wskazuje dymek role="tooltip" z podanym tekstem.
// Przycisk w miejscu przed klikiem z force (nieaktywny przycisk ma aria-disabled, więc zwykły klik odmawia, a force nie czeka
// na stabilność): po wczytaniu pacjenta treść nad kartą GH jeszcze się układa — dwa kolejne pomiary położenia takie same.
async function przyciskWMiejscu(btn) {
  await btn.evaluate(b => b.scrollIntoView({ block: 'center' }));
  let poprzednie = '';
  await expect.poll(async () => {
    const teraz = JSON.stringify(await btn.boundingBox());
    const stoi = teraz === poprzednie;
    poprzednie = teraz;
    return stoi;
  }, { intervals: [150] }).toBe(true);
}
// Dymek cały widoczny — w oknie i w karcie GH (karta ma backdrop-filter i overflow: hidden, więc obcina dymek wychodzący
// poza nią; wcześniej dymek przy lewym przycisku paska był ucięty).
async function dymekCalyWidoczny(frame, btn, opis) {
  const tip = frame.locator(`[id="${await btn.getAttribute('aria-describedby')}"]`);
  await expect(tip, `${opis}: dymek widoczny`).toBeVisible();
  await expect(tip, `${opis}: dymek cały widoczny`).toBeInViewport({ ratio: 1 });
}
async function expectTip(frame, button, text) {
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  const tipId = await button.getAttribute('aria-describedby');
  expect(tipId).toBeTruthy();
  const tip = frame.locator(`[id="${tipId}"]`);
  await expect(tip).toHaveAttribute('role', 'tooltip');
  await expect(tip).toHaveText(text);
  return tip;
}
const docproPoints = frame => frame.evaluate(() => (window.ghTherapyPoints || []).map(p => p.id));
const workingPoints = frame => frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => p.id));
const savedPoints = (frame, id) => frame.evaluate(async patientId => {
  const record = await window.VildaVault.getPatient(patientId);
  return ((record.snapshots[0].payload || {}).ghTherapyPoints || []).map(p => p.id);
}, id);

test('DocPro w powłoce: GH tylko do odczytu — belka, dymki, nic się nie zmienia, „Otwórz Kartę pacjenta”', async ({ page }) => {
  test.setTimeout(240_000);
  const { start, id } = await setupShell(page, 'Odczyt-Fikcyjny');
  const docpro = await openDocPro(page);

  // E5 3: belka nad zakładkami, pełny tekst na komputerze; przycisk przy bieżącym pacjencie.
  const belka = docpro.locator('#ghTylkoOdczyt');
  await expect(belka).toBeVisible();
  await expect(belka).toHaveAttribute('role', 'note');
  await expect(belka.locator('.gh-odczyt-tekst')).toHaveText(BELKA, { useInnerText: true });
  await expect(docpro.locator('#ghTylkoOdczytKarta')).toBeVisible();
  await expect(docpro.locator('#ghTylkoOdczytKarta')).toHaveText('Otwórz Kartę pacjenta');

  // E5 4: kalkulator liczy, ale „Dodaj wizytę kontrolną do Terminarza” nieaktywne z dymkiem; klik — tylko dymek.
  const tz = docpro.locator('#tzAdd90');
  const tzTip = await expectTip(docpro, tz, TERMINARZ);
  await tz.evaluate(b => b.scrollIntoView({ block: 'center' }));
  await tz.click({ force: true });
  await expect(tz.locator('xpath=..')).toHaveClass(/\bis-tip-open\b/);
  await expect(tzTip).toBeVisible();
  await expect(docpro.locator('#tzGhVisitOverlay')).toHaveCount(0);

  // E5 3, 5A 2–3: monitor — przyciski paska i wierszy nieaktywne z dymkiem, opis „Dodaj punkty…” ukryty.
  await docpro.locator('#ghTabMonBtn').click();
  const karta = docpro.locator('#ghTherapyMonitorCard');
  await expect(karta).toHaveClass(/\bgh-odczyt\b/);
  await expect(karta.locator('.gh-monitor-opis')).toBeHidden();
  await expect(docpro.locator('#ghTherapyTbody tr[data-gh-id], #ghTherapyTbody tr:has(.edit-gh-pt-btn)')).toHaveCount(4);
  const tipIds = [];
  for (const sel of ['#btnGhStart', '#btnGhContinue', '#btnGhEnd', '#btnGhRetro']) {
    await expectTip(docpro, docpro.locator(sel), POWOD);
    tipIds.push(await docpro.locator(sel).getAttribute('aria-describedby'));
  }
  for (const sel of ['.edit-gh-pt-btn', '.delete-gh-pt-btn']) {
    const buttons = docpro.locator(`#ghTherapyTbody ${sel}`);
    await expect(buttons).toHaveCount(4);
    for (let i = 0; i < 4; i += 1) {
      await expectTip(docpro, buttons.nth(i), POWOD);
      tipIds.push(await buttons.nth(i).getAttribute('aria-describedby'));
    }
  }
  expect(new Set(tipIds).size).toBe(tipIds.length);

  // 5A 2: klik nieaktywnego przycisku pokazuje tylko dymek — bez okna edycji, potwierdzenia ani formularza wstecznego.
  for (const sel of ['#btnGhStart', '#btnGhRetro', '#ghTherapyTbody .edit-gh-pt-btn >> nth=1', '#ghTherapyTbody .delete-gh-pt-btn >> nth=2']) {
    const btn = docpro.locator(sel);
    await przyciskWMiejscu(btn);
    await btn.click({ force: true });
    await expect(btn.locator('xpath=..')).toHaveClass(/\bis-tip-open\b/);
    await dymekCalyWidoczny(docpro, btn, `klik ${sel}`);
    // Otwarty dymek może zasłonić następny przycisk — klik poza dymkami (tekst belki) go chowa, jak u lekarza.
    await belka.locator('.gh-odczyt-tekst').click();
    await expect(btn.locator('xpath=..')).not.toHaveClass(/\bis-tip-open\b/);
  }
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
  await expect(docpro.locator('#ghTherapyEditContainer')).toBeHidden();
  expect(await docproPoints(docpro)).toEqual(IDS);
  // Wywołanie funkcji zmian punktów wprost (np. z atrybutu onclick) też niczego nie zmienia.
  await docpro.evaluate(() => {
    try { window.ghAddRetroPoint(); } catch (_) { /* brak */ }
    try { window.ghOpenRetroForm?.(); } catch (_) { /* brak */ }
  });
  await expect(docpro.locator('#ghTherapyEditContainer')).toBeHidden();
  expect(await docproPoints(docpro)).toEqual(IDS);

  // E5 3, 5A 10: „Otwórz Kartę pacjenta” — Karta w Gabinecie na „Leczeniu”, zakładka „Punkty leczenia”.
  await docpro.locator('#ghTabRecBtn').click();
  await docpro.locator('#ghTylkoOdczytKarta').click();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: 20_000 });
  const tab = start.locator(`${GH} .vilda-kg-seg`).getByRole('tab', { name: 'Punkty leczenia', exact: true });
  await expect(tab).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 });
  // Lista pokazuje trzy najnowsze punkty; „pokaż wszystkie” rozwija pełną listę (jak dotąd).
  await start.locator(GH).getByRole('button', { name: 'Pokaż wszystkie 4 punkty leczenia', exact: true }).click();
  await expect(start.locator(`${BLOCK} tbody tr`)).toHaveCount(4);
  expect(await workingPoints(start)).toEqual(IDS);
  expect(await savedPoints(start, id)).toEqual(IDS);
});

test('samodzielny docpro.html (R-10): tylko do odczytu, „Otwórz Kartę pacjenta” otwiera Kartę w oknie', async ({ page }) => {
  test.setTimeout(240_000);
  const record = fictionalPatient({ firstName: 'Samodzielny-Fikcyjny', age: 12, height: 150, weight: 39 });
  record.ghTherapyPoints = PUNKTY;
  const { ids } = await createFictionalVault(page, undefined, { a: record, b: fictionalPatient({ firstName: 'Beata', sex: 'F' }) });
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await readyForPatient(page);
  const professional = page.locator('#professionalConfirmBtn');
  await expect(professional).toBeVisible();
  await professional.click();
  await expect(page.locator('#professionalOverlay')).toBeHidden();
  // Bez wybranego pacjenta belka jest, przycisku nie ma (5A 10).
  await page.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
  await expect(page.locator('#ghTylkoOdczyt')).toBeVisible();
  await expect(page.locator('#ghTylkoOdczytKarta')).toBeHidden();

  await loadPatient(page, ids.a, 'new');
  await page.waitForFunction(() => Array.isArray(window.ghTherapyPoints) && window.ghTherapyPoints.length === 4, null, { timeout: 60_000 });
  await expect(page.locator('#ghTylkoOdczytKarta')).not.toHaveAttribute('hidden', '');
  // Wczytanie pacjenta zwija sekcje DocPro — lekarz rozwija „Leczenie hormonem wzrostu / IGF-1”.
  if (!(await page.locator('#ghIgfTherapyCard').isVisible())) {
    await page.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
  }
  await expect(page.locator('#ghTylkoOdczytKarta')).toBeVisible();
  await page.locator('#ghTabMonBtn').click();
  await expectTip(page, page.locator('#btnGhContinue'), POWOD);
  const usun = page.locator('#ghTherapyTbody .delete-gh-pt-btn').first();
  await expectTip(page, usun, POWOD);
  await usun.evaluate(b => b.scrollIntoView({ block: 'center' }));
  await usun.click({ force: true });
  await expect(page.locator('#ghDeleteOverlay')).toHaveCount(0);
  expect(await docproPoints(page)).toEqual(IDS);

  await page.locator('#ghTabRecBtn').click();
  await page.locator('#ghTylkoOdczytKarta').click();
  // 5A 10 (plansza 5A3): poza Gabinetem przycisk otwiera Kartę w oknie na „Leczeniu” — w samodzielnym DocPro to Karta
  // bez Gabinetu (moduł GH: Przegląd, Trend dawki, Analiza); punkty i tak dodaje się i poprawia tylko w Gabinecie.
  const karta = page.locator('.vilda-auth-card[role="dialog"]')
    .filter({ has: page.getByRole('heading', { name: 'Karta pacjenta', level: 2, exact: true }) });
  await expect(karta).toBeVisible({ timeout: 30_000 });
  await expect(karta).toContainText('Fikcyjny Samodzielny-Fikcyjny');
  await expect(karta.locator('.vilda-patient-tabs .vilda-patient-tab[data-tab="leczenie"]'))
    .toHaveClass(/\bvilda-patient-tab--active\b/, { timeout: 30_000 });
  await expect(karta.locator('.vilda-patient-tab-content[data-tab="leczenie"]')).toBeVisible();
  await expect(karta).toContainText('Program SNP · 4 punkty kontrolne');
  expect(await docproPoints(page)).toEqual(IDS);
  expect(await savedPoints(page, ids.a)).toEqual(IDS);
});

// Nieregularne kontrole w jednym kursie. B.64 obejmuje styczeń–październik, chociaż ostatnia
// para kolejnych kontroli z co najmniej 180 dniami skończyła się w lipcu (1,8 cm/rok).
for (const { wzrost, tempo, prog, odLipca, szerokosc } of [
  { wzrost: 137.8, tempo: '2,4', prog: 'powyżej', odLipca: '3,6', szerokosc: 1440 },
  { wzrost: 137.5, tempo: '2,0', prog: 'na poziomie', odLipca: '2,4', szerokosc: 390 },
]) {
  test(`B.64 w DocPro i Karcie przy ${szerokosc} px — ${tempo} cm/rok z 273 dni, w tabeli DocPro tempo z 92 dni`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: szerokosc, height: 900 });
    const record = {
      name: 'Fikcyjny Pomiar',
      user: { firstName: 'Pomiar', lastName: 'Fikcyjny', sex: 'M', dobISO: '2014-08-01', age: 12, ageMonths: 2,
        measuredAtISO: '2026-10-01', height: wzrost, weight: 33 },
      ghTherapyPoints: [
        { ...point('fikc-b64-a', 'start', 11, 5, 31, 136, 0.9), program: 'SGA', dateISO: '2026-01-01' },
        { ...point('fikc-b64-b', 'continue', 11, 11, 32, 136.9, 0.9), program: 'SGA', dateISO: '2026-07-01' },
        { ...point('fikc-b64-c', 'continue', 12, 2, 33, wzrost, 1), program: 'SGA', dateISO: '2026-10-01' },
      ],
    };
    const { ids } = await createFictionalVault(page, undefined, { a: record, b: fictionalPatient() });
    await page.goto('/docpro.html', { waitUntil: 'load' });
    await readyForPatient(page);
    await page.locator('#professionalConfirmBtn').click();
    await expect(page.locator('#professionalOverlay')).toBeHidden();
    await loadPatient(page, ids.a, 'new');
    await page.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
    await page.locator('#ghTabMonBtn').click();
    const ostatnie = page.locator('#ghTherapyMetricsBody .gh-metric-gv').last();
    await expect(ostatnie).toHaveText(`${odLipca} (z 92 dni, krótki odstęp)`);
    await expect(ostatnie).toHaveAttribute('title', '01.07.2026 – 01.10.2026 · 92 dni');
    const nota = page.locator('#ghB64ResponseNote');
    await expect(nota).toBeVisible();
    await expect(nota).toContainText(`${tempo} cm/rok (z 273 dni) — ${prog} progu 2 cm/rok`);
    await expect(nota).toContainText('01.01.2026 – 01.10.2026 · 273 dni');
    await expect(nota).toHaveAttribute('data-ponizej-progu', '0');
    const tekst = await nota.textContent();
    await page.locator('#ghTherapyViewMode').selectOption('delta_prev');
    await expect(ostatnie).toHaveText(/^Δ/);
    await expect(nota).toHaveText(tekst);
    expect(await bezPrzewijaniaWBok(page)).toBe(true);

    await page.locator('#ghTylkoOdczytKarta').click();
    for (const widok of ['przeglad', 'analiza']) {
      await widokGh(page, widok).click();
      const zdanie = kartaGh(page).locator(`.vilda-kg-widok--${widok} .vilda-kw-b64`);
      await expect(zdanie).toBeVisible();
      await expect(zdanie).toHaveText(tekst);
      expect(await bezPrzewijaniaWBok(page)).toBe(true);
    }
  });
}

// Pusta lista punktów (bez pacjenta i u pacjenta bez punktów GH): monitor też tylko do odczytu (E5 3, plansza 5A1).
// Wcześniej gałąź pustej listy w renderTherapyTable() kończyła się przed ustawieniem trybu odczytu — przyciski paska
// wyglądały na aktywne (bez dymka), opis „Dodaj punkty…” był widoczny, a klik po cichu nic nie robił.
async function monitorTylkoDoOdczytuPusty(frame, opis) {
  await frame.locator('#ghTabMonBtn').click();
  const karta = frame.locator('#ghTherapyMonitorCard');
  await expect(karta, `${opis}: karta monitora w trybie odczytu`).toHaveClass(/\bgh-odczyt\b/);
  await expect(karta.locator('.gh-monitor-opis'), `${opis}: opis „Dodaj punkty…” ukryty`).toBeHidden();
  await expect(frame.locator('#ghTherapyTbody'), `${opis}: pusta lista`).toContainText('Brak zapisanych punktów leczenia.');
  for (const sel of ['#btnGhStart', '#btnGhContinue', '#btnGhEnd', '#btnGhRetro']) {
    await expectTip(frame, frame.locator(sel), POWOD);
  }
  for (const sel of ['#btnGhStart', '#btnGhRetro']) {
    const btn = frame.locator(sel);
    await przyciskWMiejscu(btn);
    await btn.click({ force: true });
    await expect(btn.locator('xpath=..'), `${opis}: klik ${sel} — dymek`).toHaveClass(/\bis-tip-open\b/);
    await dymekCalyWidoczny(frame, btn, `${opis}: klik ${sel}`);
    await frame.locator('#ghTylkoOdczyt .gh-odczyt-tekst').click();
    await expect(btn.locator('xpath=..')).not.toHaveClass(/\bis-tip-open\b/);
  }
  await expect(frame.locator('#ghTherapyEditContainer')).toBeHidden();
  await expect(frame.locator('#ghInfoOverlay')).toHaveCount(0);
  expect(await docproPoints(frame), `${opis}: żaden punkt nie powstał`).toEqual([]);
}

test('samodzielny docpro.html: bez pacjenta i u pacjenta bez punktów GH monitor też tylko do odczytu', async ({ page }) => {
  test.setTimeout(240_000);
  const { ids } = await createFictionalVault(page, undefined, {
    a: fictionalPatient({ firstName: 'Pusty-Fikcyjny', age: 9, height: 130, weight: 27 }),
    b: fictionalPatient({ firstName: 'Beata', sex: 'F' }),
  });
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await readyForPatient(page);
  const professional = page.locator('#professionalConfirmBtn');
  await expect(professional).toBeVisible();
  await professional.click();
  await expect(page.locator('#professionalOverlay')).toBeHidden();
  await page.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
  await expect(page.locator('#ghTylkoOdczyt')).toBeVisible();
  await monitorTylkoDoOdczytuPusty(page, 'bez pacjenta');

  await loadPatient(page, ids.a, 'new');
  await page.waitForFunction(() => Array.isArray(window.ghTherapyPoints) && window.ghTherapyPoints.length === 0
    && window.sessionStorage.getItem('vildaCurrentPatientId'), null, { timeout: 60_000 });
  if (!(await page.locator('#ghIgfTherapyCard').isVisible())) {
    await page.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
  }
  await expect(page.locator('#ghTylkoOdczytKarta')).toBeVisible();
  await monitorTylkoDoOdczytuPusty(page, 'pacjent bez punktów');
  expect(await savedPoints(page, ids.a)).toEqual([]);
});

test('Notatka: „↗ Pokaż punkt leczenia” — Karta na „Punktach leczenia”, wiersz z podświetleniem i fokusem; punkt spoza listy', async ({ page }) => {
  test.setTimeout(240_000);
  const { start, id } = await setupShell(page, 'Skok-Fikcyjny');
  const save = ghPointId => start.evaluate(async d => {
    const w = await window.VildaVault.savePatientNote({ patientId: d.id, title: 'Wizyta kontrolna GH', body: 'Kontrola.',
      category: 'treatment', ...(d.ghPointId ? { ghPointId: d.ghPointId } : {}),
      medication: { name: 'Somatropina', action: 'start', doseUnit: 'mg/kg/d', doseNum: 0.03 } });
    return (await window.VildaVault.listPatientNotesForPatient(d.id)).find(n => n.id === w.id);
  }, { id, ghPointId });
  const openNote = n => start.evaluate(d => window.VildaAuthUI.showPatientNoteEditor({ patientId: d.id, note: d.n }), { id, n });
  const jumps = () => page.evaluate(() => {
    try { return JSON.stringify(Object.keys(sessionStorage).filter(k => /gh-?jump|ghJump/i.test(k))); } catch (_) { return '[]'; }
  });

  // E5 9: skok do punktu 10 l. 3 mies. — bez DocPro (bez nawigacji i bez zamiaru w sessionStorage).
  await openNote(await save('fikc-5a-a2'));
  const btn = start.locator('.vilda-pne button', { hasText: 'Pokaż punkt leczenia' });
  await expect(btn).toHaveText('↗ Pokaż punkt leczenia');
  await btn.click();
  const row = start.locator(`${BLOCK} tbody tr[data-gh-point-id="fikc-5a-a2"]`);
  await expect(row).toHaveClass(/\bis-jump\b/, { timeout: 30_000 });
  await expect(start.locator(`${BLOCK} tbody tr.is-jump`)).toHaveCount(1);
  await expect(row).toContainText('10 l. 3 mies.');
  await expect.poll(() => start.evaluate(() => document.activeElement?.dataset?.ghPointId || null)).toBe('fikc-5a-a2');
  await expect(start.locator(`${GH} .vilda-kg-seg`).getByRole('tab', { name: 'Punkty leczenia', exact: true }))
    .toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toHaveCount(0);
  expect(await jumps()).toBe('[]');
  // Podświetlenie trwa 3 s.
  await expect(start.locator(`${BLOCK} tbody tr.is-jump`)).toHaveCount(0, { timeout: 10_000 });

  // 5A 8: punktu nie ma na liście — bursztynowa linia z ikoną „i”, bez podświetlenia.
  await openNote(await save('fikc-5a-brak'));
  await start.locator('.vilda-pne button', { hasText: 'Pokaż punkt leczenia' }).click();
  const status = start.locator(`${BLOCK} .vpt-ghp-status`);
  await expect(status).toHaveText(SKOK_BRAK, { timeout: 30_000 });
  await expect(status).toHaveClass(/\bis-info\b/);
  await expect(start.locator(`${BLOCK} tbody tr.is-jump`)).toHaveCount(0);
  expect(await workingPoints(start)).toEqual(IDS);

  // 5A 9: notatka bez identyfikatora punktu zostaje z „↗ Trend dawki / punkt GH”.
  await openNote(await save(null));
  await expect(start.locator('.vilda-pne button', { hasText: 'Trend dawki / punkt GH' })).toHaveText('\u2197 Trend dawki / punkt GH');
  await expect(start.locator('.vilda-pne button', { hasText: 'Pokaż punkt leczenia' })).toHaveCount(0);
});

test('Start: „Zobacz w Karcie pacjenta” i „Dodaj punkt GH w Karcie pacjenta” (okno punktu wstecznego z pomiarem wiersza)', async ({ page }) => {
  test.setTimeout(240_000);
  const { start } = await setupShell(page, 'Wzrost-Fikcyjny');
  const openGrowth = async () => {
    // Pomiary wzrostu otwiera się z „Analizy” wizyty; po skoku do Karty Gabinet jest na „Przeglądzie” — powrót jak lekarz.
    const analiza = start.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
    if ((await analiza.getAttribute('aria-selected')) !== 'true') {
      await analiza.click();
      await expect(analiza).toHaveAttribute('aria-selected', 'true');
    }
    const open = start.locator('[data-growth-open="data"]');
    await open.scrollIntoViewIfNeeded({ timeout: 20_000 });
    await open.click({ timeout: 20_000 });
    const dialog = start.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
    await expect(dialog).toBeVisible();
    return dialog;
  };
  // E5 7, 5A 4: wiersz punktu GH — etykieta bez „· poprawki w DocPro”, „Zobacz w Karcie pacjenta”.
  let dialog = await openGrowth();
  await expect(dialog.getByText('Punkt leczenia GH · Kontynuacja leczenia', { exact: true }).first()).toBeVisible();
  await expect(dialog).not.toContainText('poprawki w DocPro');
  await expect(dialog.getByRole('button', { name: 'Zobacz w DocPro' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Zobacz w Karcie pacjenta', exact: true })).toHaveCount(4);
  // Okno układa wiersze od najnowszego — wiersz punktu 10 l. 3 mies. po wartościach pól wieku.
  const entries = dialog.locator('tbody.vhome-growth-entry');
  const idx = await entries.evaluateAll(list => list.findIndex(body =>
    body.querySelector('[data-growth-history-field="0"]')?.value === '10' && body.querySelector('[data-growth-history-field="1"]')?.value === '3'));
  expect(idx).toBeGreaterThanOrEqual(0);
  await entries.nth(idx).getByRole('button', { name: 'Zobacz w Karcie pacjenta', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(start.locator(`${BLOCK} tbody tr.is-jump`)).toHaveCount(1, { timeout: 30_000 });
  await expect(start.locator(`${BLOCK} tbody tr.is-jump`)).toHaveAttribute('data-gh-point-id', 'fikc-5a-a2');
  await expect(start.locator(`${BLOCK} tbody tr.is-jump`)).toBeFocused();

  // E5 8, 5A 5–6: wiersz bez punktu — „Dodaj punkt GH w Karcie pacjenta” otwiera okno punktu wstecznego z tym pomiarem.
  dialog = await openGrowth();
  // W tym samym wieku jest też osobny pomiar 153 cm bez daty. Wskaż wizytę po jej dniu.
  const pomiar = dialog.locator('tbody.vhome-growth-entry:has([aria-label="Zmień datę pomiaru 17.06.2026"])');
  await expect(pomiar).toHaveCount(1);
  await expect(pomiar.getByRole('spinbutton', { name: 'Wzrost · cm' })).toHaveValue('150');
  const dodaj = pomiar.getByRole('button', { name: 'Dodaj punkt GH w Karcie pacjenta', exact: true });
  await expect(dodaj).not.toHaveAttribute('aria-disabled', 'true');
  const hintId = await dodaj.getAttribute('aria-describedby');
  await expect(dialog.locator(`[id="${hintId}"]`)).toHaveText(/^Otworzy Kartę pacjenta: „Punkty leczenia” › „Dodaj punkt wsteczny” z tym pomiarem \(12 l\. 0 mies\., 150 cm, 39 kg\)\.$/);
  await dodaj.click();
  const okno = start.locator(DIALOG);
  await expect(okno).toBeVisible({ timeout: 30_000 });
  await expect(okno).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
  await expect(okno.getByLabel('Wiek: lata', { exact: true })).toHaveValue('12');
  await expect(okno.getByLabel('miesiące', { exact: true })).toHaveValue('0');
  await expect(okno.getByLabel('Wzrost (cm)', { exact: true })).toHaveValue(/^150([.,]0)?$/);
  await expect(okno.getByLabel('Masa (kg)', { exact: true })).toHaveValue(/^39([.,]0)?$/);
  await okno.getByRole('button', { name: 'Zamknij', exact: true }).last().click();
  await expect(okno).toBeHidden();
  // Po „Zamknij” zostaje Karta na „Punktach leczenia”, bez zapisu.
  await expect(start.locator(`${GH} .vilda-kg-seg`).getByRole('tab', { name: 'Punkty leczenia', exact: true }))
    .toHaveAttribute('aria-selected', 'true');
  expect(await workingPoints(start)).toEqual(IDS);

  // Kolejny skok, gdy moduł punktów jest już wczytany, a Karta po „Analizie” buduje się od nowa (blok rysuje się przed
  // wstawieniem do strony): wiersz punktu 12 l. 3 mies. dostaje fokus, a podświetlenie gaśnie po 3 s.
  dialog = await openGrowth();
  const wpisy = dialog.locator('tbody.vhome-growth-entry');
  const idx12 = await wpisy.evaluateAll(list => list.findIndex(body =>
    body.querySelector('[data-growth-history-field="0"]')?.value === '12' && body.querySelector('[data-growth-history-field="1"]')?.value === '3'));
  expect(idx12).toBeGreaterThanOrEqual(0);
  await wpisy.nth(idx12).getByRole('button', { name: 'Zobacz w Karcie pacjenta', exact: true }).click();
  const skok = start.locator(`${BLOCK} tbody tr.is-jump`);
  await expect(skok).toHaveAttribute('data-gh-point-id', 'fikc-5a-a4', { timeout: 30_000 });
  await expect(skok).toBeFocused();
  await expect(skok).toHaveCount(0, { timeout: 10_000 });
  expect(await workingPoints(start)).toEqual(IDS);
});

test('Start bez otwartej wizyty: „Dodaj punkt GH w Karcie pacjenta” nieaktywny z dymkiem', async ({ page }) => {
  test.setTimeout(240_000);
  const { start } = await setupShell(page, 'Bezwizyty-Fikcyjny', { visit: false });
  // Bez rozpoczętej wizyty „Analiza” pokazuje ostatnią wizytę w „Tylko odczyt”.
  const analiza = start.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
  await analiza.click();
  await expect(analiza).toHaveAttribute('aria-selected', 'true');
  const open = start.locator('[data-growth-open="data"]');
  await open.scrollIntoViewIfNeeded({ timeout: 20_000 });
  await open.click({ timeout: 20_000 });
  const dialog = start.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  await expect(dialog).toBeVisible();
  const dodaj = dialog.getByRole('button', { name: 'Dodaj punkt GH w Karcie pacjenta', exact: true }).first();
  await expectTip(start, dodaj, 'Punkt leczenia dodasz w otwartej wizycie. Rozpocznij albo edytuj wizytę.');
  // aria-disabled: Playwright traktuje przycisk jako nieaktywny — klik wymuszony, jak stuknięcie lekarza.
  await dodaj.click({ force: true });
  await expect(dodaj.locator('xpath=..')).toHaveClass(/\bis-tip-open\b/);
  await expect(dialog).toBeVisible();
  await expect(start.locator(DIALOG)).toHaveCount(0);
});

test('Karta: pacjent bez punktów — kalkulator nad przyciskami pierwszego punktu, okno bierze dawkę z obliczenia', async ({ page }) => {
  test.setTimeout(240_000);
  const { frame, id } = await setupKarta(page, { points: [], firstName: 'Nowe-Fikcyjny', age: 12, height: 150, weight: 39 });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '152.0', '40.2');
  await quiet(frame, id);
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await frame.locator(`${NATIVE} [data-treatment-root] [data-treatment-action="new-therapy"]`).click();
  await frame.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  // E5 5: kalkulator „Dawka i wydanie leku” nad „Włącz…” i „Kontynuuj leczenie z tej wizyty”.
  const gw = frame.locator(`${GH} .vpt-gw`);
  await expect(gw).toBeVisible({ timeout: 30_000 });
  const wlacz = frame.locator(BLOCK).getByRole('button', { name: 'Włącz leczenie z tej wizyty' });
  const kontynuuj = frame.locator(BLOCK).getByRole('button', { name: 'Kontynuuj leczenie z tej wizyty' });
  await expect(wlacz).toBeVisible();
  await expect(kontynuuj).toBeVisible();
  const [gwBox, wlaczBox] = [await gw.boundingBox(), await wlacz.boundingBox()];
  expect(gwBox.y + gwBox.height).toBeLessThanOrEqual(wlaczBox.y);
  await gw.locator('[data-gw="podawana"]').fill('1,0');
  await gw.locator('[data-gw="podawana"]').press('Enter');
  await expect.poll(() => frame.evaluate(() => window.VildaDataImportExport.getVisitGhCalculation()))
    .toMatchObject({ program: 'SNP', drug: 'Omnitrope 10 mg', doseText: '1 mg/d', perDayMg: 1 });
  await wlacz.click();
  const okno = frame.locator(DIALOG);
  await expect(okno).toBeVisible();
  await expect(okno.getByLabel('Program', { exact: true })).toHaveValue('SNP');
  await expect(okno.getByLabel('Preparat', { exact: true })).toHaveValue('Omnitrope 10 mg');
  await expect(okno.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue(/^1([.,]0)?$/);
  // Podsumowanie ma wersję długą i krótką (telefon) — porównanie tekstu widocznego.
  await expect(okno).toContainText(/Zapiszesz od razu:\s*Włączenie leczenia, 12 l\. 5 mies\., Omnitrope 10 mg 1,0 mg\/d/, { useInnerText: true });
});

test('Karta w oknie: „Wydanie leku” tylko do odczytu — ostatnie obliczenie z wizyty, bez „Przejdź do DocPro”', async ({ page }) => {
  test.setTimeout(240_000);
  const { frame, id } = await setupKarta(page, { points: PUNKTY, firstName: 'Okno-Fikcyjny', age: 12, height: 150, weight: 39 });
  const cardWindow = async () => {
    // Otwieramy okno z Analizy. Przegląd ma własną Kartę i po zakończeniu wizyty
    // może ją jeszcze odświeżać, choć zapis i odtworzenie formularza już się zakończyły.
    await analysis(frame);
    await expect(frame.locator(NATIVE)).toHaveCount(0);
    await quiet(frame, id);
    await frame.evaluate(pid => window.VildaAuthUI.showPatientCard(pid, null,
      { homePatientPresentation: true, homePatientOpenerId: 'vhomeGabinetAnalysisTab' }, { activeTab: 'treatment' }), id);
    await expect(frame.locator(CARD)).toBeVisible({ timeout: 30_000 });
    await expect(frame.locator(CARD).locator(NATIVE)).toHaveAttribute('data-home-patient-id', id);
    const tab = frame.locator(`${CGH} .vilda-kg-seg`).getByRole('tab', { name: 'Wydanie leku', exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
  };
  // Bez zapisanego obliczenia: sama informacja i stopka E5 6, bez odnośnika do DocPro.
  await cardWindow();
  const cgh = frame.locator(CGH);
  await expect(cgh).toContainText(`W zapisanych wizytach nie ma obliczenia dawki. ${STOPKA_OKNA}`);
  await expect(cgh).not.toContainText('Dawkę oblicza się w DocPro');
  await expect(cgh.getByRole('link', { name: /Przejdź do DocPro/ })).toHaveCount(0);
  await expect(cgh.getByRole('button', { name: /Przejdź do DocPro/ })).toHaveCount(0);
  await frame.locator(CARD).getByRole('button', { name: /^Zamknij/ }).first().click();
  await expect(frame.locator(CARD)).toHaveCount(0);

  // Wizyta z obliczeniem 1,0 mg/d, potem Karta w oknie: ostatnie obliczenie tylko do odczytu, „Kopiuj zalecenia”.
  const visitId = await newVisit(frame, id, '152.0', '40.2', { tab: 'Wydanie leku' });
  expect(visitId).toBeTruthy();
  const gw = frame.locator(`${GH} .vpt-gw`);
  await gw.locator('[data-gw="podawana"]').fill('1,0');
  await gw.locator('[data-gw="podawana"]').press('Enter');
  await expect.poll(() => frame.evaluate(() => window.VildaDataImportExport.getVisitGhCalculation())).toMatchObject({ doseText: '1 mg/d' });
  await finishVisit(frame, id);
  await cardWindow();
  expect(await encounter(frame, id)).toMatchObject({ mode: 'browse', visitId });
  await expect(cgh).toContainText('1 mg/d');
  await expect(cgh).toContainText('40,2 kg');
  await expect(cgh.getByRole('button', { name: 'Kopiuj zalecenia', exact: true })).toBeVisible();
  await expect(cgh.getByRole('button', { name: 'Zaplanuj kontrolę', exact: true })).toHaveCount(0);
  await expect(cgh.locator('.vpt-gw input, .vpt-gw select')).toHaveCount(0);
  await expect(cgh.locator('.vpt-gw-last-point'), '5C 7: linia z ostatniego punktu jest tylko w Gabinecie').toHaveCount(0);
  await expect(cgh).toContainText(STOPKA_OKNA);
  await expect(cgh).not.toContainText('Przejdź do DocPro');
});
