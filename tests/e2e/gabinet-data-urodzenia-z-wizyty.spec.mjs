import { expect, test } from '@playwright/test';
import { fictionalPatient } from '../support/centile-live-fixture.mjs';
import { createWorkspacePatient } from '../support/gabinet-patient-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';

test.setTimeout(180_000);

test('Gabinet zapisuje brakującą datę urodzenia z Analizy w kartotece i wyświetla ją na kolejnej wizycie', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const patient = fictionalPatient();
  const dobISO = patient.user.dobISO, display = dobISO.split('-').reverse().join('-');
  delete patient.user.dobISO;
  const { frame, id, otherId } = await createWorkspacePatient(page, patient, { shell: true, secondPatient: true });
  const record = () => frame.evaluate(async patientId => {
    const { profile, snapshots } = await window.VildaVault.getPatient(patientId);
    return { profile, snapshots };
  }, id);

  // Po pierwszej edycji kartoteka ma własną wersję danych niezależną od najnowszej wizyty.
  await openPatientOverview(frame, id);
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await header.getByRole('button', { name: 'Opcje', exact: true }).click();
  await header.getByRole('button', { name: 'Edytuj pacjenta', exact: true }).click();
  const editor = frame.locator('.vilda-edit2');
  const guardian = 'Fikcyjna Opiekunka';
  await editor.getByPlaceholder('Imię i nazwisko opiekuna', { exact: true }).fill(guardian);
  await editor.getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  await expect(editor).toBeHidden();
  await expect.poll(async () => (await record()).profile.data.guardian?.name).toBe(guardian);
  const before = await record();
  expect(before.profile.status).toBe('ready');
  expect(before.profile.data.user.dobISO).toBeUndefined();
  expect(before.snapshots).toHaveLength(1);

  const dob = frame.locator('#dobInput');
  async function enterDate() {
    await openVisitAnalysis(frame, 'new');
    await expect(dob).toHaveValue('');
    await dob.fill(display);
    await dob.press('Tab');
  }

  // Przejście do innego pacjenta z odrzuceniem szkicu nie uzupełnia kartoteki.
  await enterDate();
  await openPatientOverview(frame, otherId);
  expect(await record()).toEqual(before);
  await openPatientOverview(frame, id);
  await enterDate();
  await frame.locator('#height').fill('161');
  await frame.locator('#weight').fill('48');
  await frame.locator('#weight').press('Tab');
  await runCardAction(frame, 'finish');
  await frame.waitForFunction(patientId => {
    const state = window.VildaHomeEncounter.state(patientId);
    return state.mode === 'browse' && !state.busy;
  }, id);

  const { profile, snapshots } = await record();
  expect(snapshots).toHaveLength(2);
  expect(snapshots[0].payload.user).toMatchObject({ dobISO, height: 161, weight: 48 });
  expect(snapshots[1]).toEqual(before.snapshots[0]);
  expect(profile.data).toEqual({ ...before.profile.data, user: { ...before.profile.data.user, dobISO } });
  expect(profile.history).toHaveLength(before.profile.history.length + 1);
  expect(profile.history).toContainEqual(expect.objectContaining({
    revisionId: profile.revisionId, parents: [before.profile.revisionId], data: profile.data,
  }));
  expect(profile.history).toEqual(expect.arrayContaining(before.profile.history));

  // Sprawdzamy kontrolki po zmianie osoby, żeby data nie mogła pozostać z poprzedniego formularza.
  await openPatientOverview(frame, otherId);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  await expect(dob).toBeVisible();
  await expect(dob).toHaveValue(display);
  await expect(dob).toHaveJSProperty('readOnly', true);
  const age = await frame.evaluate(iso => window.VildaDobAge.ageFromDobISO(iso), dobISO);
  await expect(frame.locator('#age')).toHaveValue(String(age.years));
  await expect(frame.locator('#ageMonths')).toHaveValue(String(age.ageMonths));
  expect(await record()).toEqual({ profile, snapshots });
});
