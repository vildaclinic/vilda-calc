import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

// Published serum group medians are separate from the illustrative plasma
// curve and the laboratory range. All main-form patients here are fictional.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120_000);
const panel = page => page.locator('.vilda-hormone-lifespan');
const point = page => panel(page).locator('[data-patient-concentration="amh"]');
const divisor = 28.99;
const AGE_28 = { profile: 'fda2017-female-amh-age-26-under31', median: 27.27, group: '26–30 lat', labelNg: '3,82' };
const AGE_44 = { profile: 'fda2017-female-amh-age-41-under46', median: 3.86, group: '41–45 lat', labelNg: '0,541' };

async function prepareMainPatient(page, age, width) {
  await page.setViewportSize({ width, height: 1000 });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const d = new Date(), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (const key of ['shown', 'closed']) localStorage.setItem(`vilda-reminders-${key}-v1`, `${iso}|${Date.now()}`);
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaHormoneLifespanRuntime));
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#FemaleAdultAmhReference!2026', {
    label: 'Fikcyjny sejf dorosłych odniesień AMH', iterations: 10000,
  }));
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaDobAge &&
    typeof window.applyLoadedData === 'function' && !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaPlanKonta(page);
  await page.waitForFunction(() => {
    const state = window.vildaGetPersistAutosaveCoalescingSnapshot?.();
    return !window.__vildaPersistRestoring && (!state || !state.hasPendingSaveTimer &&
      !state.hasPendingForceSaveTimer && !state.hasPendingElementRefreshTimer);
  });
  const id = await page.evaluate(async age => {
    const user = { name: 'Fikcyjna Pacjentka dorosłego AMH', lastName: 'Fikcyjna', firstName: 'Pacjentka dorosłego AMH',
      sex: 'F', age, ageMonths: 0, weight: 60, height: 165 };
    const saved = await window.VildaVault.savePatient({ name: user.name, user, puberty: {} }, { dedup: false });
    const record = await window.VildaVault.getPatient(saved.patientId);
    await window.VildaDataImportExport.whenInitialMainSessionRestoreSettled();
    window.applyLoadedData(record.snapshots[0].payload);
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: {
      patientId: saved.patientId, savedAtISO: record.snapshots[0].savedAtISO, snapshotCount: 1, source: 'pick',
    } }));
    return saved.patientId;
  }, age);
  await expect(page.locator('#vildaLcmNew')).toBeVisible({ timeout: 20_000 });
  await page.locator('#vildaLcmNew').click();
  await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await page.waitForFunction(() => {
    const state = window.vildaGetPersistAutosaveCoalescingSnapshot?.();
    return !window.__vildaPersistRestoring && (!state || !state.hasPendingSaveTimer &&
      !state.hasPendingForceSaveTimer && !state.hasPendingElementRefreshTimer);
  });
  for (const [key, value] of Object.entries({ age, ageMonths: 0, weight: 60, height: 165 })) {
    await page.locator(`#${key}`).fill(String(value));
    await page.locator(`#${key}`).dispatchEvent('change');
  }
  await page.waitForFunction(() => {
    const state = window.vildaGetPersistAutosaveCoalescingSnapshot?.();
    return !state || !state.hasPendingSaveTimer && !state.hasPendingForceSaveTimer && !state.hasPendingElementRefreshTimer;
  });
  await expect.poll(() => page.evaluate(age => {
    const shared = window.VildaPersistence.readShared();
    return Object.entries({ sex: 'F', age, ageMonths: 0, weight: 60, height: 165 })
      .every(([key, value]) => String(shared[key] ?? '') === String(value) && document.getElementById(key).value === String(value));
  }, age)).toBe(true);
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaHormoneLifespanRuntime);
  await expect.poll(() => page.evaluate(id => window.VildaPubertySource.kontekstPacjenta(id).status, id)).toBe('ready');
  await page.locator('#labSubstance').fill('AMH');
  await page.locator('#labSubstanceDropdown [data-id="amh"]').click();
  await page.locator('#labUnit').selectOption('ng/mL');
  await expect(panel(page)).toBeVisible();
}

async function geometry(page) {
  return panel(page).evaluate(host => [...host.querySelectorAll('[data-female-stable-line="amh"]')].map(path => ({
    d: path.getAttribute('d'), divisor: path.dataset.divisor, ceiling: path.dataset.ceiling,
    viewBox: path.ownerSVGElement.getAttribute('viewBox'),
  })));
}

async function expectSourcePoint(page, example, raw) {
  const group = point(page), value = raw / .1401;
  await expect(group).toHaveAttribute('data-profile', example.profile);
  await expect(group).toHaveAttribute('data-reference-statistic', 'group-median');
  await expect(group).toHaveAttribute('data-divisor', String(divisor));
  await expect(group).toHaveAttribute('data-ceiling', '1');
  await expect(group).toHaveAttribute('data-label-unit', 'ng/mL');
  await expect.poll(async () => Number(await group.getAttribute('data-reference-value'))).toBeCloseTo(example.median, 8);
  await expect.poll(async () => Number(await group.getAttribute('data-value'))).toBeCloseTo(value, 8);
  await expect(group.locator('[data-dot-label="median"]')).toHaveText(`Mediana grupy ≈${example.labelNg} ng/mL`);
  await expect(group).toHaveAccessibleName(new RegExp(`Mediana grupy ${example.group}`));
  await expect(group).not.toHaveAccessibleName(/Mediana dla wieku/);
  await expect(group.locator('[data-result-point]')).toHaveCount(value > divisor ? 0 : 1);
  await expect(group.locator('[data-result-overflow="above"]')).toHaveCount(value > divisor ? 1 : 0);
  const position = await group.evaluate(g => {
    const median = g.querySelector('[data-median-point]'), result = g.querySelector('[data-result-point]');
    const top = +g.dataset.plotTop, bottom = +g.dataset.plotBottom;
    return { median: (bottom - +median.getAttribute('cy')) / (bottom - top),
      result: result ? (bottom - +result.getAttribute('cy')) / (bottom - top) : null,
      sameX: !result || median.getAttribute('cx') === result.getAttribute('cx') };
  });
  expect(position.median).toBeCloseTo(example.median / divisor, 8);
  if (position.result !== null) expect(position.result).toBeCloseTo(value / divisor, 8);
  expect(position.sameX).toBe(true);
}

test('known pregnancy or menopause blocks only the adult group reference and a new patient cannot inherit it', async ({ page }) => {
  await prepareMainPatient(page, 28, 320);
  await page.locator('#labValue').fill('1');
  await expectSourcePoint(page, AGE_28, 1);
  const original = await geometry(page);
  // Use the existing estradiol context editor; no AMH-only field is introduced.
  for (const phase of ['follicular', '', 'pregnancy_t1', 'pregnancy_t2', 'pregnancy_t3', 'postmenopause']) {
    await page.locator('#labSubstance').fill('Estradiol');
    await page.locator('#labSubstanceDropdown [data-id="estradiol"]').click();
    if (!(await page.locator('#labOverrideCycle').isVisible())) await page.locator('#labPatientToggle').click();
    await page.locator('#labOverrideCycle').selectOption(phase);
    await page.locator('#labSubstance').fill('AMH');
    await page.locator('#labSubstanceDropdown [data-id="amh"]').click();
    await page.locator('#labUnit').selectOption('ng/mL');
    await page.locator('#labValue').fill('1');
    if (phase.startsWith('pregnancy_') || phase === 'postmenopause') {
      await expect(point(page)).toHaveCount(0);
      await expect(panel(page).locator('[data-lifespan="scale-note"]')).toContainText('Brak odrębnego odniesienia dla ciąży lub okresu po menopauzie.');
    } else await expectSourcePoint(page, AGE_28, 1);
    await expect.poll(() => geometry(page)).toEqual(original);
  }
  await expect(point(page)).toHaveCount(0);
  const id = await page.evaluate(async () => {
    const user = { name: 'Fikcyjna Druga Pacjentka AMH', sex: 'F', age: 44, ageMonths: 0 };
    const saved = await window.VildaVault.savePatient({ name: user.name, user, puberty: {} }, { dedup: false });
    window._vildaCurrentPatientId = saved.patientId;
    sessionStorage.setItem('vildaCurrentPatientId', saved.patientId);
    window.VildaPersistence.writeShared(user, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: saved.patientId } }));
    return saved.patientId;
  });
  await expect.poll(() => page.evaluate(id => window.VildaPubertySource.kontekstPacjenta(id).status, id)).toBe('ready');
  await expect(page.locator('#labValue')).toHaveValue('');
  await expect(point(page)).toHaveCount(0);
  await page.locator('#labValue').fill('1');
  await expectSourcePoint(page, AGE_44, 1);
  await expect.poll(() => geometry(page)).toEqual(original);
});
