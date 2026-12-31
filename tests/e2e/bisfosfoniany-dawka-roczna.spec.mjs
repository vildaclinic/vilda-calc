import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

// P-BISFO-DAWKA-ROCZNA (docs/clinical/ALGORITHMS.md): zoledronian po pamidronianie ma własną sumę i limit.
// Fikcyjny pacjent ur. 17.06.2013. Testy jednostkowe: tests/unit/bisfosfoniany-dawka-roczna.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(180_000);

const punkt = (id, dateISO, pola) => ({ id, type: 'continue', dateISO, ageYears: 12, ageMonths: 11, weight: 46, indication: 'oi', drug: 'pamifos', dosePerKg: 1,
  cycleDays: 3, infusionMin: null, lsZ: null, tblhZ: null, fractures: null, heightSds: null, vas: null, ...pola });

test('DocPro: dawka roczna osobno dla pamidronianu i zoledronianu, z dopiskami w tabeli', async ({ page }) => {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: Object.assign(fictionalPatient(), { bisphosTherapyPoints: [punkt('b-1', '2026-02-10', {}), punkt('b-2', '2026-05-10', {})] }),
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

  const suma = doc.locator('#bisphosTherapyTbody tr td:nth-child(8)');
  await expect(suma).toHaveText(['3 mg/kg ✓ ≤9', '6 mg/kg ✓ ≤9']);
  await expect(doc.locator('#bisphosMonitorSection')).toContainText('wpisz jako dwa punkty');

  await doc.locator('#bisphosMonDate').fill('2026-11-18');
  await doc.locator('#bisphosMonAge').fill('13');
  await doc.locator('#bisphosMonWeight').fill('47,6');
  await doc.locator('#bisphosMonDrug').selectOption('zomikos');
  await doc.locator('#bisphosMonDose').fill('0,05');
  await doc.getByRole('button', { name: 'Kontynuacja leczenia', exact: true }).last().click();
  await expect(suma.nth(2).locator('span')).toHaveText('0,05 mg/kg ✓ ≤0,1');
  await expect(suma.nth(2).locator('span')).toHaveClass('bpm-good');
  await expect(suma.nth(2).locator('.bpm-uwaga')).toHaveText('w ciągu 365 dni także pamidronian 6 mg/kg');
  if (process.env.ZRZUT) await doc.locator('#bisphosMonitorSection').screenshot({ path: process.env.ZRZUT });
});

// P-ZOLEDRONIAN-PIERWSZY-ROK: „Druga dawka” tylko w CRMO.
test('DocPro: zoledronian w CRMO ma drugą dawkę 0,025 mg/kg, a w OI jej nie ma', async ({ page }) => {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: fictionalPatient({ age: 2, height: 88, weight: 12 }), b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  await useSavedFixturePlan(start);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').first().click();
  const doc = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(doc);
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await prepareDocProUserFlow(doc);
  await doc.locator('#weight').fill('12');
  await doc.locator('#toggleBisphos').click();
  const numer = doc.locator('#bisphosDoseNumber'), wynik = doc.locator('#bisphosResult');
  await doc.locator('#bisphosDrug').selectOption('zomikos');
  await expect(numer.locator('option:not([hidden])')).toHaveText(['Pierwsza dawka', 'Kolejna dawka', 'Terapia podtrzymująca']);
  await doc.locator('#bisphosIndication').selectOption('crmo');
  await expect(numer.locator('option:not([hidden])')).toHaveText(['Pierwsza dawka', 'Druga dawka', 'Trzecia i kolejna dawka', 'Terapia podtrzymująca']);
  await numer.selectOption('second');
  await expect(wynik).toContainText('Zalecana dawka: 0,300');
  await expect(wynik).toContainText('podana za 3 miesiące: 18.02.2027');
  if (process.env.ZRZUT) await doc.locator('#bisphosCard').screenshot({ path: process.env.ZRZUT });
  await doc.locator('#bisphosIndication').selectOption('oi');
  await expect(numer).toHaveValue('subsequent');
  await expect(wynik).toContainText('Zalecana dawka: 0,600');
  await expect(wynik).toContainText('podana za 6 miesięcy: 18.05.2027');
  // Dwulatek: pierwsza dawka mogła być podana przed 2. rokiem życia.
  await expect(wynik).toContainText('druga po 3 miesiącach to nadal 0,025 mg/kg (0,300 mg)');
  if (process.env.ZRZUT) await doc.locator('#bisphosCard').screenshot({ path: process.env.ZRZUT.replace('.png', '-2.png') });
});
