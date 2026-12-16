// P-GH-USUNIECIE-SPOZYCIE: punkt leczenia GH usunięty w DocPro w otwartej nowej wizycie (powłoka app.html).
// Start (kalkulator spożycia) usuwa wtedy wiersz lustra tego punktu z historii spożycia, a DocPro porównuje ją
// z historią wizyty odtworzoną z sesji głównej. Zapis z DocPro („Zakończ wizytę”) i z menu powłoki („Zapisz zmiany”)
// przechodzi: wiersz wizyty bez punktu, historia spożycia bez lustra usuniętego punktu, pozostałe pomiary bez zmian.
// Osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';
import { monitorBezUniewaznien } from '../support/gh-punkty-karta-r3.mjs';
import { monitorWTrybieEdycji } from '../support/gh-docpro-tryb.mjs';

const PO_PRZEJSCIU_MS = 2600; // the target pane restores the shared state and the main session after a switch
const POPRZEDNIA = '2026-09-03T10:00:00Z', BIEZACA = new Date('2026-12-03T10:00:00Z');

// 5a (E5 3–4): GH w DocPro tylko do odczytu. Ten plik sprawdza zapis wizyty po usunięciu punktu w monitorze DocPro, więc
// działa w trybie edycji DocPro (droga cofnięcia 5a do etapu 5b, tests/support/gh-docpro-tryb.mjs).
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: POPRZEDNIA, ghDocProTrybEdycji: true });
test.setTimeout(240_000);

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const POINTS = [point('fikc-u-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-u-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-u-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-u-4', 'continue', 12, 3, 38, 149, 1.1)];
const DELETED = 'fikc-u-2', MIRROR = [123, 136, 29]; // 10 l. 3 mies. = 123 mies., 136 cm, 29 kg
const REMAINING = POINTS.map(p => p.id).filter(id => id !== DELETED);
const observations = rows => (rows || []).map(row => [row.ageMonths ?? Math.round(row.ageYears * 12), row.height, row.weight]);
const REFUSALS = ['Trwa obliczanie spożycia', 'Wizyta nadal jest otwarta', 'Nie można potwierdzić',
  'Nie udało się potwierdzić historii pomiarów', 'Nie udało się uzgodnić pomiarów', 'Dane formularza zmieniły się'];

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
async function professionalModule(docpro) {
  await readyForPatient(docpro);
  await docpro.waitForFunction(() => window.VildaInit?.isInitialized('app:professional-module')
    && window.VildaDocproStatePersistence?.isReady());
  const confirm = docpro.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await expect(docpro.locator('#professionalOverlay')).toBeHidden();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit');
}
async function deleteWithMonitor(docpro, id) {
  const monitor = docpro.locator('#ghTabMonBtn');
  if (!await monitor.isVisible()) await docpro.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
  await monitor.click();
  const remove = docpro.locator(`.delete-gh-pt-btn[data-id="${id}"]`);
  await expect(remove).toBeEnabled();
  await remove.click();
  await docpro.locator('#ghDeleteOverlay').getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
  await expect.poll(() => docpro.evaluate(() => (window.ghTherapyPoints || []).map(p => p.id))).toEqual(REMAINING);
}
const visitRow = (frame, patientId, visitId) => frame.evaluate(async ({ patientId, visitId }) => {
  const row = (await window.VildaVault.getPatientVisits(patientId)).find(item => item.visitId === visitId);
  return row ? { rev: row.rev, intake: row.payload.intake, gh: (row.payload.ghTherapyPoints || []).map(p => p.id) } : null;
}, { patientId, visitId });

// 5a: tryb edycji (ghDocProTrybEdycji) podmienia pliki trasami kontekstu (context.route), a trasa strony (page.route) ma
// przed nimi pierwszeństwo. Dlatego wariant monitora bez unieważnień (plik z dysku) dostaje tu też tryb edycji, a pozostałe
// adresy lokalne idą dalej do tras kontekstu (route.fallback zamiast route.continue) — tak gh_igf_therapy.js też przychodzi
// w trybie edycji.
const wTrybieEdycji = route => ({ request: () => route.request(),
  fulfill: odpowiedz => route.fulfill({ ...odpowiedz, body: monitorWTrybieEdycji(odpowiedz.body) }) });

// A previous saved visit, then a new visit with today's measurement and DocPro opened only after Start has written
// the calculated intake history (with the GH point mirrors) to the main session that DocPro restores.
// Krok 3 (R-02, decyzje właściciela 2026-12-08): w otwartej wizycie punkt z wcześniejszej wizyty się unieważnia (w Karcie),
// a „Usuń” w DocPro jest dla niego nieaktywny. Ten zapis po usunięciu w DocPro sprawdzamy na wariancie monitora
// z usuwaniem jak przed krokiem 3 (GH_UNIEWAZNIANIE_WCZESNIEJSZYCH = false).
async function newVisitWithDeletedPoint(page) {
  const monitor = monitorBezUniewaznien();
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!(url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol))) return route.abort();
    return monitor(wTrybieEdycji(route)) || route.fallback();
  });
  const a = fictionalPatient({ firstName: 'Usuwany-Punkt', age: 13, height: 158, weight: 46 });
  a.ghTherapyPoints = POINTS;
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a, b: fictionalPatient({ firstName: 'Druga-Osoba', sex: 'F', age: 11, height: 146, weight: 37 }) });
  const start = fixture.frame, id = fixture.ids.a;
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'new');
  await measure(start, '159.0', '47.0');
  const previous = await saveVisit(page, start, id);
  expect(observations(previous.payload.intake.history), 'poprzednia wizyta ma lustro punktu w historii spożycia')
    .toContainEqual(MIRROR);

  await page.clock.setSystemTime(BIEZACA);
  await openVisitAnalysis(start, 'new');
  await measure(start, '160.4', '47.6');
  const visitId = await start.evaluate(pid => window.VildaHomeEncounter.state(pid).visitId, id);
  await expect.poll(() => start.evaluate(() => {
    const live = window.intakeHistory, session = window.VildaPersistence.readMainSession()?.intake?.history;
    return Array.isArray(live) && Array.isArray(session) ? session.map(row => [row.ageMonths, row.height, row.weight]) : null;
  }), { timeout: 20_000, message: 'Start zapisał historię spożycia wizyty do sesji głównej' }).toContainEqual(MIRROR);

  const docpro = await go(page, 'DocPro');
  await professionalModule(docpro);
  expect(observations(await docpro.evaluate(() => window.VildaPersistence.readMainSession().intake.history)),
    'DocPro odtworzył historię z lustrem punktu').toContainEqual(MIRROR);
  await deleteWithMonitor(docpro, DELETED);
  const live = await shellFrame(page, 'Start');
  // Start drops the deleted point's mirror from its own calculation.
  await expect.poll(() => live.evaluate(() => (window.intakeHistory || []).map(row => [row.ageMonths, row.height, row.weight])))
    .not.toContainEqual(MIRROR);
  const expected = [...observations(previous.payload.intake.history).filter(row => JSON.stringify(row) !== JSON.stringify(MIRROR)),
    [161, 160.4, 47.6]];
  return { start: live, docpro, id, visitId, previous, expected };
}

async function expectSavedWithoutPoint(page, { start, docpro, id, visitId, expected }) {
  const row = await visitRow(start, id, visitId);
  expect(row?.gh, 'wiersz wizyty bez usuniętego punktu').toEqual(REMAINING);
  expect(observations(row.intake.history), 'historia spożycia: wszystkie pomiary poza lustrem usuniętego punktu').toEqual(expected);
  expect(Number.isFinite(row.intake.estKcalPerDay)).toBe(true);
  const native = await start.evaluate(() => window.intakeHistory);
  expect(observations(row.intake.history), 'zapis = historia kalkulatora spożycia Startu').toEqual(observations(native));
  for (const text of REFUSALS) for (const owner of [page, docpro, start])
    await expect(owner.getByText(text).filter({ visible: true }), `bez odmowy „${text}”`).toHaveCount(0);
  return row;
}

test('nowa wizyta: punkt GH usunięty w DocPro — „Zakończ wizytę” w DocPro zapisuje wizytę bez punktu i z pełną historią spożycia', async ({ page }) => {
  const scene = await newVisitWithDeletedPoint(page);
  await expect(scene.docpro.locator('#docproFinishVisit')).toBeEnabled();
  await scene.docpro.locator('#docproFinishVisit').click();
  await expect.poll(() => scene.start.evaluate(pid => window.VildaHomeEncounter.state(pid), scene.id), { timeout: 30_000 })
    .toMatchObject({ mode: 'browse', visitId: scene.visitId, revision: 0, busy: false });
  await expectSavedWithoutPoint(page, scene);
});

test('nowa wizyta: punkt GH usunięty w DocPro — „Zapisz zmiany” w menu powłoki zapisuje, „Zakończ wizytę” kończy bez nowej rewizji', async ({ page }) => {
  const scene = await newVisitWithDeletedPoint(page);
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  await expect.poll(() => scene.start.evaluate(pid => window.VildaHomeEncounter.state(pid), scene.id), { timeout: 30_000 })
    .toMatchObject({ mode: 'new', visitId: scene.visitId, revision: 0, busy: false });
  const saved = await expectSavedWithoutPoint(page, scene);
  await page.keyboard.press('Escape');
  await expect(scene.docpro.locator('#docproFinishVisit')).toBeEnabled();
  await scene.docpro.locator('#docproFinishVisit').click();
  await expect.poll(() => scene.start.evaluate(pid => window.VildaHomeEncounter.state(pid), scene.id), { timeout: 30_000 })
    .toMatchObject({ mode: 'browse', visitId: scene.visitId, busy: false });
  expect(await visitRow(scene.start, scene.id, scene.visitId)).toEqual(saved);
});
