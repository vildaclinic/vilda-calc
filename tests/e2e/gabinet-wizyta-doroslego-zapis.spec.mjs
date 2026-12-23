import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { expectPatientChipStatus, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { choosePatient, showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';

// Nowa wizyta osoby, która przy ostatnim zapisie miała co najmniej 19 lat, zaczyna się od wyczyszczenia wzrostu
// z poprzedniej wizyty. To czynność aplikacji, nie edycja lekarza: historia pomiarów zostaje w obu tabelach
// („Wzrastanie” i „Szacowane spożycie energii”), a wizytę można zapisać. Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const CHILDHOOD = [[84, 123.6, 23.9], [108, 135, 29.9], [120, 141, 33], [144, 153, 40]];
const values = rows => rows.map(row => [row.ageMonths, row.height, row.weight]);

const histories = frame => frame.evaluate(() => {
  const read = (selector, [years, months, height, weight]) => [...document.querySelectorAll(selector)]
    .filter(row => row.dataset.locked !== 'true')
    .map(row => {
      const number = name => Number(row.querySelector(name).value || 0);
      return { ageMonths: 12 * number(years) + number(months), height: number(height), weight: number(weight),
        uid: row.dataset.measurementUid || null, day: row.dataset.measurementDate || null };
    }).filter(row => row.height);
  return {
    growth: read('#advMeasurements .measure-row', ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight']),
    intake: read('#intakeMeasurements .measure-row-intake', ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt']),
    current: [...document.querySelectorAll('#intakeMeasurements .measure-row-intake[data-locked="true"]')]
      .map(row => row.querySelector('.intake-ht').value),
  };
});

const draft = frame => frame.evaluate(() => {
  const session = window.VildaPersistence.readMainSession();
  return [session?.visit?.origin, session?.user?.height ?? null, session?.user?.weight ?? null];
});

test('nowa wizyta osoby dorosłej z pomiarami z dzieciństwa zachowuje historię, przetrwa F5 i zapisuje się', async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const { frame: source } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patientId = await source.evaluate(async payload =>
    (await window.VildaVault.savePatient(payload, { dedup: false })).patientId,
  fictionalPatient({ firstName: 'Joanna', age: 19, sex: 'F', height: 165, weight: 64 }));
  await page.reload({ waitUntil: 'load' });
  let frame = await shellFrame(page);
  await readyForPatient(frame);
  await choosePatient(frame, 'Joanna');
  const visits = () => frame.evaluate(id => window.VildaVault.getPatientVisits(id), patientId);
  const original = await visits();
  expect(original).toHaveLength(1);

  await openVisitAnalysis(frame, 'new');
  const visitId = await frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, patientId);
  const finish = () => frame.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true });
  // Pusta wizyta nie jest zmianą lekarza, a jej szkic można bezpiecznie zapisać w sesji.
  await expect(finish()).toBeDisabled();
  await expect(finish()).toHaveAttribute('title', 'Uzupełnij dane nowej wizyty przed zapisem.');
  await expect(frame.locator('#height')).toHaveValue('');
  expect(await frame.evaluate(() => window.saveMainSessionNow({ force: true }))).toBe(true);

  const empty = await histories(frame);
  expect(values(empty.growth)).toEqual([...CHILDHOOD, [228, 165, 64]]);
  expect(empty.intake).toEqual(empty.growth);
  expect(empty.growth.at(-1)).toMatchObject({ uid: expect.stringMatching(/^m-/), day: '2026-06-17' });
  // Wzrost z poprzedniej wizyty nie zostaje w wierszu bieżącego pomiaru.
  expect(empty.current.filter(Boolean)).toEqual([]);

  await frame.locator('#height').fill('166');
  await frame.locator('#weight').fill('66');
  await frame.locator('#weight').blur();
  await expect(finish()).toBeEnabled();
  await expect.poll(() => draft(frame)).toEqual(['explicit', 166, 66]);

  await page.reload({ waitUntil: 'load' });
  frame = await shellFrame(page);
  await readyForPatient(frame);
  await showRestoredAnalysis(frame);
  await expect(frame.locator('#height')).toHaveValue('166');
  await expect(frame.locator('#weight')).toHaveValue('66');
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id), patientId)).toMatchObject({ mode: 'new', visitId });

  await expect(finish()).toBeEnabled();
  await runCardAction(frame, 'finish');
  await expect(frame.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Nowa wizyta', exact: true }))
    .toBeEnabled({ timeout: 15_000 });
  const saved = await visits();
  expect(saved).toHaveLength(2);
  expect(saved.find(row => row.visitId === original[0].visitId)).toEqual(original[0]);
  const { payload } = saved.find(row => row.visitId === visitId);
  expect(payload.user).toMatchObject({ height: 166, weight: 66 });
  const archived = payload.intake.history.find(row => row.ageMonths === 228);
  expect(archived).toMatchObject({ height: 165, weight: 64, uid: empty.growth.at(-1).uid, dateISO: '2026-06-17' });
  expect(values(payload.intake.history).slice(0, CHILDHOOD.length)).toEqual(CHILDHOOD);
});

// Zapis bez pomiarów z dzieciństwa i bez historii spożycia: jedyny wiersz historii w „Szacowanym spożyciu energii”
// tworzy wtedy aplikacja z ostatniej wizyty. Pusta nowa wizyta nie może wyglądać na zmienioną przez lekarza.
test('nowa wizyta osoby dorosłej bez wcześniejszych pomiarów: pusta nie ma niezapisanych zmian także po F5, a z pomiarem zapisuje się', async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const { frame: source } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName: 'Joanna', age: 42, sex: 'F', height: 165, weight: 64 });
  delete patient.advanced;
  const { patientId } = await source.evaluate(payload => window.VildaVault.savePatient(payload, { dedup: false }), patient);
  await page.reload({ waitUntil: 'load' });
  let frame = await shellFrame(page);
  await readyForPatient(frame);
  await choosePatient(frame, 'Joanna');
  const visits = () => frame.evaluate(id => window.VildaVault.getPatientVisits(id), patientId);
  const state = () => frame.evaluate(id => window.VildaHomeEncounter.state(id), patientId);
  const finish = () => frame.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true });
  const expectStatus = async (decision, presentation = decision) => {
    await expect.poll(() => frame.evaluate(() => {
      const current = window.VildaSaveStatusIndicator.getCurrentDecision();
      return current.ready && current.state;
    }), { timeout: 20_000 }).toBe(decision);
    await expectPatientChipStatus(page, presentation);
  };
  const original = await visits();
  expect(original).toHaveLength(1);
  await openVisitAnalysis(frame, 'new');
  const { visitId } = await state();

  const expectEmptyVisit = async () => {
    await expectStatus('saved', 'draft');
    await expect(finish()).toBeDisabled();
    await expect(finish()).toHaveAttribute('title', 'Uzupełnij dane nowej wizyty przed zapisem.');
    expect(await state()).toMatchObject({ mode: 'new', visitId });
    await expect(frame.locator('#height')).toHaveValue('');
    await expect(frame.locator('#weight')).toHaveValue('');
    const { intake, current } = await histories(frame);
    expect(values(intake)).toEqual([[504, 165, 64]]);
    expect(current.filter(Boolean)).toEqual([]);
    expect(await visits()).toEqual(original);
  };
  await expectEmptyVisit();
  expect(await frame.evaluate(() => window.saveMainSessionNow({ force: true }))).toBe(true);
  await page.reload({ waitUntil: 'load' });
  frame = await shellFrame(page);
  await readyForPatient(frame);
  await showRestoredAnalysis(frame);
  await expectEmptyVisit();

  // Wpis lekarza nadal jest niezapisaną zmianą i trafia do nowej wizyty.
  await frame.locator('#height').fill('165');
  await frame.locator('#weight').fill('66');
  await frame.locator('#weight').blur();
  await expectStatus('dirty');
  await expect(finish()).toBeEnabled();
  await runCardAction(frame, 'finish');
  await expect.poll(state, { timeout: 30_000 }).toMatchObject({ mode: 'browse', visitId, busy: false });
  const saved = await visits();
  expect(saved).toHaveLength(2);
  expect(saved.find(row => row.visitId === original[0].visitId)).toEqual(original[0]);
  const { payload } = saved.find(row => row.visitId === visitId);
  expect(payload.user).toMatchObject({ height: 165, weight: 66 });
  expect(values(payload.intake.history).map(row => row.slice(1))).toEqual([[165, 64], [165, 66]]);
  expect(payload.intake.history[0]).toMatchObject({ ageMonths: 504, uid: expect.stringMatching(/^m-/), dateISO: '2026-06-17' });
  await expectStatus('saved');
});
