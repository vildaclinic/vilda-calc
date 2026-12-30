import { expect, test } from '@playwright/test';
import { selectAnalysisChart, createFictionalVault, loadPatient } from '../support/centile-live-fixture.mjs';

// Badamy rzeczywiste klatki malowania, również przed DOMContentLoaded. Zegar
// i requestAnimationFrame pozostają natywne. W SPA próbnik
// działa w hoście i za każdym razem odnajduje aktywny dokument ramki, więc jej
// utworzenie/przeładowanie nie może po cichu zakończyć obserwacji.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120_000);

const CARD = '.vilda-centile-live-card';
const MOUNT = '#vildaCentileLiveMount';

function installPaintProbe() {
  if (window !== window.top) return;
  const result = { frames: [], errors: [] };
  window.__centileSlotPaint = result;
  function visible(element, owner) {
    if (!element || !element.getClientRects().length) return false;
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      const style = owner.getComputedStyle(ancestor);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    }
    return true;
  }
  function sample(now) {
    try {
      const frames = [...document.querySelectorAll('iframe.app-pane')];
      const frame = frames.find(element => !element.hidden && visible(element, window));
      const owner = frames.length ? frame?.contentWindow : window;
      if (owner?.document && /(?:\/index\.html|\/docpro\.html|\/)$/u.test(owner.location.pathname)) {
        const doc = owner.document;
        const fallback = doc.getElementById('remindersInline');
        const card = doc.querySelector('.vilda-centile-live-card');
        const mount = doc.getElementById('vildaCentileLiveMount');
        const state = owner.VildaCentileLivePanel?.getState();
        const form = doc.getElementById('calcForm');
        const columns = form ? owner.getComputedStyle(form).gridTemplateColumns.trim().split(/\s+/u).length : 0;
        const patientId = owner.sessionStorage.getItem('vildaCurrentPatientId');
        const reminder = visible(fallback, owner);
        const box = fallback?.getBoundingClientRect();
        let hittable = false;
        if (reminder && box) {
          const x = Math.max(1, Math.min(owner.innerWidth - 1, box.x + box.width / 2));
          const y = Math.max(1, Math.min(owner.innerHeight - 1, box.y + Math.min(box.height / 2, 100)));
          hittable = fallback.contains(doc.elementFromPoint(x, y));
          if (hittable && frame) {
            const rect = frame.getBoundingClientRect();
            hittable = document.elementFromPoint(rect.x + x, rect.y + y) === frame;
          }
        }
        const image = visible(card, owner) && [...card.querySelectorAll('svg.vilda-centile-live-preview')]
          .some(canvas => visible(canvas, owner));
        if (result.frames.length < 10_000) result.frames.push({
          at: Math.round(now), epoch: performance.timeOrigin + now, path: owner.location.pathname, patientId,
          mode: owner.sessionStorage.getItem('vildaLoadChoiceV1'), columns,
          form: visible(form, owner), launcher: visible(doc.getElementById('vhomeGabinetStart'), owner),
          reminder, hittable, card: visible(card, owner), mount: visible(mount, owner), image,
          status: state?.status || 'uninitialized', slotStatus: state?.slotStatus || 'uninitialized',
          chartPatientId: state?.patientId || null,
          loading: visible(doc.getElementById('vildaCentileLiveLoading'), owner),
          classes: doc.documentElement?.className || '',
        });
      }
    } catch (error) { result.errors.push(String(error)); }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(installPaintProbe);
});

async function ready(owner, patientId) {
  await selectAnalysisChart(owner);
  await expect.poll(() => owner.evaluate(() => window.VildaCentileLivePanel?.getState()), { timeout: 30_000 })
    .toMatchObject({ status: 'ready', eligible: true, patientId });
}

async function resetProbe(page) {
  await page.evaluate(() => { window.__centileSlotPaint.frames = []; window.__centileSlotPaint.errors = []; });
}

async function paintedFrames(page, count = 8) {
  await page.evaluate(count => new Promise(resolve => {
    function tick() { if (--count <= 0) resolve(); else requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
  }), count);
}

async function assertNoReminderFlash(page, name, patientId, { readyImage = true } = {}) {
  await paintedFrames(page);
  const result = await page.evaluate(() => window.__centileSlotPaint);
  await test.info().attach(name, { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
  expect(result.errors, 'próbnik nie zgubił dokumentu ani dostępu do ramki').toEqual([]);
  const frames = result.frames.filter(frame => frame.path === '/index.html' && frame.patientId === patientId
    && frame.mode === 'new' && frame.columns === 2);
  expect(frames.length, 'obserwacja obejmuje wiele malowanych klatek').toBeGreaterThan(5);
  expect(frames.filter(frame => frame.reminder), 'Przypomnienia nie wystąpiły w żadnej klatce').toEqual([]);
  expect(frames.filter(frame => frame.image && frame.chartPatientId !== patientId), 'brak rysunku poprzedniego pacjenta').toEqual([]);
  if (readyImage) expect(frames.some(frame => frame.image && frame.status === 'ready'), 'próbnik rozpoznaje rzeczywiście widoczny rysunek').toBe(true);
  return frames;
}

test('błąd odczytu zostaje w miejscu siatki, a przycisk ponowienia wykonuje prawdziwy odczyt', async ({ page }) => {
  const { ids } = await createFictionalVault(page);
  await loadPatient(page, ids.a);
  await ready(page, ids.a);
  await resetProbe(page);
  await page.evaluate(() => {
    window.__slotRealGetPatient = window.VildaVault.getPatient;
    window.VildaVault.getPatient = async function (...args) {
      // Fail this adapter's read only. A simultaneous comparison/vault failure
      // legitimately changes the whole presentation to the standalone summary.
      if (String(new Error().stack).includes('/vilda_centile_live_data.js')) {
        throw new Error('Fikcyjny błąd odczytu E2E');
      }
      return window.__slotRealGetPatient.apply(this, args);
    };
    document.dispatchEvent(new CustomEvent('vilda:sync-status-changed'));
  });
  await expect.poll(() => page.evaluate(() => window.VildaCentileLivePanel.getState().slotStatus)).toBe('error');
  await expect(page.locator(MOUNT)).toBeVisible();
  const retry = page.getByRole('button', { name: 'Spróbuj ponownie', exact: true });
  await expect(retry).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('blad-odczytu-siatki.png') });
  await assertNoReminderFlash(page, 'blad-odczytu.json', ids.a, { readyImage: false });
  await page.evaluate(() => {
    window.__slotRetryAction = { clicks: 0, completedAdapterReads: 0 };
    // Keep the simulated failure active until the user's actual click. Restoring
    // the getter earlier lets a background refresh remove the retry button while
    // Playwright scrolls/waits. Delegation also survives error-card rerenders.
    function recoverOnRetry(event) {
      if (!event.target?.closest?.('#vildaCentileLiveRetry')) return;
      document.removeEventListener('click', recoverOnRetry, true);
      window.__slotRetryAction.clicks += 1;
      window.VildaVault.getPatient = async function (...args) {
        const adapterRead = String(new Error().stack).includes('/vilda_centile_live_data.js');
        const record = await window.__slotRealGetPatient.apply(this, args);
        if (adapterRead) window.__slotRetryAction.completedAdapterReads += 1;
        return record;
      };
    }
    document.addEventListener('click', recoverOnRetry, true);
  });
  await retry.click();
  await ready(page, ids.a);
  await expect.poll(() => page.evaluate(() => window.__slotRetryAction.completedAdapterReads)).toBeGreaterThan(0);
  const retryAction = await page.evaluate(() => ({ ...window.__slotRetryAction,
    retryEvents: window.__siatkaE2eLifecycle.filter(event => event.reason === 'retry').length,
  }));
  expect(retryAction.clicks).toBe(1);
  expect(retryAction.retryEvents).toBe(1);
  await test.info().attach('rzeczywisty-odczyt-po-kliknieciu.json', { body: JSON.stringify(retryAction), contentType: 'application/json' });
  await assertNoReminderFlash(page, 'ponowienie-odczytu.json', ids.a);
});

test('wyczyszczenie pacjenta lub blokada usuwa rysunek i fullscreen przed spóźnionym odczytem', async ({ page }) => {
  const { ids } = await createFictionalVault(page);
  await loadPatient(page, ids.a);
  await ready(page, ids.a);
  await page.locator('.vilda-centile-live-expand').click();
  await expect(page.locator('.vilda-centile-live-dialog')).toBeVisible();
  await page.evaluate(() => {
    const original = window.VildaVault.getPatient;
    window.__slotRealGetPatient = original;
    window.VildaVault.getPatient = async function (...args) {
      await new Promise(resolve => { window.__slotReleaseLateRead = resolve; });
      return original.apply(this, args);
    };
    document.dispatchEvent(new CustomEvent('vilda:sync-status-changed'));
  });
  await expect.poll(() => page.evaluate(() => typeof window.__slotReleaseLateRead)).toBe('function');
  await page.evaluate(() => window.clearAllData());
  await expect(page.locator(CARD)).toHaveCount(0);
  await expect(page.locator('.vilda-centile-live-dialog')).toHaveCount(0);
  await page.evaluate(() => window.__slotReleaseLateRead());
  await paintedFrames(page);
  await expect(page.locator(CARD)).toHaveCount(0);
  await expect(page.locator(MOUNT)).toBeHidden();
  await page.evaluate(() => { window.VildaVault.getPatient = window.__slotRealGetPatient; });
  await loadPatient(page, ids.a);
  await ready(page, ids.a);
  await page.locator('.vilda-centile-live-expand').click();
  await expect(page.locator('.vilda-centile-live-dialog')).toBeVisible();
  await page.evaluate(() => window.VildaVault.lock());
  await paintedFrames(page);
  await expect(page.locator(CARD)).toHaveCount(0);
  await expect(page.locator('.vilda-centile-live-dialog')).toHaveCount(0);
});
