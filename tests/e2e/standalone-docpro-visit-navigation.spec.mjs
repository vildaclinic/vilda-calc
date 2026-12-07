import { expect, test } from '@playwright/test';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { createFictionalVault, FICTIONAL_VAULT_PASSWORD, fictionalPatient, readyForPatient, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

test.setTimeout(120_000);

async function keepFictionalPlan(page) {
  const id = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
  // Each newly loaded document has its own verifier. Apply the saved test plan
  // after the real fixture vault has unlocked, regardless of which pane loads.
  page.on('framenavigated', frame => {
    const entitled = frame.waitForFunction(userId => window.VildaAuthUI?.isBootReady()
      && window.VildaVault?.getCurrentUser()?.userId === userId && window.VildaVault.isUnlocked()
      && window.VildaProAccess?.getSnapshot()?.plan === 'pro', id, { timeout: 30_000 });
    // A blank, detached or non-clinical frame need not acquire an entitlement.
    void entitled.then(() => useSavedFixturePlan(frame)).catch(() => {});
  });
}

async function clinicalDocument(page, file) {
  let active;
  await expect.poll(async () => {
    for (const frame of page.frames()) {
      if (!frame.url().split(/[?#]/)[0].endsWith('/' + file)) continue;
      if (frame.parentFrame() && !await (await frame.frameElement()).isVisible()) continue;
      active = frame;
      return true;
    }
    return false;
  }, { message: 'Widoczny dokument ' + file, timeout: 30_000 }).toBe(true);
  return active;
}

async function clickDocPro(page) {
  const menu = await visibleChromeMenu(page);
  await menu.getByRole('link', { name: 'DocPro', exact: true }).click();
}

async function openDocPro(page, dialogs) {
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, async () => {
    await clickDocPro(page);
    await page.waitForURL(/\/app\.html(?:[?#]|$)/);
  });
  const frame = await clinicalDocument(page, 'docpro.html');
  expect(dialogs, 'Wejście do DocPro w ramach tej samej wizyty').toEqual([]);
  await readyForPatient(frame);
  const confirmation = frame.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await expect(frame.locator('#height')).toBeVisible();
  return frame;
}

function disableNavigationApiForCurrentDocument(page) {
  return page.evaluate(() => { Object.defineProperty(window, 'navigation', { configurable: true, value: undefined }); });
}

async function cancelExternalNavigation(page) {
  const prompt = page.waitForEvent('dialog', { timeout: 15_000 });
  await page.evaluate(() => { setTimeout(() => location.assign('polityka-prywatnosci.html'), 0); });
  const leave = await prompt;
  expect(leave.type()).toBe('beforeunload');
  await leave.dismiss();
}

const visitState = (frame, id) => frame.evaluate(pid => window.VildaHomeEncounter.state(pid), id);
const history = (frame, id) => frame.evaluate(pid => window.VildaVault.getPatientVisits(pid), id);
const decision = frame => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state);

for (const { mode, from } of [
  { mode: 'edit', from: 'Analiza otwartej korekty' },
  { mode: 'browse', from: 'Przegląd zapisanej wizyty' },
  { mode: 'new', from: 'Analiza nowej wizyty na telefonie z wyłączoną powłoką' },
]) {
  test('Samodzielny Start → DocPro → Wstecz: ' + from, { tag: mode === 'edit' ? '@gabinet-webkit' : [] }, async ({ page }) => {
    const editing = mode !== 'browse';
    if (mode === 'new') await page.setViewportSize({ width: 390, height: 844 });
    // Older charts can record the measurement day and manual age without DOB.
    const patients = editing ? undefined : {
      a: {name: 'Fikcyjny Antoni', user: {firstName: 'Antoni', lastName: 'Fikcyjny', sex: 'M',
        age: 13, ageMonths: 0, height: 158, weight: 46, measuredAtISO: '2026-06-17'}},
      b: fictionalPatient({firstName: 'Beata'}),
    };
    const { ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, patients);
    if (mode === 'new') {
      await page.evaluate(() => localStorage.setItem('vilda-spa-shell-v1', 'off'));
      await disableNavigationApiForCurrentDocument(page);
    }
    await keepFictionalPlan(page);
    await expect(page).toHaveURL(/\/index\.html$/);
    await openPatientOverview(page, ids.a);
    await openVisitAnalysis(page, mode === 'new' ? 'new' : 'restore');
    if (!editing) {
      const records = await history(page, ids.a);
      expect(records[0].rev).toBe(0);
      await page.getByRole('button', {name: 'Zakończ wizytę', exact: true}).click();
      await page.waitForFunction(id => {
        const visit = window.VildaHomeEncounter.state(id);
        const status = window.VildaSaveStatusIndicator.getCurrentDecision();
        return visit.mode === 'browse' && !visit.busy && status.ready && status.state === 'saved';
      }, ids.a);
      expect(await history(page, ids.a)).toEqual(records);
      await page.locator('#vhomeGabinetHeader').getByRole('tab', {name: 'Przegląd', exact: true}).click();
    }
    const original = await visitState(page, ids.a);
    expect(original).toMatchObject({ mode, busy: false });
    expect(original.visitId).toBeTruthy();
    const savedVisits = await history(page, ids.a);
    expect(savedVisits).toHaveLength(1);
    if (editing) {
      await page.locator('#height').fill('163.4');
      await page.locator('#weight').fill('52.6');
      await page.locator('#weight').blur();
      await expect.poll(() => decision(page)).toBe('dirty');
    }

    const dialogs = [];
    const accept = async dialog => { dialogs.push(dialog.type()); await dialog.accept(); };
    page.on('dialog', accept);
    const docpro = await openDocPro(page, dialogs);
    const height = docpro.locator('#height'), weight = docpro.locator('#weight');
    await expect(height).toHaveValue(editing ? '163.4' : '158');
    await expect(weight).toHaveValue(editing ? '52.6' : '46');
    await expect.poll(() => docpro.evaluate(() => window.VildaVisitContext.capture(null, {
      patientId: sessionStorage.getItem('vildaCurrentPatientId'), readOnly: true,
    })?.visitId)).toBe(original.visitId);
    if (editing) {
      await expect(weight).toBeEditable();
      await weight.click();
      await weight.fill('53.2');
      await weight.blur();
      await expect.poll(() => decision(docpro)).toBe('dirty');
    } else {
      await expect.poll(() => docpro.evaluate(() => window.VildaDocproVisitGuard.isReadOnly())).toBe(true);
      await expect(weight).not.toBeEditable();
      await expect.poll(() => decision(docpro)).toBe('saved');
      expect(await docpro.evaluate(() => window.VildaDobAge.readMeasuredAtISO())).toBe('2026-06-17');
      expect(await history(docpro, ids.a)).toEqual(savedVisits);
    }

    await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.goBack());
    const home = await clinicalDocument(page, 'index.html');
    const header = home.locator('#vhomeGabinetHeader');
    await expect(header.getByRole('tab', { name: editing ? 'Analiza' : 'Przegląd', exact: true }))
      .toHaveAttribute('aria-selected', 'true', { timeout: 30_000 });
    await expect(header).toBeVisible();
    expect(dialogs, 'Wstecz w obrębie tej samej wizyty').toEqual([]);
    await expect.poll(() => visitState(home, ids.a)).toMatchObject({
      mode: original.mode, visitId: original.visitId, snapshotId: original.snapshotId, revision: original.revision, busy: false,
    });
    expect(await history(home, ids.a)).toEqual(savedVisits);
    page.off('dialog', accept);

    if (editing) {
      await expect(home.locator('#height')).toHaveValue('163.4');
      await expect(home.locator('#weight')).toHaveValue('53.2');
      await expect.poll(() => decision(home)).toBe('dirty');

      // Opuszczenie całego dokumentu nadal wymaga decyzji użytkownika.
      await cancelExternalNavigation(page);
      await expect(home.locator('#weight')).toHaveValue('53.2');
      expect(await history(home, ids.a)).toEqual(savedVisits);
    }
  });
}

for (const navigationApi of [true, false]) {
  const api = navigationApi ? 'z Navigation API' : 'bez Navigation API';
  test('Błąd zapisu sesji pozostawia edycję w samodzielnej Analizie i chroni jej opuszczenie ' + api, async ({ page }) => {
    const { ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true });
    if (!navigationApi) await disableNavigationApiForCurrentDocument(page);
    expect(await page.evaluate(() => typeof window.navigation?.navigate === 'function')).toBe(navigationApi);
    await openPatientOverview(page, ids.a);
    await openVisitAnalysis(page, 'restore');
    const opened = await visitState(page, ids.a);
    const savedVisits = await history(page, ids.a);
    await page.locator('#weight').fill('52.6');
    await page.locator('#weight').blur();
    await expect.poll(() => decision(page)).toBe('dirty');

    await page.evaluate(() => window.addEventListener('beforeunload', event => {
      event.preventDefault();
      event.returnValue = '';
    }, { once: true }));
    const [dialogType] = await Promise.all([
      page.waitForEvent('dialog', { timeout: 15_000 }).then(async dialog => {
        await dialog.dismiss();
        return dialog.type();
      }),
      clickDocPro(page),
    ]);
    expect(dialogType).toBe('beforeunload');
    await expect(page).toHaveURL(/\/index\.html$/);
    await expect(page.locator('#weight')).toHaveValue('52.6');
    const transfer = () => page.evaluate(() => window.VildaUiIntents.peek('docpro-visit'));
    if (navigationApi) await expect.poll(transfer).toBeNull();
    await cancelExternalNavigation(page);
    if (!navigationApi) {
      await page.locator('#weight').click();
      await expect.poll(transfer).toBeNull();
    }

    await page.evaluate(() => { window.vildaSession.saveNow = () => false; });
    await clickDocPro(page);
    await expect(page.getByText(/Nie udało się przekazać bieżącej wizyty/)).toBeVisible();
    await expect(page).toHaveURL(/\/index\.html$/);
    await expect(page.locator('#weight')).toHaveValue('52.6');
    await expect.poll(() => decision(page)).toBe('dirty');
    expect(await visitState(page, ids.a)).toMatchObject({ mode: 'edit', visitId: opened.visitId, revision: opened.revision });
    expect(await history(page, ids.a)).toEqual(savedVisits);
    await cancelExternalNavigation(page);
    await expect(page.locator('#weight')).toHaveValue('52.6');
  });
}
