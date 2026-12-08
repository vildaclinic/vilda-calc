// P-GH-JEDYNY-DOCPRO: jedyny punkt leczenia GH w monitorze DocPro przy otwartej wizycie Gabinetu (powłoka app.html).
// Zapis wizyty nie utrwala pustej listy (sonda K0, C3): punkt usunięty w DocPro wracał po „Zakończ wizytę” bez
// komunikatu. Monitor zachowuje się jak Karta (decyzja właściciela 11 A): „Usuń” przy jedynym punkcie nieaktywny
// z powodem, próba usunięcia — odmowa, lista bez zmian. Przy dwóch punktach usuwanie działa, a pozostały punkt
// dostaje blokadę. Poza otwartą wizytą (samodzielny DocPro) usunięcie ostatniego punktu zostaje — pilnuje tego
// gh-punkty-charakterystyka.spec.mjs. Osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const PO_PRZEJSCIU_MS = 2600; // the target pane restores the shared state and the main session after a switch
const POWOD = 'Jedynego punktu na liście nie usuniesz. Możesz poprawić jego dane przez „Edytuj”.';
const ODMOWA = 'Nie usunięto: jedynego punktu na liście nie można usunąć.';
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
const editButton = (docpro, id) => docpro.locator(`#ghTherapyTbody .edit-gh-pt-btn[data-id="${id}"]`);
const lists = docpro => docpro.evaluate(() => [(window.ghTherapyPoints || []).map(p => p.id),
  (window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []) || []).map(p => p.id)]);
const visitPoints = (frame, patientId, visitId) => frame.evaluate(async ({ patientId, visitId }) => {
  const row = (await window.VildaVault.getPatientVisits(patientId)).find(item => item.visitId === visitId);
  return row ? (row.payload.ghTherapyPoints || []).map(p => p.id) : null;
}, { patientId, visitId });

async function setup(page, points) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const a = fictionalPatient({ firstName: 'Jedyny-Punkt', age: 13, height: 158, weight: 46 });
  a.ghTherapyPoints = points;
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a, b: fictionalPatient({ firstName: 'Druga-Osoba', sex: 'F', age: 11, height: 146, weight: 37 }) });
  await openPatientOverview(fixture.frame, fixture.ids.a);
  return { start: fixture.frame, id: fixture.ids.a };
}
async function newVisit(page, start, id) {
  await openVisitAnalysis(start, 'new');
  await measure(start, '160.4', '47.6');
  return start.evaluate(pid => window.VildaHomeEncounter.state(pid).visitId, id);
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

test('jedyny punkt: podgląd bez blokady monitora, w otwartej wizycie „Usuń” nieaktywny z powodem, próba usunięcia — odmowa bez zmiany listy; „Zakończ wizytę” zapisuje punkt', async ({ page }) => {
  const { start, id } = await setup(page, [W]);

  // Podgląd kartoteki (bez otwartej wizyty): przyciski blokuje strażnik wizyty DocPro, nie reguła jedynego punktu.
  let docpro = await go(page, 'DocPro');
  await professionalModule(docpro, 'browse');
  await openMonitor(docpro);
  await expect(removeButton(docpro, W.id)).toBeDisabled();
  await expect(removeButton(docpro, W.id)).toHaveAttribute('data-docpro-visit-readonly', '');
  await expect(removeButton(docpro, W.id)).not.toHaveAttribute('data-gh-jedyny-punkt');

  // Nowa wizyta na Starcie przy narysowanej już tabeli DocPro: blokada po zmianie trybu wizyty.
  await go(page, 'Start');
  await openPatientOverview(start, id);
  const visitId = await newVisit(page, start, id);
  docpro = await go(page, 'DocPro');
  await professionalModule(docpro, 'edit');
  await openMonitor(docpro);
  const remove = removeButton(docpro, W.id);
  await expect(remove).toBeDisabled();
  await expect(remove).toHaveAttribute('data-gh-jedyny-punkt', '');
  await expect(remove).toHaveAccessibleDescription(POWOD);
  await expect(remove).not.toHaveAttribute('data-docpro-visit-readonly');
  await expect(editButton(docpro, W.id)).toBeEnabled();

  // Przycisk aktywny mimo reguły (stan sprzed odświeżenia; monitor przywraca blokadę od razu, więc odblokowanie
  // i kliknięcie w jednym kroku): odmowa, bez okna potwierdzenia, lista bez zmian.
  await remove.evaluate(button => { button.disabled = false; button.click(); });
  await expect(docpro.locator('#ghInfoOverlay')).toContainText(ODMOWA);
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
  expect(await lists(docpro)).toEqual([[W.id], [W.id]]);
  await expect(remove).toBeDisabled();
  await docpro.locator('#ghInfoOverlay').getByRole('button', { name: 'OK', exact: true }).click();
  await expect(docpro.locator('#ghInfoOverlay')).toHaveCount(0);

  await finishInDocpro(docpro, start, id, visitId);
  expect(await visitPoints(start, id, visitId), 'zapisana wizyta z punktem').toEqual([W.id]);
  // Po zakończeniu wizyty reguła schodzi, a przyciski blokuje znowu strażnik podglądu.
  await expect(remove).not.toHaveAttribute('data-gh-jedyny-punkt');
  await expect(remove).toHaveAttribute('data-docpro-visit-readonly', '');
  await expect(remove).toBeDisabled();
});

test('dwa punkty w otwartej wizycie: usunięcie jednego działa, pozostały dostaje „Usuń” nieaktywny z powodem; zapis wizyty z jednym punktem', async ({ page }) => {
  const { start, id } = await setup(page, [W, K]);
  const visitId = await newVisit(page, start, id);
  const docpro = await go(page, 'DocPro');
  await professionalModule(docpro, 'edit');
  await openMonitor(docpro);
  for (const pointId of [W.id, K.id]) {
    await expect(removeButton(docpro, pointId)).toBeEnabled();
    await expect(removeButton(docpro, pointId)).not.toHaveAttribute('data-gh-jedyny-punkt');
  }

  await removeButton(docpro, K.id).click();
  await docpro.locator('#ghDeleteOverlay').getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
  await expect.poll(() => lists(docpro)).toEqual([[W.id], [W.id]]);
  await expect(removeButton(docpro, W.id)).toBeDisabled();
  await expect(removeButton(docpro, W.id)).toHaveAccessibleDescription(POWOD);

  await finishInDocpro(docpro, start, id, visitId);
  expect(await visitPoints(start, id, visitId), 'zapisana wizyta bez usuniętego punktu').toEqual([W.id]);
});
