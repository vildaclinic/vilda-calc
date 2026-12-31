import { expect, test } from '../support/test-czas.mjs';

// Real component, data and styles, without substituting geometry or modal APIs.
// The small same-origin frame models app.html, where fullscreen must reach the
// top viewport rather than remain confined to the converter's frame.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

const initialContext = {
  analyte: 'lh', sex: 'male', ageYears: 0.25, preterm: 'no',
  sourceStatus: 'ready', identityKey: 'fictional-fullscreen-patient',
};
const panel = scope => scope.locator('.vilda-hormone-lifespan');
const dialog = page => page.locator('dialog.vhl-fullscreen-dialog');

async function openFixture(page) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="/ios26-v2.css"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/vilda_hormone_lifespan.css">
    <style>html{scroll-behavior:auto}body{margin:0;display:block}.fixture-gap{height:650px;flex-shrink:0}.fixture-shell{width:100%;max-width:760px;margin:0 auto;padding:12px;box-sizing:border-box}iframe{width:100%;height:480px;border:0;display:block}#background-control{position:fixed;bottom:12px;left:12px}</style>`;
  const scripts = `<script src="/vilda_hormone_lifespan_data.js"></script>
    <script src="/vilda_hormone_lifespan_reference.js"></script>
    <script src="/vilda_hormone_lifespan_display.js"></script>
    <script src="/vilda_hormone_lifespan.js"></script>`;
  await page.route('**/__test-hormone-fullscreen**', route => {
    const child = new URL(route.request().url()).pathname.endsWith('-frame');
    const body = child
      ? `<div style="height:130px"></div><main id="diagram"></main><div class="fixture-gap"></div>${scripts}`
      : `<button id="background-control">Przycisk strony w tle</button><div class="fixture-gap"></div><div class="fixture-shell">
        <iframe id="converter-frame" title="Przelicznik" src="/__test-hormone-fullscreen-frame"></iframe></div><div class="fixture-gap"></div>`;
    const pageHead = child ? head : head.replace('<link rel="stylesheet" href="/vilda_hormone_lifespan.css">', '');
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="pl"><head>${pageHead}</head><body>${body}</body></html>` });
  });
  await page.goto('/__test-hormone-fullscreen', { waitUntil: 'load' });
  const owner = page.frames().find(frame => frame.url().endsWith('-frame'));
  if (!owner) throw new Error('Missing converter frame');
  await owner.evaluate(context => {
    window.fullscreenTestChart = window.VildaHormoneLifespan.mount({ host: document.querySelector('#diagram') });
    window.fullscreenTestChart.update(context);
    window.fullscreenTestPanel = document.querySelector('.vilda-hormone-lifespan');
  }, initialContext);
  await expect(panel(owner)).toBeVisible();
  await panel(owner).locator('.vhl-expand').scrollIntoViewIfNeeded();
  return owner;
}

async function openFullscreen(page, owner) {
  await panel(owner).getByRole('button', { name: 'Powiększ', exact: true }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toHaveAttribute('open', '');
  await expect(dialog(page).getByRole('button', { name: 'Zamknij', exact: true })).toBeVisible();
  await expect.poll(() => owner.evaluate(() => {
    const p = window.fullscreenTestPanel;
    return p === window.top.document.querySelector('.vilda-hormone-lifespan') && p.ownerDocument === window.top.document;
  })).toBe(true);
}

async function expectViewportDialog(page) {
  await expect.poll(() => dialog(page).evaluate(el => {
    const r = el.getBoundingClientRect();
    return Math.abs(r.x) < 1 && Math.abs(r.y) < 1 &&
      Math.abs(r.width - innerWidth) < 2 && Math.abs(r.height - innerHeight) < 2 &&
      el.scrollWidth <= el.clientWidth + 1;
  })).toBe(true);
}

async function closeFullscreen(page, owner) {
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(panel(owner).locator('.vhl-expand')).toBeFocused();
  await expect.poll(() => owner.evaluate(() => window.fullscreenTestPanel.ownerDocument === document &&
    window.fullscreenTestPanel.parentElement === document.querySelector('#diagram'))).toBe(true);
}

test('a small converter iframe opens into the top viewport, traps focus and restores both scroll positions', async ({ page }) => {
  const owner = await openFixture(page);
  await panel(owner).locator('.vhl-expand').scrollIntoViewIfNeeded();
  const scrollBefore = { top: await page.evaluate(() => scrollY), frame: await owner.evaluate(() => scrollY) };
  await openFullscreen(page, owner);
  await expectViewportDialog(page);
  await expect(owner.locator('dialog')).toHaveCount(0);
  // showModal makes the background inert even when its button is focused by script.
  await page.locator('#background-control').evaluate(button => button.focus());
  expect(await page.evaluate(() => document.activeElement.id)).not.toBe('background-control');
  for (let i = 0; i < 48; i += 1) {
    await page.keyboard.press(i < 24 ? 'Tab' : 'Shift+Tab');
    const focus = await page.evaluate(() => ({
      inModal: document.activeElement.closest('dialog.vhl-fullscreen-dialog') !== null,
      hasFocus: document.hasFocus(), tag: document.activeElement.tagName, id: document.activeElement.id,
    }));
    // Native dialogs allow a keyboard stop in the browser chrome. That is
    // not focus in the underlying document; a focused document must stay modal.
    expect(focus.inModal || (!focus.hasFocus && focus.tag === 'BODY'),
      `Tab ${i}: ${JSON.stringify(focus)}`).toBe(true);
  }
  const lockedTop = await page.evaluate(() => scrollY);
  await dialog(page).evaluate(el => { el.scrollTop = el.scrollHeight; });
  await page.mouse.move(10, 10);
  await page.mouse.wheel(0, 600);
  await page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => { requestAnimationFrame(resolve); });
  }));
  expect(await page.evaluate(() => scrollY)).toBe(lockedTop);
  await closeFullscreen(page, owner);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(scrollBefore.top);
  await expect.poll(() => owner.evaluate(() => scrollY)).toBe(scrollBefore.frame);
  await page.locator('#background-control').evaluate(button => button.focus());
  await expect(page.locator('#background-control')).toBeFocused();
});

test('hiding the converter or leaving its page removes the top-level modal', async ({ page }) => {
  const owner = await openFixture(page);
  await openFullscreen(page, owner);
  await page.locator('#converter-frame').evaluate(frame => { frame.hidden = true; });
  await expect(dialog(page)).toHaveCount(0);
  await page.locator('#converter-frame').evaluate(frame => { frame.hidden = false; });
  await expect(panel(owner)).toBeVisible();
  await openFullscreen(page, owner);
  await owner.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
  await expect(dialog(page)).toHaveCount(0);
  await expect(panel(owner)).toBeVisible();
  await page.locator('#background-control').focus();
  await expect(page.locator('#background-control')).toBeFocused();
});
