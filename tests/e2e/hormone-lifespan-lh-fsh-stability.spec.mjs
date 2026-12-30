import { expect, test } from '../support/test-czas.mjs';
import { quickSelect, closePatientEditor } from '../support/lab-puberty-quick.mjs';

// Real converter inputs and current-patient persistence drive the production
// renderer. The educational curve must never be rebuilt from the entered value.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const panel = page => page.locator('.vilda-hormone-lifespan');
const dot = (page, id) => panel(page).locator(`[data-patient-concentration="${id}"]`);

async function patient(page, age, months = 0) {
  await page.evaluate(({ age, months }) => {
    if (!window.VildaPersistence.writeShared({ sex: 'M', age, ageMonths: months }, { force: true }))
      throw new Error('Cannot seed fictional patient');
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
  }, { age, months });
}

async function choose(page, id) {
  await page.locator('#labSubstance').click();
  await page.locator('#labSubstance').fill(id.toUpperCase());
  await page.locator(`#labSubstanceDropdown [data-id="${id}"]`).click();
  await page.locator('#labUnit').selectOption('IU/L');
  await expect(panel(page)).toBeVisible();
}

async function open(page, id, age = 44) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const date = new Date();
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    for (const key of ['vilda-reminders-shown-v1', 'vilda-reminders-closed-v1']) localStorage.setItem(key, `${iso}|${Date.now()}`);
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaHormoneLifespanRuntime && window.VildaHormoneLifespanDisplay?.buildMaleGonadotropins);
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await patient(page, age);
  await choose(page, id);
}

async function geometry(page, id) {
  await expect(panel(page).locator(`[data-stable-reference-line="${id}"]`)).toHaveCount(1);
  return panel(page).evaluate((host, id) => {
    const line = host.querySelector(`[data-stable-reference-line="${id}"]`);
    return { path: line.getAttribute('d'), divisor: Number(line.dataset.divisor), ceiling: Number(line.dataset.ceiling),
      dash: getComputedStyle(line).strokeDasharray, viewBox: line.ownerSVGElement.getAttribute('viewBox') };
  }, id);
}

async function sameGeometry(page, id, original) {
  await expect.poll(() => geometry(page, id)).toEqual(original);
  await expect(panel(page).locator(`[data-reference-line="${id}"], [data-reference-background="${id}"]`)).toHaveCount(0);
}

test('known term birth and source qualification gate the infant LH/FSH point without changing the illustration', async ({ page }) => {
  await open(page, 'lh', 0);
  await patient(page, 0, 2);
  for (const id of ['lh', 'fsh']) {
    await choose(page, id);
    await page.locator('#labValue').fill('2');
    await quickSelect(page, 'Preterm', 'no');
    await closePatientEditor(page);
    const original = await geometry(page, id);
    await expect(dot(page, id)).toHaveAttribute('data-profile', `busch2022-male-${id}`);
    await quickSelect(page, 'Preterm', 'yes');
    await closePatientEditor(page);
    await expect(dot(page, id)).toHaveCount(0);
    await sameGeometry(page, id, original);
    await quickSelect(page, 'Preterm', 'no');
    await closePatientEditor(page);
    await expect(dot(page, id)).toHaveAttribute('data-profile', `busch2022-male-${id}`);
    await page.locator('#labValue').fill('<2');
    await expect(dot(page, id)).toHaveCount(0);
    await sameGeometry(page, id, original);
  }
});
