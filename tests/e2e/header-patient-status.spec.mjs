import { devices, expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, fixturePreferences, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

const STATUS = '#vildaHeaderSaveStatus';
const LABELS = { saved: 'Zapisano', dirty: 'Niezapisane', new: 'Nowy pacjent', saving: 'Zapisywanie…', error: 'Błąd zapisu' };
// P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-07): with a Gabinet chart open, the phone
// header names the patient (first name, full surname, age) above the visit and save state.
const PATIENT_LABELS = { saved: /^((Wizyta|Edycja) \d{2}\.\d{2} · zapisano|Tylko odczyt)$/u, dirty: 'Niezapisane zmiany',
  saving: 'Zapisywanie…', error: 'Błąd zapisu — dotknij' };

async function emptySyntheticAccount(page, shell) {
  await fixturePreferences(page, { pro: false });
  await page.goto(shell ? '/app.html#/start' : '/index.html', { waitUntil: 'load' });
  let owner = shell ? await shellFrame(page) : page;
  await owner.waitForFunction(() => Boolean(window.VildaVault));
  await owner.evaluate(() => window.VildaVault.createUser('E2e#PustyNaglowek!2026', {
    label: 'Fikcyjne puste konto statusu nagłówka', iterations: 10000,
  }));
  await page.reload({ waitUntil: 'load' });
  owner = shell ? await shellFrame(page) : page;
  await readyForPatient(owner, { pro: false });
  return owner;
}

// Test dotyczy statusu w nagłówku, więc konto podstawowe dostaje rekord z historią pomiarów
// w formacie Free (growthBasic, #1362). Konto Free z rekordem zapisanym w PRO
// (advanced.data.measurements) sprawdza same-patient-reload-guard.spec.mjs, czerwony do osobnej poprawki
// (decyzja właściciela z 2026-12-22: zmiana masy lub wzrostu nie usuwa pomiarów ze „Spożycia”).
function basicPatient() {
  const patient = fictionalPatient();
  const { measurements, ...data } = patient.advanced.data;
  return { ...patient, advanced: { ...patient.advanced, data }, growthBasic: { data: { measurements } } };
}

async function expectState(page, state, visible = true, patient = false) {
  const status = page.locator(STATUS);
  await expect(status).toHaveAttribute('data-save-state', state);
  if (state === 'hidden') {
    await expect(status).toBeHidden();
    await expect(status).toHaveAttribute('hidden', '');
    await expect(status).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('[data-header-menu-save]')).toBeDisabled();
    await expect(page.locator('[data-header-menu-save]')).toBeHidden();
    return;
  }
  await expect(status.locator('[data-header-save-label]')).toHaveText((patient ? PATIENT_LABELS : LABELS)[state]);
  if (patient) {
    await expect(status.locator('[data-header-patient-line]')).toHaveText(/^Antoni · \d+ (l\.|mies\.)$/u);
    await expect(status.locator('[data-header-surname]')).toHaveText('Fikcyjny');
  }
  if (visible) await expect(status).toBeVisible();
  else await expect(status).toBeHidden();
}

async function anchorGeometry(page) {
  await page.mouse.move(0, 0);
  return page.evaluate(() => {
    const pane = document.querySelector('iframe.app-pane:not([hidden])');
    const owner = pane?.contentDocument || document;
    const box = node => {
      const r = node.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    const form = owner.querySelector('#userSection fieldset.user-card');
    return {
      header: box(document.querySelector('body > header')),
      save: box(document.querySelector('[data-header-menu-save]')),
      search: box(document.querySelector('#vildaHeaderSearchBtn')),
      bell: box(document.querySelector('#vildaRemindersBtn')),
      form: { x: form.getBoundingClientRect().x, y: form.getBoundingClientRect().y + owner.defaultView.scrollY },
    };
  });
}

async function expectStable(page, baseline) {
  await expect.poll(() => anchorGeometry(page), { message: 'changing patient status preserves the header actions and first form position' }).toEqual(baseline);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

// P-OKIENKO-PACJENTA-A (decyzja właściciela 2026-12-12): with a chart open, the phone popover does not
// repeat the pill's save state. Its primary action names the next step instead.
async function expectPopover(page, title, { patientAction } = {}) {
  const status = page.locator(STATUS);
  await status.click();
  const popover = page.locator('.vilda-save-popover');
  await expect(popover).toBeVisible();
  if (patientAction) {
    await expect(popover).toHaveClass(/\bvsp-patient\b/);
    await expect(popover.locator('.vsp-hero-title')).toHaveCount(0);
    await expect(popover.locator('.vsp-main-btn')).toHaveText(patientAction);
  } else await expect(popover.locator('.vsp-hero-title')).toHaveText(title);
  await expect(status).toHaveAttribute('aria-expanded', 'true');
  expect(await popover.evaluate(node => {
    const r = node.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
  }), 'the existing status explanation remains inside the viewport').toBe(true);
  await status.click();
  await expect(popover).toBeHidden();
  await expect(status).toHaveAttribute('aria-expanded', 'false');
}

for (const shell of [false, true]) test(`${shell ? 'shell' : 'standalone'}: basic account: inline patient status follows real edits, save outcomes, clear and the 992px breakpoint`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 852 });
  const owner = await emptySyntheticAccount(page, shell);
  await expectState(page, 'hidden');
  const empty = await anchorGeometry(page);
  await owner.locator('#firstName').fill('Fikcyjny Szkic Nagłówka');
  await expectState(page, 'new');
  await expectStable(page, { ...empty, save: expect.objectContaining({ width: 44, height: 44 }) });
  await expectPopover(page, 'Nowy pacjent');
  await owner.evaluate(() => window.clearAllData());
  await expectState(page, 'hidden');
  await expectStable(page, empty);

  const patientId = await owner.evaluate(async payload => (await window.VildaVault.savePatient(payload, { dedup: false })).patientId, basicPatient());
  await loadPatient(owner, patientId, 'restore', { clear: true });
  await expectState(page, 'saved');
  for (const width of [320, 390, 860, 991, 992, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await owner.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    const mobile = width < 992;
    await expectState(page, 'saved', mobile);
    const baseline = await anchorGeometry(page);
    await owner.locator('#height').fill('159');
    await expectState(page, 'dirty', mobile);
    await expectStable(page, baseline);
    if (mobile) {
      const actions = page.locator('[data-vilda-chrome-menu-btn], #vildaHeaderSearchBtn, #vildaRemindersBtn');
      for (const action of await actions.all()) await expect(action).toBeVisible();
      const status = await page.locator(STATUS).boundingBox();
      const search = await page.locator('#vildaHeaderSearchBtn').boundingBox();
      expect(status.x + status.width, `${width}px: the status leaves the lupa usable`).toBeLessThanOrEqual(search.x);
    } else {
      const menu = page.locator('aside.sidebar-v2 .sidebar-inner');
      await expect(menu).toBeVisible();
      await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
      await expect(menu.locator('[data-menu-save-status]')).toHaveText('Niezapisane zmiany');
    }
    await owner.locator('#height').fill('158');
    await expectState(page, 'saved', mobile);
    await expectStable(page, baseline);
  }

  await page.setViewportSize({ width: 390, height: 852 });
  await expectState(page, 'saved');
  await expectPopover(page, 'Zapisano na urządzeniu');
  const saved = await anchorGeometry(page);
  await owner.locator('#height').fill('159');
  await expectState(page, 'dirty');
  await expectPopover(page, 'Niezapisane zmiany');
  // Delay only the real synthetic vault's write; production save and status
  // publication run unchanged, including their normal failure handling.
  await owner.evaluate(() => {
    window.__headerRealSave = window.VildaVault.savePatient;
    window.VildaVault.savePatient = () => new Promise((resolve, reject) => { window.__headerRejectSave = reject; });
  });
  await (await visibleChromeMenu(page)).locator('.chrome-menu-save').click();
  await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saving');
  await expectState(page, 'saving');
  await expectStable(page, saved);
  await expectPopover(page, 'Zapisywanie…');
  await owner.evaluate(() => {
    window.__headerRejectSave(new Error('Fikcyjny błąd zapisu statusu nagłówka'));
    window.VildaVault.savePatient = window.__headerRealSave;
  });
  await expectState(page, 'error');
  await expectStable(page, saved);
  await expectPopover(page, 'Błąd zapisu');
  await expect(owner.locator('#height')).toHaveValue('159');
  await owner.evaluate(() => window.saveUserData());
  await expectState(page, 'saved');
  await expectStable(page, saved);
  await owner.evaluate(() => window.clearAllData());
  await expectState(page, 'hidden');
  await expectStable(page, empty);
});

test('Gabinet PRO: nagłówek Analizy wskazuje zapisaną wizytę i niezapisaną zmianę pacjenta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 852 });
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await expect(frame.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible();
  await loadPatient(frame, ids.a, 'restore', { clear: true });
  await expect(frame.locator('#vhomeGabinetAnalysisTab')).toHaveAttribute('aria-selected', 'true');
  const history = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, ids.a);
  const saved = await history();
  await expectState(page, 'saved', true, true);
  await frame.locator('#height').fill('159');
  await frame.locator('#height').blur();
  await expectState(page, 'dirty', true, true);
  await expectPopover(page, 'Niezapisane zmiany', { patientAction: 'Zapisz zmiany' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await expectState(page, 'dirty', false, true);
  await expect(page.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
  await frame.locator('#height').fill('158');
  await frame.locator('#height').blur();
  await expect(page.locator('aside.sidebar-v2 [data-menu-save-status]')).toHaveAttribute('data-save-state', 'saved');
  expect(await history()).toEqual(saved);
});

test('Gabinet PRO shell: a delayed failure in the hidden Start cannot overwrite active DocPro status or its popover', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 852 });
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await loadPatient(start, ids.a, 'restore', { clear: true });
  await start.locator('#height').fill('159');
  await start.locator('#height').blur();
  await expectState(page, 'dirty', true, true);
  await start.evaluate(() => {
    // This action edits the selected visit and writes a new revision of that snapshot.
    window.VildaVault.updateSnapshotPayload = () => new Promise((resolve, reject) => { window.__headerRejectHiddenSave = reject; });
  });
  await (await visibleChromeMenu(page)).locator('.chrome-menu-save').click();
  await start.waitForFunction(() => typeof window.__headerRejectHiddenSave === 'function');
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saving');
  await expectState(page, 'saving', true, true);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const confirmation = docpro.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  // P-NAGLOWEK-SZYBKI-POWROT: DocPro writes the same patient into the hidden Start's form
  // (the form mirror), so for a moment Start has no settled owner. The header keeps the chart
  // it already showed: same account, patient and vault session, so the patient line stays.
  await docpro.locator('#height').fill('160');
  await docpro.locator('#height').blur();
  await expect.poll(() => docpro.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('dirty');
  await expectState(page, 'dirty', true, true);
  const activeGeometry = await anchorGeometry(page);
  await start.evaluate(() => {
    window.__headerRejectHiddenSave(new Error('Fikcyjny spóźniony błąd ukrytego Startu'));
  });
  await expectState(page, 'dirty', true, true);
  await expectStable(page, activeGeometry);
  // Away from the chart the patient popover offers the chart, never the hidden Start's late error.
  await expectPopover(page, 'Niezapisane zmiany', { patientAction: 'Otwórz kartę pacjenta' });
  await expect(page.locator('.vilda-save-popover [data-vsp-error]')).toBeHidden();
  await expect(docpro.locator('#height')).toHaveValue('160');
  await expect(page.locator('#vildaSaveFeedback')).toBeHidden();
});

test('guest shell: Save and Documents keep one line inside 44px actions with fallback fonts', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const blockedFonts = [];
  // Inter ships locally since #1218 (inter-font.css embeds the font); external hosts stay blocked too.
  await page.route(/^https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com)\/|\/inter-font\.css(?:[?#]|$)/, route => {
    blockedFonts.push(route.request().url());
    return route.abort();
  });
  await fixturePreferences(page);
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).click();
  await page.waitForFunction(() => window.VildaGuestMode === true
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  const owner = await shellFrame(page);
  const paneGuest = owner.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  await expect(paneGuest).toBeVisible();
  await paneGuest.click();
  await owner.waitForFunction(() => window.VildaGuestMode === true
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.evaluate(() => document.fonts.ready);
  expect(blockedFonts.length, 'the web font stylesheet is unavailable in this real guest session').toBeGreaterThan(0);

  const menu = page.locator('aside.sidebar-v2 .sidebar-inner');
  await expect(menu).toBeVisible();
  await expect(menu.locator('.chrome-menu-save')).toHaveText('Zapisz dane');
  await page.locator('#vildaHeaderSearchBtn').click();
  await expect(page.locator('.vilda-tip').last()).toHaveText('Zaloguj się, aby wyszukiwać wpisy pacjentów.');
  await expect(page.locator('.vgs')).toHaveCount(0);
  const actions = menu.locator('.chrome-menu-save, .chrome-menu-documents');
  await expect(actions).toHaveCount(2);
  const fonts = ['Arial, sans-serif', '"DejaVu Sans", sans-serif', 'system-ui'];
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const fontFamily of fonts) await test.step(`${width}px, ${fontFamily}`, async () => {
      // Only the platform font changes; all dimensions, spacing and wrapping
      // come from production CSS, including the accepted 14px menu font size.
      await actions.evaluateAll((buttons, family) => {
        for (const button of buttons) button.style.fontFamily = family;
      }, fontFamily);
      for (const action of await actions.all()) {
        await expect(action).toBeVisible();
        await expect(action).toHaveCSS('font-size', '14px');
        const label = action.locator(':scope > span').last();
        await expect(label).toHaveCSS('font-size', '14px');
        const geometry = await label.evaluate(node => {
          const button = node.parentElement.getBoundingClientRect();
          const range = document.createRange(); range.selectNodeContents(node);
          const lines = [...range.getClientRects()].map(rect => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }));
          return { text: node.textContent, height: button.height, font: getComputedStyle(node).fontFamily,
            button: { left: button.left, right: button.right, top: button.top, bottom: button.bottom }, lines };
        });
        expect(geometry.font, 'the rendered label inherits the selected platform font').toContain(fontFamily.split(',')[0].replaceAll('"', ''));
        expect(geometry.height, `${geometry.text}: the actual action remains 44px tall`).toBe(44);
        expect(geometry.lines, `${geometry.text} in ${geometry.font}: one rendered text line`).toHaveLength(1);
        const line = geometry.lines[0];
        expect(line.left, `${geometry.text}: text starts inside its button`).toBeGreaterThanOrEqual(geometry.button.left - 0.5);
        expect(line.right, `${geometry.text}: text ends inside its button`).toBeLessThanOrEqual(geometry.button.right + 0.5);
        expect(line.top, `${geometry.text}: text stays below the top border`).toBeGreaterThanOrEqual(geometry.button.top - 0.5);
        expect(line.bottom, `${geometry.text}: text stays above the bottom border`).toBeLessThanOrEqual(geometry.button.bottom + 0.5);
      }
    });
  }
  // Guest Clear has the same local-only policy as the existing form button;
  // account-dependent save actions must not make this separate action inert.
  await owner.locator('#firstName').fill('Fikcyjny gość Wyczyść');
  await owner.locator('#height').fill('150');
  const clear = menu.getByRole('button', { name: 'Wyczyść', exact: true });
  await expect(clear).toHaveAttribute('data-clear-mode', 'calculation');
  await expect(clear).toBeEnabled();
  await expect(clear).toHaveCSS('font-size', '14px');
  await clear.click();
  await expect(owner.locator('#height')).toHaveValue('');
  await expect(owner.locator('#firstName')).toHaveValue('');
  await expect(owner.getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wyczyszczeniem\?$/u })).toHaveCount(0);
});

test.describe('physical iPhone inline status', () => {
  const phone = devices['iPhone 15 Pro'];
  test.use({ userAgent: phone.userAgent, deviceScaleFactor: phone.deviceScaleFactor,
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

  test('basic account shell: empty, first entry and clear keep the lupa and bell reachable on the real phone layout', async ({ page }) => {
    const owner = await emptySyntheticAccount(page, true);
    await expect(page.locator('html')).toHaveClass(/\bvilda-phone\b/);
    await expectState(page, 'hidden');
    const actions = page.locator('[data-vilda-chrome-menu-btn], #vildaHeaderSearchBtn, #vildaRemindersBtn, [data-header-menu-save]:visible');
    const expectActions = async count => {
      await expect(actions).toHaveCount(count);
      for (const action of await actions.all()) {
        await expect(action).toBeVisible();
        await expect.poll(() => action.evaluate(node => {
          const r = node.getBoundingClientRect();
          return r.width >= 44 && r.height >= 44 && node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }), { message: 'each real phone header action remains a reachable 44px target' }).toBe(true);
      }
    };
    await expectActions(3);
    const empty = await anchorGeometry(page);
    await owner.locator('#firstName').fill('Fikcyjny Szkic Telefonu');
    await expectState(page, 'new');
    await expectStable(page, { ...empty, save: expect.objectContaining({ width: 44, height: 44 }) });
    await expectActions(4);
    await expectPopover(page, 'Nowy pacjent');
    await owner.evaluate(() => window.clearAllData());
    await expectState(page, 'hidden');
    await expectStable(page, empty);
    await expectActions(3);
    await expect(page.locator('body > header input')).toHaveCount(0);
  });
});
