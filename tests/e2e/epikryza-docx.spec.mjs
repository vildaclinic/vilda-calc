import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('eksport epikryzy pozwala ponowić próbę i używa przypiętego JSZip', async ({ page }) => {
  const zip = await readFile(new URL('../../jszip.min.js', import.meta.url));
  const remote = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  let available = false;
  await page.route(/\/jszip\.min\.js\?v=\d+$/, route => route.abort());
  await page.route(remote, route => available
    ? route.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: zip })
    : route.abort());
  await page.goto('/tests/fixtures/service-worker-runner.html');
  await page.evaluate(() => {
    window.VildaProAccess = { hasAccess: () => true };
    const base = document.createElement('base');
    base.href = '/';
    document.head.appendChild(base);
  });
  await page.addScriptTag({ url: '/vilda_epicrisis.js' });
  await page.addScriptTag({ url: '/vilda_epicrisis_ui.js' });
  await page.evaluate(() => window.VildaEpicrisisUI.show());
  const footer = page.locator('#epi-footer');
  for (let step = 0; step < 4; step += 1) await footer.getByRole('button', { name: /Dalej/ }).click();
  await footer.getByRole('button', { name: /Generuj epikryzę/ }).click();
  const exportButton = page.getByRole('button', { name: 'Pobierz .docx' });
  const dialog = page.waitForEvent('dialog').then(async alert => {
    const message = alert.message();
    await alert.dismiss();
    return message;
  });
  await exportButton.click();
  expect(await dialog).toContain('biblioteki do generowania .docx');
  await expect(exportButton).toBeEnabled();

  available = true;
  const downloaded = page.waitForEvent('download');
  await exportButton.click();
  expect((await downloaded).suggestedFilename()).toMatch(/\.docx$/);
  for (const script of await page.locator('script[src="' + remote + '"]').all()) {
    await expect(script).toHaveAttribute('crossorigin', 'anonymous');
    await expect(script).toHaveAttribute('integrity', /^sha384-/);
  }
});
