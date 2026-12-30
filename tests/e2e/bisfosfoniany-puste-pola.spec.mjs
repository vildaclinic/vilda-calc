import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

// P-BISFO-PUSTE-POLA (docs/clinical/ALGORITHMS.md): puste pole punktu bisfosfonianu to „—”, nie zero ani „null”,
// a „−2,4” wpisane jak w podpowiedzi pola nie przepada. Fikcyjny pacjent ur. 17.06.2013.
// Testy jednostkowe: tests/unit/bisfosfoniany-puste-pola.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(180_000);

const punkt = (id, dateISO, pola) => ({ id, type: 'continue', dateISO, ageYears: 12, ageMonths: 11, weight: 46, indication: 'oi', drug: 'pamifos', dosePerKg: 1,
  cycleDays: 3, infusionMin: null, lsZ: null, tblhZ: null, fractures: null, heightSds: null, vas: null, ...pola });

test('DocPro: monitor pokazuje braki jako „—” i przyjmuje Z-score z minusem typograficznym', async ({ page }) => {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: Object.assign(fictionalPatient(), { bisphosTherapyPoints: [punkt('b-1', '2026-02-10', { lsZ: -2.4 }), punkt('b-2', '2026-05-10', { fractures: 0 })] }),
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  await useSavedFixturePlan(start);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').first().click();
  const doc = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(doc);
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await prepareDocProUserFlow(doc);
  await doc.locator('#toggleBisphos').click();
  await doc.locator('#bisphosTabMonBtn').click();

  const kosci = doc.locator('#bisphosBoneTbody tr'), zmiana = kosci.locator('td:nth-child(4)');
  await expect(doc.locator('#bisphosTherapyTbody tr td:nth-child(7)')).toHaveText(['—', '—']);
  await expect(zmiana).toHaveText(['0', '—']);
  await expect(doc.locator('#bisphosBoneTbody .bpm-good')).toHaveCount(0);
  await expect(doc.locator('#bisphosMonitorSection')).not.toContainText('null');

  await doc.locator('#bisphosMonDate').fill('2026-11-18');
  await doc.locator('#bisphosMonAge').fill('13');
  await doc.locator('#bisphosMonWeight').fill('47,6');
  await doc.locator('#bisphosMonLsZ').fill('brak');
  const komunikat = page.waitForEvent('dialog').then(async okno => { const tresc = okno.message(); await okno.accept(); return tresc; });
  await doc.getByRole('button', { name: 'Kontynuacja leczenia', exact: true }).last().click();
  expect(await komunikat).toContain('Nie rozpoznaję liczby w polu LS aBMD Z-score: „brak”');
  await expect(doc.locator('#bisphosTherapyCount')).toHaveText('2');
  await expect(doc.locator('#bisphosMonLsZ')).toHaveValue('brak');

  await doc.locator('#bisphosMonLsZ').fill('−1,9');
  await doc.getByRole('button', { name: 'Kontynuacja leczenia', exact: true }).last().click();
  await expect(zmiana).toHaveText(['0', '—', '+0,5']);
  await expect(kosci.nth(2).locator('td').nth(1)).toHaveText('−1,9');
});
