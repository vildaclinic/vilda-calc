import { expectVaultUnchanged } from '../support/pro-history-upgrade.mjs';
import { expect, test as base } from '@playwright/test';
import { createFictionalVault, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';
import { withHomeDeployment } from '../support/home-rollout-server.mjs';
import { expectPatientChipStatus, expectWorkingVisit, openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

const test = base.extend({
  deployment: withHomeDeployment,
  baseURL: async ({ deployment }, use) => use(deployment.url),
});

// Fikcyjny sejf, rzeczywiste przyciski i natywny zegar. W powłoce picker
// Klirensu należy do Startu; samodzielny Klirens ma własny picker i Restore.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(240_000);

async function settled(owner) {
  // Powłoka może odtworzyć panel w osobnym dokumencie, który potrzebuje
  // własnego potwierdzenia fikcyjnego konta PRO przed odczytem jego danych.
  await useSavedFixturePlan(owner);
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked()
    && window.VildaAuthUI?.isBootReady?.()
    && typeof window.collectUserData === 'function'
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaOdtworzenieSesji(owner);
  await expect.poll(() => owner.evaluate(() => ({
    restoring: Boolean(window.__vildaPersistRestoring),
    dob: Boolean(window.VildaDobAge?.restorePending?.()),
    session: Boolean(window.VildaDataImportExport?.isMainSessionRestorePending?.()),
    pause: Math.max(0, Number(window.__vildaPersistPauseUntil || 0) - Date.now()),
    plan: window.VildaProAccess?.getDisplayState?.(),
    pro: window.VildaGrowthMode.pro(),
    free: window.VildaGrowthMode.free(),
    pending: window.VildaGrowthMode.pending(),
    blocked: Boolean(window.VildaPersistence?.isGrowthSessionBlocked?.()),
    boot: window.VildaAuthUI?.isBootReady?.(),
  })), { timeout: 15_000 }).toEqual({
    restoring: false, dob: false, session: false, pause: 0,
    plan: 'pro', pro: true, free: false, pending: false, blocked: false, boot: true,
  });
  await owner.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function observed(owner) {
  return owner.evaluate(() => {
    const indicator = window.VildaSaveStatusIndicator;
    return {
      path: location.pathname,
      state: indicator?.getState(),
      reference: indicator?.getReferenceFingerprint(),
      current: indicator?._computeCanonicalFingerprint(),
      patientId: sessionStorage.getItem('vildaCurrentPatientId'),
      choice: sessionStorage.getItem('vildaLoadChoiceV1'),
      main: window.VildaPersistence?.readMainSession(),
      clcr: window.VildaPersistence?.readClcrSession?.(),
      shared: window.VildaPersistence?.readShared?.(),
      domUser: Object.fromEntries(['height', 'weight', 'dobInput', 'age', 'ageMonths']
        .map(id => [id, document.getElementById(id)?.value])),
      loadedUser: window.lastLoadedData?.user,
    };
  });
}

function unownedInputs(payload) {
  return {
    intakePal: payload.intake?.pal,
    plan: payload.plan,
    bp: payload.bp,
    respiratory: payload.respiratory,
    adultVitals: payload.adultVitals,
  };
}

function measurementTuple(row) {
  return { ageMonths: Number(row.ageMonths), height: Number(row.height), weight: Number(row.weight) };
}

async function expectSaved(page, owner, { original, patientId, choice, reference, full, blank, archive, label, snapshotCount, draft = false }) {
  // After F5, the owned intake table must retain the full saved history,
  // including the previous measurement archived by the default renal load.
  const checkIntakeArchive = full && label === 'native-default-F5';
  try {
    await settled(owner);
    await expect.poll(async () => {
      const state = await observed(owner);
      return {
        state: state.state, patientId: state.patientId,
        equal: Boolean(state.reference) && state.reference === state.current,
      };
    }, { timeout: 15_000, message: label }).toEqual({ state: 'saved', patientId, equal: true });
    const state = await observed(owner);
    expect(state.choice, `${label}: zachowany wybór wizyty`).toBe(choice);
    if (reference) expect(state.reference, `${label}: niezmieniona baza`).toBe(reference);
    expect(state.main.user.dobISO, `${label}: DOB aktualnego pacjenta`).toBe(original.user.dobISO);
    if (full) {
      expect(unownedInputs(state.main), `${label}: zachowane wejścia nieobecne w Klirensie`)
        .toEqual(unownedInputs(original));
    }
    if (blank) {
      expect(state.main.user.height, `${label}: brak nowego wzrostu`).toBeNull();
      expect(state.main.user.weight, `${label}: brak nowej masy`).toBeNull();
      expect(state.main.user.measuredAtISO ?? null, `${label}: brak daty nowego pomiaru`).toBeNull();
      await expect(owner.locator('#height')).toHaveValue('');
      await expect(owner.locator('#weight')).toHaveValue('');
    } else {
      expect(state.main.user, `${label}: odtworzony pomiar`).toMatchObject({
        height: original.user.height, weight: original.user.weight,
        measuredAtISO: original.user.measuredAtISO,
      });
      await expect(owner.locator('#height')).toHaveValue(String(original.user.height));
      await expect(owner.locator('#weight')).toHaveValue(String(original.user.weight));
    }
    const history = (state.main.advanced?.data?.measurements || []).map(measurementTuple);
    const originalHistory = (original.advanced?.data?.measurements || []).map(measurementTuple);
    expect(history, `${label}: zachowana historia źródłowa`).toEqual(expect.arrayContaining(originalHistory));
    if (choice === 'restore') {
      expect(history, `${label}: odtworzenie nie dopisuje nowej wizyty`).toEqual(originalHistory);
    }
    if (archive) {
      const previous = {
        ageMonths: original.user.age * 12 + (original.user.ageMonths || 0),
        height: original.user.height, weight: original.user.weight,
      };
      expect(history.filter(row => JSON.stringify(row) === JSON.stringify(previous)),
        `${label}: poprzedni pomiar zarchiwizowany raz`).toHaveLength(1);
    }
    expect(state.main, `${label}: brak sekcji Free po wczytaniu w PRO`).not.toHaveProperty('growthBasic');
    expect(state.main._vildaPersist?.globals || {}, `${label}: brak stanu kalkulatora Free`)
      .not.toHaveProperty('basicGrowthData');
    if (checkIntakeArchive) {
      const previous = { ageMonths: original.user.age * 12 + (original.user.ageMonths || 0),
        ageYears: original.user.age + (original.user.ageMonths || 0) / 12,
        height: original.user.height, weight: original.user.weight };
      expect(state.main.intake, `${label}: pełna sekcja spożycia pozostaje w sesji`).toEqual(original.intake);
      expect(JSON.parse(state.reference).core.intake.history, `${label}: dokładna baza nadal chroni archiwalny pomiar`).toEqual([previous]);
      const live = await owner.evaluate(() => {
        const api = window.VildaDataImportExport, indicator = window.VildaSaveStatusIndicator;
        const current = api.captureCurrentUserDataReadOnly({ base: window.VildaPersistence.readMainSession() });
        const decision = indicator.getCurrentDecision();
        return { owner: Boolean(document.getElementById('intakeMeasurements')),
          intake: current.intake, global: window.intakeHistory,
          decision: { ready: decision.ready, state: decision.state },
          rows: [...document.querySelectorAll('#intakeMeasurements .measure-row-intake')]
            .map(row => ({
              ageY: row.querySelector('.intake-ageY').value, ageM: row.querySelector('.intake-ageM').value,
              height: row.querySelector('.intake-ht').value, weight: row.querySelector('.intake-wt').value,
              locked: row.dataset.locked ?? null,
            })) };
      });
      expect(live.owner, `${label}: odczyt pochodzi z rzeczywistego właściciela tabeli`).toBe(true);
      expect(live.intake, `${label}: pełny odczyt zachowuje zapisane wejścia i historię`).toEqual(original.intake);
      expect(live.global, `${label}: rzeczywisty model zachowuje całą zapisaną historię`).toEqual(original.intake.history);
      expect(live.rows, `${label}: wszystkie widoczne wiersze odpowiadają zapisanej historii`).toEqual(
        original.intake.history.map(row => ({ ageY: String(Math.floor(row.ageMonths / 12)), ageM: String(row.ageMonths % 12),
          height: String(row.height), weight: String(row.weight), locked: null })),
      );
      expect(live.global.filter(row => JSON.stringify(row) === JSON.stringify(previous)),
        `${label}: poprzedni pomiar zachowany dokładnie raz`).toHaveLength(1);
      expect(live.decision).toEqual({ ready: true, state: 'saved' });
      await expectVaultUnchanged(owner, patientId, original, snapshotCount);
    }
    await expectPatientChipStatus(page, draft ? 'draft' : 'saved');
    return state;
  } catch (error) {
    await test.info().attach(`klirens-origin-${label}`, {
      body: JSON.stringify({ original, actual: await observed(owner) }, null, 2),
      contentType: 'application/json',
    });
    throw error;
  }
}

async function saveFullPatientOnStart(start) {
  await start.evaluate(() => window.clearAllData());
  await start.waitForFunction(() => !window.__vildaPersistRestoring
    && Date.now() > Number(window.__vildaPersistClearUntil || 0));
  for (const [id, value] of Object.entries({
    lastName: 'Fikcyjny', firstName: 'Celina Zapis Start',
    age: '13', ageMonths: '0', weight: '75', height: '158',
  })) await start.locator(`#${id}`).fill(value);
  await start.locator('#dobInput').fill('17-06-2013');
  await start.locator('#dobInput').blur();
  if (!await start.locator('#resultsModeToggle').isChecked()) {
    await start.locator('#resultsModeToggleContainer .switch').click();
    await expect(start.locator('#resultsModeToggle')).toBeChecked();
  }
  await start.locator('#toggleAdvancedGrowth').click();
  await start.locator('#advMotherHeight').fill('165');
  await start.locator('#advFatherHeight').fill('180');
  let row = start.locator('#advMeasurements .measure-row').last();
  if (await row.count() === 0) {
    await start.locator('#advAddMeasurementBtn').click();
    row = start.locator('#advMeasurements .measure-row').last();
  }
  for (const [selector, value] of Object.entries({
    '.adv-age-years': '10', '.adv-age-months': '0', '.adv-height': '141', '.adv-weight': '33',
  })) await row.locator(selector).fill(value);
  await row.locator('.adv-weight').blur();
  await start.locator('[data-journey="pal"][data-key="1.8"]').click();
  await expect(start.locator('#palFactor')).toHaveValue('1.8');
  if (!await start.locator('#intakeCard').isVisible()) await start.locator('#toggleIntakeCard').click();
  await start.locator('#intakePal').selectOption('1.8');
  for (const [id, value] of Object.entries({
    heartRate: '82', hrTemperature: '37.2', bpSystolic: '118', bpDiastolic: '74',
    respiratoryRateInput: '18', respTemperature: '37.1',
  })) await start.locator(`#${id}`).fill(value);
  await start.locator('#hrPopulation').selectOption('hospital');
  await start.locator('#respState').selectOption('sleep');
  await start.locator('#respPopulation').selectOption('hospital');
  await start.locator('#respPopulation').blur();
  await start.evaluate(() => window.saveUserData());
  await start.waitForFunction(() => Boolean(sessionStorage.getItem('vildaCurrentPatientId'))
    && window.VildaSaveStatusIndicator?.getState() === 'saved');
  const result = await start.evaluate(async () => {
    const patientId = sessionStorage.getItem('vildaCurrentPatientId');
    const record = await window.VildaVault.getPatient(patientId);
    return { patientId, original: record.snapshots[0].payload, snapshotCount: record.snapshots.length };
  });
  expect(result.original).toMatchObject({
    intake: { pal: '1.8' }, plan: { palFactor: 1.8, palWybrany: true },
    bp: { heartRate: 82, temperature: 37.2, population: 'hospital', systolic: 118, diastolic: 74 },
    respiratory: { rate: 18, temperature: 37.1, state: 'sleep', population: 'hospital' },
  });
  return result;
}

async function seed(page, deployment, { shell, full }) {
  if (!full) deployment.deployCurrent();
  const fixture = await createFictionalVault(page, { shell });
  let saved;
  if (full) {
    // The previous release creates a complete clinical snapshot through its
    // actual form. The same origin retains that encrypted vault on upgrade.
    saved = await saveFullPatientOnStart(fixture.frame);
    deployment.deployCurrent();
    await page.reload({ waitUntil: 'load' });
    fixture.frame = shell ? await shellFrame(page) : page;
    await readyForPatient(fixture.frame);
  } else {
    const legacy = JSON.parse(JSON.stringify(fixture.patients.a));
    legacy.name = 'Fikcyjny Cezary Klirens Legacy';
    legacy.user.firstName = 'Cezary Klirens Legacy';
    legacy.user.weight = 75;
    legacy.advanced.name = legacy.name;
    legacy.advanced.data.name = legacy.name;
    legacy.advanced.data.currentWeight = 75;
    expect(legacy).not.toHaveProperty('plan');
    expect(legacy).not.toHaveProperty('intake');
    saved = await fixture.frame.evaluate(async payload => {
      const patientId = (await window.VildaVault.savePatient(payload, { dedup: false })).patientId;
      const record = await window.VildaVault.getPatient(patientId);
      return { patientId, original: record.snapshots[0].payload, snapshotCount: record.snapshots.length };
    }, legacy);
  }
  return { ...fixture, ...saved };
}

async function pickVisibleCard(owner, name, patientId) {
  await owner.locator('.pt-row').filter({ hasText: name }).first().locator('.pt-row-open').click();
  await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await owner.getByRole('button', { name: 'Wczytaj tego pacjenta', exact: true }).click();
  await owner.waitForFunction(id => Boolean(document.querySelector('.vug-backdrop'))
    || Boolean(document.getElementById('vildaLoadChoiceModal'))
    || sessionStorage.getItem('vildaCurrentPatientId') === id, patientId);
  const guard = owner.locator('.vug-backdrop');
  if (await guard.isVisible()) {
    const reload = guard.getByRole('button', { name: 'Wczytaj ponownie', exact: true });
    if (await reload.isVisible()) await reload.click();
    else await guard.getByRole('button', { name: /^Odrzuć .*wczytaj$/u }).click();
  }
  await expect.poll(() => owner.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
  await settled(owner);
}

async function nativePick(owner, name, patientId) {
  await owner.locator('#clcrChoosePatientBtn').click();
  await pickVisibleCard(owner, name, patientId);
  await expect(owner.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  if (!await owner.locator('#restoreStateBtn').isVisible()) {
    const expand = owner.locator('#clcrIdentityBar [data-ident-act="toggle"]');
    if (await expand.isVisible()) await expand.click();
  }
  await expect(owner.locator('#restoreStateBtn')).toBeVisible();
  // A delayed calculator update must not hide the patient's Restore action
  // merely because no calculation formula has been selected yet.
  await owner.evaluate(() => window.clcrUpdate());
  await expect(owner.locator('#restoreStateBtn')).toBeVisible();
  await expect(owner.locator('#clearBtn')).toBeVisible();
}

async function reloadStart(page, shell) {
  await page.reload({ waitUntil: 'load' });
  const owner = shell ? await shellFrame(page, 'Start') : page;
  await settled(owner);
  return owner;
}

for (const full of [true, false]) {
  test(`powłoka, picker Klirensu na Starcie: ${full ? 'pełny C restore' : 'legacy C new'} zachowuje dane i status`, async ({ page, deployment }) => {
    const fixture = await seed(page, deployment, { shell: true, full });
    const { patientId, original } = fixture;
    const choice = full ? 'restore' : 'new';
    const options = { patientId, original, full, choice, blank: !full, archive: !full };
    await page.evaluate(() => window.VildaShell.navigate('klirens'));
    let owner = await shellFrame(page, 'Kalkulator klirensu');
    await settled(owner);
    await owner.locator('#clcrChoosePatientBtn').click();
    owner = await shellFrame(page, 'Start');
    await openPatientOverview(owner, patientId, { directoryAlreadyOpen: true });
    await openVisitAnalysis(owner, choice);
    await expect(page).toHaveURL(/\/app\.html#\/start/u);
    const startOptions = { ...options, draft: choice === 'new' };
    const visitId = await expectWorkingVisit(owner, patientId, choice);
    const baseline = await expectSaved(page, owner, { ...startOptions, label: 'shell-picker-Start' });
    const reference = baseline.reference;

    // Wybór pozostawia użytkownika na Starcie; powrót do Klirensu jest jawny.
    await page.evaluate(() => window.VildaShell.navigate('klirens'));
    owner = await shellFrame(page, 'Kalkulator klirensu');
    await expectSaved(page, owner, { ...options, reference, label: 'shell-return-Klirens' });
    const menu = page.locator('aside.sidebar-v2');
    // The sidebar can save the verified open visit. A new draft without measurements stays blocked.
    const save = menu.locator('#saveDataBtnSidebar');
    if (full) await expect(save).toBeEnabled();
    else await expect(save).toBeDisabled();
    // The local calculator still owns its reference. The shared menu reports
    // the actual visit, including a new draft with no entry in the history.
    const status = menu.locator('[data-menu-save-status]');
    await expect(status).toHaveAttribute('data-save-state', full ? 'saved' : 'draft');
    await status.click();
    await expect(page.locator('.vsp-hero-title:visible')).toHaveText(full ? 'Zapisano na urządzeniu' : 'Szkic wizyty');
    await expect(page.locator('.vsp-hero-sub:visible')).toHaveText(full
      ? 'Dane znajdują się w historii pacjenta na tym urządzeniu.'
      : 'Nowa wizyta czeka na pierwszy zapis w historii pacjenta.');
    await page.keyboard.press('Escape');
    await menu.getByRole('button', { name: /^Wróć do wizyty/ }).click();
    owner = await shellFrame(page, 'Start');
    await expectSaved(page, owner, { ...startOptions, reference, label: 'shell-return-Start' });
    owner = await reloadStart(page, true);
    await expectSaved(page, owner, { ...startOptions, reference, label: 'shell-F5' });
    expect(await expectWorkingVisit(owner, patientId, choice)).toBe(visitId);
    await expectVaultUnchanged(owner, patientId, original, fixture.snapshotCount);
  });

  test(`samodzielny Klirens, ${full ? 'pełny C' : 'legacy C'}: domyślne wczytanie i istniejący Restore zachowują dane po Start/F5`, async ({ page, deployment }) => {
    const fixture = await seed(page, deployment, { shell: false, full });
    const { patientId, original } = fixture;
    await page.goto('/kalkulator-klirens.html', { waitUntil: 'load' });
    await settled(page);
    await nativePick(page, fixture.patients.b.user.firstName, fixture.ids.b);
    await nativePick(page, original.user.firstName, patientId);
    const initial = await observed(page);
    const options = { patientId, original, full, choice: initial.choice, blank: true };
    // Klirens nie oferuje modala NEW. Domyślny import zostawia puste bieżące
    // pomiary; wymagamy zachowania historii, bez dopisywania mu wyboru wizyty.
    let baseline = await expectSaved(page, page, { ...options, label: 'native-default' });
    let reference = baseline.reference;
    expect(baseline.main._vildaClcrSource).toMatchObject({ iv: expect.any(String), data: expect.any(String) });
    expect(JSON.parse(reference).core).not.toHaveProperty('_vildaClcrSource');
    expect(await page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision()))
      .toMatchObject({ ready: true, state: 'saved' });
    await page.goto('/index.html', { waitUntil: 'load' });
    await expectSaved(page, page, { ...options, reference, label: 'native-default-Start' });
    await reloadStart(page, false);
    await expectSaved(page, page, { ...options, reference, snapshotCount: fixture.snapshotCount, label: 'native-default-F5' });

    await page.goto('/kalkulator-klirens.html', { waitUntil: 'load' });
    await settled(page);
    await nativePick(page, fixture.patients.b.user.firstName, fixture.ids.b);
    await nativePick(page, original.user.firstName, patientId);
    const confirmation = page.waitForEvent('dialog');
    const restoreClick = page.locator('#restoreStateBtn').click();
    const dialog = await confirmation;
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toContain('Czy na pewno chcesz przywrócić zapisany stan?');
    await dialog.accept();
    await restoreClick;
    const restored = { patientId, original, full, choice: 'restore', blank: false };
    baseline = await expectSaved(page, page, { ...restored, label: 'native-Restore' });
    reference = baseline.reference;
    await page.goto('/index.html', { waitUntil: 'load' });
    await expectSaved(page, page, { ...restored, reference, label: 'native-Restore-Start' });
    await reloadStart(page, false);
    await expectSaved(page, page, { ...restored, reference, label: 'native-Restore-F5' });
    await expectVaultUnchanged(page, patientId, original, fixture.snapshotCount);
  });
}
