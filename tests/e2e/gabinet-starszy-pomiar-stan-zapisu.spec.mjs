import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { choosePatient, showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { expectPatientChipStatus, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { oknoPomiarow, wiersz, zakoncz, zastosuj } from '../support/gabinet-poprawka-historii.mjs';
import { encounter, measure, quiet } from '../support/gh-punkty-karta-r3.mjs';
import { clickSave } from '../support/visit-identity-fixture.mjs';

// P-STATUS-WIERSZ: tabela PRO zapisuje wiersze tak, jak stoją, a ponownie otwarta wizyta układa je według wieku.
// Starszy pomiar dopisany na dole nie może po odświeżeniu wyglądać na edycję lekarza. Osoby wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 60_000 });
test.setTimeout(300_000);

test('starszy pomiar dopisany na dole tabeli: zapisany także po odświeżeniu, a jego poprawka jest zmianą', async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const { frame: first, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  let frame = first;
  const decision = expected => expect.poll(() => frame.evaluate(() => {
    const current = window.VildaSaveStatusIndicator.getCurrentDecision();
    return current.ready && current.state;
  }), { timeout: 20_000 }).toBe(expected);
  const saved = async () => { await decision('saved'); await expectPatientChipStatus(page, 'saved'); };
  const storedAges = async () => (await frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a))
    .find(row => row.visitId === visitId)?.payload.advanced.data.measurements.map(row => row.ageMonths);
  const tableAges = () => frame.evaluate(() => [...document.querySelectorAll('#advMeasurements .measure-row')]
    .filter(row => row.dataset.locked !== 'true' && row.querySelector('.adv-age-years').value !== '')
    .map(row => Number(row.querySelector('.adv-age-years').value) * 12 + Number(row.querySelector('.adv-age-months').value || 0)));

  await choosePatient(frame, 'Antoni');
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, ids.a);
  await measure(frame, '159', '47');
  await quiet(frame, ids.a);
  const { visitId } = await encounter(frame, ids.a);
  let dialog = await oknoPomiarow(frame);
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const added = dialog.locator('[data-growth-row^="new-"]').last();
  for (const [field, value] of ['8', '0', '129', '26'].entries()) await added.locator(`[data-growth-history-field="${field}"]`).fill(value);
  await zastosuj(frame, dialog);
  await quiet(frame, ids.a);
  await decision('dirty');
  await clickSave(page);
  await expect.poll(async () => { const visit = await encounter(frame, ids.a); return !visit.busy && Boolean(visit.snapshotId); }, { timeout: 60_000 }).toBe(true);
  await quiet(frame, ids.a);
  await saved();
  // Dowód, że zapis ma układ tabeli: ośmiolatek stoi za późniejszymi pomiarami.
  const ages = await storedAges(), byAge = [...ages].sort((a, b) => a - b);
  expect(ages.at(-1)).toBe(96);
  expect(ages).not.toEqual(byAge);

  await page.reload({ waitUntil: 'load' });
  frame = await shellFrame(page);
  await readyForPatient(frame);
  await showRestoredAnalysis(frame);
  await quiet(frame, ids.a);
  expect(await tableAges()).toEqual(byAge);
  await saved();

  dialog = await oknoPomiarow(frame);
  await (await wiersz(dialog, 8, 0)).pole(3).fill('26.4');
  await zastosuj(frame, dialog);
  await quiet(frame, ids.a);
  await decision('dirty');
  await zakoncz(frame, ids.a);
  await saved();
  const row = (await frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a)).find(item => item.visitId === visitId);
  expect(row.payload.advanced.data.measurements.find(item => item.ageMonths === 96)).toMatchObject({ height: 129, weight: 26.4 });
});
