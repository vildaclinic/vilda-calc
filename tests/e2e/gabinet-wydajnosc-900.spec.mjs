import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { expectShellSignIn, shellDocument, signIn, unlockedVaults } from '../support/bezczynnosc-karta.mjs';
import { createFictionalAccount, renewFictionalPlan, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { seedGabinetPerformanceData } from '../support/gabinet-wydajnosc-dane.mjs';
import { installGabinetMetrics } from '../support/gabinet-wydajnosc-pomiar.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

const uiTimeout = 90_000;
const launcher = frame => frame.locator('#vhomeGabinetStart [data-entry="office"]');
// P-OSTATNIO-PRZYJECI-6: the measured three are the first row; a tall window adds a second one.
const recentRows = frame => frame.locator('#vhomeGabinetStart li:not([data-second-row]) > button.vgs-recent-row');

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

// P-OSTATNIO-PRZYJECI: the office ranks the 900 cards with a visit from the
// directory alone. No visit payload or index of visit dates is decrypted; a
// fresh document empties the leftover local index once, which this new account
// never created, so it reads and writes nothing.
const noVisitReads = { recentCalls: 0, recentBatchCalls: 0, snapshotDecrypts: 0,
  recentIndexReads: 0, recentIndexDecrypts: 0, recentIndexWrites: 0 };
function expectRanking(phase, expected) {
  // Select the document that actually ranks the cards for this office.
  const ranking = phase.documents.filter(doc => doc.recentSortCalls);
  expect(ranking).toHaveLength(1);
  expect(ranking[0]).toMatchObject({ document: 'index.html', recentSortCalls: 1, recentSortCandidateCounts: [900],
    ...noVisitReads, ...expected });
  // Other panes can legitimately decrypt a clinical payload (e.g. on unlock), never for the office.
  for (const doc of phase.documents) expect(doc).toMatchObject({ recentCalls: 0, recentBatchCalls: 0 });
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
  await page.reload({ waitUntil: 'domcontentloaded' });
  frame = await restoreShellStart(page);
  await expect(launcher(frame)).toBeVisible({ timeout: uiTimeout });
  let expected = expectedRecents;
  const phases = [];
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
    await page.reload({ waitUntil: 'domcontentloaded' });
    frame = await restoreShellStart(page);
    await expect(launcher(frame)).toBeVisible({ timeout: uiTimeout });
    milestones.launcherVisibleMs = await meter.mark();
    await enterOffice();
  }
  try {
    const cold = await measure('Pierwsze wejście do Gabinetu', enterOffice);
    expectRanking(cold, { recentReaderFinishes: 1 });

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
      // The unchanged directory keeps its tiles: nothing is read or ranked again.
      for (const doc of back.documents) {
        expect(doc).toMatchObject({ ...noVisitReads, recentSortCalls: 0, recentReaderFinishes: 0 });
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

    const f5 = await measure('F5 i przywrócenie sesji na ekranie Start', reloadOffice);
    expectRanking(f5, { recentReaderFinishes: 1 });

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
    expectRanking(unlocked, { recentReaderFinishes: 1 });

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
    await writeFile(report, JSON.stringify({ fixture: counts, phases }, null, 2));
    await testInfo.attach(filename, { contentType: 'application/json', path: report });
  }
});
