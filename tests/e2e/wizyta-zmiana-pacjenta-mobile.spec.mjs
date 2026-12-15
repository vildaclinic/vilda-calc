import { expect, test } from '@playwright/test';
import { choosePatient, createWorkspacePatient, prepareGabinet, startAnonymousMeasurement } from '../support/gabinet-patient-fixture.mjs';
import { fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, runCardAction } from '../support/gabinet-visit-navigation.mjs';

// P-WIZYTA-ZMIANA-PACJENTA (decyzje właściciela 2026-12-07, makiety T3/T4/T6): on a phone
// the header names the open patient (first name, full surname, age) and the visit
// state; the popover holds the full data and the open visit. Switching patients with a
// visit open shows one bottom sheet above the dock. Only fictional patients are used.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

test('phone header, popover and the end-visit sheet', async ({ page }) => {
  const { frame: start } = await prepareGabinet(page);
  const save = page.locator('[data-header-menu-save]');
  await start.locator('#vhomeGabinetStart [data-entry="office"]').click();
  await expect(start.locator('#vhomeGabinetStart').getByRole('searchbox')).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(save).toBeHidden();
  await choosePatient(start, 'Antoni');
  const p = await start.evaluate(() => {
    const value = window.VildaHomeGabinet.getHeaderPatient();
    return { line: value.firstName + ' · ' + value.ageShort, last: value.lastName, first: value.firstName, ageLabel: value.ageLabel };
  });
  const pill = page.locator('#vildaHeaderSaveStatus');
  await expect(pill).toBeVisible();
  await expect(pill.locator('[data-header-patient-line]')).toHaveText(p.line);
  await expect(pill.locator('[data-header-surname]')).toHaveText(p.last);
  await expect(pill.locator('[data-header-save-label]')).toHaveText('Tylko odczyt');
  await expect(pill).toHaveAttribute('data-header-kind', 'read');
  await expect(pill).toHaveAttribute('aria-label', new RegExp(`${p.ageLabel.replace('.', '\\.')}.*Tylko odczyt\\. Pokaż szczegóły$`));

  const original = page.viewportSize();
  await expect(save).toBeDisabled();
  await expect(save).toHaveAccessibleName('Zapisz zmiany');
  await expect(save.locator('svg')).toBeVisible();
  await expect(save.locator('span').last()).toBeHidden();
  for (const width of [320, 390, 658, 768, 844, 860, 991]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(() => pill.evaluate(node => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const record = rect('.chrome-header-record'), command = rect('[data-header-menu-save]');
      const menu = rect('[data-vilda-chrome-menu-btn]');
      const name = rect('[data-header-patient-line]'), surname = rect('[data-header-surname]');
      const birth = rect('[data-header-birth]'), patient = node.getBoundingClientRect();
      const surnameNode = node.querySelector('[data-header-surname]');
      return {
        centered: Math.abs(command.y + command.height / 2 - menu.y - menu.height / 2) <= 1,
        reachable: command.left >= 0 && command.right <= innerWidth &&
          document.querySelector('[data-header-menu-save]').contains(document.elementFromPoint(command.x + 22, command.y + 22)),
        row: command.width === 44 && command.height === 44 && command.right <= patient.left &&
          patient.right <= rect('#vildaHeaderSearchBtn').left && record.height <= 64,
        fits: surnameNode.scrollWidth <= surnameNode.clientWidth && surname.height > 0 && birth.height > 0 &&
          document.documentElement.scrollWidth <= innerWidth + 1,
        layout: record.width >= 410 ? birth.left > surname.right : birth.top >= surname.bottom,
        identity: innerWidth < 390 || (name.height > 0 && name.bottom <= surname.top)
      };
    })).toEqual({ centered: true, reachable: true, row: true, fits: true, layout: true, identity: true });
  }
  await page.setViewportSize(original);

  const header = start.locator('#vhomeGabinetHeader');
  await runCardAction(start, 'start');
  await expect(pill.locator('[data-header-save-label]')).toHaveText(/^Szkic wizyty \d{2}\.\d{2}$/);
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await start.locator('#weight').fill('47');
  await start.locator('#weight').blur();
  await expect(pill.locator('[data-header-save-label]')).toHaveText('Niezapisane zmiany');
  await expect(pill.locator('[data-header-patient-line]')).toHaveText(p.line);
  await expect(pill.locator('[data-header-surname]')).toHaveText(p.last);

  await pill.click();
  const popover = page.locator('.vilda-save-popover');
  await expect(popover).toBeVisible();
  await expect(popover.locator('.vsp-identity-name')).toContainText(p.first);
  // P-OKIENKO-PACJENTA-A (decyzja właściciela 2026-12-12): one line names the visit, the pill keeps
  // the save state and the popover's primary action is the save itself.
  await expect(popover.locator('[data-vsp-context]')).toHaveText(/^Nowa wizyta \d{2}\.\d{2}\.\d{4} · od \d{2}:\d{2}$/);
  await expect(popover.locator('.vsp-main-btn')).toHaveText('Zapisz zmiany');
  await expect(popover.locator('[data-vsp-action="finish"]')).toBeEnabled();
  await expect(popover.locator('[data-vsp-action="finish"] .vsp-row-title')).toHaveText('Zakończ wizytę');
  // Already on the visit screen: no separate return.
  await expect(popover.locator('[data-vsp-action="return"]')).toHaveCount(0);
  expect(await popover.evaluate(node => {
    const r = node.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth;
  })).toBe(true);
  await pill.click();
  await expect(popover).toBeHidden();

  // Another patient: one bottom sheet, the dock hidden underneath.
  await start.locator('#vhomeGabinetHeader [data-start]').click();
  const office = start.locator('#vhomeGabinetStart');
  const entry = office.locator('[data-entry="office"]');
  const search = office.getByRole('searchbox');
  await expect(entry.or(search).filter({ visible: true })).toBeVisible();
  if (await entry.isVisible()) await entry.click();
  await search.fill('Beata');
  await office.locator('#vgs-results').getByRole('button', { name: /Beata/ }).click();
  const sheet = start.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta', exact: true });
  await expect(sheet).toBeVisible({ timeout: 15_000 });
  await expect(sheet.locator('.vug-pill')).toHaveText('Niezapisane zmiany');
  await expect(sheet.getByRole('button', { name: 'Zapisz, zakończ wizytę i przejdź', exact: true })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Odrzuć zmiany i przejdź', exact: true })).toBeVisible();
  await expect(page.locator('#mobileBottomDock')).toBeHidden();
  const box = await sheet.boundingBox();
  const viewport = page.viewportSize();
  expect(box.y + box.height).toBeGreaterThanOrEqual(viewport.height - 2);
  await sheet.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('#mobileBottomDock')).toBeVisible();
  expect(await start.evaluate(() => window.VildaHomeEncounter.state(sessionStorage.getItem('vildaCurrentPatientId')).mode)).toBe('new');
});

test('Szybka ścieżka przywraca dyskietkę do zapisu pacjenta bez wybranej karty', async ({ page }) => {
  const { frame } = await prepareGabinet(page);
  const save = page.locator('[data-header-menu-save]');
  await startAnonymousMeasurement(frame);
  await frame.waitForFunction(() => Date.now() > Number(window.__vildaPersistClearUntil || 0));
  await expect(save).toBeHidden();
  const count = () => frame.evaluate(async () => (await window.VildaVault.listPatients()).length);
  const before = await count();
  for (const [id, value] of Object.entries({ firstName: 'Klara', lastName: 'Fikcyjna', age: '10', weight: '34', height: '141' })) {
    await frame.locator('#' + id).fill(value);
  }
  await frame.locator('#sex').selectOption('F');
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await expect(page.locator('[data-header-save-status]')).toHaveAttribute('data-save-state', 'new');
  await expect(save).toBeVisible();
  await expect(save).toBeEnabled();
  await save.tap();
  await expect(frame.locator('[data-rapid-receipt]')).toBeVisible({ timeout: 15_000 });
  expect(await count()).toBe(before + 1);
});

test('dwuczłonowe nazwisko wykorzystuje miejsce po zmianie szerokości nagłówka', async ({ page }) => {
  const payload = fictionalPatient({ firstName: 'Zofia' });
  payload.user.lastName = 'Fikcyjna-Przykładowska';
  payload.name = payload.advanced.name = payload.advanced.data.name = payload.user.lastName + ' Zofia';
  const { frame, id } = await createWorkspacePatient(page, payload, { shell: true });
  await openPatientOverview(frame, id);
  const pill = page.locator('#vildaHeaderSaveStatus');
  await expect(pill).toHaveAccessibleName(/Fikcyjna-Przykładowska/);
  const name = pill.locator('.chrome-header-name');
  for (const width of [375, 430, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    if (width === 375) {
      await expect(name).toHaveAttribute('data-wrap', '');
      const rows = await name.evaluate(el => ['::before', '::after'].map(pseudo => getComputedStyle(el, pseudo).content));
      expect(rows[0]).toContain('Zofia Fikcyjna-');
      expect(rows[1]).toContain('Przykładowska');
    } else {
      const surname = pill.locator('[data-header-surname]');
      await expect(surname).toBeVisible();
      await expect(surname).toHaveText(payload.user.lastName);
      await expect.poll(() => surname.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  }
});
