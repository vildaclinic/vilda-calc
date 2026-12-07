import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { expectShellSignIn, shellDocument, signIn, unlockedVaults } from '../support/bezczynnosc-karta.mjs';
import { FICTIONAL_VAULT_PASSWORD, createFictionalAccount, renewFictionalPlan, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { seedGabinetPerformanceData } from '../support/gabinet-wydajnosc-dane.mjs';
import { installGabinetMetrics } from '../support/gabinet-wydajnosc-pomiar.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

const uiTimeout = 90_000;
const launcher = frame => frame.locator('#vhomeGabinetStart [data-entry="office"]');
const recentRows = frame => frame.locator('#vhomeGabinetStart button.vgs-recent-row');

async function navigateMenu(page, href, title) {
  const menu = await visibleChromeMenu(page);
  const link = menu.locator(`a[href="${href}"]`).first();
  if (!await link.isVisible()) await menu.locator('.chrome-menu-calculators-toggle').click();
  await link.click();
  await expect(page.locator(`iframe.app-pane[title="${title}"]`)).toBeVisible({ timeout: uiTimeout });
  return shellFrame(page, title);
}

async function restoreShellStart(page) {
  const frame = await shellFrame(page);
  for (const owner of [page, frame]) {
    await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
    // The local test plan is commonly active already. Broadcast a PRO state
    // change only if the new document really needs the fixture reactivated.
    if (!await owner.evaluate(() => window.VildaProAccess?.hasAccess())) await useSavedFixturePlan(owner);
  }
  return frame;
}

async function expectRecents(frame, expected) {
  const rows = recentRows(frame);
  await expect(rows.locator('span')).toHaveText(expected.map(patient => patient.name), { timeout: uiTimeout });
  expect(await rows.locator('time').evaluateAll(nodes => nodes.map(node => node.dateTime)))
    .toEqual(expected.map(patient => patient.date));
}

// Damage only the optional encrypted index in this fictional account, leaving
// the authoritative 2,700 visit payloads and their order unchanged.
async function corruptRecentIndex(frame) {
  await frame.evaluate(async () => {
    const userId = window.VildaVault.getCurrentUser().userId;
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('vilda_recent_visits_v1_' + userId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => request.transaction.abort();
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('meta', 'readwrite');
        const store = tx.objectStore('meta');
        const request = store.get('recent-visit-index-v1');
        let failure;
        tx.oncomplete = resolve;
        tx.onabort = () => reject(failure || tx.error);
        request.onsuccess = () => {
          const row = request.result;
          const data = row?.cipher?.data;
          if (typeof data !== 'string' || !data.length) {
            failure = new Error('Missing encrypted recent visit index in the fixture.');
            tx.abort();
            return;
          }
          const damaged = (data.startsWith('A') ? 'B' : 'A') + data.slice(1);
          store.put({ ...row, cipher: { ...row.cipher, data: damaged } });
        };
      });
    } finally { db.close(); }
  });
}

function expectRanking(phase, expected) {
  // Other panes can legitimately decrypt a clinical payload (e.g. on unlock).
  // Select the document that actually ranks the cards for this office.
  const ranking = phase.documents.filter(doc => doc.recentCalls || doc.recentBatchCalls);
  expect(ranking).toHaveLength(1);
  const [doc] = ranking;
  expect(doc).toMatchObject({ document: 'index.html', recentSortCalls: 1, recentSortCandidateCounts: [900], ...expected });
  if (doc.recentBatchSupported) {
    // A time-limited batch can leave a single final card on the original path.
    expect(doc.recentCalls).toBeLessThanOrEqual(1);
    expect(doc.recentCalls + doc.recentBatchPatients).toBe(900);
    expect(doc.largestRecentBatchRequest).toBeLessThanOrEqual(32);
    expect(doc.recentBatchCalls).toBeGreaterThanOrEqual(Math.ceil(doc.recentBatchPatients / 32));
    expect(doc.recentBatchCalls).toBeLessThan(900);
  } else {
    expect(doc.recentCalls).toBe(900);
  }
  return ranking[0];
}

// Production's changes-drain completion message carries a source and no patient IDs.
function notifyMerge(frame) {
  return frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:sync-merged', {
    detail: { source: 'changes-drain' },
  })));
}

async function holdOfficeDirectory(frame) {
  return frame.evaluateHandle(() => {
    const vault = window.VildaVault;
    const original = vault.listPatients;
    let release, started = false;
    const gate = new Promise(resolve => { release = resolve; });
    function listPatients(...args) {
      // Only hold the office's cancellable directory lookup. Menu, badge and
      // other callers keep their real timing and the original Vault result.
      if (!args[0]?.strict || typeof args[0].isCurrent !== 'function') return original.apply(this, args);
      started = true;
      return gate.then(() => original.apply(this, args));
    }
    vault.listPatients = listPatients;
    return {
      get started() { return started; },
      release() {
        if (vault.listPatients === listPatients) vault.listPatients = original;
        release();
      },
    };
  });
}

test('Gabinet przy 900 pacjentach mierzy pierwsze wejście, powroty, synchronizację i otwarcie karty', async ({ page, context, baseURL }, testInfo) => {
  // Includes 2,700 encrypted writes before measurement on a shared CI runner.
  test.setTimeout(900_000);
  const origin = new URL(baseURL).origin;
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== origin, route => route.abort());
  const meter = await installGabinetMetrics(page);
  let frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await useSavedFixturePlan(page, frame);
  const { expectedRecents, promotionCandidate, day, ...counts } = await seedGabinetPerformanceData(frame);
  expect(counts).toEqual({ patientCount: 900, snapshotCount: 2700, appointmentCount: 30, carePlanCount: 10 });
  // Isolate the first user action from the import traffic generated by 2,700 saves.
  // The vault key lives only in the document's memory: after F5 the same fictional account signs in again (#1217).
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'domcontentloaded' }));
  frame = await restoreShellStart(page);
  await expect(launcher(frame)).toBeVisible({ timeout: uiTimeout });
  // Keep the original trace runnable against an earlier application for A/B.
  const scopedRecents = await frame.evaluate(() => typeof window.VildaVault.createRecentVisitReader === 'function');
  let expected = expectedRecents;
  const phases = [], indexRecovery = [];
  let milestones;

  async function measure(label, action, results = phases) {
    await test.step(label, async () => {
      milestones = {};
      await meter.begin();
      try {
        await action();
      } finally {
        results.push({ label, milestones, ...await meter.end() });
      }
    });
    return results.at(-1);
  }
  async function officeReady() {
    milestones.threeVisibleMs = await meter.waitForThree(frame);
    await expectRecents(frame, expected);
    milestones.expectedThreeVerifiedMs = await meter.mark();
    await meter.waitForOfficeSettled(frame);
  }
  async function enterOffice() {
    await launcher(frame).click({ timeout: uiTimeout });
    await officeReady();
  }
  async function backToOffice() {
    await page.goBack();
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: uiTimeout });
    await officeReady();
  }
  async function reloadOffice() {
    // F5 includes signing in again with the same fictional account (#1217).
    await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'domcontentloaded' }));
    frame = await restoreShellStart(page);
    await expect(launcher(frame)).toBeVisible({ timeout: uiTimeout });
    milestones.launcherVisibleMs = await meter.mark();
    await enterOffice();
  }
  try {
    const cold = await measure('Pierwsze wejście do Gabinetu', enterOffice);
    if (scopedRecents) expectRanking(cold, { snapshotDecrypts: counts.snapshotCount,
      recentIndexDecrypts: 0, recentIndexWrites: 1, recentIndexCommits: 1 });

    for (const [href, title, readySelector] of [
      ['docpro.html', 'DocPro', '#professionalConfirmBtn:visible, #height:visible'],
      ['terminarz.html', 'Terminarz', '#terminarzRoot .tz-vbody:visible'],
    ]) {
      await measure('Otwarcie panelu ' + title + ' z Gabinetu', async () => {
        const tool = await navigateMenu(page, href, title);
        await tool.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked());
        await expect(tool.locator(readySelector).first()).toBeVisible({ timeout: uiTimeout });
        milestones.toolReadyMs = await meter.mark();
      });
      const back = await measure('Wstecz z panelu ' + title, backToOffice);
      if (scopedRecents) for (const doc of back.documents) {
        expect(doc).toMatchObject({ recentCalls: 0, recentBatchCalls: 0, recentSortCalls: 0, recentIndexReads: 0, recentIndexWrites: 0 });
      }
    }

    await navigateMenu(page, 'terminarz.html', 'Terminarz');
    await measure('Synchronizacja ukrytego Gabinetu i Wstecz z Terminarza', async () => {
      await expect(page.locator('iframe.app-pane[title="Start"]')).toBeHidden();
      await notifyMerge(frame);
      milestones.backRequestedMs = await meter.mark();
      await backToOffice();
    });

    await navigateMenu(page, 'docpro.html', 'DocPro');
    await measure('Start w bocznym menu i ponowne wejście do Gabinetu', async () => {
      frame = await navigateMenu(page, 'index.html', 'Start');
      await expect(launcher(frame)).toBeVisible({ timeout: uiTimeout });
      milestones.launcherVisibleMs = await meter.mark();
      await enterOffice();
    });

    const warmReads = { recentIndexReads: 1, recentIndexDecrypts: 1, recentIndexWrites: 0, snapshotDecrypts: 0 };
    const f5 = await measure('F5 i przywrócenie sesji na ekranie Start', reloadOffice);
    if (scopedRecents) {
      const warm = expectRanking(f5, warmReads);
      expect(warm.recentIndexBytes).toBeGreaterThan(0);
      // The exact count of authoritative payloads must be restored on a failed
      // authenticated read. A second reload verifies that the repair persisted.
      await corruptRecentIndex(frame);
      const repair = await measure('F5 z uszkodzonym zaszyfrowanym indeksem wizyt', reloadOffice, indexRecovery);
      expectRanking(repair, { snapshotDecrypts: counts.snapshotCount,
        recentIndexDecrypts: 1, recentIndexWrites: 1, recentIndexCommits: 1 });
      const repaired = await measure('F5 po odbudowie indeksu wizyt', reloadOffice, indexRecovery);
      expectRanking(repaired, warmReads);
    }

    await measure('Powiadomienie o scaleniu danych bez zmiany kolejności', async () => {
      await notifyMerge(frame);
      await officeReady();
    });

    await measure('Nowa wizyta zmienia kolejność trzech pacjentów', async () => {
      const candidate = promotionCandidate;
      await frame.evaluate(async ({ patient, date }) => {
        await window.VildaVault.savePatient({
          name: patient.name,
          user: { firstName: patient.firstName, lastName: patient.lastName, measuredAtISO: date },
          visit: window.VildaVisitContext.create({ patientId: patient.patientId, clinicalDateISO: date }),
        }, { patientId: patient.patientId, dedup: false });
      }, { patient: candidate, date: day });
      expected = [{ patientId: candidate.patientId, name: candidate.name, date: day }, ...expected.slice(0, 2)];
      await officeReady();
    });

    await navigateMenu(page, 'docpro.html', 'DocPro');
    frame = await navigateMenu(page, 'index.html', 'Start');
    await measure('Wyjście do Terminarza podczas odczytu i powrót', async () => {
      const gate = await holdOfficeDirectory(frame);
      try {
        await launcher(frame).click();
        await navigateMenu(page, 'terminarz.html', 'Terminarz');
        milestones.calendarVisibleMs = await meter.mark();
      } finally {
        milestones.directoryWasHeld = await gate.evaluate(value => {
          value.release();
          return value.started;
        });
        await gate.dispose();
      }
      await expect(page.locator('iframe.app-pane[title="Start"]')).toBeHidden();
      await backToOffice();
    });

    const unlocked = await measure('Blokada i ponowne odblokowanie konta', async () => {
      const shell = await shellDocument(page);
      await page.evaluate(() => window.VildaVault.lock('manual'));
      // The shell reloads at Start with the sign-in screen (P-BLOKADA-POWLOKI): every earlier pane
      // document goes with the old shell document, and nothing in the new one is unlocked.
      await expectShellSignIn(page, shell);
      await expect(page.getByRole('heading', { name: 'Kto się loguje?', exact: true })).toBeVisible({ timeout: uiTimeout });
      expect((await unlockedVaults(page)).some(Boolean)).toBe(false);
      // The locked Start pane lists no recent patients (the locked standalone page did not either).
      await expect(recentRows(await shellFrame(page))).toHaveCount(0);
      await signIn(page);
      // The manual lock removed the stored fictional plan; the earlier fresh document set it again on start.
      await renewFictionalPlan(page);
      frame = await restoreShellStart(page);
      milestones.sessionUnlockedMs = await meter.mark();
      await enterOffice();
    });
    if (scopedRecents) expectRanking(unlocked, warmReads);

    await navigateMenu(page, 'docpro.html', 'DocPro');
    frame = await navigateMenu(page, 'index.html', 'Start');
    await measure('Kliknięcie podglądu po powrocie, przed zakończeniem odczytów Gabinetu', async () => {
      await launcher(frame).click();
      milestones.threeVisibleMs = await meter.waitForThree(frame);
      // Click the cached first row at the first opportunity. Waiting for the
      // complete directory here would remove the delay the clinician sees.
      const patient = expected[0];
      const row = recentRows(frame).filter({ hasText: patient.name });
      const open = await meter.openPatient(row, async () => {
        await expect(frame.locator('#vhomeGabinetHeader h1')).toContainText(promotionCandidate.firstName, { timeout: uiTimeout });
        await frame.waitForFunction(id => window.sessionStorage.getItem('vildaCurrentPatientId') === id
          && window.VildaHomePatient?.isInlineOpen(), patient.patientId, { timeout: uiTimeout });
      });
      milestones.directoryStateAtClick = open.directoryStateAtClick;
      milestones.patientClickMs = open.clickMs;
      milestones.patientReadyMs = open.readyMs;
      milestones.clickToCardMs = open.readyMs - open.clickMs;
    });
  } finally {
    const filename = 'gabinet-wydajnosc-900.json';
    const report = testInfo.outputPath(filename);
    await writeFile(report, JSON.stringify({ fixture: counts, phases, indexRecovery }, null, 2));
    await testInfo.attach(filename, { contentType: 'application/json', path: report });
  }
});
