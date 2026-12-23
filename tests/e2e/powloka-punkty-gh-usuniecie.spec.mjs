import { expect, test } from '../support/test-czas.mjs';

import { createFictionalAccount, loadPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';

// P-GH-SESJA-LISTA (#562): po usunięciu w monitorze DocPro stara sesja nie może
// wskrzesić punktu, nawet jeśli przez chwilę nie działa mostek do drugiego panelu.
// 5a (P-GH-DO-KARTY, E5 3): „Usuń” w monitorze DocPro jest od 5a nieaktywne — testy usuwania w DocPro działają
// w trybie edycji (droga cofnięcia 5a do etapu 5b).
test.use({ serviceWorkers: 'block', ghDocProTrybEdycji: true });
const PO_PRZEJSCIU_MS = 2600;
const P0 = {
  id: 'gh-e2e-usun-p0', type: 'start', ageYears: 12, ageMonths: 0, weight: 40, height: 140.1, boneAge: null,
  dose: 0.033, doseUnit: 'mg/kg/d', drug: 'Genotropin 5,3 mg', program: 'SNP',
  igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 1.32,
};
const KONTROLA = { ...P0, id: 'gh-e2e-usun-kontrola', type: 'continue', ageMonths: 1, height: 141.2 };

// Identyfikatory punktów GH w każdej kopii ramki: lista okna, pamięć modułu i sesja główna karty.
const kopie = (fr) => fr.evaluate(() => {
  const ids = (a) => (Array.isArray(a) ? a.map((p) => p && p.id) : null);
  const P = window.VildaPersistence;
  const s = P.readMainSession();
  return { okno: ids(window.ghTherapyPoints), modul: ids(P.readModuleJSON('GH_THERAPY_POINTS', null)), sesja: s ? ids(s.ghTherapyPoints) : null };
});
async function przygotujPacjenta(page, punkty, shell) {
  const start = await createFictionalAccount(page, {shell, waitForAccountReadyBeforeReload: true});
  const payload = {version: 1, name: 'Fikcyjna Ewa',
    user: {lastName: 'Fikcyjna', firstName: 'Ewa', sex: 'F', dobISO: '2014-05-05',
      measuredAtISO: '2026-06-17', age: 12, ageMonths: 1, height: 148.5, weight: 50.5},
    ghTherapyPoints: punkty};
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

async function usunWDocPro(docpro, start, usuwany, pozostale) {
  const monitor = docpro.locator('#ghTabMonBtn');
  if (!await monitor.isVisible()) {
    await docpro.getByRole('button', {name:'Leczenie hormonem wzrostu / IGF-1', exact:true}).click();
  }
  await monitor.click();
  const usun = docpro.locator(`.delete-gh-pt-btn[data-id="${usuwany.id}"]`);
  await expect(usun).toBeVisible();
  await expect(usun).toBeEnabled();
  await usun.click();
  const zatwierdz = docpro.locator('#ghDeleteOverlay').getByRole('button', {name:'Usuń', exact:true});
  await expect(zatwierdz).toBeVisible();
  await start.evaluate(() => { window.__vildaSuppressGhAdvancedImportUntil = Date.now() + 2500; });
  await zatwierdz.click();
  await expect(docpro.locator('#ghDeleteOverlay')).toHaveCount(0);
  await expect.poll(() => kopie(docpro).then(k => k.okno)).toEqual(pozostale);
  await start.waitForFunction(() => Number(window.__vildaSuppressGhAdvancedImportUntil || 0) <= Date.now());
}

async function oczekujPunktow(fr, pozostale, opis) {
  await expect.poll(() => kopie(fr), { message: opis, timeout: 10000 }).toEqual({ okno: pozostale, modul: pozostale, sesja: pozostale });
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
  // Usunięcie ostatniego punktu oraz usunięcie wyłącznie kontroli to różne przypadki.
  const edycjaGabinet = odDocPro && !poprzednieWydanie;
  const punkty = edycjaGabinet ? [P0, KONTROLA] : [P0];
  const usuwany = punkty.at(-1);
  const pozostale = punkty.slice(0, -1).map(p => p.id);
  // Dla wejścia do obecnego Gabinetu przygotuj sejf przed pierwszym otwarciem powłoki.
  const {start, id} = await przygotujPacjenta(page, punkty, !edycjaGabinet);
  let docpro, startWTle = start;
  if (odDocPro) {
    // Nowe otwarcie powłoki zaczyna się w DocPro. Start ładuje się w tle bez pacjenta.
    await page.goto('/app.html#/docpro', {waitUntil:'load'});
    if (poprzednieWydanie) await page.reload({waitUntil:'load'});
    docpro = await shellFrame(page, 'DocPro');
    await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
    await poczekajNaPanel(docpro);
    await otworzModulLekarski(docpro);
    startWTle = await shellFrame(page);
    // Gabinet działa na fikcyjnym koncie PRO. Start w tle odtwarza sesję dopiero po potwierdzeniu planu
    // w tym dokumencie (P-PRO-HISTORY, #1362), więc plan potwierdzamy przed oczekiwaniem na odtworzenie.
    if (!poprzednieWydanie) await useSavedFixturePlan(page, startWTle, docpro);
    await startWTle.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
    await poczekajNaPanel(startWTle);
    expect(await startWTle.evaluate(() => window._vildaCurrentPatientId || null)).toBeNull();
    // W Gabinecie baza otwiera kartę i lekarz wybiera edycję. W PR 1 lekarz
    // potwierdza „Odtwórz zapis” w samym DocPro, bez aktywnej karty na Start.
    if (poprzednieWydanie) {
      await odtworzZPodpowiedzi(docpro, id);
      expect(await startWTle.evaluate(() => window._vildaCurrentPatientId || null)).toBeNull();
    } else {
      await loadPatient(docpro, id, 'restore');
    }
  } else {
    await loadPatient(start, id, 'restore');
    await expect.poll(() => kopie(start).then(k => k.modul)).toEqual(punkty.map(p => p.id));
    docpro = await przejdz(page, 'DocPro');
    await otworzModulLekarski(docpro);
  }
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  await expect.poll(() => kopie(docpro).then(k => k.modul)).toEqual(punkty.map(p => p.id));
  await usunWDocPro(docpro, startWTle, usuwany, pozostale);
  await oczekujPunktow(docpro, pozostale, 'DocPro po usunięciu');
  const startPo = await przejdz(page, 'Start');
  await oczekujPunktow(startPo, pozostale, 'Start po przejściu');
  await oczekujPunktow(docpro, pozostale, 'DocPro, gdy widoczny jest Start');
  docpro = await przejdz(page, 'DocPro');
  await oczekujPunktow(docpro, pozostale, 'DocPro po powrocie');
  await oczekujPunktow(startPo, pozostale, 'Start po powrocie do DocPro');
  if (edycjaGabinet) {
    const [przed] = await docpro.evaluate(async pid => (await window.VildaVault.getPatient(pid)).snapshots, id);
    expect(przed.payload.ghTherapyPoints.map(p => p.id)).toEqual(punkty.map(p => p.id));
    const zapis = await saveVisit(page, docpro, id);
    expect(zapis.snapshotId).toBe(przed.snapshotId);
    expect(zapis.payload.ghTherapyPoints).toEqual([przed.payload.ghTherapyPoints[0]]);
    // Nowy dokument odczytuje korektę z sejfu po zamknięciu obu ramek.
    await page.goto('/index.html', {waitUntil:'load'});
    await useSavedFixturePlan(page);
    await loadPatient(page, id, 'restore');
    await oczekujPunktow(page, pozostale, 'Ponowne wczytanie zapisanej korekty');
  }
  expect(bledy).toEqual([]);
}

test('S5: punkt usunięty w DocPro przy wstrzymanym mostku na Start nie wraca po przejściach Start ↔ DocPro', async ({page}) => {
  await sprawdzUsuniecie(page, false);
});

test('S7 w Gabinecie: wejście z DocPro do edycji wizyty pozwala usunąć punkt bez odtworzenia przy powrocie', async ({page}) => {
  await sprawdzUsuniecie(page, true);
});

test.describe('Poprzednie wydanie z klasyczną kartą pacjenta', () => {
  // 5a: poprzednie wydanie nie ma trybu tylko do odczytu, a przełącznik podałby mu bieżące pliki GH z dysku —
  // to wydanie dostaje własne pliki.
  test.use({baseURL:withPreviousHomeRelease, ghDocProTrybEdycji:false});
  test('S7: pacjent wczytany od razu w DocPro, mostek na Start wstrzymany — punkt usunięty w DocPro nie wraca po przejściu do Start i z powrotem', async ({page}) => {
    await sprawdzUsuniecie(page, true, true);
  });
});
