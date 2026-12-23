import { devices, expect, test } from '@playwright/test';
import { loadPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { holdRealSaveReturn, prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

test.use({
  reducedMotion: 'reduce', serviceWorkers: 'block',
  trace: { mode: 'retain-on-failure', snapshots: false, screenshots: false, sources: true },
});
test.setTimeout(120_000);

async function navigate(page, path, title) {
  const menu = await visibleChromeMenu(page);
  const link = menu.locator(`a[href="${path}"]`);
  if (!await link.isVisible()) await menu.locator('.chrome-menu-calculators-toggle').click();
  await link.click();
  if (path === 'steroidy.html') {
    // Embedded reference pages use the session bridge without loading the vault.
    const pane = page.locator(`iframe.app-pane[title="${title}"]`);
    await expect(pane).toBeVisible();
    const panel = await (await pane.elementHandle()).contentFrame();
    await panel.waitForFunction(() => document.readyState === 'complete' &&
      window.VildaSession?.hasSessionKey() && window.VildaSession.isLoggedIn());
    return panel;
  }
  const panel = await shellFrame(page, title);
  await expect(page.locator(`iframe.app-pane[title="${title}"]`)).toBeVisible();
  await panel.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault.isUnlocked());
  return panel;
}

async function begin(page, choice) {
  const { frame, ids } = await prepareGabinet(page);
  if (choice === 'historical') {
    const earlierId = await frame.evaluate(async id => {
      const vault = window.VildaVault;
      const [earlier] = await vault.getPatientVisits(id);
      const newer = structuredClone(earlier.payload);
      newer.visit = window.VildaVisitContext.create({ patientId: id, clinicalDateISO: '2026-10-16' });
      newer.user = { ...newer.user, measuredAtISO: '2026-10-16', weight: 58, height: 160 };
      await vault.savePatient(newer, { patientId: id, dedup: false });
      return earlier.visitId;
    }, ids.a);
    await openPatientOverview(frame, ids.a);
    await openVisitAnalysis(frame, 'restore', earlierId);
  } else {
    await loadPatient(frame, ids.a, choice);
  }
  const encounter = () => frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  const rows = () => frame.evaluate(async ids => ({
    a: await window.VildaVault.getPatientVisits(ids.a),
    b: await window.VildaVault.getPatientVisits(ids.b),
  }), ids);
  const { visitId } = await encounter();
  expect(visitId).toBeTruthy();
  return { frame, ids, encounter, rows, visitId, before: await rows() };
}

test('Ctrl+S z Notatnika po przejściu przez Terminarz zapisuje edycję dokładnie raz', async ({ page }) => {
  const { frame, ids, rows, encounter, visitId, before } = await begin(page, 'restore');
  const save = page.locator('#saveDataBtnSidebar');
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await frame.locator('#height').fill('162');
  await frame.locator('#height').blur();
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  await navigate(page, 'terminarz.html', 'Terminarz');
  expect(await frame.evaluate(() => window.VildaPersistence.readMainSession())).toMatchObject({
    visit: { patientId: ids.a, visitId }, user: { height: 162 },
  });
  await expect(save).toBeEnabled();
  const notes = await navigate(page, 'notatki.html', 'Notatnik');
  await expect(save).toBeEnabled();
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  expect(await rows()).toEqual(before);

  // Wstrzymujemy wyłącznie powrót potwierdzenia po rzeczywistym zapisie do sejfu.
  await holdRealSaveReturn(frame);
  await notes.locator('body').press('Control+s');
  await frame.waitForFunction(() => window.__clearSaveProbe.pending, null, { timeout: 15_000 });
  try {
    await expect(status).toHaveAttribute('data-save-state', 'saving');
    await expect(save).toBeDisabled();
    await notes.locator('body').press('Meta+s');
  } finally {
    await frame.evaluate(() => window.__clearSaveProbe.release());
  }
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  await expect(page).toHaveURL(/#\/notatki$/);
  await expect(page.locator('iframe.app-pane[title="Notatnik"]')).toBeVisible();
  const after = await rows();
  expect(after.b).toEqual(before.b);
  expect(after.a).toHaveLength(1);
  const { snapshotId, rev } = before.a[0];
  expect(after.a[0]).toMatchObject({
    patientId: ids.a, snapshotId, visitId, rev: rev + 1,
    payload: { user: { firstName: 'Antoni', height: 162, weight: 46 } },
  });
  await expect.poll(encounter).toMatchObject({ visitId, mode: 'edit', revision: rev + 1, busy: false });
});

async function resumeAfterConfirmation(page, viaDocPro) {
  if (viaDocPro) test.setTimeout(240_000);
  const { frame, ids, rows, encounter, visitId, before } = await begin(page, 'restore');
  const { snapshotId, rev } = before.a[0];
  const save = page.locator('#saveDataBtnSidebar');
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await frame.locator('#weight').fill('50');
  await frame.locator('#weight').blur();
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  await navigate(page, 'notatki.html', 'Notatnik');
  await holdRealSaveReturn(frame);
  await save.click();
  await frame.waitForFunction(() => window.__clearSaveProbe.pending);
  try {
    if (viaDocPro) {
      const docpro = await navigate(page, 'docpro.html', 'DocPro');
      // Nowy dokument DocPro potwierdza fikcyjny plan PRO. Od #1362 szkic wizyty
      // odtwarza się dopiero po ustaleniu planu, a ramka powłoki nie dostaje go sama.
      await useSavedFixturePlan(docpro);
      await expect(docpro.locator('#weight')).toHaveValue('50');
    }
    await navigate(page, 'terminarz.html', 'Terminarz');
    expect((await rows()).a[0]).toMatchObject({
      patientId: ids.a, snapshotId, visitId, rev: rev + 1, payload: { user: { weight: 50 } },
    });
    await expect(save).toHaveAttribute('aria-disabled', 'true');
  } finally {
    await frame.evaluate(() => window.__clearSaveProbe.release());
  }
  await expect.poll(encounter, {timeout: 30_000}).toMatchObject({ visitId, mode: 'edit', revision: rev + 1, busy: false });
  await expect(page).toHaveURL(/#\/terminarz$/);
  await page.locator('aside.sidebar-v2 [data-menu-visit-return]').click();
  await expect(frame.locator('#weight')).toHaveValue('50');
  await frame.locator('#weight').fill('55');
  await frame.locator('#weight').blur();
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  await save.click();
  await expect.poll(encounter, {timeout: 30_000}).toMatchObject({ visitId, mode: 'edit', revision: rev + 2, busy: false });
  const after = await rows();
  expect(after.a).toHaveLength(1);
  expect(after.a[0]).toMatchObject({
    patientId: ids.a, snapshotId, visitId, rev: rev + 2, payload: { user: { weight: 55 } },
  });
  expect(after.b).toEqual(before.b);
}

test('potwierdzenie z Notatnika po przejściu do Terminarza pozwala poprawić tę samą wizytę',
  async ({page}) => resumeAfterConfirmation(page, false));
test('potwierdzenie z Notatnika po przejściu przez DocPro do Terminarza pozwala poprawić tę samą wizytę',
  async ({page}) => resumeAfterConfirmation(page, true));

test('DocPro → Steroidy — korekta masy zachowuje datę starszej wizyty i pomiaru', async ({ page }) => {
  const { ids, rows, encounter, visitId, before } = await begin(page, 'historical');
  const [newer, earlier] = before.a;
  expect(newer.clinicalDateISO).toBe('2026-10-16');
  expect(earlier).toMatchObject({
    visitId, clinicalDateISO: '2026-06-17', payload: { user: { weight: 46, measuredAtISO: '2026-06-17' } },
  });
  const docpro = await navigate(page, 'docpro.html', 'DocPro');
  await prepareDocProUserFlow(docpro);
  const weight = docpro.locator('#weight');
  await expect(weight).toHaveValue('46');
  await weight.fill('47');
  await weight.blur();
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  await navigate(page, 'steroidy.html', 'Steroidy');
  expect(await docpro.evaluate(() => window.VildaPersistence.readMainSession())).toMatchObject({
    visit: { patientId: ids.a, visitId }, user: { weight: 47 },
  });
  expect(await rows()).toEqual(before);
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(encounter, { timeout: 15_000 }).toMatchObject({
    visitId, mode: 'edit', revision: earlier.rev + 1, busy: false,
  });
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  await expect(page).toHaveURL(/#\/steroidy$/);
  const after = await rows();
  expect(after.b).toEqual(before.b);
  expect(after.a).toHaveLength(2);
  expect(after.a[0]).toEqual(newer);
  expect(after.a[1]).toMatchObject({
    patientId: ids.a, visitId, snapshotId: earlier.snapshotId, rev: earlier.rev + 1,
    clinicalDateISO: earlier.clinicalDateISO,
    payload: {
      visit: { visitId, clinicalDateISO: earlier.clinicalDateISO },
      user: { weight: 47, measuredAtISO: earlier.payload.user.measuredAtISO },
    },
  });
});

test('DocPro po powrocie z narzędzi zapisuje zmianę ze Startu bez ponownego wpisywania danych', async ({ page }) => {
  const { frame, rows, visitId, before } = await begin(page, 'restore');
  const docpro = await navigate(page, 'docpro.html', 'DocPro');
  await prepareDocProUserFlow(docpro);
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit');
  await navigate(page, 'index.html', 'Start');
  await (await visibleChromeMenu(page)).locator('[data-menu-patient-card]').click();
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', {name:'Analiza', exact:true}).click();
  await frame.locator('#weight').fill('52');
  await frame.locator('#weight').blur();
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  await navigate(page, 'notatki.html', 'Notatnik');
  const returned = await navigate(page, 'docpro.html', 'DocPro');
  await expect(returned.locator('#weight')).toHaveValue('52');
  await expect(returned.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit');
  const save = page.locator('#saveDataBtnSidebar');
  await expect(save).toBeEnabled();
  expect(await rows()).toEqual(before);
  await save.click();
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  const after = await rows();
  expect(after.a).toMatchObject([{visitId, rev: before.a[0].rev + 1, payload: {user: {weight: 52}}}]);
  expect(after.b).toEqual(before.b);
});

test('Klirens bez własnego pomiaru pokazuje potwierdzenie zapisu wizyty', async ({ page }) => {
  const { frame, rows, visitId, before } = await begin(page, 'restore');
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await frame.locator('#weight').fill('51');
  await frame.locator('#weight').blur();
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  const klirens = await navigate(page, 'kalkulator-klirens.html', 'Kalkulator klirensu');
  // Nowy dokument Klirensu potwierdza fikcyjny plan PRO. Od #1362 zapis czeka na ustalenie
  // planu (getSaveReadiness: growth-plan-pending), a ramka powłoki nie dostaje go sama.
  await useSavedFixturePlan(klirens);
  await page.locator('#saveDataBtnSidebar').click();
  await expect(status).toHaveAttribute('data-save-state', 'saved', {timeout: 15_000});
  await expect(page).toHaveURL(/#\/klirens$/);
  const documents = page.locator('aside.sidebar-v2 #patientDocumentsBtnSidebar');
  await expect(documents).not.toHaveAttribute('aria-disabled', 'true');
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  const after = await rows();
  expect(after.b).toEqual(before.b);
  expect(after.a).toMatchObject([{
    visitId, snapshotId: before.a[0].snapshotId, rev: before.a[0].rev + 1,
    payload: { user: { weight: 51 } },
  }]);
});

test.describe('telefon', () => {
  const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'];
  test.use(iphone);

  test('DocPro → Jednostki lab. — nagłówek zapisuje nową wizytę bez otwierania menu', async ({ page }) => {
    const { frame, ids, rows, encounter, visitId, before } = await begin(page, 'new');
    const docpro = await navigate(page, 'docpro.html', 'DocPro');
    await prepareDocProUserFlow(docpro);
    await docpro.locator('#height').fill('161');
    await docpro.locator('#weight').fill('49');
    await docpro.locator('#weight').blur();
    await expect.poll(() => docpro.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('dirty');
    await navigate(page, 'przelicznik-jednostek.html', 'Jednostki laboratoryjne');
    const save = page.locator('[data-header-menu-save]');
    await expect(page.locator('[data-vilda-chrome-drawer]')).toBeHidden();
    await expect(save).toBeInViewport();
    await expect(save).toBeEnabled();
    expect(await rows()).toEqual(before);
    await save.click();
    await expect.poll(encounter).toMatchObject({ visitId, busy: false, snapshotId: expect.any(String) });
    await expect(page).toHaveURL(/#\/lab$/);
    await expect(page.locator('iframe.app-pane[title="Jednostki laboratoryjne"]')).toBeVisible();
    await expect(page.locator('[data-vilda-chrome-drawer]')).toBeHidden();
    const after = await rows();
    expect(after.b).toEqual(before.b);
    expect(after.a.filter(row => row.visitId !== visitId)).toEqual(before.a);
    expect(after.a).toHaveLength(before.a.length + 1);
    expect(after.a.find(row => row.visitId === visitId)).toMatchObject({
      patientId: ids.a, rev: 0, payload: { user: { firstName: 'Antoni', height: 161, weight: 49 } },
    });
    expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
  });
});

test('zmiana pacjenta między wyświetleniem aktywnego przycisku i kliknięciem blokuje zapis', async ({ page }) => {
  const { frame, ids, rows, before } = await begin(page, 'restore');
  await frame.locator('#weight').fill('47');
  await frame.locator('#weight').blur();
  await expect(page.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
  const calendar = await navigate(page, 'terminarz.html', 'Terminarz');
  const save = page.locator('#saveDataBtnSidebar');
  await expect(save).toBeEnabled();
  // Otwarty edytor terminu ma oddzielną decyzję o zapisie.
  await calendar.locator('#tzAddBtn').click();
  await calendar.locator('#tzNtSearch').press('Control+s');
  await expect(calendar.locator('#tzNewTermOverlay')).toBeVisible();
  expect(await rows()).toEqual(before);
  await calendar.locator('#tzNtCancel').click();
  await expect(calendar.locator('#tzNewTermOverlay')).toBeHidden();
  await expect(save).toBeEnabled();

  // Zmiana identyfikatora trafia pomiędzy odświeżenie menu a obsługę prawdziwego kliknięcia.
  await page.evaluate(id => window.addEventListener('click', () => {
    sessionStorage.setItem('vildaCurrentPatientId', id);
  }, { once: true, capture: true }), ids.b);
  await save.click();
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.b);
  await calendar.locator('body').press('Control+s');
  await expect(save).toBeDisabled();
  expect(await rows()).toEqual(before);
  await expect(page).toHaveURL(/#\/terminarz$/);
});

for (const changed of [false, true]) {
  test(changed
    ? 'pierwszy zapis z menu odmawia po korekcie profilu na innej karcie'
    : 'pierwszy zapis z menu po F5 korzysta z potwierdzonej wersji kartoteki', async ({ page }) => {
    const { frame, ids, visitId, before } = await begin(page, 'new');
    await frame.locator('#height').fill('161');
    await frame.locator('#weight').fill('49');
    await frame.locator('#weight').blur();
    const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
    await expect(status).toHaveAttribute('data-save-state', 'dirty');
    if (changed) {
      // The vault is shared with the host. A profile correction does not
      // advance the snapshot on which the unsaved visit is based.
      await page.evaluate(async patientId => {
        const vault = window.VildaVault;
        const { profile } = await vault.getPatient(patientId);
        const data = structuredClone(profile.data);
        data.user.firstName = 'Adam';
        await vault.savePatientProfile({ patientId, expectedRevisionId:profile.revisionId, data });
      }, ids.a);
    } else {
      await expect.poll(() => frame.evaluate(() => window.VildaPersistence.readMainSession()?.user?.weight)).toBe(49);
      await page.reload({ waitUntil:'load' });
    }
    const start = await shellFrame(page);
    if (!changed) await readyForPatient(start);
    const encounter = () => start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
    await expect.poll(encounter).toMatchObject({ visitId, mode:'new', busy:false });
    await expect(status).toHaveAttribute('data-save-state', 'dirty');
    const save = page.locator('#saveDataBtnSidebar');
    await save.click();
    if (changed) {
      await expect(status).toContainText('Błąd zapisu', {timeout: 15_000});
      expect(await start.evaluate(async id => (await window.VildaVault.getPatient(id)).profile.data.user.firstName, ids.a)).toBe('Adam');
    } else {
      await expect.poll(encounter, {timeout: 15_000}).toMatchObject({ visitId, busy:false, snapshotId:expect.any(String) });
    }
    const after = await start.evaluate(async ids => ({
      a: await window.VildaVault.getPatientVisits(ids.a),
      b: await window.VildaVault.getPatientVisits(ids.b),
    }), ids);
    expect(after.b).toEqual(before.b);
    expect(after.a.filter(row => row.visitId !== visitId)).toEqual(before.a);
    if (changed) expect(after.a).toEqual(before.a);
    else expect(after.a.filter(row => row.visitId === visitId)).toMatchObject([
      { patientId:ids.a, rev:0, payload: {user:{firstName:'Antoni', height:161, weight:49}} },
    ]);
  });
}
