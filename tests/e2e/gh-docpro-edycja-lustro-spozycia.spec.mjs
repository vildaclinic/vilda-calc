// P-GH-EDYCJA-LUSTRO: edycja zapisanej wizyty (Gabinet → „Edytuj wizytę”) i zmiana punktów leczenia GH w DocPro.
// Kalkulator spożycia Startu trzyma wiersz lustra każdego punktu. Wizyta edytowana bez zmiany własnego pomiaru
// zapisywała dotąd historię spożycia odtworzoną w DocPro, więc rewizja (i Start po jej wczytaniu) miała lustro
// usuniętego punktu. Teraz zmiana pomiaru na liście punktów (usunięcie, dodanie, nowy wiek/wzrost/masa punktu)
// bierze historię z kalkulatora Startu, jak nowa wizyta. Osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';
import { monitorBezUniewaznien } from '../support/gh-punkty-karta-r3.mjs';
import { monitorWTrybieEdycji } from '../support/gh-docpro-tryb.mjs';

const PO_PRZEJSCIU_MS = 2600; // the target pane restores the shared state and the main session after a switch
const POPRZEDNIA = '2026-09-03T10:00:00Z';

// 5a (E5 3–4): GH w DocPro tylko do odczytu. Ten plik sprawdza zapis wizyty po zmianie punktów w monitorze DocPro, więc
// działa w trybie edycji DocPro (droga cofnięcia 5a do etapu 5b, tests/support/gh-docpro-tryb.mjs).
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: POPRZEDNIA, ghDocProTrybEdycji: true });
test.setTimeout(240_000);

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const POINTS = [point('fikc-e-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-e-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-e-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-e-4', 'continue', 12, 3, 38, 149, 1.1)];
const CHANGED = 'fikc-e-3', MIRROR = [135, 142, 33]; // 11 l. 3 mies. = 135 mies., 142 cm, 33 kg
const ids = list => list.map(p => p.id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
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
async function monitor(docpro) {
  const tab = docpro.locator('#ghTabMonBtn');
  if (!await tab.isVisible()) await docpro.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
  await tab.click();
}
const docproPoints = docpro => docpro.evaluate(() => (window.ghTherapyPoints || []).map(p => p.id));
const liveHistory = start => start.evaluate(() => (window.intakeHistory || []).map(row => [row.ageMonths, row.height, row.weight]));
const visitRow = (frame, patientId, visitId) => frame.evaluate(async ({ patientId, visitId }) => {
  const row = (await window.VildaVault.getPatientVisits(patientId)).find(item => item.visitId === visitId);
  return row ? { rev: row.rev, intake: row.payload.intake,
    gh: (row.payload.ghTherapyPoints || []).map(p => ({ id: p.id, height: p.height, weight: p.weight })) } : null;
}, { patientId, visitId });

// 5a: tryb edycji (ghDocProTrybEdycji) podmienia pliki trasami kontekstu (context.route), a trasa strony (page.route) ma
// przed nimi pierwszeństwo. Dlatego wariant monitora bez unieważnień (plik z dysku) dostaje tu też tryb edycji, a pozostałe
// adresy lokalne idą dalej do tras kontekstu (route.fallback zamiast route.continue) — tak gh_igf_therapy.js też przychodzi
// w trybie edycji.
const wTrybieEdycji = route => ({ request: () => route.request(),
  fulfill: odpowiedz => route.fulfill({ ...odpowiedz, body: monitorWTrybieEdycji(odpowiedz.body) }) });

// A saved visit whose intake history has the GH point mirrors, reopened with „Edytuj wizytę”. DocPro is opened
// only after Start has written that history to the main session, so DocPro restores it with the mirrors.
// The fixture's points are also in the patient's first saved visit (savePatient), so from step 3 (R-02, owner decisions 2026-12-08)
// DocPro does not delete them in an open visit („Usuń” inactive, invalidation in the Karta). The deletion tests here
// check the save of the edited visit, so they run on the monitor variant with GH_UNIEWAZNIANIE_WCZESNIEJSZYCH = false
// (as gh-docpro-usuniecie-zapis-wizyty.spec.mjs).
async function editedVisitInDocPro(page) {
  const monitorWariant = monitorBezUniewaznien();
  await page.route('**/*', route => {
    if (monitorWariant(wTrybieEdycji(route))) return;
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
  const a = fictionalPatient({ firstName: 'Edytowany-Punkt', age: 13, height: 158, weight: 46 });
  a.ghTherapyPoints = POINTS;
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a, b: fictionalPatient({ firstName: 'Druga-Osoba', sex: 'F', age: 11, height: 146, weight: 37 }) });
  const start = fixture.frame, id = fixture.ids.a;
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'new');
  await measure(start, '159.0', '47.0');
  const previous = await saveVisit(page, start, id);
  expect(observations(previous.payload.intake.history), 'zapisana wizyta ma lustro punktu w historii spożycia')
    .toContainEqual(MIRROR);

  await openVisitAnalysis(start, 'restore');
  const opened = await start.evaluate(pid => window.VildaHomeEncounter.state(pid), id);
  expect(opened).toMatchObject({ mode: 'edit', visitId: previous.payload.visit.visitId, revision: 0 });
  await expect.poll(() => start.evaluate(() => {
    const live = window.intakeHistory, session = window.VildaPersistence.readMainSession()?.intake?.history;
    return Array.isArray(live) && Array.isArray(session) ? session.map(row => [row.ageMonths, row.height, row.weight]) : null;
  }), { timeout: 20_000, message: 'Start zapisał historię spożycia edytowanej wizyty do sesji głównej' }).toContainEqual(MIRROR);

  const docpro = await go(page, 'DocPro');
  await professionalModule(docpro);
  expect(observations(await docpro.evaluate(() => window.VildaPersistence.readMainSession().intake.history)),
    'DocPro odtworzył historię z lustrem punktu').toContainEqual(MIRROR);
  await monitor(docpro);
  return { start: await shellFrame(page, 'Start'), docpro, id, visitId: previous.payload.visit.visitId, previous };
}

async function deletePoint(scene) {
  const { docpro, start } = scene;
  const remove = docpro.locator(`.delete-gh-pt-btn[data-id="${CHANGED}"]`);
  await expect(remove).toBeEnabled();
  await remove.click();
  await docpro.locator('#ghDeleteOverlay').getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
  await expect.poll(() => docproPoints(docpro)).toEqual(ids(POINTS).filter(id => id !== CHANGED));
  // Start drops the deleted point's mirror from its own calculation.
  await expect.poll(() => liveHistory(start)).not.toContainEqual(MIRROR);
}

async function finishInDocPro(scene, revision) {
  await expect(scene.docpro.locator('#docproFinishVisit')).toBeEnabled();
  await scene.docpro.locator('#docproFinishVisit').click();
  await expect.poll(() => scene.start.evaluate(pid => window.VildaHomeEncounter.state(pid), scene.id), { timeout: 30_000 })
    .toMatchObject({ mode: 'browse', visitId: scene.visitId, revision, busy: false });
}

// The revision has the edited point list and exactly the history the native calculator computed.
async function expectRevision(page, scene, revision) {
  const { start, docpro, id, visitId } = scene;
  const row = await visitRow(start, id, visitId);
  expect(row?.rev, 'nowa rewizja edytowanej wizyty').toBe(revision);
  expect(Number.isFinite(row.intake.estKcalPerDay)).toBe(true);
  expect(observations(row.intake.history), 'zapis = historia kalkulatora spożycia Startu')
    .toEqual(await liveHistory(start));
  for (const text of REFUSALS) for (const owner of [page, docpro, start])
    await expect(owner.getByText(text).filter({ visible: true }), `bez odmowy „${text}”`).toHaveCount(0);
  return row;
}

test('edycja wizyty: punkt GH usunięty w DocPro — „Zakończ wizytę” zapisuje rewizję bez lustra punktu', async ({ page }) => {
  const scene = await editedVisitInDocPro(page);
  await deletePoint(scene);
  await finishInDocPro(scene, 1);
  const row = await expectRevision(page, scene, 1);
  expect(row.gh.map(p => p.id), 'wiersz wizyty bez usuniętego punktu').toEqual(ids(POINTS).filter(id => id !== CHANGED));
  const kept = scene.previous.payload.intake.history.filter(item => !same(observations([item])[0], MIRROR));
  expect(kept, 'jeden wiersz mniej').toHaveLength(scene.previous.payload.intake.history.length - 1);
  expect(row.intake.history, 'pozostałe wiersze historii bez zmian').toEqual(kept);
  // The finished visit is read back on Start. The deleted point's mirror does not return as a manual row.
  await expect.poll(() => liveHistory(scene.start)).toEqual(observations(kept));
  expect(await scene.start.evaluate(() => window.VildaPersistence.readMainSession().intake.history
    .map(row => [row.ageMonths, row.height, row.weight]))).not.toContainEqual(MIRROR);
});

test('edycja wizyty: punkt GH usunięty w DocPro — „Zapisz zmiany” w menu powłoki zapisuje, „Zakończ wizytę” kończy bez nowej rewizji', async ({ page }) => {
  const scene = await editedVisitInDocPro(page);
  await deletePoint(scene);
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  await expect.poll(() => scene.start.evaluate(pid => window.VildaHomeEncounter.state(pid), scene.id), { timeout: 30_000 })
    .toMatchObject({ mode: 'edit', visitId: scene.visitId, revision: 1, busy: false });
  const saved = await expectRevision(page, scene, 1);
  expect(observations(saved.intake.history)).not.toContainEqual(MIRROR);
  await page.keyboard.press('Escape');
  await finishInDocPro(scene, 1);
  expect(await visitRow(scene.start, scene.id, scene.visitId)).toEqual(saved);
});

test('edycja wizyty: zmiana pomiaru punktu GH w DocPro — zapis przechodzi i ma historię kalkulatora Startu', async ({ page }) => {
  const scene = await editedVisitInDocPro(page);
  const { docpro } = scene;
  await docpro.locator(`.edit-gh-pt-btn[data-id="${CHANGED}"]`).click();
  await docpro.locator('#ghEditOverlay button', { hasText: 'Rozumiem' }).click();
  await expect(docpro.locator('#ghTherapyEditContainer')).toBeVisible();
  await docpro.locator('#ghEditHeight').fill('143');
  await docpro.locator('#ghEditWeight').fill('34.5');
  await docpro.locator('#btnGhContinue').click();
  await expect(docpro.locator('#ghTherapyEditContainer')).toBeHidden({ timeout: 15_000 });
  await finishInDocPro(scene, 1);
  const row = await expectRevision(page, scene, 1);
  expect(row.gh.find(p => p.id === CHANGED), 'punkt z nowym pomiarem').toEqual({ id: CHANGED, height: 143, weight: 34.5 });
  // Rows outside this point's month are unchanged. Start does not yet refresh the mirror of a re-measured point
  // (finding outside this change, docs/clinical/ALGORITHMS.md P-GH-EDYCJA-LUSTRO), so its month is not compared.
  const others = rows => observations(rows).filter(item => item[0] !== MIRROR[0]);
  expect(others(row.intake.history)).toEqual(others(scene.previous.payload.intake.history));
});
