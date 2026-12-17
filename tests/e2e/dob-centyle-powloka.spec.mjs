import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { prepareDobRestoreGate } from '../support/dob-restore-gate.mjs';

// Wyłącznie fikcyjna wizyta. Sprawdza odbiorców tego samego głównego wyniku:
// ramkę Start, DocPro oraz tekst schowka Karty Pacjenta.
test.use({ serviceWorkers: 'block' });

async function ramka(page, title) {
  await page.waitForFunction((name) => {
    const frame = [...document.querySelectorAll('iframe.app-pane')].find((el) => el.title === name);
    return Boolean(frame && frame.contentWindow && frame.contentWindow.VildaDobAge
      && typeof frame.contentWindow.update === 'function' && frame.contentDocument.readyState === 'complete');
  }, title);
  const element = await page.$(`iframe.app-pane[title="${title}"]`);
  return element.contentFrame();
}

async function kopiujWynikiFormularza(frame) {
  // Klikamy rzeczywisty przycisk. Przechwytujemy dopiero zapis na granicy
  // z systemem, aby równoległy test nie mógł podmienić zawartości schowka.
  await frame.evaluate(() => {
    window.__skopiowano = null;
    navigator.clipboard.writeText = async (text) => { window.__skopiowano = text; };
  });
  const button = frame.locator('#metabolicSummaryBtn');
  await expect(button).toBeVisible();
  await button.click();
  const text = await frame.evaluate(() => window.__skopiowano);
  expect(text).toMatch(/Waga:[^\n]*33 centyl/);
  expect(text).toMatch(/Wzrost:[^\n]*29 centyl/);
}

async function centyleISchowek(frame, kopiujFormularz) {
  await expect.poll(() => frame.evaluate(() => window.__vildaDobRestoreGate.pending())).toBeGreaterThan(0);
  // Wiek i wynik należą już do pomiaru. Zapis czeka na zakończenie
  // odroczonych zadań, także przy prawidłowym tekście w schowku.
  expect(await frame.evaluate(() => window.VildaDataImportExport.getSaveReadiness()))
    .toMatchObject({ ready: false, reason: 'dob-restore-pending' });
  await expect(frame.locator('#results')).toContainText('Wzrost: 29 centyl');
  await sprawdzWiekCentyleISchowek(frame);
  if (kopiujFormularz) await kopiujWynikiFormularza(frame);
  expect(await frame.evaluate(() => window.__vildaDobRestoreGate.release())).toBeGreaterThan(0);
  await expect.poll(() => frame.evaluate(() => window.VildaDobAge.restorePending())).toBe(false);
  await expect.poll(() => frame.evaluate(() => window.VildaDataImportExport.getSaveReadiness().ready)).toBe(true);
  await expect(frame.locator('#results')).toContainText('Wzrost: 29 centyl');
  await sprawdzWiekCentyleISchowek(frame);
  if (kopiujFormularz) await kopiujWynikiFormularza(frame);
}

async function sprawdzWiekCentyleISchowek(frame) {
  const stan = await frame.evaluate(() => {
    const age = Number(document.getElementById('age').value) + Number(document.getElementById('ageMonths').value) / 12;
    return {
      exact: window.VildaDobAge.readExactAge(),
      fresh: window.calcPercentileStats(174, 'M', age, 'HT').percentile,
      global: window.lastHeightPercentile,
      data: window.collectUserData().user,
    };
  });
  expect(stan.exact).toMatchObject({ totalMonths: 203, days: 6208, exactMonths: 203.95893223819303 });
  expect(stan.fresh).toBeCloseTo(29.208191, 5);
  expect(stan.global).toBeCloseTo(stan.fresh, 8);
  expect(stan.data).toMatchObject({ dobISO: '2009-07-20', age: 16, ageMonths: 11, measuredAtISO: '2026-07-19', height: 174, weight: 62 });

  // Schowek Karty Pacjenta ma własną funkcję produkcyjną dla danych rekordu.
  // Porównujemy jej wyjście z widokiem bez kopiowania wzoru centylowego do testu.
  const copy = await frame.evaluate(() => ({
    text: window.VildaPatientSummaryCopy.buildSummaryTextFromPayload(window.collectUserData()),
    user: window.collectUserData().user,
  }));
  expect(copy.text).toMatch(/Waga:[^\n]*33 centyl/);
  expect(copy.text).toMatch(/Wzrost:[^\n]*29 centyl/);
  expect(copy.user).toEqual(stan.data);
}

async function odtworzZOpóźnieniem(frame, patientId, { kopiujFormularz = false } = {}) {
  // This scenario isolates delayed DOB acceptance after the initial session.
  const initial = await frame.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  expect(initial.ready, 'initial main-session restore has completed successfully').toBe(true);
  await frame.evaluate((id) => {
    window.clearAllData();
    window.__vildaDobRestoreGate.pause();
    window.VildaAuthUI.showPatientCard(id, (record) => { if (record) window.applyLoadedData(record); }, null);
  }, patientId);
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await frame.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  const wybor = frame.locator('#vildaLoadChoiceModal');
  const straznik = frame.getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem\?$/ });
  // Odtworzenie sesji ramki może uzupełnić fikcyjne pola po clearAllData().
  // Jeśli strażnik pyta przed wczytaniem, lekarz jawnie odrzuca te dane.
  await expect(wybor.or(straznik)).toBeVisible();
  if (await straznik.isVisible()) {
    await straznik.getByRole('button', { name: /^Odrzuć (dane|zmiany) i wczytaj$/ }).click();
    await expect(straznik).toHaveCount(0);
  }
  await expect(wybor).toBeVisible();
  await frame.locator('#vildaLcmRestore').click();
  await expect(frame.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await centyleISchowek(frame, kopiujFormularz);
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');
}

for (const profesjonalny of [false, true]) test(
  'opóźnione DOB z rekordu: Start w powłoce pokazuje aktualne centyle zgodne ze schowkiem' +
  (profesjonalny ? ' (wyniki profesjonalne)' : ''), async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(prepareDobRestoreGate);
  await page.addInitScript(() => {
    window.localStorage.setItem('analyticsConsent', 'denied');
    window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
  });
  await page.clock.setSystemTime(new Date('2026-07-19T21:55:00Z'));
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  let start = await ramka(page, 'Start');
  await start.evaluate(async () => window.VildaVault.createUser('E2e#DobPdf!26', { label: 'e2e', iterations: 10000 }));
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await start.waitForFunction(() => window.VildaVault.isUnlocked()
    && !document.documentElement.classList.contains('vilda-auth-locked') && typeof window.saveUserData === 'function');
  // Prepare the fictional visit only after the real startup producer settles;
  // an unlocked vault alone does not mean its form is ready for editing/Save.
  const prepared = await start.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  expect(prepared.ready, 'initial session is ready before preparing the fictional visit').toBe(true);
  await start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready, null, { polling: 100 });
  await start.evaluate(pro => {
    // Tryb profesjonalny jest częścią zapisu wizyty i udostępnia
    // „Podsumowanie wyników” w klasycznym widoku Start.
    const mode = document.getElementById('resultsModeToggle');
    if (mode.checked !== pro) mode.click();
    const values = { lastName: 'Fikcyjny', firstName: 'Eksportowy', sex: 'M', dobInput: '20-07-2009', height: '174', weight: '62' };
    for (const [id, value] of Object.entries(values)) {
      const el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    window.update();
  }, profesjonalny);
  await expect(start.locator('#results')).toContainText('Wzrost: 29 centyl');
  expect(await start.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');
  const pid = await start.evaluate(async () => (await window.VildaVault.listPatients())[0].patientId);

  await page.clock.setSystemTime(new Date('2026-07-19T22:03:00Z'));
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await expect(start.locator('#results')).toContainText('Wzrost: 29 centyl');
  // The restored percentile can already be painted while auth and the
  // remaining session producers are still working. First wait for those real
  // producers; the unchanged Saved assertion then checks SSI publication.
  const restored = await start.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  expect(restored.ready, 'F5 main-session restore completed successfully').toBe(true);
  await start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready, null, { polling: 100 });
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');
  await odtworzZOpóźnieniem(start, pid, { kopiujFormularz: profesjonalny });
});

// Zapis w przeddzień urodzin, odtworzenie następnego dnia. Od początku
// każdego scenariusza PRO powłoka i ramki używają tego samego planu konta.
async function fikcyjnaWizytaPro(page, shell) {
  await page.addInitScript(prepareDobRestoreGate);
  await page.clock.setSystemTime(new Date('2026-07-19T21:55:00Z'));
  const a = fictionalPatient({ firstName: 'Eksportowy', age: 16, height: 174, weight: 62 });
  Object.assign(a.user, { ageMonths: 11, dobISO: '2009-07-20', measuredAtISO: '2026-07-19' });
  a.advanced.data.currentAgeMonths = 203;
  const { frame, ids } = await createFictionalVault(page, {
    shell, pro: true, waitForAccountReadyBeforeReload: true,
  }, { a, b: fictionalPatient({ firstName: 'Kontrolny' }) });
  await page.clock.setSystemTime(new Date('2026-07-19T22:03:00Z'));
  return { start: frame, pid: ids.a };
}

test('opóźnione DOB: DocPro w powłoce zachowuje centyle przekazane z wizyty w Gabinecie', async ({ page }) => {
  test.setTimeout(180_000);
  const { start, pid } = await fikcyjnaWizytaPro(page, true);
  await loadPatient(start, pid, 'restore');
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await useSavedFixturePlan(docpro);
  await expect(docpro.locator('html')).toHaveClass(/vilda-pro-active/);
  await expect(docpro.locator('#proGateBanner')).toBeHidden();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  await expect(docpro.locator('#height')).toBeVisible();
  await expect(docpro.locator('#results')).toContainText('Wzrost: 29 centyl');
  const initial = await docpro.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  expect(initial.ready, 'initial main-session restore has completed successfully').toBe(true);

  // DocPro odbiera wizytę wybraną w Gabinecie. W osadzonej ramce nie ma
  // osobnego wyboru odtworzenia. Opóźniamy przyjęcie DOB tylko w DocPro.
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  const poprzedni = await docpro.evaluate(() => {
    window.__vildaDobRestoreGate.pause();
    return { dokument: performance.timeOrigin, numer: window.VildaDataImportExport.getApplyLoadedDataSequence() };
  });
  await loadPatient(start, pid, 'restore', { clear: true });
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  const poWczytaniu = await ramka(page, 'DocPro');
  await useSavedFixturePlan(poWczytaniu);
  // Powłoka przekazuje datę także z sesji (setFromSession), zanim
  // odroczony odczyt z rekordu dostanie szansę potwierdzić ten sam wynik.
  // Etykieta sprzed czyszczenia ma tę samą treść. Sprawdzamy nową
  // generację formularza i opublikowanie wyniku, gdy DOB nadal czeka.
  await expect.poll(() => poWczytaniu.evaluate(({ poprzedni, pid }) => ({
    nowy: performance.timeOrigin !== poprzedni.dokument ||
      window.VildaDataImportExport.getApplyLoadedDataSequence() > poprzedni.numer,
    pacjent: window.VildaPanelPacjent.wlasciciel() === pid,
    centyl: Number.isFinite(window.lastHeightPercentile),
    trwa: !!(window.__vildaPersistRestoring || window.__vildaLustroWpis),
  }), { poprzedni, pid }), { timeout: 20_000 }).toEqual({ nowy: true, pacjent: true, centyl: true, trwa: false });
  await expect.poll(() => poWczytaniu.evaluate(() => window.__vildaDobRestoreGate.pending())).toBeGreaterThan(0);
  await expect(poWczytaniu.locator('#results')).toContainText('Wzrost: 29 centyl');
  await sprawdzWiekCentyleISchowek(poWczytaniu);
  await poWczytaniu.evaluate(() => window.__vildaDobRestoreGate.release());
  await expect.poll(() => poWczytaniu.evaluate(() => window.VildaDobAge.restorePending())).toBe(false);
  await expect(poWczytaniu.locator('#results')).toContainText('Wzrost: 29 centyl');
  await sprawdzWiekCentyleISchowek(poWczytaniu);
  await expect.poll(() => poWczytaniu.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');
  expect(await poWczytaniu.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(pid);
});

test('opóźnione DOB z rekordu: samodzielny DocPro aktualizuje centyle i tekst schowka', async ({ page }) => {
  test.setTimeout(180_000);
  const { pid } = await fikcyjnaWizytaPro(page, false);
  // Klasyczny wybór „Odtwórz zapis” w samodzielnym DocPro
  // bez wczytania sesji z ramki Start.
  await page.goto('/docpro.html?standalone=1', { waitUntil: 'load' });
  await useSavedFixturePlan(page);
  await expect(page.locator('html')).toHaveClass(/vilda-pro-active/);
  await expect(page.locator('#proGateBanner')).toBeHidden();
  await odtworzZOpóźnieniem(page, pid);
});
