import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { wybierzBadanie } from '../support/lab-historia-dane.mjs';

// Decyzja właściciela z 2026-12-01: wyniki przyniesione na wizytę Szybkiej ścieżki dodaje się
// z pokwitowania — przyciskiem „Dodaj wyniki badań” albo „Jednostki lab.” w menu. Zapisana
// wizyta otwiera się do uzupełnienia, a Jednostki lab. otwierają „Pakiet badań” i dopinają
// wyniki do tej wizyty. Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

// Decyzja właściciela z 2026-12-02: pokwitowanie kopiuje też podsumowanie wyników.
const RECEIPT_ACTIONS = ['Następny pacjent', 'Skopiuj podsumowanie wyników', 'Dodaj wyniki badań', 'Otwórz kartę pacjenta'];

// Każda ramka sprawdza podpis tego samego fikcyjnego planu. Opcja pro: false
// wyłącza atrapę dostępu, żeby Lab rzeczywiście czekał na weryfikację.
async function rapidAccount(page) {
  const context = page.context();
  await context.route(url => url.hostname !== '127.0.0.1', route => route.abort());
  await fictionalCareCloud().attach(context);
  const fixture = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, fixture.frame]) await owner.waitForFunction(() => window.VildaProAccess?.hasAccess());
  await context.route('**/entitlement', route => route.request().method() === 'GET' &&
    route.request().frame() !== page.mainFrame() ? route.abort() : route.fallback());
  return fixture;
}

async function saveRapidPatient(page, fixture) {
  const { frame } = fixture ?? await rapidAccount(page);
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

test('Lab wczytany w tle przywraca sesję raz po „Dodaj wyniki badań”, nawet gdy skrypt konta jeszcze nie istnieje', async ({ page }) => {
  // Zatrzymaj zależność dołączaną w Lab między sejfem a modułem konta.
  // Prawdziwy sygnał po otwarciu wizyty musi dotrzeć przed zwolnieniem pobierania.
  let lab, release, allowPlan;
  const waitForPlan = new Promise(resolve => { allowPlan = resolve; });
  await page.route('**/vilda_pro_access.js*', async route => {
    if (route.request().frame() === lab) await waitForPlan;
    await route.fallback();
  });
  const wait = new Promise(resolve => { release = resolve; });
  await page.route('**/vilda_care_plans.js*', async route => {
    const frame = route.request().frame();
    if (new URL(frame.url()).pathname.endsWith('/przelicznik-jednostek.html')) {
      lab = frame;
      await wait;
    }
    await route.continue();
  });
  try {
    const fixture = await rapidAccount(page);
    await expect.poll(() => lab && !lab.isDetached(), { timeout: 30_000 }).toBe(true);
    await lab.evaluate(() => {
      const vault = window.VildaVault, restore = vault.tryRestoreSession;
      const slot = vault.getEntitlementSlotId;
      const gate = new Promise(resolve => {
        window.__finishLabCheck = () => { vault.getEntitlementSlotId = slot; resolve(); };
      });
      vault.getEntitlementSlotId = async function (...args) {
        const value = await Reflect.apply(slot, this, args);
        window.__waitingForLabCheck = true;
        await gate;
        return value;
      };
      const events = window.__labSession = { calls: [], unlocks: [], signals: 0 };
      vault.onUnlock(event => events.unlocks.push(event.trigger));
      vault.tryRestoreSession = function (...args) {
        events.calls.push({ auth: Boolean(window.VildaAuthUI), unlocked: vault.isUnlocked() });
        return Reflect.apply(restore, this, args);
      };
      window.addEventListener('storage', event => {
        if (event.key === 'vilda-auth-ping-v1') events.signals++;
      });
    });
    const { frame, receipt, patientId, visit, visits } = await saveRapidPatient(page, fixture);
    const before = await lab.evaluate(() => window.__labSession.signals);
    await receipt.getByRole('button', { name: 'Dodaj wyniki badań', exact: true }).click();
    await lab.waitForFunction(count => window.__labSession.signals > count, before, { polling: 50, timeout: 20_000 });
    await expect(page).toHaveURL(/#\/lab$/);
    expect(await lab.evaluate(() => ({
      hasScript: !!document.querySelector('script[src*="vilda_auth_ui.js"]'),
      unlocked: window.VildaVault.isUnlocked(), calls: window.__labSession.calls,
    }))).toEqual({ hasScript: false, unlocked: false, calls: [] });
    release();
    await lab.waitForFunction(() => window.VildaAuthUI?.isBootReady(), null, { timeout: 30_000 });
    await expect(lab.getByText('Kto się loguje?', { exact: true })).toBeHidden();
    // Sejf już odblokowany, a skrypt sprawdzający plan jeszcze nie dotarł.
    expect(await lab.evaluate(() => !window.VildaGrowthMode && !!window.VildaSession.getPendingAuthLoad())).toBe(true);
    // Powłoka może czekać z przełączeniem zakładki do zdarzenia load.
    await expect(lab.getByText('Nie wybrano pacjenta', { exact: true })).toBeHidden();
    await expect(lab.locator('#labPkgValue-tsh:enabled:visible, #labPkgSave:enabled:visible')).toHaveCount(0);
    allowPlan();
    // Plan nadal czeka na sprawdzenie, szkic jest niedostępny.
    await lab.waitForFunction(() => window.__waitingForLabCheck && window.VildaGrowthMode.pending()
      && document.readyState === 'complete');
    await expect(lab.getByText('Przygotowuję wizytę…', { exact: true })).toBeVisible();
    await expect(lab.locator('#labPkgValue-tsh:enabled:visible, #labPkgSave:enabled:visible')).toHaveCount(0);
    await lab.evaluate(() => window.__finishLabCheck());
    await lab.waitForFunction(() => window.VildaGrowthMode.pro());
    await expect(lab.locator('#labPatientText')).toContainText('Kobieta · 5.1 lat');
    await expect(lab.locator('#labPkgValue-tsh')).toBeEditable();
    expect(await lab.evaluate(id => {
      const account = window.VildaVault.getCurrentUser()?.userId;
      return {
        sameAccount: !!account && account === window.parent.VildaVault.getCurrentUser()?.userId,
        samePatient: sessionStorage.getItem('vildaCurrentPatientId') === id,
        calls: window.__labSession.calls, unlocks: window.__labSession.unlocks,
      };
    }, patientId)).toEqual({
      sameAccount: true, samePatient: true, calls: [{ auth: true, unlocked: false }], unlocks: ['restore'],
    });
    await expectPackageForVisit(page, frame, patientId, visit, visits);
    const others = await frame.evaluate(async ids => Promise.all(ids.map(async id =>
      (await window.VildaVault.listPatientNotesForPatient(id)).filter(note => note.labResult).length
    )), [fixture.ids.a, fixture.ids.b]);
    expect(others).toEqual([0, 0]);
  } finally {
    release();
    allowPlan();
  }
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

async function openPackageFromReceipt(page, receipt) {
  await receipt.getByRole('button', { name: 'Dodaj wyniki badań', exact: true }).click();
  // Najpierw wczytuje się wizyta na Starcie, dopiero potem powstaje ramka Lab.
  const pane = page.frameLocator('iframe.app-pane[title="Jednostki laboratoryjne"]');
  await expect(pane.locator('#labPkgValue-tsh')).toBeEditable({timeout:25_000});
  return shellFrame(page, 'Jednostki laboratoryjne');
}

test('powrót z Notatnika zachowuje komentarz wyłącznie w tej samej wersji wizyty', async ({ page }) => {
  const { frame, receipt, patientId, visit, visits } = await saveRapidPatient(page);
  const lab = await openPackageFromReceipt(page, receipt);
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

async function correctHeight(page, frame, visit, visits) {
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
  await expect(page.locator('iframe[title="Jednostki laboratoryjne"]')).toBeVisible();
  return corrected;
}

test('po korekcie wizyty pakiet wymaga ponownego sprawdzenia nawet dla tego samego pacjenta', async ({page}) => {
  const {frame, receipt, patientId, visit, visits} = await saveRapidPatient(page);
  const lab = await openPackageFromReceipt(page, receipt);
  await lab.locator('#labPkgComment').fill('Wpis sprzed korekty');
  await lab.locator('#labPkgValue-tsh').fill('3,61');
  const corrected = await correctHeight(page, frame, visit, visits);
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

test('korekta wizyty chroni ukryty pakiet i osobny wynik od pierwszego wpisu, także po anulowaniu F5', async ({page}) => {
  const {frame, receipt, patientId, visit, visits} = await saveRapidPatient(page);
  const lab = await openPackageFromReceipt(page, receipt);
  const notes = () => frame.evaluate(async id =>
    (await window.VildaVault.listPatientNotesForPatient(id)).filter(n => n.labResult), patientId);
  await lab.locator('#labPkgValue-tsh').fill('5,12');
  await lab.locator('#labPkgNormLow-tsh').fill('0,35');
  await lab.locator('#labPkgNormHigh-tsh').fill('4,2');
  await lab.locator('#labPkgComment').fill('Fikcyjny pakiet przed korektą');
  await lab.locator('#labPkgDate').fill('2025-11-18');
  await lab.locator('#labModeSingle').click();
  // Tylko ukryty pakiet ma niezapisane pola. Odrzucenie odświeżenia zachowuje ramkę.
  const question = page.waitForEvent('dialog', {timeout:15_000});
  await page.evaluate(() => { setTimeout(() => location.reload(), 0); });
  const dialog = await question;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
  await wybierzBadanie(lab, 'tsh', 'TSH');
  await lab.locator('#labValue').fill('4,38');
  await expect(lab.locator('#labPinResultBtn')).toBeEnabled();
  const corrected = await correctHeight(page, frame, visit, visits);
  await page.setViewportSize({width:390, height:844});
  await expect(lab.locator('#labValue')).toHaveValue('4,38');
  await expect(lab.locator('#labVisitNotice')).toContainText('Kontekst wizyty się zmienił');
  await expect(lab.locator('#labVisitNotice')).toBeVisible();
  await expect(lab.locator('#labResultSection')).toBeHidden();
  await expect(lab.locator('#labPinResultBtn')).toBeDisabled();
  await lab.locator('#labValue').fill('4,381');
  await expect(lab.locator('#labPinResultBtn')).toBeDisabled();
  expect(await lab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await lab.locator('#labModePackage').click();
  await expect(lab.locator('#labPkgValue-tsh')).toHaveValue('5,12');
  await expect(lab.locator('#labPkgNormLow-tsh')).toHaveValue('0,35');
  await expect(lab.locator('#labPkgNormHigh-tsh')).toHaveValue('4,2');
  await expect(lab.locator('#labPkgComment')).toHaveValue('Fikcyjny pakiet przed korektą');
  await expect(lab.locator('#labPkgDate')).toHaveValue('2025-11-18');
  await expect(lab.locator('#labPkgSave')).toBeDisabled();
  await expect(lab.locator('#labPkgCopy')).toBeDisabled();
  await expect(lab.locator('#labPkgCards')).toBeHidden();
  await expect(lab.locator('#labPkgValue-tsh')).not.toBeEditable();
  await expect(lab.locator('.lab-pkg-save-sub')).toContainText('Kontekst wizyty się zmienił');
  expect(await lab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await notes()).toEqual([]);
  await lab.locator('#labPkgClear').click();
  await lab.locator('#labModeSingle').click();
  await expect(lab.locator('#labValue')).toHaveValue('4,381');
  await expect(lab.locator('#labPinResultBtn')).toBeDisabled();
  await lab.locator('#labValue').fill('');
  await lab.locator('#labValue').fill('4,38');
  await expect(lab.locator('#labVisitNotice')).toBeHidden();
  await expect(lab.locator('#labResultSection')).toBeVisible();
  await lab.locator('#labPinResultBtn').click();
  await lab.locator('#labPinDate').fill('2025-11-19');
  await lab.locator('#labPinSave').click();
  await expect(lab.locator('#labPinOverlay')).toHaveCount(0);
  expect(await notes()).toMatchObject([{patientId, clinicalDateISO:'2025-11-19', visitContext:{visitId:visit.visitId},
    labResult:{testKey:'tsh', valueNum:4.38}}]);
  expect(await visits()).toEqual([corrected]);
});

test('otwarte okno przypięcia po korekcie zachowuje komentarz i datę pobrania, ale blokuje zapis', async ({page}) => {
  const {frame, receipt, patientId, visit, visits} = await saveRapidPatient(page);
  const lab = await openPackageFromReceipt(page, receipt);
  await lab.locator('#labModeSingle').click();
  await wybierzBadanie(lab, 'tsh', 'TSH');
  await lab.locator('#labValue').fill('4,19');
  await lab.locator('#labPinResultBtn').click();
  await lab.locator('#labPinDate').fill('2025-11-17');
  await lab.locator('#labPinComment').fill('Fikcyjny komentarz przed korektą');
  const corrected = await correctHeight(page, frame, visit, visits);
  await expect(lab.locator('#labPinComment')).toHaveValue('Fikcyjny komentarz przed korektą');
  await expect(lab.locator('#labPinDate')).toHaveValue('2025-11-17');
  await expect(lab.locator('#labPinErr')).toContainText('Kontekst wizyty się zmienił');
  await expect(lab.locator('#labPinSave')).toBeDisabled();
  await lab.locator('#labPinDate').fill('2025-11-16');
  await expect(lab.locator('#labPinSave')).toBeDisabled();
  await lab.locator('#labPinCancel').click();
  await expect(lab.locator('#labPinResultBtn')).toBeDisabled();
  expect(await visits()).toEqual([corrected]);
  expect(await frame.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id)).filter(n => n.labResult), patientId)).toEqual([]);

  // Po świadomym opuszczeniu strony nie ma cichego zapisu ani
  // ponownego powiązania starego wyniku z poprawioną wersją.
  let prompt;
  page.once('dialog', async dialog => { prompt = dialog.type(); await dialog.accept(); });
  await page.reload({waitUntil:'load'});
  expect(prompt).toBe('beforeunload');
  const restored = await shellFrame(page, 'Jednostki laboratoryjne');
  await restored.waitForFunction(() => window.VildaVault.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await expect(restored.locator('#labValue')).toHaveValue('');
  await expect(restored.locator('#labPinOverlay')).toHaveCount(0);
  expect(await restored.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id)).filter(n => n.labResult), patientId)).toEqual([]);
});

test('korekta z menu bez opuszczania Lab zatrzymuje obie rozpoczęte zakładki', async ({page}) => {
  const {frame, receipt, patientId, visit, visits} = await saveRapidPatient(page);
  const lab = await openPackageFromReceipt(page, receipt);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await frame.locator('#height').fill('109');
  await frame.locator('#height').blur();
  await expect(page.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
  await page.evaluate(() => window.VildaShell.navigate('lab'));
  await lab.locator('#labPkgComment').fill('Sam komentarz');
  await lab.locator('#labModeSingle').click();
  await wybierzBadanie(lab, 'tsh', 'TSH');
  await lab.locator('#labValue').fill('4,18');
  await expect(lab.locator('#labPinResultBtn')).toBeEnabled();
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(async () => (await visits())[0].rev).toBe(visit.rev + 1);
  await expect(lab.locator('#labVisitNotice')).toContainText('Kontekst wizyty się zmienił');
  await expect(lab.locator('#labPinResultBtn')).toBeDisabled();
  await lab.locator('#labModePackage').click();
  await expect(lab.locator('#labPkgComment')).toHaveValue('Sam komentarz');
  await expect(lab.locator('#labPkgPickerNote')).toContainText('Kontekst wizyty się zmienił');
  await expect(lab.locator('#labPkgSave')).toBeDisabled();
  expect(await frame.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id)).filter(n => n.labResult), patientId)).toEqual([]);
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
  await page.context().route(url => url.hostname !== '127.0.0.1', route => route.abort());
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
