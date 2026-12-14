import { expect, test } from '@playwright/test';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { przejdzDoJednostek } from '../support/historia-okien-startu.mjs';
import { wrocNaStart } from '../support/start-otwarta-karta.mjs';

test('telefon po powrocie z Jednostek laboratoryjnych pozwala wznowić tę samą wizytę ze Startu', async ({ page }) => {
  test.setTimeout(180_000);
  const { frame: start, ids } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const pacjent = page.locator('#vildaHeaderSaveStatus [data-header-patient-line]');
  await expect(pacjent).toContainText('Antoni');
  await runCardAction(start, 'start');
  const wizyta = () => start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  await expect.poll(wizyta, { timeout: 30_000 }).toMatchObject({ mode: 'new', busy: false });
  const szkic = await wizyta();
  expect(szkic.visitId).toBeTruthy();
  await wrocNaStart(start, ids.a, szkic);
  await przejdzDoJednostek(page);
  const panel = await wrocNaStart(start, ids.a, szkic);
  await expect(pacjent).toContainText('Antoni');
  await panel.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(start.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'analysis');
  await expect.poll(wizyta, { timeout: 30_000 }).toEqual(szkic);
});
