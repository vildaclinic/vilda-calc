import { expect, test } from '@playwright/test';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { createFictionalVault, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// Decyzja właściciela z 2026-12-01: wyniki przyniesione na wizytę Szybkiej ścieżki dodaje się
// z pokwitowania — przyciskiem „Dodaj wyniki badań” albo „Jednostki lab.” w menu. Zapisana
// wizyta otwiera się do uzupełnienia, a Jednostki lab. otwierają „Pakiet badań” i dopinają
// wyniki do tej wizyty. Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

// Decyzja właściciela z 2026-12-02: pokwitowanie kopiuje też podsumowanie wyników.
const RECEIPT_ACTIONS = ['Następny pacjent', 'Skopiuj podsumowanie wyników', 'Dodaj wyniki badań', 'Otwórz kartę pacjenta'];

async function saveRapidPatient(page) {
  const { frame } = await prepareGabinet(page);
  await frame.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await expect(frame.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'rapid');
  // Clearing the form for a new intake briefly quarantines edits.
  await frame.waitForFunction(() => Date.now() > Number(window.__vildaPersistClearUntil || 0));
  for (const [id, value] of Object.entries({ firstName: 'Zofia', lastName: 'Fikcyjna', age: '5', ageMonths: '1', weight: '18', height: '108' })) {
    await frame.locator('#' + id).fill(value);
  }
  await frame.locator('#sex').selectOption('F');
  await frame.getByRole('button', { name: 'Zapisz pacjenta', exact: true }).click();
  const receipt = frame.locator('[data-rapid-receipt]');
  await expect(receipt.getByRole('button', { name: 'Następny pacjent', exact: true })).toBeVisible({ timeout: 20_000 });
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  const patientId = await frame.evaluate(async () => (await window.VildaVault.listPatients())
    .find(row => row.header.firstName === 'Zofia').patientId);
  const visits = () => frame.evaluate(async id => (await window.VildaVault.getPatientVisits(id))
    .map(row => ({ visitId: row.visitId, snapshotId: row.snapshotId, rev: row.rev })), patientId);
  const saved = await visits();
  expect(saved).toHaveLength(1);
  return { frame, receipt, patientId, visit: saved[0], visits };
}

async function expectPackageForVisit(page, frame, patientId, visit, visits) {
  await expect.poll(() => page.evaluate(() => window.VildaShell.getCurrentRoute())).toBe('lab');
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await expect(lab.locator('#labModePackage')).toHaveAttribute('aria-selected', 'true');
  await expect(lab.locator('#labPkgSelect option:checked')).toHaveText('Tarczyca');
  await expect(lab.locator('#labPackageCard .lab-pkg-save-ctx')).toHaveText('Fikcyjna Zofia · wizyta: 5 l 1 m');
  await lab.locator('#labPkgValue-tsh').fill('6,8');
  await lab.locator('#labPkgValue-ft3').fill('6');
  await lab.locator('#labPkgValue-ft4').fill('14');
  await expect(lab.locator('#labPkgSave')).toHaveText('Zapisz 3 wyniki do karty');
  await lab.locator('#labPkgSave').click();
  await expect(lab.locator('#labPkgDone')).toBeVisible();
  const results = await lab.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id))
    .filter(note => note.category === 'wynik-badania')
    .map(note => [note.labResult.testKey, note.visitContext?.visitId ?? null]).sort(), patientId);
  // The results belong to the visit saved in the rapid intake, not to a general chart entry.
  expect(results).toEqual([['ft3', visit.visitId], ['ft4', visit.visitId], ['tsh', visit.visitId]]);
  // Opening the visit for completion and adding results writes no new revision of the visit.
  expect(await visits()).toEqual([visit]);

  await page.evaluate(() => window.VildaShell.navigate('start'));
  const header = frame.locator('#vhomeGabinetHeader');
  await expect(header.locator('h1')).toHaveText('Zofia Fikcyjna');
  await expect(header.getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id), patientId))
    .toMatchObject({ mode: 'edit', visitId: visit.visitId, snapshotId: visit.snapshotId });
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('saved');
}

test('pokwitowanie Szybkiej ścieżki: „Dodaj wyniki badań” otwiera pakiet badań i dopina wyniki do zapisanej wizyty', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { frame, receipt, patientId, visit, visits } = await saveRapidPatient(page);
  const actions = receipt.locator('.gb-receipt-actions > button');
  await expect(actions).toHaveText(RECEIPT_ACTIONS);
  // Next patient and copying the summary each span a row; the two actions for this patient share the row below.
  const [next, copy, add, open] = await Promise.all([0, 1, 2, 3].map(index => actions.nth(index).boundingBox()));
  expect(copy.y).toBeGreaterThan(next.y + next.height - 1);
  expect(Math.abs(copy.x - next.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(copy.width - next.width)).toBeLessThanOrEqual(1);
  expect(add.y).toBeGreaterThan(copy.y + copy.height - 1);
  expect(Math.abs(add.y - open.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(next.width - (open.x + open.width - add.x))).toBeLessThanOrEqual(1);

  await receipt.getByRole('button', { name: 'Dodaj wyniki badań', exact: true }).click();
  await expectPackageForVisit(page, frame, patientId, visit, visits);
});

test('Szybka ścieżka przy wolnym odtwarzaniu sesji pozwala zapisać Tarczycę bez przełączania pakietów', async ({ page }) => {
  // Zatrzymaj jeden odczyt rejestru w ramce Lab. Sejf ma już klucz, ale jeszcze
  // nie ogłosił końca odtwarzania sesji, który unieważnia wcześniejsze uprawnienia.
  await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (...args) {
      const request = get.apply(this, args);
      if (location.pathname.endsWith('/przelicznik-jednostek.html') && this.name === 'users'
          && window.VildaVault?.isUnlocked() && !window.VildaAuthUI?.isBootReady()) {
        IDBObjectStore.prototype.get = get;
        request.addEventListener('success', event => {
          event.stopImmediatePropagation();
          window.__resumeLabRestore = () => request.dispatchEvent(new Event('success'));
        }, { once: true });
      }
      return request;
    };
  });
  const { frame, receipt, patientId, visit, visits } = await saveRapidPatient(page);
  await receipt.getByRole('button', { name: 'Dodaj wyniki badań', exact: true }).click();
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.waitForFunction(() => window.__resumeLabRestore && !window.VildaAuthUI.isBootReady());
  const pending = lab.getByText('Przygotowuję wizytę…', { exact: true });
  await expect(pending).toBeVisible();
  await expect(lab.locator('.lab-pkg-entry :is(input, select):enabled:visible, #labPkgSave:enabled:visible')).toHaveCount(0);

  await lab.evaluate(() => window.__resumeLabRestore());
  await expect(pending).toBeHidden();
  await expectPackageForVisit(page, frame, patientId, visit, visits);
});

test('powrót z Notatnika zachowuje komentarz wyłącznie w tej samej wersji wizyty', async ({ page }) => {
  const { frame, receipt, patientId, visit, visits } = await saveRapidPatient(page);
  await receipt.getByRole('button', { name: 'Dodaj wyniki badań', exact: true }).click();
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  const returnToLab = async () => {
    await page.evaluate(() => window.VildaShell.navigate('notatki'));
    await expect(page.locator('iframe[title="Notatnik"]')).toBeVisible();
    await page.evaluate(() => window.VildaShell.navigate('lab'));
    await expect(lab.locator('#labPkgValue-tsh')).toBeVisible();
  };
  await lab.locator('#labPkgComment').fill('Komentarz z pierwszego wejścia');
  await returnToLab();
  await lab.locator('#labPkgValue-tsh').fill('3,61');
  await expect(lab.locator('#labPkgSave')).toBeEnabled();
  await expect(lab.locator('#labPkgComment')).toHaveValue('Komentarz z pierwszego wejścia');
  await returnToLab();
  await expect(lab.locator('#labPkgValue-tsh')).toHaveValue('3,61');
  await expectPackageForVisit(page, frame, patientId, visit, visits);
  const notes = await frame.evaluate(id => window.VildaVault.listPatientNotesForPatient(id), patientId);
  expect(notes.filter(n => n.labResult && n.body.includes('Komentarz z pierwszego wejścia'))).toHaveLength(3);
});

test('po korekcie wizyty pakiet wymaga ponownego sprawdzenia nawet dla tego samego pacjenta', async ({page}) => {
  const {frame, receipt, patientId, visit, visits} = await saveRapidPatient(page);
  await receipt.getByRole('button', {name:'Dodaj wyniki badań', exact:true}).click();
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.locator('#labPkgComment').fill('Wpis sprzed korekty');
  await lab.locator('#labPkgValue-tsh').fill('3,61');
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await frame.locator('#height').fill('109');
  await frame.locator('#height').blur();
  await expect(page.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(async () => (await visits())[0].rev).toBe(visit.rev + 1);
  await expect(page.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'saved');
  const [corrected] = await visits();
  expect(corrected.visitId).toBe(visit.visitId);
  await page.evaluate(() => window.VildaShell.navigate('lab'));
  await expect(lab.locator('#labPkgComment')).toHaveValue('Wpis sprzed korekty');
  await expect(lab.locator('#labPkgValue-tsh')).toHaveValue('3,61');
  await expect(lab.locator('#labPkgSave')).toBeDisabled();
  await expect(lab.locator('.lab-pkg-save-sub')).toContainText('Kontekst wizyty się zmienił');
  expect(await lab.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id)).filter(n => n.labResult), patientId)).toEqual([]);
  await lab.locator('#labPkgClear').click();
  await expect(lab.locator('#labPkgComment')).toHaveValue('');
  await expect(lab.locator('#labPkgValue-tsh')).toHaveValue('');
  await page.evaluate(() => window.VildaShell.navigate('notatki'));
  await expect(page.locator('iframe[title="Notatnik"]')).toBeVisible();
  await page.evaluate(() => window.VildaShell.navigate('lab'));
  await expectPackageForVisit(page, frame, patientId, corrected, visits);
});

test('pokwitowanie Szybkiej ścieżki na telefonie: „Jednostki lab.” w menu działa jak „Dodaj wyniki badań”', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { frame, receipt, patientId, visit, visits } = await saveRapidPatient(page);
  await expect(receipt.locator('.gb-receipt-actions > button')).toHaveText(RECEIPT_ACTIONS);
  expect(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

  const menu = await visibleChromeMenu(page);
  await menu.getByRole('link', { name: 'Jednostki lab.', exact: true }).click();
  await expectPackageForVisit(page, frame, patientId, visit, visits);
});

test('samodzielna strona bez powłoki: pokwitowanie nie obiecuje dopięcia wyników do wizyty', async ({ page }) => {
  // Poza powłoką otwarta wizyta nie przechodzi do przelicznika, więc wynik nie byłby dopięty do wizyty.
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { frame } = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true });
  await frame.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await frame.waitForFunction(() => Date.now() > Number(window.__vildaPersistClearUntil || 0));
  for (const [id, value] of Object.entries({ firstName: 'Zofia', lastName: 'Fikcyjna', age: '5', ageMonths: '1', weight: '18', height: '108' })) {
    await frame.locator('#' + id).fill(value);
  }
  await frame.locator('#sex').selectOption('F');
  await frame.locator('[data-rapid-save]').click();
  const receipt = frame.locator('[data-rapid-receipt]');
  await expect(receipt.getByRole('button', { name: 'Następny pacjent', exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(receipt.locator('[data-rapid-lab]')).toBeHidden();
  const [next, open] = await Promise.all(['Następny pacjent', 'Otwórz kartę pacjenta']
    .map(name => receipt.getByRole('button', { name, exact: true }).boundingBox()));
  expect(Math.abs(next.width - open.width)).toBeLessThanOrEqual(1);
  expect(await frame.evaluate(() => window.VildaHomeGabinet.addRapidLabResults())).toBe(false);
});
