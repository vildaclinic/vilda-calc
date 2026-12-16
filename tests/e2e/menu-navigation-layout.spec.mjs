import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';
import { finishDocProVisit } from '../support/gabinet-visit-navigation.mjs';

test.beforeEach(prepareFictionalPlan);

// B4: production chrome, actual routes and an isolated fictional vault. No
// substituted markup, event handlers or layout styles.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

const DRAWER = '[data-vilda-chrome-drawer]';
const TRIGGER = '[data-vilda-chrome-menu-btn]';
const DESKTOP = 'aside.sidebar-v2 .sidebar-inner';

async function prepare(page, { shell = false } = {}) {
  // Keep local scripts, chart data and fonts on their normal request path.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1(?:[:/]|$))/i, route => route.abort());
  const created = await createFictionalVault(page, { shell });
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await loadPatient(created.frame, created.ids.a, 'restore', { clear: true });
  // P-NAGLOWKI-TELEFON-A: the last click of loadPatient (the pinned Analiza tab)
  // leaves the test pointer where the phone drawer later shows Dokumenty. A
  // finger leaves no hover behind, and the drawer here is opened from the keyboard.
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  return created;
}

async function geometry(menu) {
  const selectors = {
    save: '.chrome-menu-save', documents: '.chrome-menu-documents',
    actions: '.chrome-menu-actions', footer: '.chrome-menu-footer',
  };
  for (const selector of Object.values(selectors)) await expect(menu.locator(selector)).toBeVisible();
  return menu.evaluate((root, selectors) => Object.fromEntries(Object.entries(selectors).map(([name, selector]) => {
    const element = root.querySelector(selector), rect = element.getBoundingClientRect();
    return [name, { x: rect.x, y: rect.y, width: rect.width, height: rect.height,
      transform: getComputedStyle(element).transform }];
  })), selectors);
}

function expectPinned(actual, baseline) {
  for (const [name, rect] of Object.entries(baseline)) {
    expect(rect.width, `${name}: rzeczywista szerokość`).toBeGreaterThan(0);
    expect(rect.height, `${name}: rzeczywista wysokość`).toBeGreaterThan(0);
    for (const key of ['x', 'y', 'width', 'height']) {
      expect(Math.abs(actual[name][key] - rect[key]), `${name}/${key} nie zmienia się przy przewijaniu: ${JSON.stringify(rect)} → ${JSON.stringify(actual[name])}`).toBeLessThanOrEqual(1);
    }
  }
}

async function expandCalculators(menu, keyboard = false) {
  const toggle = menu.locator('.chrome-menu-calculators-toggle');
  await expect(toggle).toBeVisible();
  if (await toggle.getAttribute('aria-expanded') !== 'true') {
    if (keyboard) { await toggle.focus(); await toggle.press('Enter'); }
    else await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.locator('.chrome-menu-calculators-items')).toBeVisible();
  return toggle;
}

async function scrollMenu(menu) {
  // Short drawers deliberately scroll actions and destinations together, with
  // a sticky account footer. Taller drawers and desktop keep the nav scroller.
  const common = await menu.evaluate(node => /^(auto|scroll)$/.test(getComputedStyle(node).overflowY)
    && node.scrollHeight > node.clientHeight + 1);
  const scroll = common ? menu : menu.locator('.chrome-menu-scroll');
  const structure = await scroll.evaluate(node => ({
    height: node.clientHeight, total: node.scrollHeight,
    overflow: getComputedStyle(node).overflowY,
    containsActions: Boolean(node.querySelector('.chrome-menu-actions')),
    containsFooter: Boolean(node.querySelector('.chrome-menu-footer')),
    footerPosition: node.querySelector('.chrome-menu-footer') && getComputedStyle(node.querySelector('.chrome-menu-footer')).position,
  }));
  expect(structure.overflow, 'przewijamy rzeczywisty kontener menu').toMatch(/^(auto|scroll)$/);
  expect(structure.containsActions, 'tylko wspólny scroll obejmuje akcje formularza').toBe(common);
  expect(structure.containsFooter, 'tylko wspólny scroll obejmuje przypiętą stopkę').toBe(common);
  if (common) expect(structure.footerPosition, 'konto pozostaje sticky w krótkim oknie').toBe('sticky');
  expect(structure.total, 'warunek próby: menu rzeczywiście wymaga przewinięcia').toBeGreaterThan(structure.height + 1);
  await scroll.evaluate(node => { node.scrollTop = node.scrollHeight; });
  await expect.poll(() => scroll.evaluate(node => node.scrollTop)).toBeGreaterThan(1);
  await expectReachable(menu.locator('a[href="steroidy.html"]'));
  await expectReachable(menu.locator('a[href="materialy-edukacyjne.html"]'));
  await expect(menu.locator('.chrome-menu-footer')).toBeInViewport({ ratio: 1 });
  return { scroll, common };
}

async function expectReachable(control) {
  await expect(control).toBeInViewport({ ratio: 1 });
  const rect = await control.boundingBox();
  expect(rect.width, 'osiągalna kontrolka zachowuje szerokość celu dotykowego').toBeGreaterThanOrEqual(44);
  expect(rect.height, 'osiągalna kontrolka zachowuje wysokość celu dotykowego').toBeGreaterThanOrEqual(44);
  await expect.poll(() => control.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  }), { message: 'kontrolka jest osiągalna nad przypiętym kontem, bez przykrycia' }).toBe(true);
}

async function expectNoHorizontalOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

for (const width of [1024, 1280, 1920]) {
  test(`desktop ${width}: akcje i konto pozostają przypięte przy przewijaniu menu oraz strony do stopki`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 720 });
    await prepare(page);
    const menu = page.locator(DESKTOP);
    await expect(menu).toBeVisible();
    await expect(menu.locator('a[href="ustawienia.html"]')).toHaveCount(1);
    const baseline = await geometry(menu);
    const layout = await menu.evaluate(root => {
      const rect = root.getBoundingClientRect();
      const header = document.querySelector('body > header').getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, headerBottom: header.bottom, viewport: innerHeight };
    });
    expect(Math.abs(layout.top - layout.headerBottom), 'menu zaczyna się bezpośrednio pod nagłówkiem').toBeLessThanOrEqual(1);
    expect(Math.abs(layout.bottom - layout.viewport), 'menu sięga do dolnej krawędzi okna').toBeLessThanOrEqual(1);

    await expandCalculators(menu);
    const { scroll, common } = await scrollMenu(menu);
    expect(common, 'desktop zachowuje osobny scroll nawigacji i przypięte akcje').toBe(false);
    expectPinned(await geometry(menu), baseline);
    await page.evaluate(() => window.scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' }));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
    await expect(page.locator('body > footer')).toBeInViewport();
    expectPinned(await geometry(menu), baseline);
    await expect(menu.locator('.chrome-menu-footer')).toBeInViewport();
    await expect.poll(() => menu.locator('.chrome-menu-footer').evaluate(node => {
      const rect = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    }), { message: 'stopka strony nie zasłania przypiętego konta' }).toBe(true);
    for (const selector of ['.chrome-menu-save', '.chrome-menu-footer [data-menu-account]',
      '.chrome-menu-footer a[href="ustawienia.html"]', '.chrome-menu-footer [data-menu-logout]']) {
      const control = menu.locator(selector);
      await expect(control).toBeVisible();
      await expect.poll(() => control.evaluate(node => {
        const rect = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      }), { message: `${selector}: rzeczywista kontrolka dostępna nad stopką i dolnym dockiem` }).toBe(true);
    }
    await expect(menu.locator('.chrome-menu-save')).toBeInViewport();
    await expectNoHorizontalOverflow(page);
    await testInfo.attach('pinned-menu.json', {
      body: JSON.stringify({ width, layout, baseline, after: await geometry(menu),
        scroll: await scroll.evaluate(node => ({ top: node.scrollTop, height: node.clientHeight, total: node.scrollHeight })) }),
      contentType: 'application/json',
    });
  });
}

const drawerTest = test.extend({
  // Creating the vault and restoring the saved visit have their own budget.
  // Keep the standard timeout for keyboard navigation and focus after Enter.
  preparedShell: [async ({ page }, use) => {
    await prepare(page, { shell: true });
    await use(page);
  }, { timeout: 60_000 }],
});

for (const profile of [
  { name: 'telefon pionowo', width: 390, height: 852 },
  { name: 'telefon poziomo', width: 844, height: 390 },
]) {
  test.describe(profile.name, () => {
    const phone = devices['iPhone 15 Pro'];
    test.use({
      viewport: { width: profile.width, height: profile.height },
      screen: { width: profile.width, height: profile.height },
      userAgent: phone.userAgent, deviceScaleFactor: phone.deviceScaleFactor,
      isMobile: phone.isMobile, hasTouch: phone.hasTouch,
    });

    drawerTest('drawer: osiągalne akcje, przypięte konto, accordion z klawiatury i rzeczywiste przejście do kalkulatora', async ({ preparedShell: page }) => {
      const trigger = page.locator(TRIGGER);
      await trigger.focus(); await page.keyboard.press('Enter');
      const menu = page.locator(`${DRAWER} .chrome-drawer-body`);
      await expect(page.locator(DRAWER)).toHaveAttribute('aria-hidden', 'false');
      await expect(page.locator(`${DRAWER} .chrome-drawer-panel`)).toHaveCSS('transform', 'none');
      // Choosing the patient in the same drawer may have scrolled its body.
      // Measure both ends of the round trip from the same visible top.
      await menu.evaluate(node => { node.scrollTop = 0; });
      await expect.poll(() => menu.evaluate(node => node.scrollTop)).toBe(0);
      const baseline = await geometry(menu);
      const toggle = await expandCalculators(menu, true);
      await expect(toggle).toBeFocused();
      await toggle.press('Space');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(menu.locator('.chrome-menu-calculators-items')).toBeHidden();
      await toggle.press('Enter');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const { scroll, common } = await scrollMenu(menu);
      expect(common, 'wspólny scroll dotyczy wyłącznie niskiego okna, pionowe menu zachowuje przypięte akcje').toBe(profile.height <= 480);
      const afterScroll = await geometry(menu);
      if (common) {
        expectPinned({ footer: afterScroll.footer }, { footer: baseline.footer });
        await scroll.evaluate(node => { node.scrollTop = 0; });
        await expect.poll(() => scroll.evaluate(node => node.scrollTop)).toBe(0);
        for (const selector of ['.chrome-menu-save', '.chrome-menu-documents', '[data-menu-clear]']) {
          await expectReachable(menu.locator(selector));
        }
      }
      // Returning the common scroll to its top restores the exact original
      // action geometry too; portrait keeps all of it pinned throughout.
      expectPinned(await geometry(menu), baseline);
      await expect(menu.locator('.chrome-menu-save')).toBeInViewport();
      await expect(menu.locator('.chrome-menu-footer')).toBeInViewport();
      await expectNoHorizontalOverflow(page);

      await page.keyboard.press('Escape');
      await expect(page.locator(DRAWER)).toBeHidden(); await expect(trigger).toBeFocused();
      await trigger.press('Enter');
      await expandCalculators(menu, true);
      await menu.locator('a[href="homa-ir.html"]').focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/#\/homa$/);
      await expect(page.locator(DRAWER)).toBeHidden();
      const homa = await shellFrame(page, 'HOMA-IR');
      await expect(homa.locator('#glucose')).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.activeElement === document.querySelector('iframe.app-pane:not([hidden])'))).toBe(true);
      await expectNoHorizontalOverflow(page);
    });
  });
}

async function holdSavedVisit(frame, patientId, savedVisit) {
  // Hold the real vault response for this saved visit while the doctor chooses
  // DocPro. No field is cleared and no measurement or identity is invented here.
  return frame.evaluateHandle(({ patientId, visit }) => {
    const vault = window.VildaVault, original = vault.getPatientVisits;
    let announce, release;
    const arrived = new Promise(done => { announce = done; });
    const resume = new Promise(done => { release = done; });
    vault.getPatientVisits = async function (id, ...args) {
      const returning = id === patientId && window.parent.VildaShell.getCurrentRoute() === 'start'
        && window.VildaHomeEncounter.state(id).busy;
      const rows = await original.call(this, id, ...args);
      if (returning && rows.some(row => row.visitId === visit.visitId && row.snapshotId === visit.snapshotId
        && Number(row.payload.user.weight) === 47.2)) {
        announce();
        await resume;
      }
      return rows;
    };
    return { arrived, release() { vault.getPatientVisits = original; release(); } };
  }, { patientId, visit: savedVisit });
}

// P-KARTA-Z-MENU: counts the same visit reads holdSavedVisit would hold (this
// patient, Start route, chart busy), but lets every one of them through.
async function watchVisitReads(frame, patientId) {
  return frame.evaluateHandle(patientId => {
    const vault = window.VildaVault, original = vault.getPatientVisits;
    const watch = { reads: 0, stop() { vault.getPatientVisits = original; return watch.reads; } };
    vault.getPatientVisits = async function (id, ...args) {
      if (id === patientId && window.parent.VildaShell.getCurrentRoute() === 'start'
        && window.VildaHomeEncounter.state(id).busy) watch.reads += 1;
      return original.call(this, id, ...args);
    };
    return watch;
  }, patientId);
}

test('shell: Zapisz zapisuje aktywny DocPro, Karta i Baza zachowują pacjenta, a Notatnik otwiera szablony', async ({ page }) => {
  test.setTimeout(180_000);
  const created = await prepare(page, { shell: true });
  const menu = page.locator(DESKTOP);
  await menu.locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaProAccess);
  await docpro.evaluate(() => {
    window.useFictionalPlan(window.VildaProAccess);
    window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
  });
  const confirm = docpro.getByRole('button', { name: 'Potwierdzam', exact: true });
  if (await confirm.isVisible()) await confirm.click();
  await czekajNaOdtworzenieSesji(docpro);
  await docpro.waitForFunction(() => !window.__vildaPersistRestoring && !window.__vildaLustroWpis
    && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaDataImportExport.isMainSessionAutosavePaused());
  await expect(docpro.locator('#firstName')).toHaveValue('Antoni');
  await expect.poll(() => docpro.evaluate(() => window._vildaCurrentPatientId || sessionStorage.getItem('vildaCurrentPatientId'))).toBe(created.ids.a);
  await docpro.evaluate(() => { window.__menuNavigationSource = 'fictional-docpro-document'; });
  const before = await docpro.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots.map(row => row.snapshotId), created.ids.a);
  const otherPatient = await docpro.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, created.ids.b);
  const savedVisit = await created.frame.evaluate(id => {
    const { visitId, snapshotId } = window.VildaHomeEncounter.state(id);
    return { visitId, snapshotId };
  }, created.ids.a);
  expect(savedVisit.visitId).toBeTruthy();
  expect(before).toContain(savedVisit.snapshotId);
  // Releasing the vault response starts native restoration. The shell keeps
  // the clinician on Start until the selected visit finishes loading.
  async function waitForSavedVisitRestore() {
    await created.frame.waitForFunction(({ patientId, visitId, snapshotId }) => {
      const state = window.VildaHomeEncounter.state(patientId);
      return !state.busy && state.visitId === visitId && state.snapshotId === snapshotId;
    }, { patientId: created.ids.a, ...savedVisit });
  }
  async function expectSavedDocProVisit() {
    await expect(docpro.locator('#weight')).toHaveValue('47.2');
    await expect(docpro.locator('#height')).toHaveValue('158');
    expect(await created.frame.evaluate(id => {
      const { mode, busy, visitId, snapshotId } = window.VildaHomeEncounter.state(id);
      return { mode, busy, visitId, snapshotId };
    }, created.ids.a)).toEqual({ mode: 'browse', busy: false, ...savedVisit });
  }
  const restore = await holdSavedVisit(created.frame, created.ids.a, savedVisit);
  await docpro.locator('#weight').fill('47.2'); await docpro.locator('#weight').blur();
  await expect.poll(() => docpro.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await expect(menu.locator('.chrome-menu-save')).not.toHaveAttribute('aria-disabled', 'true');
  await menu.locator('.chrome-menu-save').click();
  await expect.poll(() => docpro.evaluate(async id => {
    const patient = await window.VildaVault.getPatient(id);
    return { ids: patient.snapshots.map(row => row.snapshotId), weight: Number(patient.snapshots[0].payload.user.weight) };
  }, created.ids.a)).toEqual({ ids: before, weight: 47.2 });
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect.poll(() => created.frame.evaluate(id => window.VildaHomeEncounter.state(id), created.ids.a))
    .toMatchObject({ mode: 'edit', busy: false, ...savedVisit });
  await expect(docpro.locator('#weight')).toBeEditable();
  await finishDocProVisit(docpro);
  // Finishing reopens the saved record on Start. Defer a return to DocPro
  // until the selected visit has finished restoring.
  await expect(page).toHaveURL(/#\/start$/);
  await expect(created.frame.locator('#vhomeGabinetHeader h1')).toContainText('Antoni');
  try {
    await restore.evaluate(gate => gate.arrived);
    await menu.locator('a[href="docpro.html"]').click();
    expect(new URL(page.url()).hash).toBe('#/start');
  } finally {
    await restore.evaluate(gate => gate.release());
  }
  await waitForSavedVisitRestore();
  await expect(page).toHaveURL(/#\/docpro$/);
  await expectSavedDocProVisit();

  // P-KARTA-Z-MENU: Start still shows this patient's settled saved visit. The
  // menu card button returns to that chart without reading the visit again, so
  // „Wróć do: DocPro” waits for no read and DocPro keeps the saved values.
  // A return during a real read still waits for it: the DocPro step above
  // (after „Zakończ wizytę”) and the browser Back step below.
  const cardReads = await watchVisitReads(created.frame, created.ids.a);
  await menu.locator('.chrome-menu-patient-open').click();
  await expect(page).toHaveURL(/#\/start$/);
  const card = created.frame.locator('#vhomeGabinetHeader');
  await expect(card.locator('h1')).toContainText('Antoni');
  await expect(card.locator('h1')).toContainText('Fikcyjny');
  expect(await created.frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(created.ids.a);
  await card.getByRole('button', { name: 'Wróć do: DocPro', exact: true }).click();
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  await expectSavedDocProVisit();
  expect(await cardReads.evaluate(watch => watch.stop()), 'the open chart is not read again').toBe(0);
  expect(await docpro.evaluate(() => window.__menuNavigationSource)).toBe('fictional-docpro-document');
  // „Wróć do: DocPro” closed the chart on Start, so the card button now reads
  // the saved visit again. Browser Back moves the history cursor immediately.
  // The visible form remains on Start until the same patient and visit have
  // finished restoring.
  const browserRestore = await holdSavedVisit(created.frame, created.ids.a, savedVisit);
  await menu.locator('.chrome-menu-patient-open').click();
  await expect(page).toHaveURL(/#\/start$/);
  try {
    await browserRestore.evaluate(gate => gate.arrived);
    await page.goBack({waitUntil:'commit'});
    await expect(page).toHaveURL(/#\/docpro$/);
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  } finally {
    await browserRestore.evaluate(gate => gate.release());
  }
  await waitForSavedVisitRestore();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible({timeout:20_000});
  await expectSavedDocProVisit();
  expect(await docpro.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, created.ids.b)).toEqual(otherPatient);

  // The gateway keeps the directory above a clinical tool while its restore or
  // a save is still pending. This case exercises the settled saved form.
  await expect.poll(() => docpro.evaluate(() => {
    const decision = window.VildaSaveStatusIndicator.getCurrentDecision();
    return { ready: decision.ready, state: decision.state };
  })).toEqual({ ready: true, state: 'saved' });
  await menu.locator('#patientsListBtnSidebar').click();
  await expect(page).toHaveURL(/#\/start$/);
  const list = created.frame.locator('#vilda-auth-ui-root');
  await expect(list.getByText(created.patients.a.name, { exact: true })).toBeVisible();
  await expect(list.getByText(created.patients.b.name, { exact: true })).toBeVisible();
  await list.getByRole('button', { name: 'Wróć do Karty pacjenta', exact: true }).click();
  await expect(list).toBeHidden();
  await expect(created.frame.locator('#vhomeGabinetHeader')).toBeVisible();
  await menu.locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(docpro.locator('#firstName')).toHaveValue('Antoni');

  const notesBefore = await docpro.evaluate(async () => (await window.VildaVault.listAllPatientNotes()).length);
  await menu.getByRole('link', { name: 'Notatnik', exact: true }).click();
  await expect(page).toHaveURL(/#\/notatki$/);
  const notebook = await shellFrame(page, 'Notatnik');
  await notebook.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaProAccess);
  await notebook.evaluate(() => {
    window.useFictionalPlan(window.VildaProAccess);
    window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
  });
  await notebook.locator('#notesNewBtn').click();
  const editor = notebook.locator('#noteEditorOverlay'); await expect(editor).toBeVisible();
  await notebook.locator('#noteFieldTitle').fill('Fikcyjny szablon nawigacji');
  await notebook.locator('#noteFieldBody').fill('Szablon fikcyjnego testu nawigacji.');
  await notebook.locator('#noteEditorSave').click(); await expect(editor).toBeHidden();
  await expect(notebook.locator('.note-card', { hasText: 'Fikcyjny szablon nawigacji' })).toBeVisible();
  expect(await notebook.evaluate(async () => (await window.VildaVault.listNotes()).some(note =>
    note.title === 'Fikcyjny szablon nawigacji' && note.body === 'Szablon fikcyjnego testu nawigacji.'))).toBe(true);
  expect(await notebook.evaluate(async () => (await window.VildaVault.listAllPatientNotes()).length)).toBe(notesBefore);
  const settings = menu.locator('.chrome-menu-footer a[href="ustawienia.html"]');
  await expect(menu.locator('a[href="ustawienia.html"]')).toHaveCount(1);
  await settings.click();
  await expect(page).toHaveURL(/#\/ustawienia$/);
  await expect((await shellFrame(page, 'Ustawienia')).locator('#settings-section-account')).toBeVisible();
});
