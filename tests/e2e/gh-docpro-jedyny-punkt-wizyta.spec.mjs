// P-GH-PUSTA-LISTA-WIZYTA: jedyny punkt leczenia GH w monitorze DocPro przy otwartej wizycie Gabinetu (powłoka app.html).
// Do tej poprawki zapis wizyty dopełniał pustą listę punktem z sesji głównej (sonda K0, C3): punkt usunięty w DocPro wracał
// po „Zakończ wizytę” bez komunikatu, więc krok 1 (P-GH-JEDYNY-DOCPRO, SW 1.1.707) blokował „Usuń” przy jedynym punkcie.
// Od naprawy zapisu blokady nie ma: usunięcie jedynego punktu działa jak każdego innego, a zakończona wizyta ma pustą listę —
// w nowej wizycie (także „Włączenie leczenia” dodane w Karcie w tej wizycie i usunięte w DocPro: bez naprawy punkt wracał
// po „Zakończ wizytę”) i w edycji zapisanej. Poza otwartą wizytą przyciski blokuje strażnik podglądu wizyty DocPro, a samodzielny
// DocPro usuwa ostatni punkt jak dotąd (gh-punkty-charakterystyka.spec.mjs). Osoby i punkty leczenia są fikcyjne; sejf
// efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { BLOCK, DIALOG, HEADER, NATIVE, TREATMENT, quiet } from '../support/gh-punkty-karta-r3.mjs';

// 5a (E5 3–4): GH w DocPro tylko do odczytu. Ten plik sprawdza usuwanie punktów w monitorze DocPro (i dymek „Usuń” punktu
// z wcześniejszej wizyty), więc działa w trybie edycji DocPro (droga cofnięcia 5a do etapu 5b, tests/support/gh-docpro-tryb.mjs).
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z',
  ghDocProTrybEdycji: true });
test.setTimeout(240_000);

const PO_PRZEJSCIU_MS = 2600; // the target pane restores the shared state and the main session after a switch
const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const W = point('fikc-jp-1', 'start', 9, 3, 26, 130, 0.8);
const K = point('fikc-jp-2', 'continue', 10, 3, 29, 136, 0.9);

async function panelReady(frame) {
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.__vildaPersistRestoring && !window.__vildaLustroWpis && !window.VildaDobAge?.restorePending());
}
async function go(page, pane) {
  const menu = await visibleChromeMenu(page);
  await menu.locator(pane === 'DocPro' ? 'a[href="docpro.html"]' : 'a[href="index.html"]').click();
  await expect(page.locator(`iframe.app-pane[title="${pane}"]`)).toBeVisible();
  const frame = await shellFrame(page, pane);
  await panelReady(frame);
  await page.waitForTimeout(PO_PRZEJSCIU_MS);
  return frame;
}
async function measure(frame, height, weight) {
  await frame.locator('#weight').fill(weight); await frame.locator('#weight').dispatchEvent('change');
  await frame.locator('#height').fill(height); await frame.locator('#height').dispatchEvent('change');
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
}
async function professionalModule(docpro, mode) {
  await readyForPatient(docpro);
  await docpro.waitForFunction(() => window.VildaInit?.isInitialized('app:professional-module')
    && window.VildaDocproStatePersistence?.isReady());
  const confirm = docpro.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await expect(docpro.locator('#professionalOverlay')).toBeHidden();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', mode);
}
async function openMonitor(docpro) {
  const monitor = docpro.locator('#ghTabMonBtn');
  if (!await monitor.isVisible()) await docpro.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
  await monitor.click();
}
const removeButton = (docpro, id) => docpro.locator(`#ghTherapyTbody .delete-gh-pt-btn[data-id="${id}"]`);
const lists = frame => frame.evaluate(() => [(window.ghTherapyPoints || []).map(p => p.id),
  (window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []) || []).map(p => p.id)]);
const visitRow = (frame, patientId, visitId) => frame.evaluate(async ({ patientId, visitId }) => {
  const row = (await window.VildaVault.getPatientVisits(patientId)).find(item => item.visitId === visitId);
  return row ? { rev: row.rev || 0, points: (row.payload.ghTherapyPoints || []).map(p => p.id) } : null;
}, { patientId, visitId });

async function setup(page, points) {
  // 5a: tryb edycji DocPro podmienia pliki trasami kontekstu (context.route), a trasa strony ma przed nimi pierwszeństwo —
  // adresy lokalne idą dalej (route.fallback zamiast route.continue), żeby gh_therapy_monitor.js i gh_igf_therapy.js
  // przyszły w trybie edycji.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
  const a = fictionalPatient({ firstName: 'Jedyny-Punkt', age: 13, height: 158, weight: 46 });
  a.ghTherapyPoints = points;
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a, b: fictionalPatient({ firstName: 'Druga-Osoba', sex: 'F', age: 11, height: 146, weight: 37 }) });
  await openPatientOverview(fixture.frame, fixture.ids.a);
  return { start: fixture.frame, id: fixture.ids.a };
}
async function newVisit(start, id) {
  await openVisitAnalysis(start, 'new');
  await measure(start, '160.4', '47.6');
  return start.evaluate(pid => window.VildaHomeEncounter.state(pid).visitId, id);
}
// „Edytuj wizytę” najnowszej zapisanej wizyty (z historii wizyt).
async function editLatestVisit(start, id) {
  await openVisitAnalysis(start, 'restore');
  await expect.poll(() => start.evaluate(pid => window.VildaHomeEncounter.state(pid).mode, id), { timeout: 30_000 }).toBe('edit');
  return start.evaluate(pid => window.VildaHomeEncounter.state(pid).visitId, id);
}
// Pacjent bez punktów: Karta → Leczenie → nowe leczenie GH → „Włącz leczenie z tej wizyty” z dawką 0,7 mg/d.
async function startTreatmentInKarta(start) {
  await start.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await start.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await start.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`).click();
  await start.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  await start.locator(BLOCK).getByRole('button', { name: 'Włącz leczenie z tej wizyty' }).click();
  const dialog = start.locator(DIALOG);
  await dialog.getByLabel('Dawka podawana (mg/dobę)').pressSequentially('0,7');
  await dialog.getByRole('button', { name: 'Zapisz Włączenie', exact: true }).click();
  await expect(start.locator(DIALOG)).toHaveCount(0);
}
async function removeInDocpro(docpro, pointId) {
  await expect(removeButton(docpro, pointId)).toBeEnabled();
  await removeButton(docpro, pointId).click();
  await docpro.locator('#ghDeleteOverlay').getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
}
async function finishInDocpro(docpro, start, id, visitId) {
  // „Zakończ wizytę” w DocPro tuż po wejściu odmawia („Wizyta nadal jest otwarta. Sprawdź stan zapisu przed jej
  // zakończeniem.”), dopóki dane wizyty się przygotowują — tak samo bez tej zmiany. Jak lekarz: ponowienie po chwili.
  await expect(async () => {
    const state = await start.evaluate(pid => window.VildaHomeEncounter.state(pid), id);
    const button = docpro.locator('#docproFinishVisit');
    if (state.mode !== 'browse' && await button.isEnabled()) await button.click();
    await expect.poll(() => start.evaluate(pid => window.VildaHomeEncounter.state(pid), id), { timeout: 10_000 })
      .toMatchObject({ mode: 'browse', visitId, busy: false });
  }).toPass({ timeout: 90_000 });
}

// Krok 3 (R-02, P-GH-UNIEWAZNIENIE, decyzja właściciela 2026-12-08, E): punkt z wcześniejszej wizyty (tu: jedyny punkt,
// zapisany przed testem) w nowej wizycie się nie usuwa — „Usuń” nieaktywny (aria-disabled, w kolejności fokusu) z dymkiem;
// unieważnia się go w Karcie. Pusta lista po usunięciu punktu dodanego w tej wizycie — test niżej.
const POWOD_WCZESNIEJSZEGO = 'Punkt z wcześniejszej wizyty. Unieważnisz go w Karcie pacjenta: Edytuj › Unieważnij punkt.';
test('nowa wizyta: jedyny punkt z wcześniejszej wizyty — „Usuń” nieaktywny z dymkiem (R-02), lista bez zmian; podgląd kartoteki jak dotąd', async ({ page }) => {
  const { start, id } = await setup(page, [W]);

  // Podgląd kartoteki (bez otwartej wizyty): przyciski blokuje strażnik wizyty DocPro.
  let docpro = await go(page, 'DocPro');
  await professionalModule(docpro, 'browse');
  await openMonitor(docpro);
  await expect(removeButton(docpro, W.id)).toBeDisabled();
  await expect(removeButton(docpro, W.id)).toHaveAttribute('data-docpro-visit-readonly', '');
  await expect(removeButton(docpro, W.id)).not.toHaveAttribute('data-gh-wczesniejszy');

  // Nowa wizyta na Starcie przy narysowanej już tabeli DocPro: „Usuń” punktu z wcześniejszej wizyty nieaktywny z dymkiem.
  await go(page, 'Start');
  await openPatientOverview(start, id);
  const visitId = await newVisit(start, id);
  docpro = await go(page, 'DocPro');
  await professionalModule(docpro, 'edit');
  await openMonitor(docpro);
  const remove = removeButton(docpro, W.id);
  await expect(remove).not.toHaveAttribute('data-docpro-visit-readonly');
  await expect(remove).toHaveAttribute('data-gh-wczesniejszy', '', { timeout: 15_000 });
  await expect(remove).toHaveAttribute('aria-disabled', 'true');
  await expect(remove).toHaveAccessibleDescription(POWOD_WCZESNIEJSZEGO);
  const tip = docpro.locator('#ghTherapyTbody .gh-tip');
  await expect(tip).toHaveText(POWOD_WCZESNIEJSZEGO);
  await expect(tip).toBeHidden();
  // Najechanie i fokus pokazują dymek, Escape chowa; klik (dotknięcie) przełącza go i nie otwiera pytania o usunięcie.
  await remove.hover();
  await expect(tip).toBeVisible();
  // Dymek w całości na wierzchu — tabela monitora przewija się w poziomie, a jedyny wiersz nie ma miejsca pod sobą.
  expect(await tip.evaluate(el => {
    const r = el.getBoundingClientRect();
    return [[r.left + 4, r.top + 4], [r.right - 4, r.top + 4], [r.left + 4, r.bottom - 4], [r.right - 4, r.bottom - 4]]
      .every(([x, y]) => el.contains(document.elementFromPoint(x, y)));
  }), 'dymek nieucięty, nad tabelą').toBe(true);
  await page.mouse.move(0, 0);
  await expect(tip).toBeHidden();
  await remove.focus();
  await expect(tip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  await remove.click({ force: true });
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
  await expect(tip).toBeVisible();
  await expect.poll(() => lists(docpro)).toEqual([[W.id], [W.id]]);

  await finishInDocpro(docpro, start, id, visitId);
  expect(await visitRow(start, id, visitId), 'zakończona wizyta z punktem').toMatchObject({ points: [W.id] });
});

// M 6 po poprawce danych (uwaga przeglądu do PR #1260): punkt z identyfikatorem pochodnym po „Napraw identyfikatory”
// (fikc-jp-2~n1) z poprawioną już dawką — DocPro rozpoznaje go jako punkt z wcześniejszej wizyty po identyfikatorze sprzed
// naprawy, nie po danych: „Usuń” nieaktywny z dymkiem, jak przy każdym punkcie z wcześniejszej wizyty.
test('nowa wizyta: punkt z nowym identyfikatorem po naprawie i z poprawioną dawką — „Usuń” w DocPro nieaktywny jak przy punkcie z wcześniejszej wizyty', async ({ page }) => {
  const K2 = point(K.id, 'continue', 11, 3, 33, 142, 1.0);
  const { start, id } = await setup(page, [W, K, K2]);
  await newVisit(start, id);
  // Stan po „Napraw identyfikatory” i poprawce dawki w Karcie (sam interfejs Karty: home-gabinet-gh-punkty-naprawa.spec.mjs).
  const NOWY = K.id + '~n1';
  await start.evaluate(({ nowy, k2 }) => {
    const A = window.VildaGhPunkty, L = A.wczytaj();
    A.zapisz([L[0], L[1], { ...k2, id: nowy, doseAbs: 1.2, dose: 1.2 / k2.weight }]);
  }, { nowy: NOWY, k2: K2 });
  await quiet(start, id);
  const docpro = await go(page, 'DocPro');
  await professionalModule(docpro, 'edit');
  await openMonitor(docpro);
  await expect.poll(() => lists(docpro)).toEqual([[W.id, K.id, NOWY], [W.id, K.id, NOWY]]);
  const remove = removeButton(docpro, NOWY);
  await expect(remove).toHaveAttribute('data-gh-wczesniejszy', '', { timeout: 15_000 });
  await expect(remove).toHaveAttribute('aria-disabled', 'true');
  await expect(remove).toHaveAccessibleDescription(POWOD_WCZESNIEJSZEGO);
  await remove.click({ force: true });
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
  await expect.poll(() => lists(docpro)).toEqual([[W.id, K.id, NOWY], [W.id, K.id, NOWY]]);
});

test('pacjent bez punktów: „Włączenie leczenia” dodane w Karcie w nowej wizycie, usunięte w DocPro — „Zakończ wizytę” zapisuje wizytę bez punktów, punkt nie wraca', async ({ page }) => {
  const { start, id } = await setup(page, []);
  const visitId = await newVisit(start, id);
  await quiet(start, id);
  await startTreatmentInKarta(start);
  await expect.poll(async () => (await visitRow(start, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(1);
  const saved = await visitRow(start, id, visitId), added = saved.points[0];

  const docpro = await go(page, 'DocPro');
  await professionalModule(docpro, 'edit');
  await openMonitor(docpro);
  await removeInDocpro(docpro, added);
  await expect.poll(() => lists(docpro)).toEqual([[], []]);

  // Bez P-GH-PUSTA-LISTA-WIZYTA zakończona wizyta miała tu znowu punkt (rewizja + 1), a lista robocza wracała do [punkt].
  await finishInDocpro(docpro, start, id, visitId);
  const finished = await visitRow(start, id, visitId);
  expect(finished.points, 'zakończona wizyta bez punktów').toEqual([]);
  expect(finished.rev, 'nowa wersja tej wizyty').toBeGreaterThan(saved.rev);
  await expect.poll(() => lists(start)).toEqual([[], []]);
  await expect.poll(() => lists(docpro)).toEqual([[], []]);
});

test('edycja zapisanej wizyty: usunięcie obu punktów po kolei (ostatni też) — „Zakończ wizytę” zapisuje nową wersję tej wizyty bez punktów', async ({ page }) => {
  const { start, id } = await setup(page, [W, K]);
  const visitId = await editLatestVisit(start, id);
  const before = await visitRow(start, id, visitId);
  expect(before.points).toEqual([W.id, K.id]);
  const docpro = await go(page, 'DocPro');
  await professionalModule(docpro, 'edit');
  await openMonitor(docpro);

  await removeInDocpro(docpro, K.id);
  await expect.poll(() => lists(docpro)).toEqual([[W.id], [W.id]]);
  await expect(removeButton(docpro, W.id)).not.toHaveAttribute('title');
  await removeInDocpro(docpro, W.id);
  await expect.poll(() => lists(docpro)).toEqual([[], []]);

  await finishInDocpro(docpro, start, id, visitId);
  const after = await visitRow(start, id, visitId);
  expect(after.points, 'zakończona edycja bez punktów').toEqual([]);
  expect(after.rev, 'nowa wersja tej samej wizyty').toBeGreaterThan(before.rev);
  await expect.poll(() => lists(start)).toEqual([[], []]);
});
