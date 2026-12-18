import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, loadPatient } from '../support/centile-live-fixture.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });

test('Dni i wiek w tabeli okresów, analizie wiersza, jej kopii oraz obu ścieżkach PDF', async ({ page }) => {
  test.setTimeout(120_000);
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  await createFictionalAccount(page, { pro: true, waitForAccountReadyBeforeReload: true });
  const patient = await page.evaluate(async () => {
    const patientId = crypto.randomUUID();
    await window.VildaVault.savePatient({
      name: 'Fikcyjna Ewa',
      user: { firstName: 'Ewa', lastName: 'Fikcyjna', age: 11, ageMonths: 4, sex: 'F',
        height: 149, weight: 40, dobISO: '2014-08-07', measuredAtISO: '2025-12-18', measurementUid: 'm-active' },
      visit: window.VildaVisitContext.create({ patientId, clinicalDateISO: '2025-12-23' }),
      zscore: { resultsMode: true, dataSource: 'OLAF' },
      advanced: { data: { measurements: [
        { uid: 'm-age-1', ageMonths: 96, height: 122 },
        { uid: 'm-age-2', ageMonths: 108, height: 128 },
        { uid: 'm-before', ageMonths: 118, dateISO: '2024-06-29', height: 135 },
        { uid: 'm-start', ageMonths: 127, dateISO: '2025-03-16', height: 141 },
        { uid: 'm-late', ageMonths: 133, dateISO: '2025-09-24', height: 147 },
        { uid: 'm-early', ageMonths: 133, dateISO: '2025-09-11', height: 146 },
      ] } },
    }, { patientId, dedup: false });
    return patientId;
  });
  await loadPatient(page, patient, 'restore');
  const growth = page.locator('#vhomeGrowth-velocity');
  await expect(growth).toHaveText('10,5 cm/rok');
  await expect(growth.locator('+ small')).toHaveText('16.03.2025 – 18.12.2025 · 277 dni');
  const result = await page.evaluate(() => {
    const api = window.VildaAdvancedGrowth;
    const report = api.advGrowthBuildReportRows();
    const row = document.querySelector('#advMeasurements [data-measurement-uid="m-late"]');
    const active = window.advancedGrowthData;
    const periods = active.periodVelocities.filter(period => period.value != null);
    return {
      point: buildHistoricalPointAnalysis(row),
      table: buildVelocityTableHtml(periods),
      current: active.tempo.para.do,
      rows: report.rows,
      pdf: JSON.stringify(api.advGrowthBuildPdfMakeDefinition(report)),
      html: api.advGrowthBuildHtmlReportMarkup(report),
    };
  });
  expect(result.current).toMatchObject({ uid: 'm-active', dateISO: '2025-12-18' });
  expect(result.table).toContain('wg wieku');
  expect(result.table).toContain('16.03.2025 – 18.12.2025 · 277 dni');
  expect(result.table).toContain('10,5 cm/rok');
  for (const analysis of [result.point.html, result.point.text]) {
    expect(analysis).toContain('11.09.2025 – 24.09.2025 · 13 dni');
    expect(analysis).toContain('krótki odstęp');
    expect(analysis).toContain('28,1 cm/rok');
  }
  expect(result.rows).toHaveLength(7);
  expect(result.rows[4].ageLabel).toContain('11.09.2025');
  expect(result.rows[5]).toMatchObject({ velocityText: '—', velocityGapDays: 13 });
  expect(result.rows[6]).toMatchObject({ velocityText: '—', velocityGapDays: 85 });
  for (const output of [result.html, result.pdf]) {
    expect(output).toContain('6,0 cm/rok · wg wieku');
    expect(output).toContain('8,4 cm/rok · 260 dni');
    expect(output).toContain('18.12.2025');
    expect(output).not.toContain('28,1 cm/rok');
  }
});
