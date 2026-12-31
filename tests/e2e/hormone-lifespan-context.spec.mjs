import { expect, test } from '../support/test-czas.mjs';
import { quickFill, quickSelect, closePatientEditor } from '../support/lab-puberty-quick.mjs';

// The diagram consumes the production converter's current context. All people
// below are fictional; no mock context API substitutes for the form or vault.
test.use({ serviceWorkers: 'block' });

const chart = (page) => page.locator('#labHormoneLifespan');
const ageMarker = (page) => chart(page).locator('[data-patient-age-marker]');
const names = { lh: 'LH', fsh: 'FSH', inhibin_b: 'Inhibina B', amh: 'AMH', estradiol: 'Estradiol', cortisol: 'Kortyzol' };

async function open(page, patient) {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const date = new Date();
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    localStorage.setItem('vilda-reminders-shown-v1', `${iso}|${Date.now()}`);
    localStorage.setItem('vilda-reminders-closed-v1', `${iso}|${Date.now()}`);
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaLabPubertyRuntime && window.VildaHormoneLifespanRuntime));
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  if (patient) await page.evaluate((data) => {
    if (!window.VildaPersistence.writeShared(data, { force: true })) throw new Error('Cannot seed fictional diagram context');
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
  }, patient);
}

async function choose(page, analyte) {
  await page.locator('#labSubstance').fill(names[analyte]);
  await page.locator(`#labSubstanceDropdown [data-id="${analyte}"]`).click();
}

async function expectAge(page, years) {
  await expect(ageMarker(page)).toHaveCount(1);
  await expect.poll(async () => Number(await ageMarker(page).getAttribute('data-patient-age-marker'))).toBeCloseTo(years, 6);
}

test('unknown context never becomes a fictional patient and local LH edits determine the diagram', async ({ page }) => {
  await open(page);
  await choose(page, 'lh');
  await expect(chart(page)).toBeHidden();
  await quickSelect(page, 'Sex', 'F');
  await expect(chart(page)).toBeVisible();
  await expect(ageMarker(page)).toHaveCount(0);
  await quickFill(page, 'AgeYears', '0');
  await quickFill(page, 'AgeMonths', '3');
  await quickSelect(page, 'Preterm', 'no');
  await closePatientEditor(page);
  await expectAge(page, 0.25);
  await expect(chart(page).locator('[data-hormone="lh"]')).toHaveAttribute('aria-pressed', 'true');
  await quickSelect(page, 'Preterm', 'yes');
  await expect(ageMarker(page)).toHaveCount(0);
  await page.locator('#labClearBtn').click();
  await expect(chart(page)).toBeHidden();
  await expect(ageMarker(page)).toHaveCount(0);
});

test('diagram controls do not change the clinical assessment, entered result or shared patient data', async ({ page }) => {
  await open(page, { name: 'Fikcyjna pacjentka wykresu', sex: 'F', age: 0, ageMonths: 4 });
  await choose(page, 'inhibin_b');
  await page.locator('#labValue').fill('80');
  await quickSelect(page, 'Preterm', 'no');
  await closePatientEditor(page);
  const before = await page.evaluate(() => ({
    shared: window.VildaPersistence.readShared(),
    assessment: window.VildaLabPubertyRuntime.getAssessment(),
  }));
  await expectAge(page, 4 / 12);
  await chart(page).locator('[data-hormone="amh"]').click();
  await chart(page).locator('[data-hormone="e2"]').click();
  await chart(page).locator('[data-view="mini"]').click();
  await expectAge(page, 4 / 12);
  await chart(page).locator('[data-view="life"]').click();
  await expect(page.locator('#labValue')).toHaveValue('80');
  const after = await page.evaluate(() => ({
    shared: window.VildaPersistence.readShared(),
    assessment: window.VildaLabPubertyRuntime.getAssessment(),
  }));
  expect(after).toEqual(before);
});

test('a real patient switch clears legacy overrides, a same-patient refresh preserves them, and vault lock clears the diagram', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#LifeChart!2026', { label: 'Fikcyjny sejf wykresu', iterations: 10000 }));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI && window.VildaHormoneLifespanRuntime
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  const people = await page.evaluate(async () => {
    const list = [];
    for (const user of [
      { name: 'Fikcyjna osoba wykresu A', sex: 'F', age: 30, ageMonths: 0 },
      { name: 'Fikcyjna osoba wykresu B', sex: 'M', age: 8, ageMonths: 0 },
    ]) {
      const saved = await window.VildaVault.savePatient({ name: user.name, user, puberty: {},
        perinatal: { gestationalWeeks: 32, gestationalDays: 2 } }, { dedup: false });
      list.push({ id: saved.patientId, user });
    }
    return list;
  });
  async function loadPerson(person) {
    await page.evaluate(({ id, user }) => {
      window._vildaCurrentPatientId = id;
      sessionStorage.setItem('vildaCurrentPatientId', id);
      window.VildaPersistence.writeShared(user, { force: true });
      document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: id } }));
    }, person);
    await expect.poll(() => page.evaluate((id) => window.VildaPubertySource.kontekstPacjenta(id).status, person.id)).toBe('ready');
  }
  await loadPerson(people[0]);
  await choose(page, 'amh');
  await expectAge(page, 30);
  await page.locator('#labPatientToggle').click();
  await page.locator('#labOverrideAge').fill('16');
  await page.locator('#labOverrideSex').selectOption('M');
  await expectAge(page, 16);
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:session-changed')));
  await expect(page.locator('#labOverrideAge')).toHaveValue('16');
  await expectAge(page, 16);
  await loadPerson(people[1]);
  await expect(page.locator('#labOverrideAge')).toHaveValue('');
  await expect(page.locator('#labOverrideSex')).toHaveValue('');
  await expectAge(page, 8);
  // A known preterm birth remains relevant even when a local selector is
  // contradicted. The clinical form and patient record themselves are unchanged.
  await page.evaluate((person) => {
    window.VildaPersistence.writeShared({ ...person.user, age: 0, ageMonths: 4 }, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
  }, people[1]);
  await choose(page, 'lh');
  await quickSelect(page, 'Preterm', 'no');
  await expect.poll(() => page.evaluate(() => window.VildaHormoneLifespanRuntime.getState().preterm)).toBe('yes');
  await expect(ageMarker(page)).toHaveCount(0);
  // Prematurity does not disqualify the older-child source. Verify that a real
  // numerical result, including its accessible description, is cleared on lock.
  await page.evaluate((person) => {
    window.VildaPersistence.writeShared({ ...person.user, age: 12, ageMonths: 0 }, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
  }, people[1]);
  await page.locator('#labValue').fill('2.12345');
  await expect(chart(page).locator('[data-patient-concentration="lh"]')).toHaveCount(1);
  await expect(chart(page).locator('[data-lifespan="chart-desc"]')).toContainText('2,12345');
  await page.evaluate(() => window.VildaVault.lock());
  await expect(chart(page)).toBeHidden();
  await expect(ageMarker(page)).toHaveCount(0);
  await expect(chart(page).locator('[data-patient-concentration]')).toHaveCount(0);
  await expect(chart(page).locator('[data-lifespan="chart-desc"]').filter({ hasText: '2,12345' })).toHaveCount(0);
});

