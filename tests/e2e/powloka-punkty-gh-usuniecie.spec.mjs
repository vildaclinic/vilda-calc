import { expect, test } from '../support/test-czas.mjs';

import { createFictionalAccount, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';

// P-GH-SESJA-LISTA (#562): po usunięciu w monitorze DocPro stara sesja nie może
// wskrzesić punktu, nawet jeśli przez chwilę nie działa mostek do drugiego panelu.
test.use({ serviceWorkers: 'block' });
const PO_PRZEJSCIU_MS = 2600;
const P0 = {
  id: 'gh-e2e-usun-p0', type: 'start', ageYears: 12, ageMonths: 0, weight: 40, height: 140.1, boneAge: null,
  dose: 0.033, doseUnit: 'mg/kg/d', drug: 'Genotropin 5,3 mg', program: 'SNP',
  igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 1.32,
};

// Identyfikatory punktów GH w każdej kopii ramki: lista okna, pamięć modułu i sesja główna karty.
const kopie = (fr) => fr.evaluate(() => {
  const ids = (a) => (Array.isArray(a) ? a.map((p) => p && p.id) : null);
  const P = window.VildaPersistence;
  const s = P.readMainSession();
  return { okno: ids(window.ghTherapyPoints), modul: ids(P.readModuleJSON('GH_THERAPY_POINTS', null)), sesja: s ? ids(s.ghTherapyPoints) : null };
});
const PUSTO = { okno: [], modul: [], sesja: [] };

async function pacjentZPunktem(page) {
  const start = await createFictionalAccount(page, {shell: true, waitForAccountReadyBeforeReload: true});
  const payload = {version: 1, name: 'Fikcyjna Ewa',
    user: {lastName: 'Fikcyjna', firstName: 'Ewa', sex: 'F', dobISO: '2014-05-05',
      measuredAtISO: '2026-06-17', age: 12, ageMonths: 1, height: 148.5, weight: 50.5},
    ghTherapyPoints: [P0]};
  const id = await start.evaluate(async payload => (await window.VildaVault.savePatient(payload, {dedup: false})).patientId, payload);
  await expect.poll(() => start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  return {start, id};
}

function poczekajNaPanel(frame) {
  return frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.__vildaPersistRestoring && !window.__vildaLustroWpis && !window.VildaDobAge?.restorePending());
}

async function przejdz(page, cel) {
  const menu = await visibleChromeMenu(page);
  await menu.locator(cel === 'DocPro' ? 'a[href="docpro.html"]' : 'a[href="index.html"]').click();
  await expect(page.locator(`iframe.app-pane[title="${cel}"]`)).toBeVisible();
  const frame = await shellFrame(page, cel);
  await poczekajNaPanel(frame);
  // Odtworzenie wspólnej sesji po zmianie panelu jest opóźnione.
  await page.waitForTimeout(PO_PRZEJSCIU_MS);
  return frame;
}

async function otworzModulLekarski(docpro) {
  await readyForPatient(docpro);
  await docpro.waitForFunction(() => window.VildaInit?.isInitialized('app:professional-module')
    && window.VildaDocproStatePersistence?.isReady());
  const potwierdzenie = docpro.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  await expect(docpro.locator('#professionalOverlay')).toBeHidden();
}

async function usunWDocPro(docpro, start) {
  const monitor = docpro.locator('#ghTabMonBtn');
  if (!await monitor.isVisible()) {
    await docpro.getByRole('button', {name:'Leczenie hormonem wzrostu / IGF-1', exact:true}).click();
  }
  await monitor.click();
  const usun = docpro.locator(`.delete-gh-pt-btn[data-id="${P0.id}"]`);
  await expect(usun).toBeVisible();
  await expect(usun).toBeEnabled();
  await usun.click();
  const zatwierdz = docpro.locator('#ghDeleteOverlay').getByRole('button', {name:'Usuń', exact:true});
  await expect(zatwierdz).toBeVisible();
  await start.evaluate(() => { window.__vildaSuppressGhAdvancedImportUntil = Date.now() + 2500; });
  await zatwierdz.click();
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
  await expect.poll(() => docpro.evaluate(() => window.ghTherapyPoints?.length)).toBe(0);
  await start.waitForFunction(() => Number(window.__vildaSuppressGhAdvancedImportUntil || 0) <= Date.now());
}

async function oczekujPustej(fr, opis) {
  await expect.poll(() => kopie(fr), { message: opis, timeout: 10000 }).toEqual(PUSTO);
}

async function odtworzZPodpowiedzi(docpro, patientId) {
  await docpro.getByRole('button', {name:'Wyczyść wszystkie pola', exact:true}).click();
  await docpro.waitForFunction(() => !window.VildaPersistence.isClearInProgress()
    && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaDobAge.restorePending()
    && window.VildaSaveStatusIndicator.getCurrentDecision().ready);
  // Lekarz rozpoczął pomiar przed odszukaniem karty. Potwierdzenie odrzucenia
  // dotyczy już tej wizyty anonimowej, również gdy zapis pola jest odroczony.
  await docpro.locator('#sex').selectOption('F');
  await docpro.locator('#age').fill('12');
  await docpro.locator('#height').fill('146');
  await docpro.locator('#weight').fill('42');
  await docpro.locator('#weight').blur();
  await docpro.waitForFunction(() => window.VildaVisitContext.capture(null, {readOnly:true})?.visitId
    && window.VildaSaveStatusIndicator.getCurrentDecision().ready);
  const nazwisko = docpro.locator('#lastName');
  await expect(nazwisko).toBeEditable();
  await nazwisko.fill('Fik');
  await docpro.locator('.vilda-ac-row').filter({hasText:'Fikcyjna Ewa'}).click();
  const odtworz = docpro.locator('#vildaLcmRestore');
  const odrzuc = docpro.locator('.vug-backdrop .vug-btn.vug-danger');
  await expect(odrzuc.or(odtworz).filter({visible:true})).toBeVisible();
  if (await odrzuc.isVisible()) await odrzuc.click();
  await expect(odtworz).toBeVisible();
  await docpro.waitForFunction(() => !window.VildaDobAge.restorePending());
  await odtworz.click();
  await expect(odtworz).toHaveCount(0);
  await docpro.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id, patientId);
}

async function sprawdzUsuniecie(page, odDocPro, poprzednieWydanie = false) {
  test.setTimeout(180_000);
  const bledy = [];
  page.on('pageerror', e => bledy.push(e.stack || e.message));
  const {start, id} = await pacjentZPunktem(page);
  let docpro, startWTle = start;
  if (odDocPro) {
    // Nowe otwarcie powłoki zaczyna się w DocPro. Start ładuje się w tle bez pacjenta.
    await page.goto('/app.html#/docpro', {waitUntil:'load'});
    await page.reload({waitUntil:'load'});
    docpro = await shellFrame(page, 'DocPro');
    await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
    await poczekajNaPanel(docpro);
    await otworzModulLekarski(docpro);
    startWTle = await shellFrame(page);
    await startWTle.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
    await poczekajNaPanel(startWTle);
    expect(await startWTle.evaluate(() => window._vildaCurrentPatientId || null)).toBeNull();
    // W Gabinecie baza otwiera kartę i lekarz wybiera edycję. W PR 1 lekarz
    // potwierdza „Odtwórz zapis” w samym DocPro, bez aktywnej karty na Start.
    if (poprzednieWydanie) {
      await odtworzZPodpowiedzi(docpro, id);
      expect(await startWTle.evaluate(() => window._vildaCurrentPatientId || null)).toBeNull();
    } else await loadPatient(docpro, id, 'restore');
  } else {
    await loadPatient(start, id, 'restore');
    await expect.poll(() => kopie(start).then(k => k.modul)).toEqual([P0.id]);
    docpro = await przejdz(page, 'DocPro');
    await otworzModulLekarski(docpro);
  }
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  await expect.poll(() => kopie(docpro).then(k => k.modul)).toEqual([P0.id]);
  await usunWDocPro(docpro, startWTle);
  await oczekujPustej(docpro, 'DocPro po usunięciu');
  const startPo = await przejdz(page, 'Start');
  await oczekujPustej(startPo, 'Start po przejściu');
  await oczekujPustej(docpro, 'DocPro, gdy widoczny jest Start');
  docpro = await przejdz(page, 'DocPro');
  await oczekujPustej(docpro, 'DocPro po powrocie');
  await oczekujPustej(startPo, 'Start po powrocie do DocPro');
  expect(bledy).toEqual([]);
}

test('S5: punkt usunięty w DocPro przy wstrzymanym mostku na Start nie wraca po przejściach Start ↔ DocPro', async ({page}) => {
  await sprawdzUsuniecie(page, false);
});

test('S7 w Gabinecie: wejście z DocPro do edycji wizyty pozwala usunąć punkt bez odtworzenia przy powrocie', async ({page}) => {
  await sprawdzUsuniecie(page, true);
});

test.describe('Poprzednie wydanie z klasyczną kartą pacjenta', () => {
  test.use({baseURL:withPreviousHomeRelease});
  test('S7: pacjent wczytany od razu w DocPro, mostek na Start wstrzymany — punkt usunięty w DocPro nie wraca po przejściu do Start i z powrotem', async ({page}) => {
    await sprawdzUsuniecie(page, true, true);
  });
});
