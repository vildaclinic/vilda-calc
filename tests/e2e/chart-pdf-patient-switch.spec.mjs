import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { orientacja, pdfZKafla } from '../support/siatka-poziomo.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

async function selectDirectoryRow(frame, name) {
  await frame.locator('.vilda-patient-database .pt-row', { hasText: name }).locator('.pt-row-open').click();
}

async function selectFromDatabase(page, frame, name) {
  const menu = await visibleChromeMenu(page);
  await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  await selectDirectoryRow(frame, name);
}

async function exportChart(frame, key) {
  await frame.locator('#currentSummaryCard').getByRole('button', { name: 'Generuj siatki', exact: true }).click();
  const chooser = frame.getByRole('dialog', { name: 'Generuj siatki', exact: true });
  const pages = await pdfZKafla(frame, chooser.locator(`[data-chart-preset="${key}"]`));
  await expect(chooser).toBeHidden();
  return pages.map(orientacja);
}

const presets = [
  ['olaf', ['pion']],
  ['pal-portrait', ['pion', 'pion']],
  ['pal-landscape', ['poziom']],
];
const legacyComment = 'E2E-LIVE-OLD';

for (const entry of ['Baza pacjentów', 'Gabinet']) {
  test(`${entry}: eksport PDF zachowuje stan zapisanej wizyty przy zmianie pacjenta`, async ({ page }) => {
    const patient = fictionalPatient();
    const useLegacyAnnotations = entry === 'Gabinet';
    if (useLegacyAnnotations) {
      await page.setViewportSize({ width: 390, height: 844 });
      patient.chartCreator = { olaf: { free: { height: [
        { id: 1, ageMonths: 120, value: 141, txt: legacyComment, arrow: false, dx: 80, dy: -45 },
      ] } } };
    } else {
      delete patient.chartCreator;
    }
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
      a: patient, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }),
    });
    const visits = id => frame.evaluate(patientId => VildaVault.getPatientVisits(patientId), id);
    const [beforeA, beforeB] = await Promise.all([visits(ids.a), visits(ids.b)]);
    if (entry === 'Gabinet') {
      await frame.locator('#vhomeGabinetStart [data-entry="office"]').click();
      await frame.locator('#vhomeGabinetStart [data-all="patients"]').click();
      await selectDirectoryRow(frame, 'Antoni');
    } else {
      await selectFromDatabase(page, frame, 'Antoni');
    }
    const header = frame.locator('#vhomeGabinetHeader');
    await expect(header.getByRole('heading', { name: /Antoni/ })).toBeVisible();
    await showRestoredAnalysis(frame);
    await expect(frame.locator('#weight')).toBeDisabled();
    await frame.waitForFunction(id => VildaHomeEncounter.state(id).mode === 'browse' &&
      VildaSaveStatusIndicator.getCurrentDecision().ready, ids.a);
    const currentState = () => frame.evaluate(() => ({
      status: VildaSaveStatusIndicator.getCurrentDecision().state,
      annotations: window.chartCreatorData,
    }));
    const before = await currentState();
    expect(before.status).toBe('saved');

    for (const [preset, orientation] of presets) {
      if (useLegacyAnnotations) await frame.evaluate(() => { window.__siatkaE2eTexts.length = 0; });
      expect(await exportChart(frame, preset)).toEqual(orientation);
      expect(await currentState()).toEqual(before);
      if (useLegacyAnnotations) expect(await frame.evaluate(() => window.__siatkaE2eTexts)).toContain(legacyComment);
    }

    await selectFromDatabase(page, frame, 'Beata');
    await expect(header.getByRole('heading', { name: /Beata/ })).toBeVisible();
    await expect(frame.locator('.vug-backdrop')).toHaveCount(0);
    if (!useLegacyAnnotations) {
      await openVisitAnalysis(frame, 'restore');
      await frame.locator('#weight').fill('42');
      expect(await exportChart(frame, 'olaf')).toEqual(['pion']);
      expect((await currentState()).status).toBe('dirty');
      await selectFromDatabase(page, frame, 'Antoni');
      // P-WIZYTA-ZMIANA-PACJENTA: przy otwartej wizycie z niezapisaną zmianą pyta okno zakończenia wizyty.
      const guard = frame.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta', exact: true });
      await expect(guard).toBeVisible();
      await guard.getByRole('button', { name: 'Anuluj', exact: true }).click();
      await expect(frame.locator('#weight')).toHaveValue('42');
    }
    expect(await visits(ids.a)).toEqual(beforeA);
    expect(await visits(ids.b)).toEqual(beforeB);
  });
}
