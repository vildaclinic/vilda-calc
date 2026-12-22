import { expect, test } from '@playwright/test';
import { createFictionalAccount, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { choosePatient, showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';

// Jedyna wizyta pacjenta jest w koszu, więc nowa wizyta nie ma zapisanej poprzedniczki. Dawniejsze pomiary, które
// lekarz w niej wpisał, zostają także po odświeżeniu strony i zmianie bieżącej masy i wzrostu, a wizytę można zapisać.
// U dziecka są w obu historiach („Wzrastanie” i „Szacowane spożycie energii”). U dorosłego bez pomiarów z dzieciństwa
// karta „Wzrastanie” jest ukryta, więc wpisuje się je i zapisuje w „Szacowanym spożyciu energii”. Dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const histories = (frame, names) => frame.evaluate(names => {
  const read = (selector, [years, months, height, weight]) => [...document.querySelectorAll(selector)]
    .filter(row => row.dataset.locked !== 'true')
    .map(row => {
      const number = name => Number(row.querySelector(name).value || 0);
      return { ageMonths: 12 * number(years) + number(months), height: number(height), weight: number(weight),
        uid: row.dataset.measurementUid || null };
    }).filter(row => row.height).sort((a, b) => a.ageMonths - b.ageMonths);
  const all = {
    growth: read('#advMeasurements .measure-row', ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight']),
    intake: read('#intakeMeasurements .measure-row-intake', ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt']),
  };
  return Object.fromEntries(names.map(name => [name, all[name]]));
}, names);

const draft = frame => frame.evaluate(() => {
  const session = window.VildaPersistence.readMainSession();
  return [session?.visit?.visitId, session?.user?.height ?? null, session?.user?.weight ?? null];
});

async function measure(frame, height, weight) {
  await frame.locator('#height').fill(height);
  await frame.locator('#weight').fill(weight);
  await frame.locator('#weight').blur();
}

async function addInGrowth(frame, [months, height, weight]) {
  const dialog = await otworzPomiaryWzrostu(frame);
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const row = dialog.locator('[data-growth-row^="new-"]');
  for (const [index, value] of [months / 12, 0, height, weight].entries()) {
    await row.locator(`[data-growth-history-field="${index}"]`).fill(String(value));
  }
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function addInIntake(frame, [months, height, weight]) {
  const others = frame.locator('#vhomeOtherToolsToggle');
  if (await others.getAttribute('aria-expanded') === 'false') await others.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const dialog = frame.locator('#vhomeToolDialog'), tool = dialog.frameLocator('iframe[data-home-tool-draft]');
  await tool.getByRole('button', { name: 'Dodaj pomiar', exact: true }).click();
  const row = tool.locator('.vhome-tool-intake-row').last();
  for (const [label, value] of [['Wiek · lata', months / 12], ['Wiek · miesiące', 0],
    ['Wzrost · cm', height], ['Masa · kg', weight]]) {
    await row.getByLabel(label, { exact: true }).fill(String(value));
  }
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
}

for (const patient of [
  { name: 'dziecka', firstName: 'Antoni', age: 13, height: 158, weight: 46, corrected: ['159', '47'],
    add: addInGrowth, saved: ['growth', 'intake'], past: [[108, 135, 29.1], [120, 140, 32]] },
  { name: 'osoby dorosłej', firstName: 'Joanna', sex: 'F', age: 19, height: 165, weight: 64, corrected: ['166', '65'],
    add: addInIntake, saved: ['intake'], past: [[204, 163, 58], [216, 164, 61]] },
]) {
  test(`nowa wizyta ${patient.name} bez zapisanej poprzedniczki zachowuje wpisane pomiary i zapisuje się`, async ({ page }) => {
    await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
    let frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
    const { id, original } = await frame.evaluate(async payload => {
      const vault = window.VildaVault, { patientId } = await vault.savePatient(payload, { dedup: false });
      const [visit] = await vault.getPatientVisits(patientId);
      await vault.moveVisitToTrash(patientId, visit.visitId, { snapshotId: visit.snapshotId, revision: visit.rev,
        contentDigest: await vault.visitContentDigest(visit.payload), isCurrent: () => true });
      return { id: patientId, original: visit };
    }, fictionalPatient(patient));
    const visits = () => frame.evaluate(patientId => window.VildaVault.getPatientVisits(patientId), id);
    const trash = () => frame.evaluate(patientId => window.VildaVault.listTrashedVisits(patientId), id);
    const visitState = () => frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
    const trashed = await trash();
    expect(trashed).toEqual([expect.objectContaining({ visitId: original.visitId })]);
    expect(await visits()).toEqual([]);

    await page.reload({ waitUntil: 'load' });
    frame = await shellFrame(page);
    await readyForPatient(frame);
    await choosePatient(frame, patient.firstName);
    await openVisitAnalysis(frame, 'new');
    const { visitId, ...opened } = await visitState();
    expect(opened).toMatchObject({ mode: 'new', snapshotId: null, sourceSnapshotId: null });
    await measure(frame, String(patient.height), String(patient.weight));
    for (const measurement of patient.past) await patient.add(frame, measurement);
    const entered = await histories(frame, patient.saved), { intake } = entered;
    expect(intake.map(row => [row.ageMonths, row.height, row.weight])).toEqual(patient.past);
    for (const name of patient.saved) expect(entered[name]).toEqual(intake);
    expect(await frame.evaluate(() => window.saveMainSessionNow({ force: true }))).toBe(true);

    await page.reload({ waitUntil: 'load' });
    frame = await shellFrame(page);
    await readyForPatient(frame);
    await showRestoredAnalysis(frame);
    expect(await visitState()).toMatchObject({ mode: 'new', visitId, sourceSnapshotId: null });
    expect(await histories(frame, patient.saved)).toEqual(entered);

    // Poprawka bieżącego pomiaru nie rusza dawniejszych, a szkic zapisuje się od razu.
    await measure(frame, ...patient.corrected);
    expect(await histories(frame, patient.saved)).toEqual(entered);
    await expect.poll(() => draft(frame)).toEqual([visitId, ...patient.corrected.map(Number)]);

    await runCardAction(frame, 'finish');
    const action = frame.locator('#vhomeGabinetHeader [data-home-encounter]');
    await expect(action).toHaveText('Nowa wizyta', { timeout: 15_000 });
    await expect(action).toBeEnabled();
    const saved = await visits();
    expect(saved).toHaveLength(1);
    const [{ payload }] = saved;
    expect(payload.visit.visitId).toBe(visitId);
    expect([payload.user.height, payload.user.weight]).toEqual(patient.corrected.map(Number));
    const past = rows => rows.filter(row => patient.past.some(([months]) => months === row.ageMonths))
      .map(({ ageMonths, height, weight, uid }) => ({ ageMonths, height, weight, uid }))
      .sort((a, b) => a.ageMonths - b.ageMonths);
    expect(past(payload.intake.history)).toEqual(intake);
    if (patient.saved.includes('growth')) expect(past(payload.advanced.data.measurements)).toEqual(intake);

    // Wizyta w koszu się nie zmieniła. Przywrócenie odnawia tylko znaczniki czasu.
    expect(await trash()).toEqual(trashed);
    await frame.evaluate(({ patientId, visitId, trashId }) =>
      window.VildaVault.restoreTrashedVisit(patientId, visitId, { trashId, isCurrent: () => true }), trashed[0]);
    const restored = (await visits()).find(row => row.visitId === original.visitId);
    const markers = { _contentAtISO: null, _pinnedState: null };
    expect({ ...restored.payload, ...markers }).toEqual({ ...original.payload, ...markers });
  });
}
