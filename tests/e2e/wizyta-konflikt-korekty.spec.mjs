import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

test('Druga karta nie nadpisuje korekty wizyty i może zapisać zmiany po wczytaniu aktualnej wersji', async ({ page, context }) => {
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  const { frame: first, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const [other] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => { window.open('/app.html#/start', '_blank'); }),
  ]);
  try {
    const second = await shellFrame(other);
    await readyForPatient(second);
    const otherTab = await second.evaluate(() => window.VildaPersistence.getTabId());
    expect(otherTab).toBeTruthy();
    expect(await first.evaluate(() => window.VildaPersistence.getTabId())).not.toBe(otherTab);
    for (const host of [page, other]) {
      const banner = host.locator('#ww-tab-guard-dismiss');
      if (await banner.isVisible()) await banner.click();
    }

    const rows = frame => frame.evaluate(async ids => ({
      a: await window.VildaVault.getPatientVisits(ids.a),
      b: await window.VildaVault.getPatientVisits(ids.b),
    }), ids);
    const before = await rows(first);
    const { visitId, snapshotId, rev } = before.a[0];
    const status = host => host.locator('aside.sidebar-v2 [data-menu-save-status]');
    const expectEdit = (frame, revision) => expect.poll(() =>
      frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a)
    ).toMatchObject({ mode: 'edit', visitId, snapshotId, revision, busy: false });
    for (const frame of [first, second]) {
      await loadPatient(frame, ids.a, 'restore');
      await expectEdit(frame, rev);
    }

    // Dwa niezależne formularze tej samej wersji, każdy z inną zmianą.
    await first.locator('#height').fill('162');
    await first.locator('#height').blur();
    await second.locator('#weight').fill('50');
    await second.locator('#weight').blur();
    await expect(status(page)).toHaveAttribute('data-save-state', 'dirty');
    await expect(status(other)).toHaveAttribute('data-save-state', 'dirty');

    await page.bringToFront();
    await page.locator('#saveDataBtnSidebar').click();
    await expect(status(page)).toHaveAttribute('data-save-state', 'saved', {timeout: 15_000});
    const saved = await rows(first);
    expect(saved.b).toEqual(before.b);
    expect(saved.a).toMatchObject([{
      patientId: ids.a, visitId, snapshotId, rev: rev + 1,
      payload: { user: { firstName: 'Antoni', height: 162, weight: 46 } },
    }]);

    await other.bringToFront();
    expect(await rows(second)).toEqual(saved);
    await expectEdit(second, rev);
    await other.locator('#saveDataBtnSidebar').click();
    await expect(second.locator('#vildaDymek')).toContainText('Zapis wizyty uległ zmianie');
    await expect(status(other)).toHaveAttribute('data-save-state', 'dirty');
    await expect(second.locator('#height')).toHaveValue('158');
    await expect(second.locator('#weight')).toHaveValue('50');
    expect(await rows(second)).toEqual(saved);

    await openVisitAnalysis(second, 'restore', visitId);
    await expectEdit(second, rev + 1);
    await expect(second.locator('#height')).toHaveValue('162');
    await expect(second.locator('#weight')).toHaveValue('46');
    await second.locator('#weight').fill('50');
    await second.locator('#weight').blur();
    await expect(status(other)).toHaveAttribute('data-save-state', 'dirty');
    await other.locator('#saveDataBtnSidebar').click();
    await expect(status(other)).toHaveAttribute('data-save-state', 'saved', {timeout: 15_000});
    const updated = await rows(first);
    expect(updated.b).toEqual(before.b);
    expect(updated.a).toMatchObject([{
      patientId: ids.a, visitId, snapshotId, rev: rev + 2,
      payload: { user: { firstName: 'Antoni', height: 162, weight: 50 } },
    }]);
  } finally {
    await other.close();
  }
});
