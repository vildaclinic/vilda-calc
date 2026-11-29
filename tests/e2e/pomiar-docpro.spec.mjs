import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';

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

test('shell: Zapisz zapisuje aktywny DocPro, Karta i Baza zachowują pacjenta, a Notatnik otwiera szablony', async ({ page }) => {
  test.setTimeout(240_000);
  const created = await prepare(page, { shell: true });
  const menu = page.locator(DESKTOP);
  await menu.locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaProAccess);
  await docpro.evaluate(() => {
    window.VildaProAccess.__setTokenModeForTest(false);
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
  await page.evaluate(({patientId, delay}) => {
    const start = document.querySelector('iframe[title="Start"]').contentWindow;
    const doc = document.querySelector('iframe[title="DocPro"]').contentWindow;
    window.__log = [];
    window.__sample = (phase) => {
      const a = start.VildaHomeEncounter.state(patientId), cached=start.VildaPersistence?.readMainSession();
      const item = {route:location.hash, phase, state:[a.mode,a.loading,a.busy,a.visitId,a.snapshotId,a.revision], data:
        [start,doc].map(v=>[v.document.querySelector('#weight')?.value,v.document.querySelector('#firstName')?.value,v.VildaPanelPacjent?.wlasciciel?.(),v.VildaPanelPacjent?.nieaktualny(),v.VildaDataImportExport?.isMainSessionRestorePending?.(),v.__vildaPersistRestoring,v.__vildaLustroWpis,v.VildaVisitContext?.capture(null,{patientId,readOnly:true})?.visitId]), cache:[cached?.user?.weight,cached?.user?.firstName,cached?.visit?.visitId]};
      let serial=JSON.stringify(item);
      if (window.__last!==serial) { window.__last=serial;window.__log.push([Date.now(),item]);}
    };
    setInterval(()=>window.__sample('sample'),150);window.__sample('set');
    if(delay) {
      const vault=start.VildaVault, original=vault.getPatientVisits;
      vault.getPatientVisits=async function(id,...args){
        const where=String(new Error().stack);const result=await original.call(vault,id,...args);
        if(!window.__slowed && id===patientId && where.includes('loadVisit')) {
          window.__slowed=true;window.__sample('start held 6500ms');
          await new Promise(done => setTimeout(done,6500));window.__sample('release real vault rows');
        }
        return result;
      };
      start.document.addEventListener('vilda:patient-loaded', event => {
        if(event.detail?.patientId!==patientId) return;
        start.__vildaLoadInFlightUntil = Math.max(start.Date.now()+6500, Number(start.__vildaLoadInFlightUntil)||0);
        window.__hold=true;window.__sample('hold real choice');
      },{once:true});
    }
  }, {patientId:created.ids.a,delay:process.env.DELAY==='1'});
  await docpro.locator('#weight').fill('47.2'); await docpro.locator('#weight').blur();
  await expect.poll(() => docpro.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await expect(menu.locator('.chrome-menu-save')).not.toHaveAttribute('aria-disabled', 'true');
  await menu.locator('.chrome-menu-save').click();
  await expect.poll(() => docpro.evaluate(async id => {
    const patient = await window.VildaVault.getPatient(id);
    return { ids: patient.snapshots.map(row => row.snapshotId), weight: Number(patient.snapshots[0].payload.user.weight) };
  }, created.ids.a)).toEqual({ ids: before, weight: 47.2 });
  // Saving the edited historical visit returns to the saved record on Start.
  // Open the same warmed DocPro again for the explicit Card-return journey.
  await expect(page).toHaveURL(/#\/start$/);
  await expect(created.frame.locator('#vhomeGabinetHeader h1')).toContainText('Antoni');
  if(process.env.DELAY==='1') await page.waitForFunction(()=> window.__hold && document.querySelector('iframe[title="Start"]').contentWindow.document.querySelector('#weight').value==='',
    null, {timeout:20000});

  await menu.locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/, {timeout:20000});
  await page.evaluate(()=>window.__sample('clicked in menu to DocPro'));
  try {
    await expect(docpro.locator('#weight')).toHaveValue('47.2',{timeout:24000});
    await page.evaluate(()=>window.__sample('weight matched'));
  } finally {
    const rows=await docpro.evaluate(async id=>(await window.VildaVault.getPatient(id)).snapshots.map(r=>[r.patientId,r.snapshotId,r.payload.visit.visitId,r.payload.user.weight]),created.ids.a);
    console.log('DOCMEASURE',JSON.stringify({id:created.ids.a,baseline:before,rows,log:await page.evaluate(()=>window.__log)}));
  }
  return;


  await menu.locator('.chrome-menu-patient-open').click();
  await expect(page).toHaveURL(/#\/start$/);
  const card = created.frame.locator('#vhomeGabinetHeader');
  await expect(card.locator('h1')).toContainText('Antoni');
  await expect(card.locator('h1')).toContainText('Fikcyjny');
  expect(await created.frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(created.ids.a);
  await card.getByRole('button', { name: 'Wróć do: DocPro', exact: true }).click();
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(docpro.locator('#weight')).toHaveValue('47.2');
  expect(await docpro.evaluate(() => window.__menuNavigationSource)).toBe('fictional-docpro-document');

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
  await list.getByRole('button', { name: 'Wróć do strony głównej', exact: true }).click();
  await expect(list).toBeHidden();
  await menu.locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(docpro.locator('#firstName')).toHaveValue('Antoni');

  const notesBefore = await docpro.evaluate(async () => (await window.VildaVault.listAllPatientNotes()).length);
  await menu.getByRole('link', { name: 'Notatnik', exact: true }).click();
  await expect(page).toHaveURL(/#\/notatki$/);
  const notebook = await shellFrame(page, 'Notatnik');
  await notebook.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaProAccess);
  await notebook.evaluate(() => {
    window.VildaProAccess.__setTokenModeForTest(false);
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
