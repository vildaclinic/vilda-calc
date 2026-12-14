import { expect, test } from '@playwright/test';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

// P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-07): choosing another person
// while a visit is open always asks to end that visit, in one dialog. Read-only
// browsing switches without a question. Only fictional patients are used.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

const title = { clean: 'Najpierw zakończ otwartą wizytę', dirty: 'Zakończ wizytę, zanim otworzysz innego pacjenta' };

async function backToGabinet(start) {
  await start.locator('#vhomeGabinetHeader [data-start]').click();
  await expect(start.locator('#vhomeGabinetStart')).toBeVisible();
}

async function savedVisits(start, patientId) {
  return start.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots
    .map(({ snapshotId, rev, payload }) => ({ snapshotId, rev, visitId: payload.visit.visitId })), patientId);
}

async function pickFromGabinet(start, firstName) {
  const office = start.locator('#vhomeGabinetStart');
  const search = office.getByRole('searchbox');
  const entry = office.locator('[data-entry="office"]');
  await expect(entry.or(search).filter({ visible: true })).toBeVisible();
  if (await entry.isVisible()) await entry.click();
  await search.fill(firstName);
  await office.locator('#vgs-results').getByRole('button', { name: new RegExp(firstName) }).click();
}

async function openEditedVisit(start) {
  const header = start.locator('#vhomeGabinetHeader');
  await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
  await start.locator('#vhomeVisitHistory').getByRole('button', { name: 'Otwórz podgląd wizyty' }).click();
  await start.locator('#vhomeVisitDetail').getByRole('button', { name: 'Edytuj wizytę' }).click();
  await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeVisible();
}

test('a saved open visit is ended explicitly before another patient opens', async ({ page }) => {
  const { frame: start, ids } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  await openEditedVisit(start);
  const working = await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  expect(working.mode).toBe('edit');
  expect(working.openedAtISO).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  const beforeA = await savedVisits(start, ids.a), beforeB = await savedVisits(start, ids.b);

  await backToGabinet(start);
  await pickFromGabinet(start, 'Beata');
  const dialog = start.getByRole('dialog', { name: title.clean, exact: true });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog.locator('.vug-card').first()).toContainText('Teraz otwarta');
  await expect(dialog.locator('.vug-card').first()).toContainText('Antoni');
  await expect(dialog.locator('.vug-pill')).toHaveText('Zapisano');
  await expect(dialog.locator('.vug-card').last()).toContainText('Otworzysz');
  await expect(dialog.locator('.vug-card').last()).toContainText('Beata');
  await expect(dialog).toContainText('Wizyta jest zapisana i zostanie w historii pacjenta.');

  // Cancel keeps the visit open and nothing is written.
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
  expect(await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a)).toEqual(working);

  await pickFromGabinet(start, 'Beata');
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await dialog.getByRole('button', { name: 'Zakończ wizytę i przejdź', exact: true }).click();
  await expect(start.locator('#vhomeGabinetHeader').getByRole('heading', { name: /Beata/ })).toBeVisible({ timeout: 15_000 });
  expect(await start.evaluate(id => ({
    selected: sessionStorage.getItem('vildaCurrentPatientId'), mode: window.VildaHomeEncounter.state(id).mode
  }), ids.b)).toEqual({ selected: ids.b, mode: 'browse' });
  expect(await savedVisits(start, ids.a)).toEqual(beforeA);
  expect(await savedVisits(start, ids.b)).toEqual(beforeB);
});

test('an empty new visit is closed as a draft and „Wróć do wizyty” returns to it', async ({ page }) => {
  const { frame: start, ids } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const header = start.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeVisible();
  const working = await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  expect(working.mode).toBe('new');
  const beforeA = await savedVisits(start, ids.a);

  await backToGabinet(start);
  await pickFromGabinet(start, 'Beata');
  const dialog = start.getByRole('dialog', { name: title.clean, exact: true });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog.locator('.vug-pill')).toHaveText('Pusty szkic');
  await dialog.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(start.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'analysis');
  await expect(header.getByRole('heading', { name: /Antoni/ })).toBeVisible();
  expect(await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a)).toEqual(working);

  await backToGabinet(start);
  await pickFromGabinet(start, 'Beata');
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await dialog.getByRole('button', { name: 'Zamknij szkic i przejdź', exact: true }).click();
  await expect(header.getByRole('heading', { name: /Beata/ })).toBeVisible({ timeout: 15_000 });
  // The empty draft created no visit.
  expect(await savedVisits(start, ids.a)).toEqual(beforeA);
});

test('read-only browsing switches patients without a question', async ({ page }) => {
  const { frame: start, ids } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  expect((await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a)).mode).toBe('browse');
  await backToGabinet(start);
  await pickFromGabinet(start, 'Beata');
  await expect(start.locator('#vhomeGabinetHeader').getByRole('heading', { name: /Beata/ })).toBeVisible({ timeout: 15_000 });
  await expect(start.locator('.vug-backdrop')).toHaveCount(0);
});

test('Szybka ścieżka asks to end the open visit first', async ({ page }) => {
  const { frame: start, ids } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  await openEditedVisit(start);
  await backToGabinet(start);
  await start.locator('#gbEntryHeader').getByRole('button', { name: 'Start' }).click();
  const launch = start.locator('#vhomeGabinetStart');
  await expect(launch.locator('[data-entry="rapid"]')).toBeVisible();
  await launch.locator('[data-entry="rapid"]').click();
  const dialog = start.getByRole('dialog', { name: title.clean, exact: true });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog.locator('.vug-card').last()).toContainText('Szybka ścieżka');
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect((await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a)).mode).toBe('edit');
});

async function toLaunch(start) {
  await backToGabinet(start);
  await start.locator('#gbEntryHeader').getByRole('button', { name: 'Start' }).click();
  await expect(start.locator('#vhomeGabinetStart [data-entry="rapid"]')).toBeVisible();
}

async function headerPatient(start) {
  return start.evaluate(() => {
    const p = window.VildaHomeGabinet.getHeaderPatient();
    return { name: p.firstName + ' ' + p.lastName, short: p.firstName + ' ' + p.lastName[0] + '.',
      meta: p.ageLabel + ' · ur. ' + p.dobISO.split('-').reverse().join('.') };
  });
}

// The visit header is painted before rememberEncounter finishes. Compare
// complete states at both ends, including the selected PID and busy flag.
async function settledNewVisit(start, id) {
  await start.waitForFunction(id => {
    const current = window.VildaHomeEncounter.state(id);
    return sessionStorage.getItem('vildaCurrentPatientId') === id && current.mode === 'new' && current.visitId && !current.busy;
  }, id);
  return start.evaluate(id => window.VildaHomeEncounter.state(id), id);
}

test('Start keeps the open chart and the visit in progress in view (T1/E1/E2)', async ({ page }) => {
  const { frame: start, ids } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const expected = await headerPatient(start);
  // Desktop: age and birth date under the name in the sidebar (E1/E2).
  await expect(page.locator('aside.sidebar-v2 [data-menu-patient-meta]')).toHaveText(expected.meta);

  await toLaunch(start);
  const card = start.locator('#vhomeGabinetStart .vgs-open-card');
  await expect(card).toBeVisible();
  await expect(card.locator('.vgs-open-kicker')).toHaveText('Otwarta karta');
  await expect(card.locator('.vgs-open-pill')).toHaveText('Tylko odczyt');
  await expect(card.locator('.vgs-open-name')).toHaveText(expected.name);
  await expect(card.locator('.vgs-open-meta')).toHaveText(expected.meta);
  await expect(card.locator('.vgs-open-line')).toHaveText(/^Ostatnia wizyta \d{2}\.\d{2}\.\d{4}$/);
  await card.getByRole('button', { name: 'Otwórz kartę', exact: true }).click();
  const header = start.locator('#vhomeGabinetHeader');
  await expect(header.getByRole('heading', { name: /Antoni/ })).toBeVisible();
  await expect(card).toBeHidden();

  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  const working = await settledNewVisit(start, ids.a);
  await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeVisible();
  await toLaunch(start);
  await expect(card.locator('.vgs-open-kicker')).toHaveText('Wizyta w toku');
  await expect(card.locator('.vgs-open-pill')).toHaveText('Pusty szkic');
  await expect(card.locator('.vgs-open-line')).toHaveText(/^Nowa wizyta \d{2}\.\d{2}\.\d{4} · otwarta od \d{2}:\d{2}$/);
  // An empty draft cannot be finished, exactly as in the visit header.
  await expect(card.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeDisabled();
  await expect(card.locator('.vgs-open-note')).toHaveText('Uzupełnij dane nowej wizyty przed zapisem.');
  await card.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(start.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'analysis');
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
  expect(await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a)).toEqual(working);
});

test('registering another person keeps the open visit waiting in the background (T5)', async ({ page }) => {
  const { frame: start, ids } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const expected = await headerPatient(start);
  const header = start.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  const working = await settledNewVisit(start, ids.a);
  await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeVisible();
  await toLaunch(start);
  await start.locator('#vhomeGabinetStart [data-entry="new"]').click();
  const registration = start.locator('#vhomeGabinetRegistration');
  await expect(registration.getByRole('heading', { name: 'Dodaj pacjenta', exact: true })).toBeVisible();
  const strip = registration.locator('[data-registration-parked]');
  await expect(strip).toBeVisible();
  await expect(strip.locator('.gb-parked-copy strong')).toHaveText('Wizyta czeka w tle');
  await expect(strip.locator('.gb-parked-copy span')).toHaveText(new RegExp('^' + expected.short.replace('.', '\\.') + ' · \\d{2}\\.\\d{2}\\.\\d{4}$'));
  await expect(strip.locator('.gb-parked-note')).toHaveText(`Po założeniu kartoteki zapytamy, czy zakończyć otwartą wizytę (${expected.short}).`);
  await strip.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(registration).toBeHidden();
  await expect(start.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'analysis');
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
  expect(await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a)).toEqual(working);
});
