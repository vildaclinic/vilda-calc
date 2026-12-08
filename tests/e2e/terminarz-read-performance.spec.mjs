import { expect, test } from '@playwright/test';
import { unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';

// These fixtures exercise the real calendar lifecycle. Vault methods are an
// observable boundary here; encrypted query/result equality is covered by the
// real-vault unit tests, rather than a copied implementation of the filters.
test.use({ serviceWorkers: 'block' });
async function prepare(frame, { restoring = false, view = 'month' } = {}) {
  await frame.setContent('<!doctype html><html><head></head><body><div id="terminarzRoot"></div></body></html>');
  await frame.evaluate(({ restoring, view }) => {
    const now = new Date();
    localStorage.setItem('vilda-recap-' + now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'), '1');
    window.__calendarReads = { range: 0, due: 0 };
    if (restoring) {
      localStorage.setItem('vilda-terminarz-view-v1', view);
      document.getElementById('terminarzRoot').className = 'terminarz-shell';
      const calendar = window.__calendarBoot = { unlocked: false, settled: false, generation: 1, rows: [] };
      calendar.firstRange = new Promise(resolve => { calendar.release = resolve; });
      window.VildaAuthUI = { isBootReady: () => calendar.settled };
    }
    window.VildaVault = {
      isUnlocked: () => !restoring || window.__calendarBoot.unlocked,
      getCurrentUser: () => ({ userId: 'fictional-calendar-lifecycle' }),
      listPatientNotesInRange: async () => {
        const count = ++window.__calendarReads.range;
        if (!restoring) return [];
        const calendar = window.__calendarBoot, rows = [...calendar.rows];
        if (count === 1) await calendar.firstRange;
        return rows;
      },
      listPatientNotesDueByDate: async () => { window.__calendarReads.due += 1; return []; },
      onUnlock: callback => { window.__calendarUnlock = callback; },
      onLock: callback => { window.__calendarLock = callback; },
      onPatientNoteChanged: callback => { window.__calendarChanged = callback; },
    };
    if (restoring) {
      window.VildaVault.captureSyncOperationSession = () => window.__calendarBoot.generation;
      window.VildaVault.assertSyncOperationSession = session => {
        if (session !== window.__calendarBoot.generation) throw new Error('Testowa sesja wygasła');
      };
    }
  }, { restoring, view });
  await frame.addScriptTag({ url: '/vilda_terminarz.js' });
  if (!restoring) await expect.poll(() => frame.evaluate(() => window.__calendarReads.range)).toBe(1);
}

test('already unlocked calendar starts once instead of repeating its read from a 250ms poll', async ({ page }) => {
  await page.goto('/tests/fixtures/service-worker-runner.html');
  await prepare(page);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__calendarReads)).toEqual({ range: 1, due: 1 });
  await page.evaluate(() => window.__calendarChanged());
  await expect.poll(() => page.evaluate(() => window.__calendarReads.range)).toBe(2);
  expect(await page.evaluate(() => window.__calendarReads.due)).toBe(2);
});

test('a retained hidden shell pane keeps change signals dirty and reads once when revealed', async ({ page }) => {
  await page.goto('/tests/fixtures/service-worker-runner.html');
  await page.evaluate(() => {
    const pane = document.createElement('iframe'); pane.id = 'fictional-calendar-pane';
    pane.src = '/tests/fixtures/service-worker-runner.html'; document.body.appendChild(pane);
  });
  const pane = page.locator('#fictional-calendar-pane');
  const frame = await (await pane.elementHandle()).contentFrame();
  await frame.waitForLoadState('load');
  await prepare(frame);
  await page.evaluate(() => { document.getElementById('fictional-calendar-pane').hidden = true; });
  // CSS hiding a same-origin iframe does not mark the browser tab hidden.
  expect(await frame.evaluate(() => document.hidden)).toBe(false);
  await frame.evaluate(() => {
    window.__calendarChanged(); window.__calendarChanged();
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
    document.dispatchEvent(new CustomEvent('vilda:auth-hidden'));
  });
  await page.waitForTimeout(400);
  expect(await frame.evaluate(() => window.__calendarReads)).toEqual({ range: 1, due: 1 });
  await page.evaluate(() => { document.getElementById('fictional-calendar-pane').hidden = false; });
  await expect.poll(() => frame.evaluate(() => window.__calendarReads.range)).toBe(2);
  await page.waitForTimeout(400);
  expect(await frame.evaluate(() => window.__calendarReads)).toEqual({ range: 2, due: 2 });
  await frame.evaluate(() => window.__calendarChanged());
  await expect.poll(() => frame.evaluate(() => window.__calendarReads.range)).toBe(3);
});

test('Terminarz czeka na prawdziwe odtworzenie sesji, pokazuje siatkę po odblokowaniu i natychmiast ukrywa ją po blokadzie', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  // Pause only the real vault's restore operation, before it can determine whether the saved session exists.
  await page.addInitScript(() => {
    const gate = window.calendarRestore = { sawLocked: false, started: false };
    const waiting = new Promise(resolve => { gate.resume = resolve; });
    Object.defineProperty(window, 'VildaVault', {
      configurable: true,
      set(vault) {
        Object.defineProperty(window, 'VildaVault', { value: vault, writable: true, configurable: true });
        const restore = vault.tryRestoreSession;
        vault.tryRestoreSession = async function (...args) {
          gate.started = true;
          await waiting;
          return restore.apply(this, args);
        };
      },
    });
    // Capture transient and initial HTML as well as the state after rendering settles.
    new MutationObserver(mutations => {
      for (const mutation of mutations) for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE && (node.matches('.terminarz-locked') || node.querySelector('.terminarz-locked'))) gate.sawLocked = true;
      }
    }).observe(document, { childList: true, subtree: true });
  });
  const root = page.locator('#terminarzRoot');
  async function expectRestoring() {
    await page.goto('/terminarz.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.calendarRestore?.started && Boolean(window.VildaTerminarz));
    await expect(root.locator('[data-tz-loading]')).toBeVisible();
    await expect(root.locator('.terminarz-locked, .tz-vbody')).toHaveCount(0);
    expect(await page.evaluate(() => window.calendarRestore.sawLocked)).toBe(false);
  }
  await expectRestoring();
  await page.evaluate(() => window.calendarRestore.resume());
  await expect(root.locator('.terminarz-locked')).toHaveText(/Zaloguj się/);
  expect(await page.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
  await expect(root.locator('.tz-vbody, [data-tz-loading]')).toHaveCount(0);
  const password = 'Fikcyjny#Terminarz2026!';
  const { userId } = await page.evaluate(password => window.VildaVault.createUser(password, { label: 'Fikcyjne odtworzenie terminarza', iterations: 10000 }), password);
  await expectRestoring();
  await page.evaluate(() => window.calendarRestore.resume());
  // The navigated document starts locked; the same fictional account signs in again (#1217).
  await unlockFictionalAccount(page, password, userId);
  await expect(root.locator('.tz-vbody')).toBeVisible();
  expect(await page.evaluate(() => [window.VildaVault.isUnlocked(), window.calendarRestore.sawLocked])).toEqual([true, false]);
  // A standalone manual lock also redirects to Start. Capture the calendar in the same task as lock().
  async function expectManualLock() {
    const locked = await page.evaluate(() => {
      window.VildaVault.lock('manual');
      const root = document.getElementById('terminarzRoot');
      return { message: root.querySelector('.terminarz-locked')?.textContent, hasGrid: Boolean(root.querySelector('.tz-vbody, [data-tz-loading]')) };
    });
    expect(locked.message).toContain('Zaloguj się');
    expect(locked.hasGrid).toBe(false);
  }
  await expectManualLock();
  await page.waitForURL('**/index.html');
  await expectRestoring();
  await expectManualLock();
});

for (const [scenario, title] of [
  ['stable', 'łączy odczyty rozruchu przy niezmienionej sesji'],
  ['note', 'wczytuje notatkę zmienioną w trakcie rozruchu'],
  ['session', 'powtarza odczyt po zmianie sesji w trakcie rozruchu'],
]) {
  test(`Terminarz ${title}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-16T09:30:00Z'));
    await page.goto('/tests/fixtures/service-worker-runner.html');
    await prepare(page, { restoring: true });
    await page.evaluate(() => {
      const boot = window.__calendarBoot;
      boot.unlocked = true;
      boot.rows = [{ id: 'fikcyjny-termin', patientId: 'fikcyjna-karta', patientName: 'Fikcyjna Karta', title: 'Pierwsza fikcyjna wizyta',
        category: 'followup', dueDateISO: '2026-11-16', dueTime: '10:00', durationMin: 30 }];
      return window.VildaTerminarz.refresh();
    });
    expect(await page.evaluate(() => window.__calendarReads)).toEqual({ range: 0, due: 0 });
    await expect(page.locator('#terminarzRoot .tz-vbody')).toHaveCount(0);
    await page.evaluate(() => window.__calendarUnlock());
    await expect.poll(() => page.evaluate(() => window.__calendarReads.range)).toBe(1);
    await page.evaluate(scenario => {
      const boot = window.__calendarBoot;
      window.__vildaSyncRefresh('shell-entry');
      document.dispatchEvent(new CustomEvent('vilda:auth-hidden'));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
      window.__vildaSyncRefresh('shell-entry');
      if (scenario !== 'stable') {
        boot.rows = [{ ...boot.rows[0], id: 'zmieniony-termin', title: 'Zmiana podczas odczytu', dueDateISO: '2026-11-17' }];
        if (scenario === 'note') window.__calendarChanged();
        else boot.generation++;
      }
      boot.settled = true;
      document.dispatchEvent(new CustomEvent('vilda:auth-boot-settled'));
      boot.release();
    }, scenario);
    const dayWithNote = day => page.locator(`#terminarzRoot .tz-cell[data-day="2026-11-${day}"] .tz-chip`);
    await expect(dayWithNote(scenario === 'stable' ? 16 : 17)).toBeVisible();
    if (scenario !== 'stable') await expect(dayWithNote(16)).toHaveCount(0);
    const count = scenario === 'stable' ? 1 : 2;
    expect(await page.evaluate(() => window.__calendarReads)).toEqual({ range: count, due: count });
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect.poll(() => page.evaluate(() => window.__calendarReads)).toEqual({ range: count + 1, due: count + 1 });
    await page.evaluate(() => window.__vildaSyncRefresh());
    await expect.poll(() => page.evaluate(() => window.__calendarReads)).toEqual({ range: count + 2, due: count + 2 });
  });
}

test('dopasowanie siatki tygodnia do okna zachowuje pozycję i długość wizyty bez kolejnego odczytu', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-16T09:30:00Z'));
  await page.setViewportSize({ width: 1280, height: 650 });
  await page.goto('/tests/fixtures/service-worker-runner.html');
  await prepare(page, { restoring: true, view: 'week' });
  await page.evaluate(() => {
    const boot = window.__calendarBoot;
    boot.rows = [{ id: 'fikcyjna-godzina', patientId: 'fikcyjna-karta', patientName: 'Fikcyjna Karta', title: 'Fikcyjna kontrola tygodniowa',
      category: 'followup', dueDateISO: '2026-11-16', dueTime: '10:00', durationMin: 60 }];
    boot.unlocked = true;
    window.__calendarUnlock();
    boot.settled = true;
    document.dispatchEvent(new CustomEvent('vilda:auth-boot-settled'));
    boot.release();
  });
  const event = page.locator('#terminarzRoot .tz-wb[data-note-id="fikcyjna-godzina"]');
  await expect(event).toBeVisible();
  const geometry = () => page.evaluate(() => {
    const root = document.getElementById('terminarzRoot');
    const block = root.querySelector('.tz-wb[data-note-id="fikcyjna-godzina"]');
    if (!block) return null;
    return { slot: parseFloat(root.style.getPropertyValue('--tz-slot-h')), top: parseFloat(block.style.top), height: parseFloat(block.style.height) };
  });
  const fitsHour = box => Boolean(box && box.slot > 0 && Math.abs(box.height - 2 * box.slot) <= 3);
  await expect.poll(async () => fitsHour(await geometry())).toBe(true);
  const compact = await geometry();
  await page.setViewportSize({ width: 1450, height: 1450 });
  await expect.poll(async () => {
    const expanded = await geometry();
    return fitsHour(expanded) && expanded.slot > compact.slot && expanded.top > compact.top;
  }).toBe(true);
  await expect(event).toContainText('10:00');
  expect(await page.evaluate(() => window.__calendarReads)).toEqual({ range: 1, due: 1 });
});
