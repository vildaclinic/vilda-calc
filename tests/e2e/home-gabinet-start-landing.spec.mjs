import { devices, test, expect } from '@playwright/test';
import { createFictionalAccount, createFictionalVault, fixturePreferences, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';

// P-START-PUSTY: Start in the iPhone app went blank, all but its "Start"
// breadcrumb, until a reload. The landing ("Rozpocznij pracę") holds a vault
// operation session captured when it mounts. A second vault unlock in the Start
// document ended that session: the tiles stayed, every tap did nothing, hiding
// the pane removed them, and Gabinet kept the dead landing instead of mounting a
// new one. The tagged case also runs in WebKit (playwright.lab-chart-webkit.config.mjs).
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
test.setTimeout(180_000);

const PASSWORD = 'E2e#SiatkaNowyPomiar!2026';

// Records every vault unlock of each document. The hook is attached when the
// vault is published, before the document's own boot can unlock it.
function recordVaultUnlocks() {
  const record = window.__vildaE2eUnlocks = { doc: Math.random().toString(36).slice(2), triggers: [] };
  const hooked = new WeakSet();
  let published;
  Object.defineProperty(window, 'VildaVault', { configurable: true, enumerable: true,
    get() { return published; },
    set(vault) {
      published = vault;
      if (!vault || hooked.has(vault)) return;
      hooked.add(vault);
      vault.onUnlock(detail => record.triggers.push(detail?.trigger || null));
    } });
}

// Holds the key import of each restore the locked Start pane begins, so that two
// restores overlap, as the two copies of one host login did before the frame
// sync restored once. The test releases them in order.
function holdStartPaneRestores() {
  if (window === window.top || window.frameElement?.title !== 'Start') return;
  const gate = window.__vildaE2eRestoreGate = { started: 0, held: [], holding: true,
    releaseFirst() { gate.held.shift()?.(); },
    releaseAll() { gate.holding = false; for (const release of gate.held.splice(0)) release(); } };
  let crypto;
  Object.defineProperty(window, 'VildaCrypto', { configurable: true, enumerable: true,
    get() { return crypto; },
    set(value) {
      crypto = value;
      const importKey = value.importMasterKeyFromBytes;
      value.importMasterKeyFromBytes = function (...args) {
        if (!gate.holding || window.VildaVault?.isUnlocked()) return importKey.apply(this, args);
        gate.started++;
        return new Promise(release => { gate.held.push(release); }).then(() => importKey.apply(this, args));
      };
    } });
}

// Ends every vault operation session the document has captured so far, as the
// vault's own generation change on an unlock does, while the account, its key
// and the unlocked state stay. A real second unlock also notifies the page, and
// Gabinet then replaces the landing at its next render; this fence notifies no
// one, so the ended landing stays on screen until it is hidden or tapped. It
// wraps the public capture/assert pair, which only callers outside the vault use.
function endCapturedSessions() {
  const vault = window.VildaVault;
  const capture = vault.captureSyncOperationSession, assert = vault.assertSyncOperationSession;
  const fresh = new WeakSet();
  vault.captureSyncOperationSession = function (...args) {
    const token = capture.apply(this, args);
    fresh.add(token);
    return token;
  };
  vault.assertSyncOperationSession = function (token, ...args) {
    if (!fresh.has(token)) throw new Error('session');
    return assert.call(this, token, ...args);
  };
  return vault.assertSyncOperationSession !== assert;
}

async function offline(target) {
  await target.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
}

function startLanding(start) {
  const landing = start.locator('#vhomeGabinetStart');
  return {
    tiles: landing.getByRole('heading', { name: 'Rozpocznij pracę', exact: true }),
    officeTile: landing.getByRole('button', { name: 'Gabinet', exact: true }),
    office: landing.getByRole('heading', { name: 'Gabinet', exact: true, level: 1 }),
  };
}

// The launcher section of the landing that is mounted now.
function mountedLauncher(start) {
  return start.evaluateHandle(() => document.querySelector('#vhomeGabinetStart .vhome-gabinet-start')
    .shadowRoot.querySelector('.vgs-launch'));
}

async function visitDocProAndReturn(page, whileStartHidden) {
  const startPane = page.locator('iframe.app-pane[title="Start"]');
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  await expect(startPane).toBeHidden();
  // Leave with a valid draft writer. Expiring every vault token before the
  // switch also invalidates the outgoing save and correctly blocks navigation.
  await whileStartHidden?.();
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await expect(startPane).toBeVisible();
}

test.describe('iPhone PWA', () => {
  const portrait = { width: 440, height: 956 };
  test.use({ viewport: portrait, screen: portrait, hasTouch: true, isMobile: true,
    deviceScaleFactor: 3, userAgent: devices['iPhone 15 Pro'].userAgent });

  test('a stale portrait visualViewport after resume keeps Start, DocPro and the dock intact across rotation', {tag: '@gabinet-webkit'}, async ({page}) => {
    await offline(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true });
      if (window !== window.top) return;
      function insets() {
        const style = document.documentElement.style, portrait = innerWidth < 600;
        style.setProperty('--vilda-safe-top', portrait ? '62px' : '0px', 'important');
        style.setProperty('--vilda-safe-bottom', portrait ? '34px' : '21px', 'important');
        style.setProperty('--mobile-dock-anchor-bottom', 'calc(var(--vilda-safe-bottom) + var(--mobile-dock-bottom-gap))', 'important');
      }
      document.addEventListener('DOMContentLoaded', insets);
      window.addEventListener('resize', insets);
    });
    const start = await createFictionalAccount(page, {shell: true, waitForAccountReadyBeforeReload: true});
    await expect(startLanding(start).tiles).toBeVisible();

    async function checkPane(title, height, vv) {
      await shellFrame(page, title);
      await expect.poll(() => page.evaluate(() => {
        const frame = document.querySelector('iframe.app-pane:not([hidden])');
        const panel = document.querySelector('.app-shell-main').getBoundingClientRect();
        const dock = document.querySelector('#mobileBottomDock').getBoundingClientRect();
        const reserve = Math.round(innerHeight - dock.top);
        const spacer = frame.contentDocument.getElementById('vilda-shell-dock-spacer');
        return {
          title: frame.title, vv: Math.round(visualViewport.height), bottom: Math.round(frame.getBoundingClientRect().bottom),
          panelHeightWithHeader: Math.round(panel.height + document.querySelector('header').getBoundingClientRect().bottom),
          dockReserved: dock.height > 0 && reserve > 0 && spacer?.offsetHeight === reserve,
          overflowX: [document, frame.contentDocument].some(({documentElement: root}) => root.scrollWidth > root.clientWidth + 1),
        };
      })).toEqual({ title, vv, bottom: height, panelHeightWithHeader: height, dockReserved: true, overflowX: false });
    }

    await checkPane('Start', 956, 956);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {configurable: true, value: true});
      Object.defineProperty(document, 'visibilityState', {configurable: true, value: 'hidden'});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      delete document.visibilityState;
      // The wrong reading persists in portrait even when navigating or returning from landscape.
      const readHeight = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height').get;
      Object.defineProperty(visualViewport, 'height', { get: () => innerWidth < 600 ? 320 : readHeight.call(visualViewport) });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await checkPane('Start', 956, 320);
    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    await checkPane('DocPro', 956, 320);
    await page.evaluate(() => window.VildaShell.navigate('start'));
    await checkPane('Start', 956, 320);
    await page.setViewportSize({ width: 956, height: 440 });
    await checkPane('Start', 440, 440);
    await page.setViewportSize(portrait);
    await checkPane('Start', 956, 320);
  });
});

test('phone: after the app is reopened and the host login, Start keeps working tiles across DocPro and restores once', {tag: '@gabinet-webkit'}, async ({context}) => {
  await context.addInitScript(recordVaultUnlocks);
  await offline(context);
  const opened = await context.newPage();
  const {frame} = await createFictionalVault(opened, {shell: true, waitForAccountReadyBeforeReload: true});
  await choosePatient(frame, 'Antoni');
  // The iPhone app is reopened: its page (and sessionStorage) ends without
  // pagehide, while localStorage and IndexedDB stay.
  const page = await context.newPage();
  await opened.close({runBeforeUnload: false});
  await fixturePreferences(page);
  await page.goto('/app.html#/start', {waitUntil: 'load'});
  const locked = await shellFrame(page, 'Start');
  const before = await locked.evaluate(() => ({...window.__vildaE2eUnlocks}));
  expect(before.triggers).toEqual([]);
  const login = page.locator('#vilda-auth-ui-root');
  await login.getByRole('button', {name: /Fikcyjny sejf testu panelu siatek/}).click();
  await login.locator('input[type=password]').fill(PASSWORD);
  await login.getByRole('button', {name: 'Zaloguj się', exact: true}).click();
  const start = await shellFrame(page, 'Start');
  await useSavedFixturePlan(start);
  const {tiles, officeTile, office} = startLanding(start);
  await expect(tiles).toBeVisible();
  await visitDocProAndReturn(page);
  await expect(tiles).toBeVisible();
  await officeTile.click();
  await expect(office).toBeVisible();
  // The host login reached this pane twice (BroadcastChannel and the storage
  // ping); the pane restores its vault from it once, in the same document.
  expect(await start.evaluate(() => window.__vildaE2eUnlocks)).toEqual({doc: before.doc, triggers: ['restore']});
});

// Force two overlapping restores even though frame sync normally starts just
// one. The late result must leave the session captured by the landing intact.
// The next two tests also cover the opposite case, a genuinely ended session.
test('phone: a late second restore preserves the Start session and working tiles after DocPro', async ({page}) => {
  await page.addInitScript(recordVaultUnlocks);
  await offline(page);
  await createFictionalVault(page, {shell: true, waitForAccountReadyBeforeReload: true});
  await page.addInitScript(holdStartPaneRestores);
  await page.reload({waitUntil: 'load'});
  const start = await shellFrame(page, 'Start');
  await start.waitForFunction(() => window.__vildaE2eRestoreGate?.started === 1);
  await start.evaluate(() => {
    window.__vildaE2eRestoreGate.late = window.VildaVault.tryRestoreSession();
  });
  await start.waitForFunction(() => window.__vildaE2eRestoreGate.started === 2);
  await start.evaluate(() => window.__vildaE2eRestoreGate.releaseFirst());
  await useSavedFixturePlan(start);
  const {tiles, officeTile, office} = startLanding(start);
  await expect(tiles).toBeVisible();
  const session = await start.evaluateHandle(() => window.VildaVault.captureSyncOperationSession());
  await visitDocProAndReturn(page, async () => {
    const restored = await start.evaluate(async token => {
      const gate = window.__vildaE2eRestoreGate;
      gate.releaseAll();
      const result = await gate.late;
      window.VildaVault.assertSyncOperationSession(token);
      return result;
    }, session);
    expect(restored).toBe(false);
    expect(await start.evaluate(() => window.__vildaE2eUnlocks.triggers)).toEqual(['restore']);
  });
  await expect(tiles).toBeVisible();
  await officeTile.click();
  await expect(office).toBeVisible();
  expect(await start.evaluate(() => window.__vildaE2eUnlocks.triggers)).toEqual(['restore']);
});

test('phone: a landing whose vault session ended while Start was hidden is replaced when Start returns', async ({page}) => {
  await offline(page);
  const {frame: start} = await createFictionalVault(page, {shell: true, waitForAccountReadyBeforeReload: true});
  const {tiles, officeTile, office} = startLanding(start);
  await expect(tiles).toBeVisible();
  const ended = await mountedLauncher(start);
  await visitDocProAndReturn(page, async () => {
    expect(await start.evaluate(endCapturedSessions)).toBe(true);
  });
  await expect(tiles).toBeVisible();
  expect(await ended.evaluate(node => node.isConnected)).toBe(false);
  await officeTile.click();
  await expect(office).toBeVisible();
});

test('phone: a tap on a landing whose vault session ended mounts a current one, and the next tap opens the office', async ({page}) => {
  await offline(page);
  const {frame: start} = await createFictionalVault(page, {shell: true, waitForAccountReadyBeforeReload: true});
  const {tiles, officeTile, office} = startLanding(start);
  await expect(tiles).toBeVisible();
  const ended = await mountedLauncher(start);
  expect(await start.evaluate(endCapturedSessions)).toBe(true);
  // The ended landing still shows its tiles. The tap discards it and Gabinet
  // mounts a current one in its place; the tap itself opens nothing.
  await officeTile.click();
  await expect.poll(() => ended.evaluate(node => node.isConnected)).toBe(false);
  await expect(tiles).toBeVisible();
  await expect(office).toBeHidden();
  await officeTile.click();
  await expect(office).toBeVisible();
});
