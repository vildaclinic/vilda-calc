import { expectVaultUnchanged } from '../support/pro-history-upgrade.mjs';
import { storedCharts, withHomeDeployment } from '../support/home-rollout-server.mjs';
import { expect, test } from '@playwright/test';
import { createFictionalVault, FICTIONAL_VAULT_PASSWORD, loadPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { expectPatientChipStatus, expectWorkingVisit } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';

// Prawdziwy zapis ze Startu, fikcyjny sejf i natywny zegar. DocPro nie ma
// części kontrolek Startu; brak kontrolki nie może usuwać danych pacjenta.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(150_000);

async function settled(owner) {
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked()
    && window.VildaAuthUI?.isBootReady?.()
    && typeof window.collectUserData === 'function'
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaOdtworzenieSesji(owner);
  await owner.waitForFunction(() => !window.__vildaPersistRestoring
    && !window.VildaDobAge?.restorePending?.()
    && !window.VildaDataImportExport?.isMainSessionRestorePending?.()
    && (!/\/docpro\.html$/u.test(location.pathname)
      || (window.VildaDocproStatePersistence?.isReady?.() === true
        && window.VildaDocproStatePersistence.isRestoring() === false)));
  await owner.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function observed(owner) {
  return owner.evaluate(() => {
    const indicator = window.VildaSaveStatusIndicator;
    return {
      state: indicator?.getState(),
      reference: indicator?.getReferenceFingerprint(),
      current: indicator?._computeCanonicalFingerprint(),
      patientId: sessionStorage.getItem('vildaCurrentPatientId'),
      choice: sessionStorage.getItem('vildaLoadChoiceV1'),
      main: window.VildaPersistence?.readMainSession(),
      shared: window.VildaPersistence?.readShared?.(),
      domUser: Object.fromEntries(['height', 'weight', 'dobInput', 'age', 'ageMonths']
        .map(id => [id, document.getElementById(id)?.value])),
      loadedUser: window.lastLoadedData?.user,
    };
  });
}

// Dane, których odpowiednich kontrolek nie ma w DocPro. Porównujemy wartości
// faktycznie zapisane przez lekarza, również inne niż domyślne ustawienia UI.
function unownedInputs(payload) {
  return {
    intakePal: payload.intake?.pal,
    planPal: payload.plan?.palFactor,
    planPalSelected: payload.plan?.palWybrany,
    systolic: payload.bp?.systolic,
    diastolic: payload.bp?.diastolic,
    heartRate: payload.bp?.heartRate,
    heartTemperature: payload.bp?.temperature,
    heartPopulation: payload.bp?.population,
    respiratory: payload.respiratory,
    adultGuideline: payload.adultVitals?.guideline,
  };
}

function measurementTuple(row) {
  return { ageMonths: Number(row.ageMonths), height: Number(row.height), weight: Number(row.weight) };
}

async function expectSaved(page, owner, { patientId, reference, original, choice, label, compareUnowned = true }) {
  try {
    await expect.poll(async () => {
      const state = await observed(owner);
      return {
        state: state.state, patientId: state.patientId,
        hasReference: typeof state.reference === 'string' && state.reference.length > 0,
        equal: state.reference === state.current,
      };
    }, { message: label, timeout: 15_000 }).toEqual({
      state: 'saved', patientId, hasReference: true, equal: true,
    });
    const state = await observed(owner);
    expect(state.choice, `${label}: zachowany wybór wizyty`).toBe(choice);
    if (reference) expect(state.reference, `${label}: ta sama baza po nawigacji`).toBe(reference);
    if (compareUnowned) {
      const expected = unownedInputs(original);
      // Both editions have live blood pressure fields in DocPro.
      if (choice === 'new') Object.assign(expected, {systolic:null, diastolic:null});
      if (choice === 'new') {
        // Start owns the new encounter. Prior vital signs still belong to the
        // saved snapshot. The activity factor remains the clinician's setting.
        Object.assign(expected, {heartRate:null, heartTemperature:null,
          heartPopulation:'healthy', respiratory:{rate:null, temperature:null, state:'awake', population:'healthy'}});
      }
      expect(unownedInputs(state.main), `${label}: ustawienia planu i parametry właściwej wizyty`).toEqual(expected);
    }
    expect(state.main.user.dobISO, `${label}: DOB pacjenta C, nie wcześniejszego B`)
      .toBe(original.user.dobISO);
    if (choice === 'new') {
      expect(state.main.user.height, `${label}: nowy pomiar bez wzrostu`).toBeNull();
      expect(state.main.user.weight, `${label}: nowy pomiar bez masy`).toBeNull();
      expect(state.main.user.measuredAtISO ?? null, `${label}: brak daty nowego pomiaru`).toBeNull();
      await expect(owner.locator('#height')).toHaveValue('');
      await expect(owner.locator('#weight')).toHaveValue('');
      const previous = {
        ageMonths: Number(original.user.age) * 12 + Number(original.user.ageMonths || 0),
        height: original.user.height, weight: original.user.weight,
      };
      const history = (state.main.advanced?.data?.measurements || []).map(measurementTuple);
      expect(history, `${label}: poprzedni pomiar zarchiwizowany raz`)
        .toEqual(expect.arrayContaining([previous, { ageMonths: 120, height: 141, weight: 33 }]));
      expect(history.filter(row => JSON.stringify(row) === JSON.stringify(previous))).toHaveLength(1);
    } else {
      expect(state.main.user, `${label}: odtworzony pomiar`).toMatchObject({
        height: original.user.height, weight: original.user.weight,
        measuredAtISO: original.user.measuredAtISO,
      });
    }
    await expectPatientChipStatus(page, choice === 'new' ? 'draft' : 'saved');
    return state.reference;
  } catch (error) {
    await test.info().attach(`origin-${label}`, {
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
  expect(unownedInputs(result.original)).toMatchObject({
    intakePal: '1.8', planPal: 1.8, planPalSelected: true,
    systolic:118, diastolic:74, heartRate: 82, heartTemperature: 37.2, heartPopulation: 'hospital',
    respiratory: { rate: 18, temperature: 37.1, state: 'sleep', population: 'hospital' },
  });
  return result;
}

const afterUpgrade = test.extend({
  deployment: withHomeDeployment,
  baseURL: async ({ deployment }, use) => use(deployment.url),
});

for (const mode of ['restore', 'new', 'rollback']) {
  const choice = mode === 'rollback' ? 'new' : mode;
  const release = mode === 'rollback' ? 'aktualizacja, odmowa w PR 1 i powrót do zgodnego wydania' : 'aktualizacja';
  afterUpgrade(`zapis Start w PR 1 → ${release} → DocPro B → C (${choice}) → Start → F5 zachowuje wejścia i stan zapisany`, async ({ page, deployment }) => {
    test.slow(true, 'Zapis wszystkich modułów w PR 1, aktualizacja, kolejne dwie osoby, odtworzenie i F5.');
    const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
    const { patientId, original, snapshotCount } = await saveFullPatientOnStart(fixture.frame);
    expect(patientId).not.toBe(fixture.ids.b);
    deployment.deployCurrent();
    await page.reload({waitUntil:'load'});
    let start = await shellFrame(page, 'Start');
    await readyForPatient(start);
    if (mode === 'rollback') {
      const userId = await start.evaluate(() => window.VildaVault.getCurrentUser().userId);
      const before = await storedCharts(page, userId);
      expect(before.version).toBe(6);
      expect(before.patients).toHaveLength(3);
      // PR 1 asks for version 5. The failed open may not downgrade the
      // database, drop records or give the old UI access to a newer chart.
      deployment.deployPrevious();
      await page.reload({waitUntil:'load'});
      const rolledBack = await shellFrame(page, 'Start');
      await expect(page.getByRole('heading', { name: 'Kto się loguje?', exact: true })).toBeVisible({timeout: 30_000});
      await expect(rolledBack.locator('#vhomeGabinetStart')).toHaveCount(0);
      expect(await rolledBack.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
      expect(await storedCharts(page, userId)).toEqual(before);

      // Recover on the same origin and profile, using an older release that
      // actually supports this schema. Keep every B → C, DocPro and F5 check.
      deployment.deployCompatible();
      await page.reload({waitUntil:'load'});
      start = await shellFrame(page, 'Start');
      await start.waitForFunction(() => window.VildaAuthUI?.isBootReady());
      await start.evaluate(async ({ userId, password }) => {
        if (!window.VildaVault.isUnlocked()) await window.VildaVault.unlockUser(userId, password);
      }, { userId, password: FICTIONAL_VAULT_PASSWORD });
      // Reacquire Start after the account change. The shell can replace the
      // locked frame during sign-in, just as on the initial account setup.
      await page.waitForFunction(id => {
        const owner = document.querySelector('iframe.app-pane[title="Start"]')?.contentWindow;
        return [window, owner].every(view => view?.VildaVault?.getCurrentUser()?.userId === id
          && view.VildaVault.isUnlocked() && view.VildaAuthUI?.isBootReady()
          && !view.document.documentElement.classList.contains('vilda-auth-locked'));
      }, userId);
      start = await shellFrame(page, 'Start');
      await readyForPatient(start);
      expect(await start.evaluate(() => window.VildaVault.getCurrentUser().userId)).toBe(userId);
      expect(await start.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots[0].payload, patientId)).toEqual(original);
    }
    await useSavedFixturePlan(page, start);
    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    let owner = await shellFrame(page, 'DocPro');
    await readyForPatient(owner);
    const professional = owner.locator('#professionalConfirmBtn');
    if (await professional.isVisible()) await professional.click();
    await loadPatient(owner, fixture.ids.b, 'restore', { clear: true });
    await settled(owner);
    await loadPatient(owner, patientId, choice);
    await settled(owner);
    const visitId = await expectWorkingVisit(start, patientId, choice);
    const reference = await expectSaved(page, owner, {
      patientId, original, choice, label: `DocPro-${choice}`,
    });

    await page.evaluate(() => window.VildaShell.navigate('start'));
    owner = await shellFrame(page, 'Start');
    await settled(owner);
    expect(await expectWorkingVisit(owner, patientId, choice)).toBe(visitId);
    await expectSaved(page, owner, { patientId, original, choice, reference, label: `Start-${choice}` });

    // Żadne collectUserData/readyForPatient pomiędzy nawigacją a F5: odczyty
    // powyżej są bez efektów ubocznych, a reload uruchamia prawdziwy flush sesji.
    await page.reload({ waitUntil: 'load' });
    owner = await shellFrame(page, 'Start');
    await useSavedFixturePlan(page, owner);
    await settled(owner);
    await expectSaved(page, owner, { patientId, original, choice, reference, label: `F5-${choice}` });
    expect(await expectWorkingVisit(owner, patientId, choice)).toBe(visitId);
    if (mode === 'rollback') {
      // Poprzednie wydanie nadal czyta pierwotny format.
      const snapshots = await owner.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, patientId);
      expect(snapshots).toHaveLength(snapshotCount);
      expect(snapshots[0].payload).toEqual(original);
    } else await expectVaultUnchanged(owner, patientId, original, snapshotCount);
  });
}

test('stary zapis bez PAL: nowy pomiar z DocPro pozostaje szkicem po Start i F5', async ({ page }) => {
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const legacy = JSON.parse(JSON.stringify(fixture.patients.a));
  legacy.name = 'Fikcyjny Cezary Stary Zapis';
  legacy.advanced.name = legacy.name;
  legacy.advanced.data.name = legacy.name;
  legacy.user.firstName = 'Cezary Stary Zapis';
  legacy.user.weight = 75;
  legacy.advanced.data.currentWeight = 75;
  expect(legacy).not.toHaveProperty('plan');
  expect(legacy).not.toHaveProperty('intake');
  const { patientId, original } = await fixture.frame.evaluate(async payload => {
    const id = (await window.VildaVault.savePatient(payload, { dedup: false })).patientId;
    return { patientId: id, original: (await window.VildaVault.getPatient(id)).snapshots[0].payload };
  }, legacy);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  let owner = await shellFrame(page, 'DocPro');
  // The new DocPro frame must independently confirm the fictional plan
  // before the account-scoped restore can consume its clinical session.
  await useSavedFixturePlan(page, owner);
  await settled(owner);
  const professional = owner.locator('#professionalConfirmBtn');
  if (await professional.isVisible()) await professional.click();
  await loadPatient(owner, fixture.ids.b, 'restore', { clear: true });
  await settled(owner);
  await loadPatient(owner, patientId, 'new');
  await settled(owner);
  const visitId = await expectWorkingVisit(fixture.frame, patientId, 'new');
  const options = { patientId, original, choice: 'new', compareUnowned: false };
  const reference = await expectSaved(page, owner, { ...options, label: 'legacy-DocPro-new' });
  const baseline = await observed(owner);
  expect(Number.isFinite(baseline.main.plan?.palFactor), 'domyślny PAL z rzeczywistego API aplikacji').toBe(true);

  await page.evaluate(() => window.VildaShell.navigate('start'));
  owner = await shellFrame(page, 'Start');
  await settled(owner);
  await expectSaved(page, owner, { ...options, reference, label: 'legacy-Start-new' });
  expect(await expectWorkingVisit(owner, patientId, 'new')).toBe(visitId);
  await expect(owner.locator('#palFactor')).toHaveValue(String(baseline.main.plan.palFactor));
  await expect(owner.locator('#intakePal')).toHaveValue(String(baseline.main.intake.pal));

  await page.reload({ waitUntil: 'load' });
  owner = await shellFrame(page, 'Start');
  await useSavedFixturePlan(page, owner);
  await settled(owner);
  await expectSaved(page, owner, { ...options, reference, label: 'legacy-F5-new' });
  expect(await expectWorkingVisit(owner, patientId, 'new')).toBe(visitId);
  const after = await observed(owner);
  expect(after.main.plan.palFactor).toBe(baseline.main.plan.palFactor);
  expect(after.main.intake.pal).toBe(baseline.main.intake.pal);
  const snapshots = await owner.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, patientId);
  expect(snapshots).toHaveLength(1);
  expect(snapshots[0].payload, 'stary rekord pozostaje niezmieniony po odtworzeniu nowej wizyty').toEqual(original);
});
