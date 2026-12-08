import { expect, test } from '../support/test-czas.mjs';
import { devices, test as nativeTimersTest } from '@playwright/test';
import { CLEAR_ACCOUNT_PASSWORD, CLEAR_CALCULATION, CLEAR_DIALOG, CLOSE_DIALOG, CLOSE_PATIENT, clearFromMenu,
  fillValidPatient, finishOwnReceipt, holdRealSaveReturn, loadPatient, openFictionalClearAccount, openPuberty, patientState, prepareDocProUserFlow, proveStaleDebounceWindow, readyClearPage, stage,
} from '../support/clear-current-state-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { openAnonymousForm, openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { closeChromeMenu, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { createFictionalAccount, readyForPatient, renewFictionalPlan, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { emulatePhone, LANDSCAPE_SAFE_AREA } from '../support/telefon-poziomo.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

async function storedRecordAndNote(owner) {
  return owner.evaluate(async () => {
    const vault = window.VildaVault;
    const patientId = (await vault.savePatient({ version: 1, name: 'Fikcyjna Alicja Menu',
      user: { firstName: 'Alicja Menu', lastName: 'Fikcyjna', sex: 'F', age: 12, ageMonths: 0, height: 150, weight: 40 },
      puberty: { menarcheAgeYears: 11.5, gnrhaStatus: 'brak', cdgpDeclared: 'nie' },
      intake: { history: [{ ageMonths: 120, height: 140, weight: 32 }] },
    }, { dedup: false })).patientId;
    const noteId = (await vault.savePatientNote({ patientId, title: 'Fikcyjna trwała notatka',
      category: 'observation', body: 'Fikcyjna notatka zachowana po wyczyszczeniu formularza.' })).id;
    return { patientId, noteId, record: await vault.getPatient(patientId), note: await vault.getPatientNote(noteId) };
  });
}

async function expectStoredIntact(owner, stored) {
  expect(await owner.evaluate(id => window.VildaVault.getPatient(id), stored.patientId)).toEqual(stored.record);
  expect(await owner.evaluate(id => window.VildaVault.getPatientNote(id), stored.noteId)).toEqual(stored.note);
}

async function loadSavedDocProForClear(page, owner, patientId) {
  // The directory opens in Start, which was preloaded as a separate document
  // while DocPro was active. Both must have restored the same fictional account.
  const accountId = await owner.evaluate(() => window.VildaVault.getCurrentUser().userId);
  const start = await shellFrame(page);
  await readyForPatient(start, { pro: true });
  await expect.poll(() => start.evaluate(() => ({
    account: window.VildaVault.getCurrentUser()?.userId,
    access: window.VildaProAccess.hasAccess(), gabinet: window.VildaHomeGabinet?.isAvailable(),
  }))).toEqual({ account: accountId, access: true, gabinet: true });
  // Use the same patient-card -> load-choice -> Restore action as the doctor.
  // A nested restore inside the pick publication runs before the accepted
  // operation completes and is deliberately refused by the production guard.
  const dialogs = [];
  const unexpectedDialog = async dialog => {
    dialogs.push({ type: dialog.type(), message: dialog.message() });
    await dialog.dismiss();
  };
  page.on('dialog', unexpectedDialog);
  try {
    await loadPatient(owner, patientId, 'restore');
    await expect.poll(() => owner.evaluate(() => {
      const decision = window.VildaSaveStatusIndicator.getCurrentDecision();
      return { patientId: sessionStorage.getItem('vildaCurrentPatientId'), panelOwner: window.VildaPanelPacjent.wlasciciel(),
        ready: decision.ready, state: decision.state,
        model: Object.fromEntries(['height', 'weight', 'age', 'ageMonths', 'sex', 'name',
          'pubertyMenarcheAge', 'pubertyGnrhaStatus', 'pubertyCdgp'].map(id => [id, document.getElementById(id).value])) };
    })).toEqual({ patientId, panelOwner: patientId, ready: true, state: 'saved',
      model: { height: '150', weight: '40', age: '12', ageMonths: '0', sex: 'F', name: 'Fikcyjna Alicja Menu',
        pubertyMenarcheAge: '11.5', pubertyGnrhaStatus: 'brak', pubertyCdgp: 'nie' } });
    expect(dialogs).toEqual([]);
  } finally {
    page.off('dialog', unexpectedDialog);
  }
}

for (const item of [
  { name: 'desktop Start', path: '/index.html', width: 1440 },
  { name: 'phone shell DocPro', path: '/docpro.html', width: 390, shell: true },
  { name: 'desktop standalone DocPro', path: '/docpro.html', width: 1440 },
]) test(`${item.name}: the real menu clear resets the working form and retains the entire saved record and note`, async ({ page, context }) => {
  const { owner } = await openFictionalClearAccount(page, context, item);
  const stored = await storedRecordAndNote(owner);
  if (item.shell && item.path === '/docpro.html') {
    await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
    await loadSavedDocProForClear(page, owner, stored.patientId);
    await expect(page).toHaveURL(/\/app\.html#\/docpro$/u);
  }
  else await loadPatient(owner, stored.patientId, 'restore');
  await expect(owner.locator('#height')).toHaveValue('150');
  if (item.path === '/docpro.html' && !item.shell) {
    // Zamknięcie pacjenta w samodzielnym DocPro przechodzi na index.html: pełna nawigacja, ponowne logowanie (#1217).
    await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
      await clearFromMenu(page, CLOSE_PATIENT);
      await page.waitForURL(/\/index\.html#gabinet$/u, { waitUntil: 'load' });
    });
    // The fictional plan of this document follows the new sign-in (the start of the document preceded it).
    await renewFictionalPlan(page);
    await readyClearPage(page);
  } else await clearFromMenu(page, CLOSE_PATIENT);
  const home = item.shell ? await shellFrame(page) : page;
  await expect(home.locator('[data-vhome-screen="office"]')).toBeVisible();
  await expect(owner.getByRole('dialog', { name: CLOSE_DIALOG })).toHaveCount(0);
  await expect(owner.locator('#height')).toHaveValue('');
  await expect.poll(() => owner.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('hidden');
  await expectStoredIntact(owner, stored);
  if (item.shell) {
    await expect(page.locator('[data-vilda-chrome-drawer]')).toBeHidden();
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
    await expect.poll(() => owner.evaluate(() => {
      const decision = window.VildaSaveStatusIndicator.getCurrentDecision();
      return { ready: decision.ready, state: decision.state, reference: window.VildaSaveStatusIndicator.getReferenceFingerprint(),
        panelOwner: window.VildaPanelPacjent.wlasciciel(), stale: window.VildaPanelPacjent.nieaktualny() };
    })).toEqual({ ready: true, state: 'hidden', reference: null, panelOwner: null, stale: false });
  }
});

test('zamknięcie karty w DocPro po wejściu z Bazy otwiera Gabinet bez przywrócenia karty przez Wstecz', async ({ page }) => {
  test.setTimeout(240_000);
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const stored = await storedRecordAndNote(start);
  await openPatientOverview(start, stored.patientId);
  const marker = await start.evaluate(() => history.state?.vildaHomeDialog);
  expect(marker).toBeTruthy();
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="docpro.html"]:visible').click();
  const docpro = await shellFrame(page, 'DocPro');
  await prepareDocProUserFlow(docpro);
  await expect(docpro.locator('#height')).toHaveValue('150');
  await expect(page).toHaveURL(/#\/docpro$/u);
  await clearFromMenu(page, CLOSE_PATIENT);
  await expect(docpro.locator('#height')).toHaveValue('');
  await docpro.waitForFunction(() => !sessionStorage.getItem('vildaCurrentPatientId') &&
    !window.VildaPersistence.isClearInProgress());
  await expect(page).toHaveURL(/#\/start$/u);
  await expect(start.locator('[data-vhome-screen="office"]')).toBeVisible();
  // Closing from DocPro must retire the old chart's Back entry in Start.
  await start.waitForFunction(token => !sessionStorage.getItem('vildaCurrentPatientId') &&
    !history.state?.vildaHomeDialogStack?.tokens?.includes(token), marker);
  await expectStoredIntact(start, stored);
  await expect(page).toHaveURL(/#\/start$/u);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
});

for (const shell of [false, true]) test(`${shell ? 'shell phone' : 'standalone phone'}: the menu uses current live input before autosave, preserving Cancel and explicitly discarding new data`, async ({ page, context }) => {
  const { owner } = await openFictionalClearAccount(page, context, { width: 390, shell });
  await openAnonymousForm(owner);
  await openPuberty(owner, 'M');
  const editor = owner.getByRole('dialog', { name: 'Dane pokwitaniowe', exact: true });
  const workspace = await editor.isVisible();
  if (workspace) await editor.locator('[data-puberty-select-axis="G"]').selectOption('3');
  await owner.evaluate(() => window.__clearDebounceProbe.arm());
  if (workspace) await editor.getByRole('button', { name: 'Zastosuj dane pokwitaniowe', exact: true }).click();
  else await stage(owner, 'G', 3).click();
  await proveStaleDebounceWindow(owner, 'puberty300', shell ? 'current-shell' : 'stale');
  const before = await patientState(owner);
  await clearFromMenu(page, CLEAR_CALCULATION);
  const dialog = owner.getByRole('dialog', { name: CLEAR_DIALOG });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  expect(await patientState(owner)).toEqual(before);
  await clearFromMenu(page, CLEAR_CALCULATION);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Odrzuć dane i wyczyść', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(stage(owner, 'G', 3)).not.toHaveAttribute('aria-pressed', 'true');
  await owner.evaluate(() => window.__clearDebounceProbe.release());
  await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('hidden');
});

for (const mode of ['new', 'existing', 'homonymous']) test(`menu Save and Clear waits for its own durable save (${mode} patient)`, async ({ page, context }) => {
  const existing = mode === 'existing';
  const { owner } = await openFictionalClearAccount(page, context);
  let stored;
  if (existing) {
    stored = await storedRecordAndNote(owner);
    await loadPatient(owner, stored.patientId, 'restore');
    await owner.locator('#height').fill('151');
  } else {
    if (mode === 'homonymous') stored = await storedRecordAndNote(owner);
    await openAnonymousForm(owner);
    await owner.locator('#sex').selectOption('F');
    await fillValidPatient(owner, stored ? 'Alicja Menu' : 'Alicja Menu Zapis');
  }
  await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe(existing ? 'dirty' : 'new_patient');
  await holdRealSaveReturn(owner);
  await clearFromMenu(page, existing ? CLOSE_PATIENT : CLEAR_CALCULATION);
  const dialog = owner.getByRole('dialog', { name: existing ? CLOSE_DIALOG : CLEAR_DIALOG });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: existing ? 'Zapisz i zamknij' : 'Zapisz nowego i wyczyść', exact: true }).click();
  if (mode === 'homonymous') {
    const matches = owner.getByRole('dialog', { name: 'Pacjent o tym samym imieniu i nazwisku' });
    await expect(matches).toBeVisible();
    await matches.getByRole('button', { name: /Alicja Menu/u }).click();
  }
  await owner.waitForFunction(() => window.__clearSaveProbe.pending);
  await expect(owner.locator('#height')).toHaveValue(existing ? '151' : '150');
  expect(await owner.evaluate(() => window.__clearSaveProbe.actualClears)).toBe(0);
  const id = await owner.evaluate(() => window.__clearSaveProbe.savedId);
  const record = await owner.evaluate(id => window.VildaVault.getPatient(id), id);
  if (mode === 'homonymous') expect(id).toBe(stored.patientId);
  const snapshot = await owner.evaluate(id => window.VildaVault.getLatestSnapshot(id), id);
  expect(snapshot.snapshotId).toBe(await owner.evaluate(() => window.__clearSaveProbe.snapshotId));
  expect(snapshot.payload.user).toMatchObject({height:existing ? 151 : 150, weight:40});
  await finishOwnReceipt(owner);
  await expect(dialog).toHaveCount(0);
  await expect(owner.locator('#height')).toHaveValue('');
  expect(await owner.evaluate(() => window.__clearSaveProbe.actualClears)).toBe(1);
  expect(await owner.evaluate(id => window.VildaVault.getPatient(id), id)).toEqual(record);
  if (stored) expect(await owner.evaluate(id => window.VildaVault.getPatientNote(id), stored.noteId)).toEqual(stored.note);
});

test('save and clear returns to the missing required field in the current rapid intake', async ({page, context}) => {
  const {owner} = await openFictionalClearAccount(page, context);
  await openAnonymousForm(owner);
  await owner.locator('#lastName').fill('Fikcyjna');
  await clearFromMenu(page, CLEAR_CALCULATION);
  const dialog = owner.getByRole('dialog', {name:CLEAR_DIALOG});
  await dialog.getByRole('button', {name:'Zapisz nowego i wyczyść', exact:true}).click();
  await expect(dialog).toBeHidden();
  await expect(owner.locator('#firstName')).toBeFocused();
  await expect(owner.locator('#lastName')).toHaveValue('Fikcyjna');
  expect(await owner.evaluate(() => window.VildaVault.listPatients())).toHaveLength(0);
});

test('Baza and Notatnik protect the retained form while the patient overview and analysis allow closing the card', async ({ page, context }) => {
  const { owner } = await openFictionalClearAccount(page, context, { shell: true });
  const stored = await storedRecordAndNote(owner);
  await loadPatient(owner, stored.patientId, 'restore');
  let menu = await visibleChromeMenu(page);
  await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  await expect(owner.locator('.vilda-patient-database')).toBeVisible();
  await expect(menu.locator('[data-menu-clear]')).toBeDisabled();
  await expect(menu.locator('[data-menu-clear]')).toHaveAttribute('aria-disabled', 'true');
  await menu.locator('[data-menu-clear]').evaluate(button => button.click());
  await expect(owner.locator('#height')).toHaveValue('150');
  await owner.locator('.pt-home').click();
  await expect(menu.locator('[data-menu-clear]')).toBeEnabled();
  await openPatientOverview(owner, stored.patientId);
  const card = owner.getByRole('tabpanel', { name: 'Przegląd', exact:true });
  await expect(card).toBeVisible();
  await expect(owner.locator('#height')).toHaveValue('150');
  await clearFromMenu(page, CLOSE_PATIENT);
  await expect(owner.locator('[data-vhome-screen="office"]')).toBeVisible();
  expect(await owner.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await expectStoredIntact(owner, stored);
  await openPatientOverview(owner, stored.patientId);
  await owner.getByRole('tab', {name:'Analiza', exact:true}).click();
  await expect(card).toBeHidden();
  await expect(menu.locator('[data-menu-clear]')).toBeEnabled();
  await menu.getByRole('link', { name: 'Notatnik', exact: true }).click();
  await expect(page).toHaveURL(/\/app\.html#\/notatki$/u);
  menu = await visibleChromeMenu(page);
  await expect(menu.locator('[data-menu-clear]')).toBeDisabled();
  await menu.locator('[data-menu-clear]').evaluate(button => button.click());
  await expect(owner.locator('#height')).toHaveValue('150');
  await expectStoredIntact(owner, stored);
});

test('a delayed Save and Clear cannot clear a different active clinical pane', async ({ page, context }) => {
  const { owner } = await openFictionalClearAccount(page, context, { shell: true });
  const stored = await storedRecordAndNote(owner);
  await loadPatient(owner, stored.patientId, 'restore');
  await owner.locator('#height').fill('151');
  await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('dirty');
  await holdRealSaveReturn(owner);
  await clearFromMenu(page, CLOSE_PATIENT);
  const dialog = owner.getByRole('dialog', { name: CLOSE_DIALOG });
  await dialog.getByRole('button', { name: 'Zapisz i zamknij', exact: true }).click();
  await owner.waitForFunction(() => window.__clearSaveProbe.pending);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await shellFrame(page, 'DocPro');
  await prepareDocProUserFlow(docpro);
  await docpro.locator('#height').fill('161');
  await finishOwnReceipt(owner);
  await expect(dialog).toHaveCount(0);
  expect(await owner.evaluate(() => window.__clearSaveProbe.actualClears)).toBe(0);
  await expect(docpro.locator('#height')).toHaveValue('161');
});

nativeTimersTest('Klirens menu asks like Start/DocPro before clearing the patient and retains saved documentation', async ({ page, context }) => {
  // Closing standalone Klirens loads another physical document. Its restoration
  // and the next patient selection must run on the new page's native frames.
  const { owner } = await openFictionalClearAccount(page, context);
  const stored = await storedRecordAndNote(owner);
  await loadPatient(owner, stored.patientId, 'restore');
  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, () => page.goto('/kalkulator-klirens.html', { waitUntil: 'load' }));
  await readyClearPage(page);
  await expect(page.locator('#height')).toHaveValue('150');
  await page.evaluate(() => window.ClcrUiWorkflow.selectFormula('ckid_u25'));
  await expect(page.locator('#formulaPicker')).toHaveValue('ckid_u25');
  const height = page.locator('#height');
  if (!await height.isVisible()) await page.locator('#clcrIdentityBar [data-ident-act="toggle"]').click();
  await expect(height).toBeVisible();
  // P-KLIRENS-WYCZYSC (owner decision 2026-11-12): the menu ends the work with the
  // patient on every page, so an unsaved general field and an unsaved Klirens
  // calculation now meet the same guard as Start/DocPro.
  await page.locator('#height').fill('151');
  await page.locator('#Scr').fill('0.6');
  // Closing the patient navigates away from Klirens. Observe the actual outgoing
  // form when the browser retires it, including the synthetic scope-limited click.
  await page.evaluate(() => addEventListener('pagehide', () => {
    sessionStorage.setItem('testClosedKlirens', JSON.stringify({
      height: document.getElementById('height').value, creatinine: document.getElementById('Scr').value,
      clicks: window.__clearTrustedClicks,
    }));
  }, {once:true}));
  await clearFromMenu(page, CLOSE_PATIENT);
  const guard = page.getByRole('dialog', { name: CLOSE_DIALOG });
  await expect(guard).toHaveCount(1);
  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
    await guard.getByRole('button', { name: 'Odrzuć niezapisane zmiany i zamknij', exact: true }).click();
    await page.waitForURL(/\/index\.html#gabinet$/u, {waitUntil:'load'});
  });
  await renewFictionalPlan(page);
  await useSavedFixturePlan(page);
  await expect(page.locator('[data-vhome-screen="office"]')).toBeVisible();
  await readyClearPage(page);
  const closed = await page.evaluate(() => JSON.parse(sessionStorage.getItem('testClosedKlirens')));
  expect(closed.height).toBe('');
  expect(closed.creatinine).toBe('');
  expect(closed.clicks).toContainEqual({ id: 'clearBtn', trusted: false });
  await expect(page.locator('#height')).toHaveValue('');
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await expectStoredIntact(page, stored);
  const office = page.locator('#vhomeGabinetStart');
  await office.getByRole('searchbox').fill('Alicja');
  await office.getByRole('button', {name:'Fikcyjna Alicja Menu', exact:true}).click();
  await expect(page.locator('#vhomeGabinetHeader')).toContainText('Alicja');
  await expect(page.locator('#height')).toHaveValue('150');
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(stored.patientId);
  await expectStoredIntact(page, stored);
});

test('the unified patient actions keep the two existing widths and a separate full-width Clear across desktop and drawer layouts', async ({ page, context }, info) => {
  const { owner } = await openFictionalClearAccount(page, context);
  const stored = await storedRecordAndNote(owner);
  await loadPatient(owner, stored.patientId, 'restore');
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 1280, height: 1000 },
    { width: 320, height: 740 }, { width: 390, height: 852 }, { width: 860, height: 1000 },
    { width: 844, height: 390 }, { width: 760, height: 360 }]) await test.step(`${viewport.width}×${viewport.height}`, async () => {
    await closeChromeMenu(page);
    await page.setViewportSize(viewport);
    const menu = await visibleChromeMenu(page);
    const database = menu.getByRole('button', { name: 'Baza pacjentów', exact: true });
    await expect(database).toHaveCSS('box-shadow', 'none');
    await expect(database).toHaveCSS('backdrop-filter', 'none');
    const clearAction = menu.locator('[data-menu-clear]');
    await clearAction.scrollIntoViewIfNeeded();
    await expect(clearAction).toBeInViewport({ ratio: 1 });
    await expect(menu.locator('.chrome-menu-footer')).toBeInViewport({ ratio: 1 });
    await expect(menu.locator('[data-menu-patient-name]')).toHaveCSS('font-size', '16px');
    const labels = menu.locator('.chrome-menu-patient-copy small,.chrome-menu-save,.chrome-menu-documents,[data-menu-clear]');
    // P-WIZYTA-ZMIANA-PACJENTA: pod nazwiskiem doszła linia z wiekiem i datą urodzenia (też 14px).
    await expect(labels).toHaveCount(5);
    for (const label of await labels.all()) await expect(label).toHaveCSS('font-size', '14px');
    const nav = menu.getByRole('link', { name: 'Start', exact: true });
    await expect(nav).toHaveCSS('font-size', '14px');
    const buttons = await menu.locator('.chrome-menu-save,.chrome-menu-documents,[data-menu-clear]').evaluateAll(nodes => nodes.map(node => {
      const r = node.getBoundingClientRect(), style = getComputedStyle(node);
      return { x: r.x, y: r.y, width: r.width, height: r.height, radius: style.borderRadius,
        family: style.fontFamily, font: style.fontSize };
    }));
    expect(buttons).toHaveLength(3);
    const [save, documents, clear] = buttons;
    expect(save.width).toBeCloseTo(documents.width, 0);
    expect(save.y).toBeCloseTo(documents.y, 0);
    expect(clear.y).toBeGreaterThanOrEqual(save.y + save.height);
    expect(clear.x).toBeCloseTo(save.x, 0);
    expect(clear.x + clear.width).toBeCloseTo(documents.x + documents.width, 0);
    for (const button of buttons) {
      expect(button.height).toBe(44);
      expect(button.family).toBe(save.family);
      expect(button.radius).toBe(save.radius);
    }
    const clipped = await menu.locator('.chrome-menu-save,.chrome-menu-documents,[data-menu-clear]').evaluateAll(nodes =>
      nodes.filter(node => node.scrollWidth > node.clientWidth).map(node => ({
        label: node.textContent.trim(), used: node.scrollWidth, available: node.clientWidth
      })));
    expect(clipped, `each actual action label fits at ${viewport.width}×${viewport.height}`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    if (viewport.width === 1440 || viewport.width === 390 || viewport.width === 760) {
      if (viewport.height < 500) {
        await menu.getByRole('link', { name: 'Wiedza', exact: true }).scrollIntoViewIfNeeded();
        await expect(menu.locator('.chrome-menu-footer')).toBeInViewport({ ratio: 1 });
      }
      const image = info.outputPath(`sidebar-${viewport.width}x${viewport.height}.png`);
      await page.screenshot({ path: image, animations: 'disabled' });
      await info.attach(`sidebar-${viewport.width}x${viewport.height}`, { path: image, contentType: 'image/png' });
    }
  });
});

test.describe('physical phone sidebar actions', () => {
  const phone = devices['iPhone 15 Pro'];
  test.use({ userAgent: phone.userAgent, deviceScaleFactor: phone.deviceScaleFactor,
    isMobile: true, hasTouch: true, screen: { width: 390, height: 844 },
    viewport: { width: 390, height: 844 } });

  test('real orientation keeps a full-width Clear and pinned account reachable at 844×390 and 760×360', async ({ page, context }, info) => {
    await emulatePhone(page, { width: 390, height: 844 });
    const { owner } = await openFictionalClearAccount(page, context, { width: 390 });
    await emulatePhone(page, { width: 390, height: 844 });
    const stored = await storedRecordAndNote(owner);
    await loadPatient(owner, stored.patientId, 'restore');
    await expect(page.locator('html')).toHaveClass(/\bvilda-phone\b/);
    for (const size of [{ width: 844, height: 390 }, { width: 760, height: 360 }]) {
      await closeChromeMenu(page);
      await emulatePhone(page, size);
      await expect(page.locator('html')).toHaveClass(/\bvilda-phone\b/);
      await expect(page.locator('html')).toHaveClass(/\bvilda-phone-landscape\b/);
      const menu = await visibleChromeMenu(page);
      const panel = page.locator('[data-vilda-chrome-drawer] .chrome-drawer-panel');
      await expect(panel).toHaveCSS('transform', 'none');
      const availableWidth = size.width - LANDSCAPE_SAFE_AREA.left - LANDSCAPE_SAFE_AREA.right - 16;
      await expect.poll(async () => (await panel.boundingBox()).width).toBe(Math.min(620, availableWidth));
      const clear = menu.locator('[data-menu-clear]'), footer = menu.locator('.chrome-menu-footer');
      await expect(clear).toBeEnabled();
      await clear.scrollIntoViewIfNeeded();
      await expect(clear).toBeInViewport({ ratio: 1 });
      await expect(footer).toBeInViewport({ ratio: 1 });
      const [save, documents, reset] = await menu.locator('.chrome-menu-save,.chrome-menu-documents,[data-menu-clear]').evaluateAll(nodes => nodes.map(node => {
        const { x, y, width, height } = node.getBoundingClientRect(); return { x, y, width, height };
      }));
      expect(reset.height).toBeGreaterThanOrEqual(44);
      expect(reset.y).toBeGreaterThanOrEqual(save.y + save.height);
      expect(reset.x).toBeCloseTo(save.x, 0);
      expect(reset.x + reset.width).toBeCloseTo(documents.x + documents.width, 0);
      const pinned = await footer.boundingBox();
      const knowledge = menu.getByRole('link', { name: 'Wiedza', exact: true });
      await knowledge.scrollIntoViewIfNeeded();
      await expect(knowledge).toBeInViewport({ ratio: 1 });
      await expect(footer).toBeInViewport({ ratio: 1 });
      expect(await footer.boundingBox(), 'the account footer stays in place while destinations scroll').toEqual(pinned);
      const image = info.outputPath(`sidebar-phone-landscape-${size.width}x${size.height}.png`);
      await page.screenshot({ path: image, animations: 'disabled' });
      await info.attach(`sidebar-phone-landscape-${size.width}x${size.height}`, { path: image, contentType: 'image/png' });
    }
  });
});
