import { expect, test } from '@playwright/test';
import { LAYOUT_ROUTES, prepareLayoutRoute, headerLayout, expectHeaderAlignment,
  expectBell, expectDesktopSearchControl, expectReachableFooter } from '../support/header-layout-fixture.mjs';
import { loadPatient, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

for (const shell of [false, true]) for (const route of LAYOUT_ROUTES) {
  test(`${shell ? 'shell' : 'standalone'} ${route.title}: real cards, 12px gaps, reserved right rail and aligned header survive resize`, async ({ page }, testInfo) => {
    const { owner, ids } = await prepareLayoutRoute(page, shell, route);
    // Nowy dokument Klirensu w powłoce sam potwierdza fikcyjny plan PRO. Bez tego od
    // #1362 tryb wzrastania zostaje „pending” i panel nie otwiera karty pacjenta w Start.
    if (shell && route.route === 'klirens') await useSavedFixturePlan(owner);
    if (route.route === 'docpro') {
      await expect(owner.locator('#currentSummaryCard')).toBeHidden();
      await expectHeaderAlignment(page); // Empty second track is a supported initial state.
      await expectReachableFooter(page, owner);
      await expect.poll(async () => {
        const g = await headerLayout(page); return Math.round(g.footer.y - g.last.bottom);
      }, { message: 'empty DocPro keeps its final module action 12px above the footer' }).toBe(12);
      await loadPatient(owner, ids.a, 'restore', { clear: true });
      await expect(owner.locator('#currentSummaryCard')).toBeVisible();
    }
    const record = await owner.evaluate(id => window.VildaVault.getPatient(id), ids.a);
    const proof = [];
    // Return through both breakpoints, rather than testing only fresh wide loads.
    for (const width of [1280, 1440, 1920, 2560, 3440, 1400, 1399, 1280]) {
      await page.setViewportSize({ width, height: 1000 });
      await owner.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await expectHeaderAlignment(page);
      await expectBell(page);
      await expectDesktopSearchControl(page);
      if (route.route === 'start') {
        const g = await headerLayout(page);
        expect(g.home).toBe(true);
        expect(g.workspace.x).toBeGreaterThanOrEqual(g.menu.right);
        expect(g.workspace.right).toBeLessThanOrEqual(g.viewport.width);
        expect(g.decor?.width || 0, 'Gabinet wykorzystuje miejsce dawnej dekoracji').toBe(0);
        expect(g.hostOverflow).toBeLessThanOrEqual(1);
        expect(g.contentOverflow).toBeLessThanOrEqual(1);
        const tiles = owner.locator('#vhomeGabinetStart [data-entry]');
        await expect(tiles).toHaveCount(4);
        for (const tile of await tiles.all()) await tile.click({ trial: true });
        await expectReachableFooter(page, owner);
        proof.push(g);
        continue;
      }
      await expect.poll(async () => {
        const g = await headerLayout(page);
        return {
          menuToCard: Math.round(g.first.x - g.menu.right),
          headerToTrail: g.trail && Math.round(g.trail.y - g.header.bottom),
          trailToCard: g.trail && Math.round(g.topCard.y + g.embeddedScrollY - g.trail.bottom),
          decorWidth: Math.round(g.decor?.width || 0),
          ...(width >= 1400 ? { toDecor: Math.round(g.decor.x - g.workspace.right) } : {}),
        };
      }, { message: `${width}px: measured visible card edges have the agreed spacing` })
        .toEqual({ menuToCard: 12, headerToTrail: 12, trailToCard: 12, decorWidth: width >= 1400 ? 230 : 0,
          ...(width >= 1400 ? { toDecor: 12 } : {}) });
      const geometry = await headerLayout(page);
      // Vertical clinical spacing is intentionally independent of the 12px
      // inter-column gutter, especially Klirens' clearing/result controls.
      if (geometry.second.x >= geometry.first.right - 1) {
        expect(geometry.second.x - geometry.first.right, 'the two actual card borders are 12px apart').toBeCloseTo(12, 0);
      }
      expect(geometry.hostOverflow).toBeLessThanOrEqual(1);
      expect(geometry.contentOverflow).toBeLessThanOrEqual(1);
      if (width >= 1400 && route.route !== 'docpro') {
        const rail = page.locator(shell ? '#vildaShellDecor' : '.desktop-layout > .decor-sidebar');
        expect(await rail.evaluate(node => [...node.children].filter(child => {
          const r = child.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && getComputedStyle(child).visibility !== 'hidden';
        }).length), 'the rail reserves its full track even with no visible content').toBe(0);
      }
      const firstField = route.route === 'klirens' ? owner.getByRole('combobox', { name: 'Filtruj formuły', exact: true }) : owner.locator('#lastName');
      await firstField.click();
      await expect(firstField).toBeFocused();
      await firstField.blur();
      await expectReachableFooter(page, owner);
      await expect.poll(async () => {
        const g = await headerLayout(page); return Math.round(g.footer.y - g.last.bottom);
      }, { message: `${width}px: last visible content card ends 12px before the footer` }).toBe(12);
      const expectStableHeaderEdge = () => expect.poll(() => page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--chrome-layout-header-height'))),
      { message: 'scrolling the document does not add its offset to the sticky header height' }).toBe(geometry.header.bottom);
      await expectStableHeaderEdge();
      if (!shell && route.route === 'docpro' && proof.length === 0) {
        expect(await owner.evaluate(() => scrollY), 'the action is exercised after a real document scroll').toBeGreaterThan(0);
        await page.locator('#vildaRemindersBtn').click();
        const reminders = page.locator('dialog.vb22-modal');
        await expect(reminders).toBeVisible();
        await reminders.getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
        await expect(reminders).toHaveCount(0);
        await expectStableHeaderEdge();
      }
      proof.push({ ...geometry, atFooter: await headerLayout(page) });
    }
    if (route.route === 'start') {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await loadPatient(owner, ids.a, 'restore', { clear: true });
      await expect(owner.locator('#vhomeGabinetAnalysisTab')).toHaveAttribute('aria-selected', 'true');
      await expect(owner.locator('#weight')).toHaveValue('46');
      const growth = owner.locator('#vhomeGrowthExpand');
      await growth.click();
      const report = owner.getByRole('region', { name: 'Siatki i raport', exact: true }).getByRole('button', { name: 'Generuj siatki', exact: true });
      await report.click();
      await expect(owner.locator('#vhomeGrowthChartsDialog')).toBeVisible();
      await owner.locator('#vhomeGrowthChartsDialog').getByRole('button', { name: /Anuluj|Zamknij/ }).first().click();
      await expectReachableFooter(page, owner);
    }
    if (shell) {
      await page.setViewportSize({ width: 1920, height: 1000 });
      await owner.evaluate(id => window.VildaAuthUI.showPatientCard(id, null, null), ids.a);
      const patientOwner = await (await page.locator('iframe.app-pane[title="Start"]').elementHandle()).contentFrame();
      const patientCard = patientOwner.locator('#vhomePatientOverview > .vilda-auth-card');
      await expect(patientCard).toBeVisible();
      await expect(patientOwner.locator('#vhomeGabinetHeader')).toContainText('Antoni');
      await expect.poll(() => patientOwner.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      const notes = patientCard.getByRole('tab', { name: 'Notatki', exact: true });
      await notes.scrollIntoViewIfNeeded();
      await expect.poll(() => notes.evaluate(node => {
        const r = node.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
        const pane = window.frameElement, p = pane.getBoundingClientRect();
        return node.contains(document.elementFromPoint(x, y)) && parent.document.elementFromPoint(p.x + x, p.y + y) === pane;
      }), { message: 'expanded patient-card action is not covered by the old menu or decorative column' }).toBe(true);
    }
    expect(await owner.evaluate(id => window.VildaVault.getPatient(id), ids.a), 'resizing and scrolling do not change documentation').toEqual(record);
    await testInfo.attach('actual-card-layout.json', { body: JSON.stringify(proof, null, 2), contentType: 'application/json' });
  });
}

for (const shell of [false, true]) test(`${shell ? 'shell' : 'standalone'} Klirens: single-column fallback is reactive and leaves Search and bell disjoint`, async ({ page }) => {
  const { owner } = await prepareLayoutRoute(page, shell, LAYOUT_ROUTES[2]);
  const observed = [];
  for (const width of [1920, 1280, 1024, 992, 980, 979, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await owner.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    if (width >= 992) await expectHeaderAlignment(page);
    else await expect(page.locator('#vildaHeaderSearchBtn')).toBeVisible();
    await expect.poll(async () => {
      const g = await headerLayout(page);
      return (g.second.x >= g.first.right - 1) === (g.embeddedWidth >= 980);
    }, { message: 'the real Klirens cards follow the available pane width on both sides of the breakpoint' }).toBe(true);
    const g = await headerLayout(page);
    if (width >= 992) expect(g.search.right, 'single-column Search reserves the fixed action slot').toBeLessThan(g.bell.x);
    expect(g.hostOverflow).toBeLessThanOrEqual(1);
    expect(g.contentOverflow).toBeLessThanOrEqual(1);
    observed.push(g.second.x >= g.first.right - 1);
  }
  expect(observed).toContain(false);
  expect(observed).toContain(true);
});
