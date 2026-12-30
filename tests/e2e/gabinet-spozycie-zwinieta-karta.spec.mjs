import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { finishVisit, measure, quiet } from '../support/gh-punkty-karta-r3.mjs';

// P-SPOZYCIE-F5, uzupełnienie z 2026-12-23: wizyta dziecka z BMI w normie zapisuje swój pomiar w historii spożycia,
// choć karta „Szacowane spożycie energii” się nie rozwinęła. Na następnej wizycie spadek masy ma więc wynik i ostrzeżenie.
// Rachunek ręczny (docs/clinical/ALGORITHMS.md): średnie zapotrzebowanie 1952,7 × 0,85 − 6 × 7700 / 121,76 = 1280 kcal/d.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-17T10:00:00Z' });
test.setTimeout(180_000);

const karta = frame => frame.evaluate(() => ({
  widoczna: getComputedStyle(document.getElementById('intakeCard')).display !== 'none',
  policzona: window.intakeHistory?.map(row => [row.ageMonths, row.height, row.weight]) ?? null,
  kcal: window.intakeEstimatedKcalPerDay ?? null,
  powody: [...document.querySelectorAll('#intakeResults #an-risk-banner li')].map(li => li.textContent),
}));
const zapisane = (frame, id) => frame.evaluate(async id => (await window.VildaVault.getPatientVisits(id))
  .map(({ payload: { user, intake } }) => ({ masa: user.weight, historia: intake?.history?.map(row => [row.ageMonths, row.height, row.weight]) ?? null, kcal: intake?.estKcalPerDay ?? null }))
  .filter(({ masa }) => masa), id);

test('zwinięta karta: pierwsza wizyta 42 kg ma swój pomiar, a druga z 36 kg wynik 1280 kcal/d i ostrzeżenie', async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
  // Fikcyjna Zofia, ur. 17 czerwca 2014, kartoteka bez pomiarów.
  const zofia = fictionalPatient({ firstName: 'Zofia', sex: 'F', age: 12 });
  Object.assign(zofia.user, { dobISO: '2014-06-17', ageMonths: 0, height: null, weight: null });
  Object.assign(zofia.advanced.data, { currentHeight: null, currentWeight: null, measurements: [] });
  delete zofia.user.measuredAtISO;
  const { frame, ids: { a: id } } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true, pro: true },
    { a: zofia, b: fictionalPatient({ firstName: 'Beata', sex: 'F' }) });
  const wizyta = async (wzrost, masa) => {
    await openVisitAnalysis(frame, 'new');
    await quiet(frame, id);
    await measure(frame, wzrost, masa);
    await quiet(frame, id);
  };

  await openPatientOverview(frame, id);
  await wizyta('152', '42');
  expect(await karta(frame), 'karta zwinięta, nic nie policzono').toEqual({ widoczna: false, policzona: null, kcal: null, powody: [] });
  await finishVisit(frame, id);
  const pierwsza = { masa: 42, historia: [[150, 152, 42]], kcal: null };
  expect(await zapisane(frame, id)).toEqual([pierwsza]);

  await page.clock.setSystemTime(new Date('2027-04-17T10:00:00Z'));
  await wizyta('153', '36');
  await expect.poll(() => karta(frame), { timeout: 30_000 }).toEqual({
    widoczna: true, policzona: [[150, 152, 42], [154, 153, 36]], kcal: 1280,
    powody: ['Łagodne niedożywienie: 75–84% median BMI.', 'Szybka utrata masy: 14,3% w 4\u00A0miesiące.', 'Szybki spadek masy: 0,8%/tydz. lub 3,6%/mies.'],
  });
  await finishVisit(frame, id);
  expect(await zapisane(frame, id)).toEqual(expect.arrayContaining([pierwsza, { masa: 36, historia: [[150, 152, 42], [154, 153, 36]], kcal: 1280 }]));
});
