import { test as gabinetTest } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { clinicalFingerprint, createFictionalVault, fictionalPatient, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

for (const width of [390, 1024]) {
  for (const [field, query] of [['nazwisku', 'Fikcyjny'], ['imieniu', 'Ant']]) {
    gabinetTest(`Gabinet: szukanie po ${field} w ${width}px, pełne nazwy i wybór klawiaturą`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const { ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true });
      const record = () => page.evaluate(async ids => Promise.all(Object.values(ids).map(async id =>
        (await window.VildaVault.getPatient(id)).snapshots)), ids);
      const recordLoaded = id => page.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id &&
        !!document.querySelector('#vhomeGabinetHeader')?.getClientRects().length &&
        !window.VildaDataImportExport.getPatientLoadPresentation() && !window.VildaHomeEncounter.state(id).busy, id);
      const start = page.locator('#vhomeGabinetStart');
      await start.locator('[data-entry="office"]').click();
      const before = await record();
      const search = start.getByRole('searchbox');
      await search.fill(query);
      const results = start.locator('#vgs-results');
      const target = results.getByRole('button', { name: /Fikcyjny Antoni/ });
      await expect(target).toBeVisible();
      const names = results.locator('.vgs-name');
      expect(await names.evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent))).toEqual([]);
      const { left, right, viewport } = await results.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return { left: rect.left, right: rect.right, viewport: innerWidth };
      });
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(viewport);
      const index = (await names.allTextContents()).findIndex(name => name.includes('Antoni'));
      expect(index).toBeGreaterThanOrEqual(0);
      await search.focus();
      for (let i = 0; i <= index; i++) await page.keyboard.press('ArrowDown');
      await expect(target).toBeFocused();
      await page.keyboard.press('Enter');
      const header = page.locator('#vhomeGabinetHeader');
      await recordLoaded(ids.a);
      await expect(header).toContainText('Antoni');
      expect(await record()).toEqual(before);
      await page.setViewportSize({ width: width === 390 ? 1024 : 390, height: 844 });
      await expect(header).toContainText('Antoni');
      expect(await record()).toEqual(before);
      // A selection from an edited visit must still require the clinician's
      // decision. Discarding this draft must not change either saved record.
      await openVisitAnalysis(page, 'new');
      await page.locator('#weight').fill('42');
      const menu = await visibleChromeMenu(page);
      await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
      const directory = page.locator('.vilda-patient-database');
      await directory.locator(`.pt-row[data-patient-id="${ids.b}"] .pt-row-open`).click();
      const guard = page.getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem/ });
      await expect(guard).toBeVisible();
      await guard.getByRole('button', { name: /^Odrzuć .* i wczytaj/ }).click();
      await recordLoaded(ids.b);
      await expect(header).toContainText('Beata');
      expect(await record()).toEqual(before);
    });
  }
}

for (const width of [390, 1024]) {
  for (const fieldId of ['lastName', 'firstName']) {
    test(`konto podstawowe: podpowiedzi pacjentów przy ${fieldId}, ${width}px: pełne nazwy i wybór klawiaturą`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(() => localStorage.setItem('showMobileDock', 'false'));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol)
          ? route.continue() : route.abort();
      });
      const fixture = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true });
      // The autocomplete cache is populated at startup. Reload after creating
      // the synthetic records, using the same persistence path as a normal visit.
      await page.reload({ waitUntil: 'load' });
      await readyForPatient(page);
      const savedRecord = await page.evaluate(id => window.VildaVault.getPatient(id), fixture.ids.a);

      // A name-only query may intentionally skip the unsaved-data guard. Give
      // this draft a real clinical edit before asserting that warning below.
      await page.locator('#height').fill('155');
      const input = page.locator(`#${fieldId}`);
      await input.fill(fieldId === 'lastName' ? 'Fikcyjny' : 'Ant');
      const suggestions = page.locator('.vilda-ac-dd');
      await expect(suggestions).toBeVisible();
      await expect(suggestions.locator('.vilda-ac-nm', { hasText: 'Fikcyjny Antoni' })).toHaveCount(1);
      if (fieldId === 'lastName') {
        await expect(suggestions.locator('.vilda-ac-nm', { hasText: 'Fikcyjny Beata' })).toHaveCount(1);
      }

      const geometry = await page.evaluate(id => {
        const active = document.getElementById(id).getBoundingClientRect();
        const dropdown = document.querySelector('.vilda-ac-dd').getBoundingClientRect();
        return {
          left: dropdown.left, right: dropdown.right, width: dropdown.width,
          inputLeft: active.left, inputWidth: active.width, top: dropdown.top, inputBottom: active.bottom,
          clippedNames: [...document.querySelectorAll('.vilda-ac-nm')]
            .filter(node => node.scrollWidth > node.clientWidth).map(node => node.textContent),
        };
      }, fieldId);
      expect(Math.abs(geometry.left - geometry.inputLeft), 'lista zaczyna się przy aktywnym polu').toBeLessThanOrEqual(1);
      expect(Math.abs(geometry.width - geometry.inputWidth), 'lista używa pełnej szerokości aktywnego pola').toBeLessThanOrEqual(1);
      expect(geometry.top).toBeGreaterThanOrEqual(geometry.inputBottom);
      expect(geometry.left).toBeGreaterThanOrEqual(0);
      expect(geometry.right).toBeLessThanOrEqual(width);
      expect(geometry.clippedNames, 'pełne nazwisko i imię pozwalają odróżnić pacjentów').toEqual([]);

      const names = await suggestions.locator('.vilda-ac-nm').allTextContents();
      const targetIndex = names.indexOf('Fikcyjny Antoni');
      expect(targetIndex).toBeGreaterThanOrEqual(0);
      for (let index = 0; index <= targetIndex; index++) await input.press('ArrowDown');
      await expect(suggestions.locator('.is-hi .vilda-ac-nm')).toHaveText('Fikcyjny Antoni');
      await expect.poll(() => page.evaluate(() => {
        const indicator = window.VildaSaveStatusIndicator;
        const decision = indicator.getCurrentDecision();
        return { displayed: indicator.getState(), ready: decision.ready, actual: decision.state };
      })).toEqual({ displayed: 'new_patient', ready: true, actual: 'new_patient' });
      await input.press('Enter');
      await expect(suggestions).toBeHidden();
      // The query and measurement belong to the new draft. Confirm the real
      // unsaved-data guard instead of bypassing it through the loading API.
      const guard = page.getByRole('dialog', { name: 'Zapisać wpisane dane przed wczytaniem?' });
      await expect(guard).toBeVisible();
      await guard.getByRole('button', { name: 'Odrzuć dane i wczytaj', exact: true }).click();
      await expect(guard).toHaveCount(0);
      const loadChoice = page.locator('#vildaLoadChoiceModal');
      await expect(loadChoice).toBeVisible();
      await loadChoice.locator('#vildaLcmRestore').click();
      await expect(loadChoice).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(fixture.ids.a);
      await expect(page.locator('#lastName')).toHaveValue('Fikcyjny');
      await expect(page.locator('#firstName')).toHaveValue('Antoni');
      await expect(page.locator('#height')).toHaveValue(String(fixture.patients.a.user.height));
      await expect(page.locator('#weight')).toHaveValue(String(fixture.patients.a.user.weight));
      expect(await page.evaluate(id => window.VildaVault.getPatient(id), fixture.ids.a), 'wybór zachowuje zapisany rekord').toEqual(savedRecord);

      await readyForPatient(page);
      const beforeResize = await clinicalFingerprint(page, fixture.ids.a);
      await page.setViewportSize({ width: width === 390 ? 1024 : 390, height: 844 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
      });
      expect(await clinicalFingerprint(page, fixture.ids.a), 'zmiana układu zachowuje dane i dokumentację pacjenta').toEqual(beforeResize);
    });
  }
}

test('konto podstawowe zapisuje SDS z wieku odtworzonej wizyty od razu po wyborze pacjenta', async ({ page }) => {
  const a = fictionalPatient();
  const b = fictionalPatient({ firstName: 'Bartosz' });
  delete b.user.dobISO;
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, { a, b });
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  const snapshots = id => page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, id);
  const originalA = await snapshots(ids.a), originalB = await snapshots(ids.b);

  async function restoreAndSave(id, clear = false) {
    await loadPatient(page, id, 'restore', { clear });
    await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
    return page.evaluate(async () => {
      const exactAge = window.VildaDobAge.readExactAge();
      const current = window.collectUserData();
      const saved = await window.saveUserData();
      return { exactAge, exported: current.advanced.data.blum, saved: saved?.advanced?.data?.blum };
    });
  }
  const first = await restoreAndSave(ids.a);
  expect(first.exactAge).toMatchObject({ totalMonths: 156, days: 4748 });
  const dated = { reason: 'not-short-stature', heightSds: -0.2686797329492419 };
  expect(first.exported).toMatchObject(dated);
  expect(first.saved).toMatchObject(dated);
  const savedA = await snapshots(ids.a);
  expect(savedA.slice(1)).toEqual(originalA);
  expect(savedA[0].payload).toMatchObject({ visit: { patientId: ids.a }, user: {
    firstName: 'Antoni', age: 13, dobISO: '2013-06-17', measuredAtISO: '2026-06-17'
  }, advanced: { data: { blum: dated } } });
  expect(await snapshots(ids.b)).toEqual(originalB);

  const second = await restoreAndSave(ids.b, true);
  expect(second.exactAge).toBeNull();
  const manual = { reason: 'not-short-stature', heightSds: -0.26927439726082497 };
  expect(second.exported).toMatchObject(manual);
  expect(second.saved).toMatchObject(manual);
  const savedB = await snapshots(ids.b);
  expect(savedB.slice(1)).toEqual(originalB);
  expect(savedB[0].payload).toMatchObject({ visit: { patientId: ids.b }, user: {
    firstName: 'Bartosz', age: 13, ageMonths: 0, measuredAtISO: '2026-06-17'
  }, advanced: { data: { blum: manual } } });
  expect(savedB[0].payload.user.dobISO).toBeFalsy();
  expect(await snapshots(ids.a)).toEqual(savedA);
});
