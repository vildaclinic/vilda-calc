import { test, expect } from '../support/test-czas.mjs';
import { createFictionalVault, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

// The vault infers a visit for an older measurement without a format version.
const patient = (lastName, firstName, height) => ({
  name: lastName + ' ' + firstName,
  user: { firstName, lastName, sex: 'M', age: 12, ageMonths: 0, height, weight: 60 },
});

async function records(frame, ids) {
  return frame.evaluate(async ({ a, b }) => ({
    a: await window.VildaVault.getPatient(a), b: await window.VildaVault.getPatient(b),
  }), ids);
}

function state(frame) {
  return frame.evaluate(() => ({
    patient: sessionStorage.getItem('vildaCurrentPatientId'),
    owner: window.VildaPanelPacjent.wlasciciel(),
    current: window.VildaDataImportExport.captureCurrentUserDataReadOnly()?.visit,
    saved: window.VildaPersistence.readMainSession()?.visit,
    unconfirmed: window.VildaDataImportExport.hasUnconfirmedMainSessionWrite(),
  }));
}

for (const replace of [false, true]) {
  test('Podpowiedź w DocPro i starsza wizyta bez wersji — ' +
    (replace ? 'obcy szkic zatrzymuje przejście' : 'Start zachowuje tę samą wizytę'), async ({ page }) => {
    test.setTimeout(150_000);
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
      a: patient('Testowy', 'Adam', 150), b: patient('Próbny', 'Cezary', 158),
    });
    const before = await records(frame, ids);
    const selected = before.a.snapshots[0].payload;
    expect(selected).not.toHaveProperty('version');
    expect(selected.visit).toMatchObject({ origin: 'legacy-inferred', patientId: ids.a, visitId: expect.any(String) });
    const expected = { patient: ids.a, owner: ids.a, current: selected.visit, saved: selected.visit, unconfirmed: false };
    const menu = await visibleChromeMenu(page);
    await menu.locator('a[href="docpro.html"]').click();
    await expect(page).toHaveURL(/#\/docpro$/);
    const doc = await shellFrame(page, 'DocPro');
    await readyForPatient(doc);
    const confirm = doc.locator('#professionalConfirmBtn');
    if (await confirm.isVisible()) await confirm.click();
    await doc.waitForFunction(() => window.VildaDocproStatePersistence?.isReady()
      && window.VildaDocproVisitGuard && !window.VildaDocproVisitGuard.isReadOnly());

    // Observe the actual shell replay after the choice. A snapshot taken
    // immediately on patient-loaded still has the right visit before the bug.
    await doc.evaluate(id => {
      document.addEventListener('vilda:persist-restored', () => {
        if (sessionStorage.getItem('vildaCurrentPatientId') === id) window.__legacyReplay = true;
      });
    }, ids.a);
    await doc.locator('#lastName').fill('Test');
    await doc.locator('.vilda-ac-dd .vilda-ac-nm').filter({ hasText: selected.name }).click();
    const discard = doc.getByRole('button', { name: 'Odrzuć dane i wczytaj', exact: true });
    await doc.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id ||
      !!document.querySelector('.vug-backdrop')?.getClientRects().length, ids.a);
    if (await discard.isVisible()) await discard.click();
    await doc.waitForFunction(() => window.__legacyReplay && !window.VildaDataImportExport.isMainSessionRestorePending());
    await expect.poll(() => state(doc)).toEqual(expected);
    await expect(doc.locator('#lastName')).toHaveValue(selected.user.lastName);

    const other = before.b.snapshots[0].payload;
    if (replace) {
      // Only the working buffer changes. The active form still belongs to A.
      expect(await doc.evaluate(payload => window.VildaPersistence.writeMainSession({ ...payload, version: 1 }), other)).toBe(true);
    }
    await menu.locator('a[href="index.html"]').click();
    if (replace) {
      await expect.poll(() => state(doc)).toEqual({ ...expected, saved: other.visit, unconfirmed: true });
      await expect(page).toHaveURL(/#\/docpro$/);
      await expect(doc.locator('#lastName')).toHaveValue(selected.user.lastName);
      expect(await doc.evaluate(() => window.VildaPersistence.readMainSession())).toEqual({ ...other, version: 1 });
    } else {
      await expect(page).toHaveURL(/#\/start$/);
      await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
      const start = await shellFrame(page);
      await readyForPatient(start);
      await expect.poll(() => state(start)).toEqual(expected);
    }
    expect(await records(await shellFrame(page), ids)).toEqual(before);
  });
}
