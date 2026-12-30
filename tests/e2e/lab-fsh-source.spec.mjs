import { expect, test } from '../support/test-czas.mjs';
import { quickSelect, quickFill, closePatientEditor } from '../support/lab-puberty-quick.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';
import { odrzucSzkicGoscia } from '../support/zmiana-planu-okno.mjs';

// Fictional patients only. Manufacturer table medians remain separate from
// clinical Mayo RI, exact-age reference profiles and the daily Stricker curves.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);
const host = page => page.locator('#labFshSource');
const card = page => host(page).locator('.vilda-fsh-source');
const median = page => card(page).locator('[data-fsh-source="median"]');
const details = page => card(page).locator('details');
const panel = page => page.locator('.vilda-hormone-lifespan');
const phase = page => page.locator('#labPubertyReproductiveContext');
const assessment = page => page.locator('#labPubertyAssessment .vilda-lab-assessment');
const comparison = page => assessment(page).locator('[data-comparison="age"]');

async function loadPatient(page, { age = 30, months = 0, sex = 'F', gnrhaStatus = '' } = {}) {
  const id = await page.evaluate(async ({ age, months, sex, gnrhaStatus }) => {
    const user = { name: 'Fikcyjna Osoba FSH Źródło', sex, age, ageMonths: months };
    const saved = await window.VildaVault.savePatient({ name: user.name, user,
      puberty: gnrhaStatus ? { gnrhaStatus } : {} }, { dedup: false });
    window._vildaCurrentPatientId = saved.patientId;
    sessionStorage.setItem('vildaCurrentPatientId', saved.patientId);
    if (!window.VildaPersistence.writeShared(user, { force: true })) throw new Error('Cannot load fictional FSH source patient');
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: saved.patientId } }));
    return saved.patientId;
  }, { age, months, sex, gnrhaStatus });
  await expect.poll(() => page.evaluate(id => window.VildaPubertySource.kontekstPacjenta(id).status, id)).toBe('ready');
  return id;
}

async function settleMain(page) {
  await page.waitForFunction(() => {
    const persistence = window.VildaPersistence;
    const state = window.vildaGetPersistAutosaveCoalescingSnapshot?.();
    return persistence && !persistence.isAutosaveSuppressed() && !persistence.isRestoring()
      && !window.VildaDobAge?.restorePending?.() && state && !state.hasPendingSaveTimer
      && !state.hasPendingForceSaveTimer && !state.hasPendingElementRefreshTimer;
  });
}

async function prepare(page, { width = 1440, anonymous = false } = {}) {
  await page.setViewportSize({ width, height: 1000 });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const date = new Date();
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    for (const state of ['shown', 'closed']) localStorage.setItem(`vilda-reminders-${state}-v1`, `${iso}|${Date.now()}`);
  });
  await page.goto(anonymous ? '/index.html' : '/przelicznik-jednostek.html', { waitUntil: 'load' });
  if (anonymous) {
    for (const button of [page.locator('#consent-decline'), page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true })]) {
      if (await button.isVisible()) await button.click();
    }
    await czekajNaOdtworzenieSesji(page);
    await settleMain(page);
    return null;
  }
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#FictionalFshSource!2026', {
    label: 'Fikcyjny sejf informacji producenta FSH', iterations: 10000,
  }));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaFshSourceRuntime
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  return loadPatient(page, { age: 30 });
}

async function choose(page, raw = '10', analyte = 'fsh') {
  await page.locator('#labSubstance').fill(analyte === 'estradiol' ? 'Estradiol' : analyte === 'cortisol' ? 'Kortyzol' : analyte.toUpperCase());
  await page.locator(`#labSubstanceDropdown [data-id="${analyte}"]`).click();
  if (analyte === 'fsh' || analyte === 'lh') {
    await page.locator('#labUnit').selectOption('IU/L');
    await page.locator('#labUnitTarget').selectOption('IU/L');
  }
  await page.locator('#labValue').fill(raw);
}

async function expectSource(page, value = 6.9, phaseId = 'follicular') {
  await expect(host(page)).toBeVisible();
  await expect(card(page)).toHaveAttribute('data-source-id', 'roche-elecsys-fsh-2024-group-medians');
  await expect(card(page)).toHaveAttribute('data-cycle-phase', phaseId);
  await expect(median(page)).toHaveAttribute('data-source-value', String(value));
  await expect(median(page)).toHaveAttribute('data-source-unit', 'IU/L');
  await expect(median(page)).toContainText(String(value).replace('.', ','));
  await expect(card(page)).toContainText(/wiek.*nie\s*podan/i);
  await expect(card(page)).not.toContainText(/18[–-]37|poniżej mediany|powyżej mediany/i);
  await expect(card(page).locator('input, select, textarea, [data-result-point], [data-patient-concentration], [data-median-point]')).toHaveCount(0);
  await expect(panel(page).locator('[data-patient-concentration="fsh"]')).toHaveCount(0);
}

async function expectCleared(page) {
  await expect(host(page)).toBeHidden();
  await expect(card(page)).not.toHaveAttribute('data-source-id');
  await expect(median(page)).toBeEmpty();
  await expect(card(page).locator('[data-fsh-source="sources"]')).toBeEmpty();
  await expect(details(page)).not.toHaveAttribute('open');
}

async function expectRange(page, lower, upper, status) {
  await expect(comparison(page)).toHaveAttribute('data-status', status);
  await expect(comparison(page).locator('.vilda-lab-axis')).toHaveAttribute('data-range-lower', String(lower));
  await expect(comparison(page).locator('.vilda-lab-axis')).toHaveAttribute('data-range-upper', String(upper));
  await expect(comparison(page)).toHaveAttribute('data-applicability', 'source-reference');
  await expect(page.locator('#labResultStatus')).toBeEmpty();
}

test('FSH source follows typed cycle context and clears after incompatible context, person changes or vault lock', async ({ page }) => {
  await prepare(page, { width: 320 });
  await choose(page);
  // E2's separate local selector is not the FSH Cykl / menopauza control.
  await choose(page, '100', 'estradiol');
  await page.locator('#labPatientToggle').click();
  await page.locator('#labOverrideCycle').selectOption('ovulation');
  await choose(page);
  await expect(phase(page)).toHaveValue('unknown');
  await expectCleared(page);
  await phase(page).selectOption('follicular');
  await expectSource(page);
  for (const view of ['mini', 'puberty']) {
    await panel(page).locator(`[data-view="${view}"]`).click();
    await expectCleared(page);
    await panel(page).locator('[data-view="life"]').click();
    await expectSource(page);
  }
  await panel(page).locator('[data-hormone="fsh"]').click();
  await expectCleared(page);
  await panel(page).locator('[data-hormone="fsh"]').click();
  await expectSource(page);
  await panel(page).locator('.vhl-compare-toggle').click();
  await expectCleared(page);
  await panel(page).locator('[data-view="life"]').click();
  await expectSource(page);
  await quickFill(page, 'AgeYears', '10');
  await quickFill(page, 'AgeMonths', '0');
  await closePatientEditor(page);
  await expectCleared(page);
  await quickFill(page, 'AgeYears', '30');
  await closePatientEditor(page);
  await phase(page).selectOption('follicular');
  await expectSource(page);
  await quickSelect(page, 'Sex', 'M');
  await expectCleared(page);
  await quickSelect(page, 'Sex', 'F');
  await closePatientEditor(page);
  await expect(phase(page)).toHaveValue('unknown');
  await expectCleared(page);
  await phase(page).selectOption('luteal');
  await expectSource(page, 3.6, 'luteal');
  for (const raw of ['', 'abc', '-1']) {
    await page.locator('#labValue').fill(raw);
    await expectCleared(page);
  }
  await page.locator('#labValue').fill('10');
  await expectSource(page, 3.6, 'luteal');
  await choose(page, '100', 'cortisol');
  await expectCleared(page);
  await choose(page);
  await phase(page).selectOption('follicular');
  await expectSource(page);
  await loadPatient(page, { age: 55 });
  await expect(page.locator('#labValue')).toHaveValue('');
  await expect(phase(page)).toHaveValue('unknown');
  await expectCleared(page);
  await choose(page, '67');
  await phase(page).selectOption('postmenopause');
  await expectSource(page, 67, 'postmenopause');
  await loadPatient(page, { gnrhaStatus: 'w-trakcie' });
  await choose(page);
  await phase(page).selectOption('follicular');
  await expect.poll(() => page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment().evaluation.input.treatment.gnrha)).toBe('yes');
  await expectCleared(page);
  await loadPatient(page);
  await choose(page);
  await phase(page).selectOption('follicular');
  await expectSource(page);
  await page.evaluate(() => window.VildaVault.lock());
  await expect(host(page)).toBeHidden();
  await expect(page.locator('[data-source-id="roche-elecsys-fsh-2024-group-medians"], #labFshSource [data-source-value]')).toHaveCount(0);
  await page.evaluate(() => document.querySelector('#labHormoneLifespan [data-view="life"]')?.click());
  await expect(host(page)).toBeHidden();
});

test('FSH source excludes persisted anonymous current GnRHa without lending that fact to a named patient', async ({ page }) => {
  await prepare(page, { anonymous: true });
  async function editCurrentMain(status) {
    if (!page.url().endsWith('/index.html')) await page.goto('/index.html', { waitUntil: 'load' });
    await czekajNaOdtworzenieSesji(page);
    await settleMain(page);
    await expect(page.locator('#name')).toHaveValue('');
    expect(await page.evaluate(() => window._vildaCurrentPatientId || sessionStorage.getItem('vildaCurrentPatientId') || '')).toBe('');
    await page.locator('#sex').selectOption('F');
    await page.locator('#age').fill('30');
    await page.locator('#ageMonths').fill('0');
    await page.locator('#ageMonths').dispatchEvent('change');
    if (!await page.locator('#tannerStageWrap').isVisible()) await page.locator('#tannerToggleBtn').click();
    if (!await page.locator('#pubertyOptionalDetails').evaluate(element => element.open)) {
      await page.locator('#pubertyOptionalDetails > summary').click();
    }
    await page.locator('#pubertyGnrhaStatus').selectOption(status);
    await settleMain(page);
    // The fact is entered through the visible main form. Flush the real
    // persistence path before navigating, rather than manufacturing its data.
    await page.evaluate(() => {
      window.vildaPersistFlushNow?.({ force: true });
      window.VildaDataImportExport.saveMainSessionNow();
    });
    await expect.poll(() => page.evaluate(() => window.VildaPersistence.readMainSession()?.puberty?.gnrhaStatus || '')).toBe(status);
    await expect.poll(() => page.evaluate(() => {
      const user = window.VildaPersistence.readShared();
      return { sex: user.sex, age: Number(user.age), months: Number(user.ageMonths) };
    })).toEqual({ sex: 'F', age: 30, months: 0 });
  }
  async function returnToFsh() {
    await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.VildaFshSourceRuntime && window.VildaLabPubertyRuntime);
    await choose(page);
    await phase(page).selectOption('follicular');
    await expectRange(page, 2.9, 14.6, 'within');
    await expect(page.locator('#labResultBig .lab-result-big-value')).toHaveText('10');
    await expect(comparison(page).locator('.vilda-lab-axis-marker')).toHaveCount(1);
  }

  await editCurrentMain('w-trakcie');
  await returnToFsh();
  await expectCleared(page);
  await editCurrentMain('');
  await returnToFsh();
  await expectSource(page);
  await editCurrentMain('w-trakcie');
  await returnToFsh();
  await expectCleared(page);

  // A separate fictional vault identity must not inherit the anonymous main
  // session's positive therapy fact, even at the same sex and age.
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#FictionalFshSource!2026', {
    label: 'Fikcyjny sejf rozdzielenia kontekstów FSH', iterations: 10000,
  }));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaFshSourceRuntime
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  // The account reads nothing of the guest's form. As in the app, that form is
  // discarded on Start before a patient of this account can be loaded. The same
  // fact is then entered on this account with no patient chosen: it stays there.
  await odrzucSzkicGoscia(page);
  await editCurrentMain('w-trakcie');
  await returnToFsh();
  await expectCleared(page);
  await loadPatient(page);
  await choose(page);
  await phase(page).selectOption('follicular');
  await expectSource(page);
  await expectRange(page, 2.9, 14.6, 'within');
});
