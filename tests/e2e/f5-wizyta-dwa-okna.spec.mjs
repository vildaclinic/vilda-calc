import { expect, test } from '../support/test-czas.mjs';
import {
  createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient,
} from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-WIZYTA-F5-DWA-OKNA (docs/clinical/ALGORITHMS.md): lekarz ma w pierwszym oknie niezapisany wpis, w drugim oknie
// zmieniono dane tego pacjenta, a potem w pierwszym oknie odświeżono stronę. Fikcyjny pacjent ur. 17.06.2013: ostatnia
// wizyta 17.06.2026 (158 cm, 46 kg), dawny pomiar 12 lat 6 mies. (155 cm, 43 kg).
// Testy jednostkowe: tests/unit/home-encounter-resume.test.mjs.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const TYTUL = 'Ktoś inny zmienił ten rekord po wczytaniu danych';
const DAWNY = { ageMonths: 150, ageYears: 12.5, height: 155, weight: 43, uid: 'm-fikc-150', dateISO: '2025-12-17' };
const NIE_ZAPISZESZ = 'Formularz w zakładce „Analiza” jest tylko do odczytu. ' +
  'Jeśli są w nim wpisy, których nie ma w historii wizyt, zanotuj je, zanim otworzysz aktualną wersję lub zamkniesz kartę.';

const stan = (page, id) => page.evaluate(patientId => {
  const { mode, visitId, revision, busy, requiresLatest } = window.VildaHomeEncounter.state(patientId);
  return { mode, visitId, revision, busy, requiresLatest };
}, id);
const wizyty = (page, id) => page.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId)).map(({ visitId, rev, payload }) => ({
  visitId, rev, height: payload.user.height, weight: payload.user.weight,
  dawny: payload.advanced.data.measurements.find(row => row.height === 155)?.dateISO,
})), id);
const przycisk = async page => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true });

async function wpis(page, choice) {
  const dane = fictionalPatient();
  dane.advanced.data.measurements.push({ ...DAWNY });
  const { ids: { a: id } } = await createFictionalVault(page, undefined, {
    a: dane, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }),
  });
  await openPatientOverview(page, id);
  await openVisitAnalysis(page, choice);
  await fillMeasurement(page, { height: '160.4', weight: '47.6' });
  await expect.poll(() => page.evaluate(() => window.VildaPersistence.readMainSession()?.user?.weight)).toBe(47.6);
  return { id, visitId: (await stan(page, id)).visitId };
}
async function wDrugimOknie(page, context, praca) {
  await page.clock.setSystemTime(new Date(await page.evaluate(() => Date.now()) + 60_000));
  const okno = await context.newPage();
  await okno.goto('/index.html', { waitUntil: 'load' });
  await okno.getByText('Fikcyjny sejf testu panelu siatek', { exact: true }).click();
  await okno.locator('#vilda-auth-ui-root input[type=password]').fill(FICTIONAL_VAULT_PASSWORD);
  await okno.locator('#vilda-auth-ui-root input[type=password]').press('Enter');
  await expect(okno.locator('#vilda-auth-ui-root .vilda-auth-overlay')).toHaveCount(0, { timeout: 60_000 });
  await readyForPatient(okno);
  await okno.waitForFunction(() => window.VildaGrowthMode?.pro());
  await praca(okno);
  await okno.close();
  await page.bringToFront();
}
// Ta sama funkcja sejfu, której używa „Edytuj” w Karcie pacjenta.
const poprawDzien = id => okno => okno.evaluate(async patientId => {
  const refs = (await window.VildaVault.listPatientTimelineEvents(patientId)).map(event => event.rowRef).filter(Boolean);
  await window.VildaVault.updateMeasurementRow(patientId, refs.find(ref => ref.key.startsWith('150|')),
    { ageMonths: 150, height: 155, weight: 43, dateISO: '2025-12-20' });
}, id);
async function odswiez(page, id) {
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await expect.poll(async () => (await stan(page, id)).busy, { timeout: 30_000 }).toBe(false);
}

test('nowa wizyta wraca po odświeżeniu, a przy zapisie okno pyta o pomiar zmieniony w drugim oknie', async ({ page, context }) => {
  const { id, visitId } = await wpis(page, 'new');
  await wDrugimOknie(page, context, poprawDzien(id));
  for (let raz = 0; raz < 2; raz++) {
    await odswiez(page, id);
    expect(await stan(page, id)).toMatchObject({ mode: 'new', visitId, revision: null, requiresLatest: false });
    await expect(page.locator('#vildaDymek')).toHaveText('Po otwarciu nowej wizyty zmieniono wcześniejsze dane tego pacjenta, na przykład ' +
      'w innym oknie albo na innym urządzeniu. Nowa wizyta nie jest jeszcze zapisana. Jeśli jej zapis cofnąłby zmieniony pomiar, ' +
      'aplikacja zapyta, którą wersję zachować. O inne zmienione dane, na przykład punkty leczenia GH, nie zapyta.');
  }
  await page.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(page.locator('#weight')).toBeVisible();
  await expect(page.locator('#weight')).toHaveValue('47.6');
  await expect(page.locator('#height')).toHaveValue('160.4');

  // Bez decyzji lekarza nic się nie zapisuje.
  const zapisz = await przycisk(page), okno = page.getByRole('alertdialog', { name: TYTUL });
  await zapisz.click();
  await expect(okno.locator('li')).toContainText(['dzień pomiaru 20.12.2025'], { timeout: 60_000 });
  await expect(okno.locator('li')).toContainText(['w formularzu: wiek 12 lat 6 mies., wzrost 155 cm, masa 43 kg, dzień pomiaru 17.12.2025']);
  await okno.getByRole('button', { name: 'Anuluj zapis', exact: true }).click();
  await expect(okno).toHaveCount(0);
  expect(await wizyty(page, id)).toEqual([expect.objectContaining({ rev: 1, height: 158, weight: 46, dawny: '2025-12-20' })]);
  await expect(page.locator('#weight')).toHaveValue('47.6');

  await expect(zapisz).toBeEnabled({ timeout: 30_000 });
  await zapisz.click();
  await okno.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click({ timeout: 60_000 });
  await expect.poll(async () => (await wizyty(page, id)).find(row => row.visitId === visitId), { timeout: 60_000 })
    .toEqual({ visitId, rev: 0, height: 160.4, weight: 47.6, dawny: '2025-12-20' });
  expect(await wizyty(page, id)).toHaveLength(2);
});

test('korekta wizyty zmienionej w drugim oknie: wpis zostaje na ekranie po każdym odświeżeniu i nie nadpisuje nowszej wersji', async ({ page, context }) => {
  const { id, visitId } = await wpis(page, 'restore');
  await wDrugimOknie(page, context, async okno => {
    await openPatientOverview(okno, id);
    await openVisitAnalysis(okno, 'restore');
    await fillMeasurement(okno, { height: '158', weight: '46.5' });
    await (await przycisk(okno)).click();
    await expect.poll(async () => (await wizyty(okno, id))[0].weight, { timeout: 60_000 }).toBe(46.5);
  });
  const nowsza = await wizyty(page, id);
  for (const powod of [
    'Zapis wizyty uległ zmianie. Otwórz aktualną wersję z historii przed edycją. W szkicu 47,6 kg i 160,4 cm, w historii 46,5 kg i 158 cm.',
    'Nie wznowiono otwartej wizyty.',
  ]) {
    await odswiez(page, id);
    await expect(page.locator('#vildaDymek')).toHaveText(powod + ' ' + NIE_ZAPISZESZ);
    await expect(page.locator('#weight')).toBeVisible();
    await expect(page.locator('#weight')).toHaveValue('47.6');
    await expect(page.locator('#height')).toHaveValue('160.4');
    await expect(await przycisk(page)).toBeDisabled();
    expect(await stan(page, id)).toMatchObject({ mode: 'browse', requiresLatest: true });
    expect((await page.evaluate(() => window.VildaDataImportExport.saveUserDataWithReceipt())).saved).toBe(false);
    expect(await wizyty(page, id)).toEqual(nowsza);
  }
  expect(nowsza).toEqual([expect.objectContaining({ visitId, rev: 1, height: 158, weight: 46.5 })]);
});

// Bez powłoki app.html ta strona podmienia dane wczytane do formularza na najnowszą wizytę (vilda_baseline_pacjenta.js).
async function poprawDzienNaKlirensie(page, id, przedKorekta) {
  await page.goto('/kalkulator-klirens.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaSaveStatusIndicator?.getCurrentDecision().ready);
  await przedKorekta?.();
  await page.clock.setSystemTime(new Date(await page.evaluate(() => Date.now()) + 60_000));
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  await page.locator(`.vilda-patient-database .pt-row[data-patient-id="${id}"] .pt-row-open`).click();
  await wybierzZakladkeKarty(page, 'timeline');
  await czekajNaHistorie(page);
  const akcje = page.getByRole('button', { name: 'Akcje dla pomiaru', exact: true });
  await akcje.locator('..').filter({ hasText: '155' }).getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await page.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Edytuj', exact: true }).click();
  const korekta = page.locator('.vilda-quick-measure-overlay');
  await korekta.locator('input[type=date]').fill('2025-12-20');
  await korekta.getByRole('button', { name: 'Zapisz korektę', exact: true }).click();
  await expect(korekta).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.lastLoadedData.advanced.data.measurements.find(row => row.height === 155).dateISO)).toBe('2025-12-20');
  return wizyty(page, id);
}
async function wpisTylkoDoOdczytu(page, id, zapisane) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await readyForPatient(page);
  await expect(page.locator('#vildaDymek')).toHaveText('Zapis wizyty uległ zmianie. Otwórz aktualną wersję z historii przed edycją. ' + NIE_ZAPISZESZ);
  await expect(page.locator('#weight')).toHaveValue('47.6');
  await expect(page.locator('#height')).toHaveValue('160.4');
  await expect(await przycisk(page)).toBeDisabled();
  expect(await wizyty(page, id)).toEqual(zapisane);
}

test('dzień poprawiony w Karcie na osobnej stronie „Klirens”: po powrocie na Start zapis nowej wizyty go nie cofa', async ({ page }) => {
  const { id } = await wpis(page, 'new');
  const poprawiona = await poprawDzienNaKlirensie(page, id);
  expect(poprawiona).toEqual([expect.objectContaining({ rev: 1, height: 158, weight: 46, dawny: '2025-12-20' })]);
  await wpisTylkoDoOdczytu(page, id, poprawiona);
});

test('strona „Klirens” wczytała nowszą wizytę z drugiego okna: zapis nie cofa jej, choć wizyta źródłowa się nie zmieniła', async ({ page, context }) => {
  const { id } = await wpis(page, 'new');
  const zapisane = await poprawDzienNaKlirensie(page, id, () => wDrugimOknie(page, context, async okno => {
    await openPatientOverview(okno, id);
    await openVisitAnalysis(okno, 'new');
    await fillMeasurement(okno, { height: '160', weight: '47' });
    await (await przycisk(okno)).click();
    await expect.poll(async () => (await wizyty(okno, id)).length, { timeout: 60_000 }).toBe(2);
  }));
  // Wizyta źródłowa (158 cm, 46 kg) jest bez zmian, a dane wczytane do formularza należą już do nowszej wizyty.
  expect(zapisane).toEqual([
    expect.objectContaining({ rev: 1, height: 160, weight: 47, dawny: '2025-12-20' }),
    expect.objectContaining({ rev: 0, height: 158, weight: 46, dawny: '2025-12-17' }),
  ]);
  expect(await page.evaluate(() => window.lastLoadedData.visit.visitId)).toBe(zapisane[0].visitId);
  await wpisTylkoDoOdczytu(page, id, zapisane);
});
