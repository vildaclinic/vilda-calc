import { expect, test } from '../support/test-czas.mjs';

// Exercise the production authentication, vault, converter and app shell with
// a newly created fictional account. The chart moves to the shell document in
// fullscreen, while the session and its inactivity timestamp belong to the
// converter frame. Both must still see actual user activity.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
// The real shell also loads its other clinical frames. Leave room for account
// setup on a busy CI worker; the inactivity window below remains only 3 s.
// That window is measured on the page clock, which every frame shares. On a busy
// machine a single click in the shell can take over 3 s of real time, and then the
// lock was right and the test was wrong. The production timers, activity handlers
// and lock run unchanged; the test only decides how much time passes between inputs.
test.setTimeout(120_000);

const idleMs = 3000;
const dialog = page => page.locator('dialog.vhl-fullscreen-dialog');

async function openAuthenticatedChart(page, framed) {
  await page.setViewportSize({ width: 1100, height: 600 });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol)
      ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const date = new Date();
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    for (const key of ['vilda-reminders-shown-v1', 'vilda-reminders-closed-v1']) {
      localStorage.setItem(key, `${iso}|${Date.now()}`);
    }
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaSession));
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#ChartActivity!2026', {
    label: 'Fikcyjny sejf aktywności wykresu', iterations: 10000,
  }));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked());
  let owner = page;
  if (framed) {
    await page.goto('/app.html#/lab', { waitUntil: 'load' });
    const frame = page.locator('iframe.app-pane[title="Jednostki laboratoryjne"]');
    await expect(frame).toBeVisible();
    owner = await (await frame.elementHandle()).contentFrame();
    if (!owner) throw new Error('Missing production converter frame');
    await owner.waitForLoadState('load');
  }
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI
    && window.VildaHormoneLifespanRuntime && window.VildaPersistence
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  for (const scope of new Set([page, owner])) {
    const consent = scope.locator('#consent-decline');
    if (await consent.isVisible()) await consent.click();
  }
  await owner.evaluate(() => {
    if (!window.VildaPersistence.writeShared({ name: 'Fikcyjny pacjent aktywności', sex: 'M', age: 14, ageMonths: 0 }, { force: true })) {
      throw new Error('Cannot seed fictional chart patient');
    }
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
  });
  await owner.locator('#labSubstance').fill('LH');
  await owner.locator('#labSubstanceDropdown [data-id="lh"]').click();
  await owner.locator('#labValue').fill('2');
  await expect(owner.locator('.vilda-hormone-lifespan')).toBeVisible();
  await owner.locator('.vhl-expand').click();
  await expect(dialog(page)).toBeVisible();
  return owner;
}

async function startShortIdleWindow(page, owner) {
  // The jump lets work queued by the opened chart finish before the window starts.
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 60_000);
  for (const scope of new Set([page, owner])) {
    await scope.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI);
    await scope.evaluate(({ timeout, key }) => {
      // Ba() in AuthUI reads this public setting for return-from-background
      // checks. Shorten it alongside the vault timer, without replacing either.
      window.VildaVault.DEFAULT_IDLE_LOCK_MS = timeout;
      window.__chartActivityLocks = [];
      window.top.sessionStorage.removeItem(key);
      window.VildaVault.onLock(reason => {
        window.__chartActivityLocks.push(reason);
        // Production lock can navigate the converter to index.html. Preserve
        // this test-only observation across that legitimate navigation.
        window.top.sessionStorage.setItem(key, reason);
      });
      window.VildaVault.startIdleTimer(timeout);
      window.__chartActivityStart = Date.now();
    }, { timeout: idleMs, key: scope === page ? '__chartActivityTopLock' : '__chartActivityOwnerLock' });
  }
}

async function expectActiveAfterResume(page, owner) {
  // Capture both documents concurrently, with one browser roundtrip each.
  // Ten sequential reads previously consumed the entire 3 s inactivity window
  // under CI load: the vault correctly locked between isUnlocked and locks.
  // Do not reset the timer or generate input to make these assertions pass.
  const states = await Promise.all([...new Set([page, owner])].map(scope => scope.evaluate(async () => {
    const elapsed = Date.now() - window.__chartActivityStart;
    const unlockedBefore = window.VildaVault.isUnlocked();
    const locksBefore = [...window.__chartActivityLocks];
    // Each document keeps its own timer and last-activity value; real input
    // refreshes both in every document of the tab (P-BEZCZYNNOSC-KARTA).
    // Resetting only the timer is insufficient when either document resumes.
    document.dispatchEvent(new Event('visibilitychange'));
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await Promise.resolve();
    return { elapsed, unlockedBefore, locksBefore,
      unlockedAfter: window.VildaVault.isUnlocked(), locksAfter: [...window.__chartActivityLocks] };
  })));
  for (const state of states) {
    expect(state.elapsed).toBeGreaterThan(idleMs);
    expect(state.unlockedBefore).toBe(true);
    expect(state.locksBefore).toEqual([]);
    expect(state.unlockedAfter).toBe(true);
    expect(state.locksAfter).toEqual([]);
  }
  await expect(dialog(page)).toBeVisible();
}

async function expectIdleLock(page, owner) {
  // Read-only refreshes and rendering are not user activity. They must neither
  // keep the session alive nor postpone its normal inactivity protection.
  await owner.evaluate(() => {
    let refresh = 0;
    window.__chartRefresh = setInterval(() => {
      document.dispatchEvent(new CustomEvent('vilda:session-changed'));
      // Programmatic scrolling emits a trusted scroll event in Chromium. It
      // still is not a person's wheel, touch or keyboard interaction.
      const expanded = window.top.document.querySelector('dialog.vhl-fullscreen-dialog');
      if (expanded) expanded.scrollBy(0, ++refresh % 2 ? 70 : -70);
    }, 250);
  });
  await page.clock.runFor(idleMs);
  // The clock stays paused here, so a lock that comes later than idleMs fails.
  await page.waitForFunction(() => ['__chartActivityTopLock', '__chartActivityOwnerLock']
    .some(key => sessionStorage.getItem(key) === 'idle'), {}, { timeout: idleMs * 3 });
  // The locked application navigates and starts again, which needs a running clock.
  await page.clock.resume();
  // The lock schedules legitimate navigation. Waiting for 'load' alone can
  // resolve for the old document just before that navigation starts (WebKit).
  // Retry only destroyed/detached contexts, and verify the complete final state
  // in both documents. An absent Vault is still loading, not proof of a lock.
  async function readFinalState(scope) {
    try {
      const state = await scope.evaluate(() => {
        clearInterval(window.__chartRefresh);
        const vaultReady = typeof window.VildaVault?.isUnlocked === 'function';
        return {
          vaultReady,
          unlocked: vaultReady ? window.VildaVault.isUnlocked() : null,
          dialogs: document.querySelectorAll('dialog.vhl-fullscreen-dialog').length,
          scrollLocks: document.querySelectorAll('.vhl-scroll-locked').length,
        };
      });
      return { ...state, chartHidden: !(await scope.locator('.vilda-hormone-lifespan').isVisible()) };
    } catch (error) {
      if (/Execution context was destroyed|Cannot find context with specified id|[Ff]rame (?:was|has been) detached|Execution context is not available in detached frame/.test(error.message)) {
        return { navigating: true };
      }
      throw error;
    }
  }
  const lockedAndClean = state => state.vaultReady && state.unlocked === false
    && state.dialogs === 0 && state.scrollLocks === 0 && state.chartHidden;
  await expect.poll(async () => {
    const top = await readFinalState(page);
    const ownerAttached = owner !== page && !owner.isDetached();
    const frame = ownerAttached ? await readFinalState(owner) : null;
    return { top: Boolean(lockedAndClean(top)), owner: !ownerAttached || Boolean(lockedAndClean(frame)) };
  }, { timeout: idleMs * 3, intervals: [100, 250, 500], message: 'Locked vaults, hidden chart, removed dialog and scroll locks after navigation' })
    .toEqual({ top: true, owner: true });
}

for (const framed of [false, true]) {
  test(`${framed ? 'app shell' : 'standalone'} fullscreen clicks and keyboard keep the session active, then real inactivity locks it`, async ({ page }) => {
    const owner = await openAuthenticatedChart(page, framed);
    await startShortIdleWindow(page, owner);
    for (const input of ['pointer', 'keyboard']) {
      // Each input type on its own lasts longer than the inactivity limit.
      // Alternating them would let a working pointer handler mask a broken
      // keyboard handler (or the reverse).
      for (let i = 0; i < 12; i += 1) {
        const button = dialog(page).locator(`[data-view="${i % 2 ? 'life' : 'puberty'}"]`);
        if (input === 'keyboard') {
          await button.focus();
          await page.keyboard.press('Enter');
        } else {
          await button.click();
        }
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await page.clock.runFor(300);
      }
      await expectActiveAfterResume(page, owner);
    }
    await expectIdleLock(page, owner);
  });

  test(`${framed ? 'app shell' : 'standalone'} fullscreen scrolling keeps the session active, then real inactivity locks it`, async ({ page }) => {
    const owner = await openAuthenticatedChart(page, framed);
    await dialog(page).locator('.vhl-sources > summary').click();
    await expect.poll(() => dialog(page).evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(200);
    await page.mouse.move(550, 430);
    await startShortIdleWindow(page, owner);
    for (let i = 0; i < 12; i += 1) {
      const before = await dialog(page).evaluate(el => el.scrollTop);
      await page.mouse.wheel(0, i % 2 ? -160 : 160);
      await expect.poll(() => dialog(page).evaluate(el => el.scrollTop)).not.toBe(before);
      await page.clock.runFor(300);
    }
    await expectActiveAfterResume(page, owner);
    await expectIdleLock(page, owner);
  });
}
