import { test, expect } from '../support/test-czas.mjs';
import { createFictionalVault, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaBadania, sekcjaBadan, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { pointViewport, expectSameViewport, showCharts } from '../support/lab-chart-m1.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

async function labInShell(page, width) {
  await page.setViewportSize({ width, height: 844 });
  await page.route(/^(?!http:\/\/127\.0\.0\.1:)/, route => route.abort());
  const { frame, ids: patients } = await createFictionalVault(page, { shell: true });
  const ids = await frame.evaluate(async patientId => {
    const ids = {};
    for (const [key, test, value, norm, date] of [
      ['tsh1', 'TSH', '0,99', '0,5–4,3 mIU/L', '2026-04-08'],
      ['tsh2', 'TSH', '12', '0,5–4,3 mIU/L', '2026-06-13'],
      ['ft4', 'fT4', '4', '12,9–20,6 pmol/L', '2026-06-13'],
    ]) ids[key] = (await window.VildaVault.savePatientNote({
      patientId, category: 'wynik-badania', title: 'Fikcyjny wynik ' + key,
      body: '', clinicalDateISO: date,
      labResult: { test, testKey: test.toLowerCase(), value, valueNum: Number(value.replace(',', '.')),
        unit: test === 'TSH' ? 'mIU/L' : 'pmol/L', norm },
    })).id;
    return ids;
  }, patients.a);
  const notes = () => frame.evaluate(async patientId => JSON.stringify(
    (await window.VildaVault.listPatientNotesForPatient(patientId)).sort((a, b) => a.id.localeCompare(b.id))), patients.a);
  const before = await notes();
  await openPatientOverview(frame, patients.a);
  await wybierzZakladkeKarty(frame, 'lab');
  await czekajNaBadania(frame);
  const section = sekcjaBadan(frame);
  await expect(section.locator('.vilda-lab-hist-result-row')).toHaveCount(3);
  await expect(page.locator('#mobileBottomDock')).toBeVisible();
  return { frame, section, ids, before, notes };
}

async function painted(page, frame) {
  await frame.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
  // The child MutationObserver projects overlay state to the parent in its
  // next frame. Wait for that real cycle before checking a dock that stays open.
  await page.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
}

async function controlViewport(control) {
  return control.evaluate(element => {
    const bounds = element.getBoundingClientRect(), scrolls = [];
    for (let parent = element; parent; parent = parent.parentElement) scrolls.push([parent.scrollTop, parent.scrollLeft]);
    return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
      pageX: window.scrollX, pageY: window.scrollY, scrolls };
  });
}

async function tapVisibleTab(page, tab) {
  // A real touch does not scroll a visible toolbar before its click handler can preserve the viewport.
  await expect(tab).toBeInViewport({ ratio: 1 });
  const bounds = await tab.boundingBox();
  const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.matches('iframe.app-pane'), [x, y])).toBe(true);
  expect(await tab.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  })).toBe(true);
  await page.touchscreen.tap(x, y);
}

for (const width of [390, 320]) {
  test(`${width}px shell: M1 keeps the dock interactive; full Details still hides it and returns to the same chart`, async ({ page }) => {
    test.setTimeout(360_000);
    const { frame, section, ids, before, notes } = await labInShell(page, width);
    await showCharts(section, { tap: true });
    const point = section.locator(`.vilda-lab-result-chart-point[data-note-id="${ids.tsh1}"]`);
    await point.evaluate(node => node.closest('article').scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
    await painted(page, frame);
    const position = await pointViewport(point);
    const bounds = await point.boundingBox();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    const frameReceivesTouch = await page.evaluate(([x, y]) =>
      document.elementFromPoint(x, y)?.matches('iframe.app-pane'), [x, y]);
    expect(frameReceivesTouch).toBe(true);
    await page.touchscreen.tap(x, y);
    await expect(frame.locator('.vilda-lab-point-preview-bubble strong')).toHaveText('0,99');
    await expect(point).toHaveAttribute('aria-pressed', 'true');
    await expect(frame.locator('dialog.vilda-result-details-dialog[open]')).toHaveCount(0);
    await painted(page, frame);
    await expect(page.locator('html')).not.toHaveClass(/vilda-pane-modal-open/);
    await expect(page.locator('#mobileBottomDock')).toBeVisible();
    expectSameViewport(position, await pointViewport(point));
    expect(await page.locator('#mobileBottomDock').evaluate(dock => {
      const bounds = dock.getBoundingClientRect();
      return dock.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2));
    }), 'the native hit target at the dock is the dock, not the frame').toBe(true);

    const details = point.locator('xpath=ancestor::article[1]').locator('.vilda-lab-hist-chart-details');
    await details.tap();
    await expect(frame.locator('#labResultDetailsDialog')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/vilda-pane-modal-open/);
    await expect(page.locator('#mobileBottomDock')).toBeHidden();
    await frame.locator('#labResultDetailsDialog .vilda-lab-hist-details-close').tap();
    await expect(page.locator('html')).not.toHaveClass(/vilda-pane-modal-open/);
    await expect(page.locator('#mobileBottomDock')).toBeVisible();
    expectSameViewport(position, await pointViewport(point));
    expect(await notes()).toBe(before);

    // An actual dock navigation must also work while the small preview is open.
    await point.tap();
    await expect(frame.locator('.vilda-lab-point-preview-bubble')).toBeVisible();
    await painted(page, frame);
    await page.locator('#mobileBottomDock').getByText('DocPro', { exact: true }).tap();
    const docpro = await shellFrame(page, 'DocPro');
    await expect(page).toHaveURL(/#\/docpro$/);
    await expect(docpro.locator('html')).toBeVisible();
  });

  test(`${width}px shell: search clear has a real inset touch target and clears the filter`, async ({ page }) => {
    const { frame, section, before, notes } = await labInShell(page, width);
    const input = section.locator('.vilda-lab-hist-search-input');
    const clear = section.locator('.vilda-lab-hist-search-clear');
    await input.fill('TSH');
    await expect(section.locator('.vilda-lab-hist-result-row')).toHaveCount(2);
    const measured = await clear.evaluate(button => {
      const input = button.parentElement.querySelector('input');
      const b = button.getBoundingClientRect(), i = input.getBoundingClientRect();
      return { width: b.width, height: b.height, rightInset: i.right - b.right,
        inside: b.left >= i.left && b.right <= i.right && b.top >= i.top - 1 && b.bottom <= i.bottom + 1,
        hit: button.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) };
    });
    expect(measured.width, 'clear target width').toBeGreaterThanOrEqual(44);
    expect(measured.height, 'clear target height').toBeGreaterThanOrEqual(44);
    expect(measured.rightInset, 'the target is inset from the field edge').toBeGreaterThanOrEqual(4);
    expect(measured.inside, 'the whole target is inside the field').toBe(true);
    expect(measured.hit, 'the X is the actual native pointer target').toBe(true);
    await clear.tap();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    await expect(clear).toBeHidden();
    await expect(section.locator('.vilda-lab-hist-result-row')).toHaveCount(3);
    expect(await frame.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(await notes()).toBe(before);
  });

  test(`${width}px shell: sparse results end next to their footer and table/chart switches keep the toolbar in place`, async ({ page }) => {
    test.setTimeout(420_000);
    const { frame, section, before, notes } = await labInShell(page, width);
    const query = section.locator('.vilda-lab-hist-search-input');
    await query.fill('TSH');
    await expect(section.locator('.vilda-lab-hist-date-group')).toHaveCount(2);
    const measured = await section.evaluate(section => {
      const groups = section.querySelectorAll('.vilda-lab-hist-date-group');
      const last = groups[groups.length - 1].getBoundingClientRect();
      const summary = section.querySelector('.vilda-lab-hist-footer > summary').getBoundingClientRect();
      return { gap: summary.top - last.bottom };
    });
    expect(measured.gap, 'no viewport-sized empty spacer before the results explanation').toBeLessThanOrEqual(48);
    expect(measured.gap, 'the footer does not overlap the final result').toBeGreaterThanOrEqual(0);

    const toolbar = section.locator('.vilda-lab-hist-toolbar');
    const charts = section.locator('[data-view="charts"]');
    const table = section.locator('[data-view="table"]');
    // A single short series makes the table genuinely shorter than its chart.
    // Dismiss the keyboard before comparing their natural scroll ranges.
    await query.fill('fT4');
    await expect(section.locator('.vilda-lab-hist-result-row')).toHaveCount(1);
    await query.evaluate(input => input.blur());
    await painted(page, frame);
    await expect(page.locator('#mobileBottomDock')).toBeVisible();
    const scrollRoot = await toolbar.evaluateHandle(element => {
      for (let owner = element.parentElement; owner && owner !== document.body; owner = owner.parentElement) {
        if (owner.clientHeight && /^(auto|scroll)$/.test(getComputedStyle(owner).overflowY)) return owner;
      }
      return document.scrollingElement;
    });
    const tableRange = await scrollRoot.evaluate(root => root.scrollHeight - root.clientHeight);
    const footerArrow = frame.locator('footer.site-footer [data-vilda-footer-scroll-top]');
    const tableArrowHidden = await footerArrow.evaluate(button => button.hidden);
    await charts.tap();
    await painted(page, frame);
    const chartArrowHidden = await footerArrow.evaluate(button => button.hidden);
    const chartRange = await scrollRoot.evaluate((root, tableRange) => {
      const range = root.scrollHeight - root.clientHeight;
      root.scrollTo({ top: tableRange + Math.min(20, (range - tableRange) / 2), behavior: 'instant' });
      return range;
    }, tableRange);
    expect(chartRange, 'this fixture really has a shorter table').toBeGreaterThan(tableRange + 2);
    await expect.poll(() => scrollRoot.evaluate(root => root.scrollTop),
      { message: 'the chart is scrolled beyond the natural table range' }).toBeGreaterThan(tableRange + 1);
    await painted(page, frame);
    const position = await controlViewport(toolbar);
    // Próba pomiarowa: ta sama późna kolejność pracy prawdziwej powłoki co w trace WebKit.
    await page.evaluate(() => {
      const header = window.VildaHeaderLayout;
      header.refreshNow();
      const raf = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
      const pending = new Map();
      let count = 0;
      window.requestAnimationFrame = callback => {
        if (callback.name !== 'update') return raf(callback);
        const id = raf(() => {});
        pending.set(id, callback); count++;
        return id;
      };
      window.cancelAnimationFrame = id => { pending.delete(id); cancel(id); };
      window.__releaseMeasuredHeader = () => {
        window.requestAnimationFrame = raf; window.cancelAnimationFrame = cancel;
        for (const callback of pending.values()) raf(callback);
        return count;
      };
      header.refresh();
    });
    await tapVisibleTab(page, table);
    await expect(table).toHaveAttribute('aria-pressed', 'true');
    await painted(page, frame);
    expect(await page.evaluate(() => window.__releaseMeasuredHeader())).toBeGreaterThan(0);
    await expect(footerArrow).toHaveJSProperty('hidden', tableArrowHidden);
    await painted(page, frame);
    const finalViewport = await controlViewport(toolbar);
    expect(finalViewport, 'toolbar geometry and the complete ancestor scroll chain').toMatchObject({ scrolls: position.scrolls });
    expectSameViewport(position, finalViewport);
    expect(await section.evaluate(section => {
      const group = section.querySelector('.vilda-lab-hist-date-group').getBoundingClientRect();
      return section.querySelector('.vilda-lab-hist-footer > summary').getBoundingClientRect().top - group.bottom;
    }), 'the scroll reserve does not become a gap before the footer').toBeLessThanOrEqual(48);
    await tapVisibleTab(page, charts);
    await expect(charts).toHaveAttribute('aria-pressed', 'true');
    await expect(footerArrow).toHaveJSProperty('hidden', chartArrowHidden);
    await painted(page, frame);
    expectSameViewport(position, await controlViewport(toolbar));
    expect(await notes()).toBe(before);
  });
}
