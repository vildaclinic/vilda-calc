import { expect } from '@playwright/test';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';

// Use the same directory on the landing page and in the shell. Two patients
// can have the same name, so select the directory row by its stored identity.
export async function openPatientOverview(frame, patientId) {
  const page = typeof frame.page === 'function' ? frame.page() : frame;
  const menu = await visibleChromeMenu(page);
  await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  const directory = frame.locator('.vilda-patient-database');
  await directory.locator(`.pt-row[data-patient-id="${patientId}"] .pt-row-open`).click();

  const guard = frame.getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem/ });
  const header = frame.locator('#vhomeGabinetHeader');
  await expect.poll(async () => {
    if (await guard.isVisible()) return true;
    return !(await directory.isVisible()) && await header.isVisible()
      && await frame.evaluate(id => sessionStorage.getItem('vildaCurrentPatientId') === id, patientId);
  }, { timeout: 30_000 }).toBe(true);
  if (await guard.isVisible()) await guard.getByRole('button', { name: /^Odrzuć (wpisane dane|dane|zmiany) i wczytaj/ }).click();
  await expect(directory).toBeHidden();
  await expect(header).toBeVisible();
  await expect(frame.locator('#vhomePatientOverview > .vilda-auth-card')).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
}

export async function openVisitAnalysis(frame, choice) {
  const header = frame.locator('#vhomeGabinetHeader');
  if (choice === 'new') {
    await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  } else if (choice === 'restore') {
    await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
    const history = frame.locator('#vhomeVisitHistory');
    await history.getByRole('button', { name: 'Otwórz podgląd wizyty', exact: true }).click();
    await frame.locator('#vhomeVisitDetail').getByRole('button', { name: 'Edytuj wizytę', exact: true }).click();
  } else {
    throw new Error('Nieznany sposób otwarcia wizyty: ' + choice);
  }
  await expect.poll(() => frame.evaluate(() =>
    window.VildaHomeEncounter.state(sessionStorage.getItem('vildaCurrentPatientId')).mode
  ), { timeout: 30_000 }).toBe(choice === 'new' ? 'new' : 'edit');
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(header.getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
}
