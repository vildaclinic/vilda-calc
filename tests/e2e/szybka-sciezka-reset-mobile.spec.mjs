import { expect, test } from '@playwright/test';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { sprawdzResetPoSzybkiejSciezce } from '../support/szybka-sciezka-reset.mjs';

test('Telefon po pustej Szybkiej ścieżce nie odzyskuje pacjenta z DocPro wczytanego w tle', async ({ page }) => {
  test.setTimeout(180_000);
  const { frame: start } = await prepareGabinet(page);
  for (const okno of [page, start]) {
    const odmowa = okno.locator('#consent-decline');
    if (await odmowa.isVisible()) await odmowa.click();
  }
  await start.locator('#vhomeGabinetStart [data-entry="office"]').focus();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toHaveCount(1, { timeout: 35_000 });
  await useSavedFixturePlan(await shellFrame(page, 'DocPro'));
  await sprawdzResetPoSzybkiejSciezce(start);
});
