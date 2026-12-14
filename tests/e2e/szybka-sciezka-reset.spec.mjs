import { test } from '@playwright/test';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { przejdz, sprawdzResetPoSzybkiejSciezce } from '../support/szybka-sciezka-reset.mjs';

test('Pusta Szybka ścieżka czyści wcześniej otwarte DocPro także po odświeżeniu', async ({ page }) => {
  test.setTimeout(180_000);
  const { frame: start } = await prepareGabinet(page);
  await przejdz(page, 'DocPro');
  await prepareDocProUserFlow(await shellFrame(page, 'DocPro'));
  await przejdz(page, 'Start');
  await sprawdzResetPoSzybkiejSciezce(start);
});
