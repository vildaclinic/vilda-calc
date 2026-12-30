import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { fillMeasurement, patientRecord } from '../support/visit-identity-fixture.mjs';

// K13 w Karcie (pkt 38 instrukcji EDM). „Edytuj” i „Usuń pomiar” w Historii obejmują też kopię pomiaru w „Szacowanym
// spożyciu energii”, więc następna wizyta nie liczy już z omyłkowej masy. Zwykłe okna, prawdziwy sejf, dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-12-17T10:00:00Z' });
test.setTimeout(240_000);

const RISK = 'Wykryto ryzyko zaburzeń odżywiania';
const row = (ageMonths, height, weight) => ({ ageMonths, ageYears: ageMonths / 12, height, weight });
const EARLIER = [row(120, 141, 33), row(144, 153, 40)];
const numbers = payload => payload?.intake?.history?.map(r => [r.ageMonths, r.height, r.weight].join('/'));

// Zapisana wizyta. Formularz dopisał jej własny pomiar do historii spożycia bez identyfikatora.
function patient({ ageMonths = 3, day = '2026-09-20', weight, history = EARLIER }) {
  const p = fictionalPatient({ height: 158, weight });
  Object.assign(p.user, { ageMonths, measuredAtISO: day });
  p.advanced.data.currentAgeMonths = 156 + ageMonths;
  p.advanced.data.measurements = history.map(r => ({ ...r }));
  p.intake = { history: [...history, row(156 + ageMonths, 158, weight)] };
  return p;
}
async function chart(page, payload) {
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: payload, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  await openPatientOverview(frame, ids.a);
  return { frame, id: ids.a, head: async () => (await patientRecord(frame, ids.a)).snapshots[0].payload };
}
async function action(frame, weight, name) {
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await wybierzZakladkeKarty(frame, 'timeline');
  await czekajNaHistorie(frame);
  const button = frame.locator('.vilda-patient-timeline-list').getByRole('button', { name: 'Akcje dla pomiaru', exact: true });
  await button.locator('..').filter({ hasText: `${weight} kg` }).getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await frame.locator('.vilda-timeline-measure-menu').getByRole('button', { name, exact: true }).click();
}
// Lekarz czeka, aż formularz skończy liczyć. Kliknięte wcześniej „Nowa wizyta” i „Zakończ wizytę” proszą o ponowienie.
const settled = frame => expect.poll(() => frame.evaluate(async () => {
  const status = window.VildaSaveStatusIndicator, { ready, scope } = status.getCurrentDecision();
  await new Promise(resolve => { setTimeout(resolve, 700); });
  return ready && status.isCurrentDecision(scope);
}), { timeout: 30_000 }).toBe(true);
// Po zamknięciu okna formularz wczytuje poprawioną wizytę z sejfu.
async function refreshed(frame, expected) {
  await expect.poll(async () => numbers(await frame.evaluate(() => window.lastLoadedData)), { timeout: 15_000 }).toEqual(expected);
  await settled(frame);
}
async function correct(frame, from, to, expected) {
  await action(frame, from, 'Edytuj');
  const dialog = frame.locator('.vilda-quick-measure-overlay');
  await expect(dialog).toContainText('Poprawka obejmie też ten pomiar w historii pomiarów (Spożycie, wykresy).');
  await dialog.locator('input[inputmode=decimal]').nth(1).fill(String(to));
  await dialog.getByRole('button', { name: 'Zapisz korektę', exact: true }).click();
  await expect(dialog).toBeHidden();
  await refreshed(frame, expected);
}
// „Zakończ wizytę”. Zwraca to, co trafiło do sejfu.
async function finish(frame, id) {
  const state = () => frame.evaluate(pid => window.VildaHomeEncounter.state(pid), id);
  const { visitId } = await state();
  await runCardAction(frame, 'finish');
  await expect.poll(state, { timeout: 30_000 }).toMatchObject({ mode: 'browse', visitId, busy: false });
  return (await patientRecord(frame, id)).snapshots.find(saved => saved.payload.visit?.visitId === visitId).payload;
}
async function nextVisit(frame, id, height, weight) {
  await openVisitAnalysis(frame, 'new');
  await fillMeasurement(frame, { height, weight });
  await settled(frame);
  return finish(frame, id);
}

test('Wizyta z omyłką 74 zamiast 47 kg, poprawka w Karcie: następna wizyta liczy z 47 kg i nie ostrzega', async ({ page }) => {
  const { frame, id, head } = await chart(page, patient({ ageMonths: 0, day: '2026-06-17', weight: 46 }));
  const mistaken = await nextVisit(frame, id, '159', '74');
  expect(numbers(mistaken)).toEqual(['120/141/33', '144/153/40', '156/158/46', '162/159/74']);
  await correct(frame, 74, 47, ['120/141/33', '144/153/40', '156/158/46', '162/159/47']);
  const corrected = await head();
  expect(corrected.user).toMatchObject({ height: 159, weight: 47 });
  expect(corrected.intake).toEqual({ ...mistaken.intake, history: [...mistaken.intake.history.slice(0, 3), row(162, 159, 47)], estKcalPerDay: null });

  await page.clock.setSystemTime(new Date('2027-06-17T10:00:00Z'));
  const next = await nextVisit(frame, id, '162', '49');
  expect(numbers(next)).toEqual(['120/141/33', '144/153/40', '156/158/46', '162/159/47', '168/162/49']);
  expect(next.intake.estKcalPerDay).toBe(2467);
  await expect(frame.locator('#intakeResults')).not.toContainText(RISK);
});

test('Wizyta z omyłką 42 zamiast 47 kg, poprawka w Karcie: następna wizyta ostrzega o spadku masy', async ({ page }) => {
  const { frame, id } = await chart(page, patient({ weight: 42 }));
  await correct(frame, 42, 47, ['120/141/33', '144/153/40', '159/158/47']);
  const next = await nextVisit(frame, id, '159', '41');
  expect(numbers(next)).toEqual(['120/141/33', '144/153/40', '159/158/47', '162/159/41']);
  expect(next.intake.estKcalPerDay).toBe(1427);
  await expect(frame.locator('#intakeResults')).toContainText(RISK);
  await expect(frame.locator('#intakeResults')).toContainText('Szybka utrata masy: 12,8% w 3 miesiące.');
});

test('Omyłkowy pomiar usunięty w Karcie nie wraca do następnej wizyty', async ({ page }) => {
  const { frame, id } = await chart(page, patient({ weight: 47, history: [...EARLIER, row(157, 158, 70)] }));
  let confirmation = '';
  page.once('dialog', dialog => { confirmation = dialog.message(); return dialog.accept(); });
  await action(frame, 70, 'Usuń pomiar');
  await refreshed(frame, ['120/141/33', '144/153/40', '159/158/47']);
  expect(confirmation).toContain('Zniknie też z historii pomiarów (Spożycie, wykresy). Tej operacji nie można cofnąć.');
  const next = await nextVisit(frame, id, '159', '48');
  expect(numbers(next)).toEqual(['120/141/33', '144/153/40', '159/158/47', '162/159/48']);
});

test('Po poprawce masy w Karcie korekta wieku tej wizyty nie liczy jej pomiaru drugi raz', async ({ page }) => {
  // Bez daty urodzenia wiek wpisuje lekarz. Dwa starsze pomiary mają w obu historiach wspólne identyfikatory.
  const payload = patient({ weight: 74, history: EARLIER.map((r, i) => ({ ...r, uid: `m-fik-${i}` })) });
  delete payload.user.dobISO;
  const { frame, id } = await chart(page, payload);
  await correct(frame, 74, 47, ['120/141/33', '144/153/40', '159/158/47']);
  const visitId = await frame.evaluate(async pid => (await window.VildaVault.getPatientVisits(pid))[0].visitId, id);
  await openVisitAnalysis(frame, 'restore', visitId);
  await frame.locator('#ageMonths').fill('4');
  await frame.locator('#ageMonths').blur();
  await settled(frame);
  const saved = await finish(frame, id);
  expect(numbers(saved)).toEqual(['120/141/33', '144/153/40', '160/158/47']);
  expect(saved.intake.estKcalPerDay).toBe(2359);
  await expect(frame.locator('#intakeResults')).not.toContainText(RISK);
});
