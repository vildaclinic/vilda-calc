import { exposeFictionalPlan, registerFictionalPlan } from './fictional-pro-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from './gabinet-visit-navigation.mjs';
import { expect } from '@playwright/test';
import { czekajNaOdtworzenieSesji } from './sesja-czekanie.mjs';

// Wyłącznie syntetyczny sejf w efemerycznym profilu. Helper nie narzuca
// zegara ani service workers: wspólny również dla prawdziwych testów PWA.

const PASSWORD = 'E2e#SiatkaNowyPomiar!2026';
// Fikcyjne hasło tego samego sejfu dla drugiej karty przeglądarki w teście.
export const FICTIONAL_VAULT_PASSWORD = PASSWORD;
export const NOTE_A = 'E2E-LIVE-A';
export const NOTE_B = 'E2E-LIVE-B';
const HISTORY = [
  { ageMonths: 84, height: 123.6, weight: 23.9 },
  { ageMonths: 108, height: 135, weight: 29.9 },
  { ageMonths: 120, height: 141, weight: 33 },
  { ageMonths: 144, height: 153, weight: 40 },
];

export function fictionalPatient({ firstName = 'Antoni', sex = 'M', age = 13, height = 158, weight = 46, note = NOTE_A } = {}) {
  return {
    version: 1, name: `Fikcyjny ${firstName}`,
    user: {
      lastName: 'Fikcyjny', firstName, sex, age, ageMonths: 0, height, weight,
      dobISO: `${2026 - age}-06-17`, measuredAtISO: '2026-06-17',
    },
    advanced: {
      name: `Fikcyjny ${firstName}`, motherHeight: 165, fatherHeight: 180,
      data: {
        name: `Fikcyjny ${firstName}`, sex, currentAgeMonths: age * 12,
        currentHeight: height, currentWeight: weight, motherHeight: 165, fatherHeight: 180,
        measurements: HISTORY.map(row => ({ ...row })),
      },
    },
    zscore: { resultsMode: true, dataSource: 'OLAF' },
    chartCreator: {
      growth: {
        version: 1, shared: {}, layout: { height: {}, weight: {} },
        free: {
          height: [{ id: 901, ageMonths: 108, value: 135, txt: note, arrow: false }],
          weight: [],
        },
      },
    },
  };
}

const freeAccounts = new WeakSet();

export async function fixturePreferences(page, { pwzNumber = '0000000', pro = true } = {}) {
  if (!pro) freeAccounts.add(page.context());
  await registerFictionalPlan(page.context());
  await page.addInitScript(({pwzNumber:fixturePwz, pro}) => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('analyticsConsent', 'denied');
    localStorage.setItem('pwzNumber', fixturePwz);
    const proForFictionalAccount = () => {
      const access = window.VildaProAccess;
      if (!pro || !access) return;
      window.useFictionalPlan(access);
      access.setPlan('pro', '2099-12-31T23:59:59.000Z');
    };
    document.addEventListener('DOMContentLoaded', proForFictionalAccount, { once: true });
    document.addEventListener('vilda:session-changed', proForFictionalAccount);
    window.__siatkaE2eLifecycle = [];
    document.addEventListener('DOMContentLoaded', () => {
      window.VildaCentileLiveData?.subscribe(event => {
        window.__siatkaE2eLifecycle.push({
          ...event, now: Date.now(),
          patientId: sessionStorage.getItem('vildaCurrentPatientId'),
          mode: sessionStorage.getItem('vildaLoadChoiceV1'),
          applying: window.__vildaPersistRestoring, mirror: window.__vildaLustroWpis,
          clearUntil: window.__vildaPersistClearUntil,
          pending: window.VildaDobAge?.restorePending?.(),
        });
        if (window.__siatkaE2eLifecycle.length > 100) window.__siatkaE2eLifecycle.shift();
      });
    }, { once: true });

    // Spy na rzeczywiste rysowanie, bez zastępowania generatora ani wyników klinicznych.
    window.__siatkaE2eTexts = [];
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (String(text).startsWith('E2E-LIVE-')) window.__siatkaE2eTexts.push(String(text));
      return fillText.call(this, text, ...args);
    };
  }, {pwzNumber, pro});
}

export async function shellFrame(page, title = 'Start') {
  await page.waitForFunction(name => {
    const iframe = [...document.querySelectorAll('iframe.app-pane')].find(el => el.title === name);
    return iframe?.contentWindow?.VildaVault && iframe.contentDocument?.readyState === 'complete';
  }, title);
  const handle = await page.$(`iframe.app-pane[title="${title}"]`);
  return handle.contentFrame();
}

// Reinstall the synthetic provider in a restored document without changing its stored plan.
export async function useSavedFixturePlan(...owners) {
  for (const owner of owners) {
    await owner.evaluate(exposeFictionalPlan);
    await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
    const active = await owner.evaluate(() => {
      const access = window.VildaProAccess;
      const plan = access.getSnapshot();
      window.useFictionalPlan(access);
      if (plan?.plan !== 'pro' || !access.hasAccess()) return false;
      document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: plan }));
      return true;
    });
    expect(active).toBe(true);
  }
}

// A manual account lock removes the stored plan (VildaProAccess.invalidateCache in the lock handler of
// vilda_auth_ui.js). A fresh fixture document sets it again on DOMContentLoaded, but a shell that reloaded
// at the sign-in screen (P-BLOKADA-POWLOKI) started before sign-in and gets no vilda:session-changed after
// it. Set the fictional plan again in that document once the account is open; it does not grant access by
// itself — each other document still opts in with useSavedFixturePlan.
export async function renewFictionalPlan(owner) {
  await owner.evaluate(exposeFictionalPlan);
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  expect(await owner.evaluate(() => {
    const access = window.useFictionalPlan(window.VildaProAccess);
    access.setPlan('pro', '2099-12-31T23:59:59.000Z');
    return access.hasAccess();
  })).toBe(true);
}

export async function readyForPatient(frame, { pro, entitlementFromServer = false } = {}) {
  if (!entitlementFromServer) await frame.evaluate(exposeFictionalPlan);
  const page = typeof frame.page === 'function' ? frame.page() : frame;
  if (pro === false) freeAccounts.add(page.context());
  if (pro === true) freeAccounts.delete(page.context());
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked()
    && window.VildaAuthUI?.isBootReady()
    && window.VildaPersistRuntime?.getSnapshot().initialized
    && ['app:main-session-restore-init', 'app:estimated-intake-init', 'app:intake-live-wiring']
      .every(name => window.VildaInit?.isInitialized(name))
    && typeof window.collectUserData === 'function'
    && typeof window.applyLoadedData === 'function' && typeof window.clearAllData === 'function'
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaOdtworzenieSesji(frame);
  await frame.waitForFunction(() => Boolean(window.VildaProAccess));
  if (entitlementFromServer) {
    const result = await frame.evaluate(() => window.VildaProAccess.refreshEntitlement());
    expect(result).toEqual({ ok: true, plan: 'pro' });
    await frame.waitForFunction(() => window.VildaProAccess.hasAccess());
  }
  await frame.evaluate(pro => {
    if (pro) {
      window.useFictionalPlan(window.VildaProAccess);
      window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
    }
    const mode = document.getElementById('resultsModeToggle');
    if (mode && !mode.checked) {
      mode.checked = true;
      mode.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, !entitlementFromServer && !freeAccounts.has(page.context()));
  // The restore finalizer uses another animation frame and setTimeout(0)
  // after the session helper's two frames. PRO setup can also queue work.
  // Load the patient only after these real startup guards have cleared.
  await frame.waitForFunction(() => !window.__vildaPersistRestoring && !window.__vildaLustroWpis
    && !window.__vildaSuspendIntakeUserReset
    && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaDataImportExport.isMainSessionAutosavePaused()
    && !window.VildaPersistence.isAutosaveSuppressed()
    && !window.VildaDobAge.restorePending());
}

export async function createFictionalAccount(page, { shell = false, waitForAccountReadyBeforeReload = false, pwzNumber = '0000000', pro = true } = {}) {
  await fixturePreferences(page, { pwzNumber, pro });
  await page.goto(shell ? '/app.html#/start' : '/index.html', { waitUntil: 'load' });
  let frame = shell ? await shellFrame(page) : page;
  await frame.waitForFunction(() => Boolean(window.VildaVault));
  const created = await frame.evaluate(async ({ password, pro }) => {
    const account = await window.VildaVault.createUser(password, {
      label: 'Fikcyjny sejf testu panelu siatek', iterations: 10000,
    });
    // Konto PRO ma plan od pierwszej chwili po rejestracji. Bez tego dokument
    // rejestracji na moment otwiera formularz Free, a jego szkic po przeładowaniu
    // blokuje sesję wzrastania PRO (P-PRO-HISTORY, #1362).
    if (pro) {
      const access = window.useFictionalPlan(window.VildaProAccess);
      access.setPlan('pro', '2099-12-31T23:59:59.000Z');
    }
    return account;
  }, { password: PASSWORD, pro });
  // Fixed-date fixtures use the reload to reset temporary clear/autosave guards.
  // Waiting for those timestamp guards before reloading is opt-in.
  if (waitForAccountReadyBeforeReload) {
    // Creating the account in Start also notifies the shell and preloaded panes.
    // Wait for the host and current Start before our one deliberate reload.
    // Read Start through the host on every poll: auth may replace either document.
    await page.waitForFunction(({ shell, userId }) => {
      const authReady = target => Boolean(target?.document.readyState === 'complete'
        && target.VildaVault?.isUnlocked()
        && target.VildaVault.getCurrentUser()?.userId === userId
        && target.VildaAuthUI?.isBootReady()
        && !target.document.documentElement.classList.contains('vilda-auth-locked'));
      const current = shell
        ? document.querySelector('iframe.app-pane[title="Start"]')?.contentWindow : window;
      return authReady(window) && authReady(current)
        && current.VildaPersistRuntime?.getSnapshot().initialized
        && ['app:main-session-restore-init', 'app:estimated-intake-init', 'app:intake-live-wiring']
          .every(name => current.VildaInit?.isInitialized(name))
        && typeof current.collectUserData === 'function'
        && typeof current.applyLoadedData === 'function' && typeof current.clearAllData === 'function'
        && !current.__vildaPersistRestoring && !current.__vildaLustroWpis
        && !current.__vildaSuspendIntakeUserReset
        && current.VildaDataImportExport && !current.VildaDataImportExport.isMainSessionRestorePending()
        && !current.VildaDataImportExport.isMainSessionAutosavePaused()
        && current.VildaPersistence && !current.VildaPersistence.isAutosaveSuppressed()
        && current.VildaDobAge && !current.VildaDobAge.restorePending();
    }, { shell, userId: created.userId });
  }
  await page.reload({ waitUntil: 'load' });
  frame = shell ? await shellFrame(page) : page;
  await readyForPatient(frame);
  return frame;
}

export async function createFictionalVault(page, options, patients = {
  a: fictionalPatient(),
  b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41, note: NOTE_B }),
}) {
  const frame = await createFictionalAccount(page, options);
  const ids = await frame.evaluate(async records => {
    const result = {};
    for (const [key, payload] of Object.entries(records)) {
      result[key] = (await window.VildaVault.savePatient(payload, { dedup: false })).patientId;
    }
    return result;
  }, patients);
  expect(ids.a).toBeTruthy();
  expect(ids.b).toBeTruthy();
  expect(ids.a).not.toBe(ids.b);
  return { frame, ids, patients };
}

export async function loadPatient(frame, patientId, choice = 'new', { clear = false } = {}) {
  // Like the app's own menu (vilda_chrome.js), open the card only after the auth UI has finished
  // starting and the vault is open. Right after a page navigation, a card opened earlier is
  // silently dropped or closed when the start-up completes, and „Wczytaj tego pacjenta” never shows.
  await expect.poll(() => frame.evaluate(() => {
    const ui = window.VildaAuthUI, vault = window.VildaVault;
    const ready = !ui || typeof ui.isBootReady !== 'function' || ui.isBootReady();
    return !!(ready && vault && typeof vault.isUnlocked === 'function' && vault.isUnlocked());
  })).toBe(true);
  // Clear can navigate to Start while the caller still holds the DocPro frame.
  // Open the chart in Start and return to the clinical tool that requested it.
  const route = await frame.evaluate(() => window.parent !== window && window.parent.VildaShell?.hasHomePatientNavigation?.()
    ? window.parent.VildaShell.keyForHref(window.location.pathname) : null);
  if (clear) {
    await frame.evaluate(() => window.clearAllData());
    await frame.waitForFunction(() => !window.VildaPersistence.isClearInProgress());
  }
  const page = typeof frame.page === 'function' ? frame.page() : frame;
  const start = route ? await shellFrame(page) : frame;
  if (route === 'docpro' && clear) {
    await page.evaluate(() => window.VildaShell.navigate('start'));
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
    await readyForPatient(start);
  }
  if (route || await start.evaluate(() => !!window.VildaHomeGabinet?.isAvailable())) {
    await openPatientOverview(start, patientId, { discardUnboundForm: clear && route === 'docpro' });
    await openVisitAnalysis(start, choice);
    if (route && route !== 'start') {
      await page.evaluate(key => window.VildaShell.navigate(key), route);
      await frame.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id &&
        !window.VildaPanelPacjent?.nieaktualny(), patientId);
    }
    if (choice === 'new') {
      await expect(frame.locator('#height')).toHaveValue('');
      await expect(frame.locator('#weight')).toHaveValue('');
    }
    return;
  }
  await frame.evaluate(patientId => {
    window.VildaAuthUI.showPatientCard(patientId, record => {
      if (record) window.applyLoadedData(record);
    }, null);
  }, patientId);
  await frame.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  await frame.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready);
  await frame.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  const choices = frame.locator('#vildaLoadChoiceModal');
  const guard = frame.getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem\?$/ });
  // The native picker first reads the encrypted record and restores its age.
  // The visit choice can appear after the ordinary assertion timeout.
  await expect(choices.or(guard)).toBeVisible({ timeout: 20000 });
  if (await guard.isVisible()) {
    await guard.getByRole('button', { name: /^Odrzuć (dane|zmiany) i wczytaj$/ }).click();
    await expect(guard).toHaveCount(0);
  }
  await expect(choices).toBeVisible();
  // A person can pick a choice only after the modal has been painted. By then the
  // page has run what the apply queued before showing it: vilda_dob_age.js accepts
  // the record's age (setTimeout 0, then `vilda:dob-restored` runs a main update)
  // and the rAF-debounced main update runs. Those updates rebuild the age-dependent
  // plan PAL <option>s that Restore writes the saved PAL into. Under page.clock
  // (tests/support/test-czas.mjs) both are fake timers decoupled from rendering, so
  // Playwright could see and click the modal while they were still queued; Restore
  // then wrote into the "nie dotyczy"-only select and the PAL fell back to 1.4.
  // Wait for the age acceptance, then two page frames (fake timers run in
  // callAt/creation order, so the earlier-queued update runs first).
  await frame.waitForFunction(() => !window.VildaDobAge?.restorePending?.());
  await frame.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => { requestAnimationFrame(resolve); }); }));
  await frame.locator(choice === 'new' ? '#vildaLcmNew' : '#vildaLcmRestore').click();
  await expect(choices).toHaveCount(0);
  await frame.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id &&
    !window.VildaDobAge.restorePending() && !window.__vildaPersistRestoring && !window.__vildaLustroWpis, patientId);
  if (choice === 'new') {
    await expect(frame.locator('#height')).toHaveValue('');
    await expect(frame.locator('#weight')).toHaveValue('');
  }
}

export async function clinicalFingerprint(frame, patientId) {
  return frame.evaluate(async id => {
    const payload = window.collectUserData();
    delete payload.timestampISO; // Wyłącznie czas wykonania eksportu, nie data pomiaru.
    const record = await window.VildaVault.getPatient(id);
    return JSON.parse(JSON.stringify({
      payload,
      creator: window.chartCreatorData,
      vaultSnapshots: record.snapshots,
      dirty: window.VildaSaveStatusIndicator?.getState(),
    }));
  }, patientId);
}

// W Analizie Gabinetu siatka trafia do zakładki obok Podsumowania tylko wtedy,
// gdy Podsumowanie ma własne wyniki (vilda_summary_tabs.js). Od #1363 bez
// bieżącego wzrostu nie ma tempa (P-TEMPO-DATY), więc pusty „Nowy pomiar” ma
// w Podsumowaniu samo MPH: zakładek nie ma, a siatka stoi we własnym miejscu.
// DocPro i starsza strona mają własny podgląd, którego automatycznego otwarcia
// nadal wymagamy.
export async function selectAnalysisChart(owner) {
  if (!await owner.locator('#vhomeVisitComparison').count()) return;
  // Czekamy, aż układ zakładek odpowiada opublikowanej dostępności Podsumowania.
  const layout = () => owner.evaluate(() => {
    const card = document.getElementById('currentSummaryCard');
    const tabs = window.VildaSummaryTabs?.getState();
    if (!card?.dataset.summaryAvailable || !tabs
      || window.VildaCentileLiveData?.getEligibility?.().status === 'pending') return null;
    const summary = card.dataset.summaryAvailable === 'true' && card.dataset.isChild === 'true'
      && card.dataset.comparisonVisible !== 'true';
    return tabs.mode === (summary ? 'summary' : 'dedicated') ? tabs.mode : null;
  });
  await expect.poll(layout).not.toBeNull();
  const tab = owner.locator('#vildaSummaryChartTab');
  if (await layout() === 'dedicated') {
    await expect(tab).toBeHidden();
    await expect(owner.locator('#vildaSummaryChartPanel #vildaCentileLiveMount')).toHaveCount(0);
    return;
  }
  await expect(tab).toBeVisible();
  if (await tab.getAttribute('aria-selected') !== 'true') await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

export async function expectSingleMobileChart(owner) {
  const panel = owner.locator('#vildaSummaryChartPanel');
  await expect(owner.locator('#vildaSummaryChartTab')).toHaveAttribute('aria-selected', 'true');
  await expect(panel.locator('#vildaCentileLiveMount .vilda-centile-live-card svg.vilda-centile-live-preview')).toBeVisible();
  // Nie może pozostać drugi podgląd ani puste miejsce w bocznej kolumnie.
  await expect(owner.locator('#vildaCentileLiveMount')).toHaveCount(1);
  await expect(owner.locator('.vilda-centile-live-card')).toHaveCount(1);
  await expect(owner.locator('html')).not.toHaveClass(/vilda-centile-live-reserved/);
}
