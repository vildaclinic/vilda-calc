import { expect, test } from '@playwright/test';
import { createFictionalAccount, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers:'block' });
test.setTimeout(180_000);

async function menuLink(page, href) {
  const menu = await visibleChromeMenu(page);
  const link = menu.locator(`a[href="${href}"]`).first();
  if (!await link.isVisible()) await menu.locator('.chrome-menu-calculators-toggle').click();
  await link.click();
}

async function paintedMarker(page) {
  const image = await page.screenshot({scale:'css'});
  return page.evaluate(async base64 => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64),c => c.charCodeAt(0))],{type:'image/png'}));
    const {width,height} = bitmap;
    const canvas = new OffscreenCanvas(width,height).getContext('2d');
    canvas.drawImage(bitmap,0,0);
    bitmap.close();
    const {data} = canvas.getImageData(0,0,width,height);
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const i = 4 * (y * width + x);
      if (data[i] === 17 && data[i + 1] === 223 && data[i + 2] === 105) return {x,y};
    }
    return null;
  },image.toString('base64'));
}

test('Przy zimnym błędzie Start nadal można użyć menu powłoki i ponowić wczytanie', async ({page,context,baseURL}) => {
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, route => route.abort());
  await createFictionalAccount(page);
  await page.goto('/tests/fixtures/service-worker-runner.html'); // Leave the previous document before creating the cold shell.
  const homeScript = url => url.pathname.endsWith('/vilda_home_gabinet.js');
  let failures = 0;
  await page.route(homeScript,route => { failures++; return route.abort('failed'); });
  await page.goto('/app.html#/terminarz',{waitUntil:'domcontentloaded'});
  const calendar = await shellFrame(page,'Terminarz');
  // Start preloads while the user is in the calendar. Its freshly restored
  // verifier must also select the fixture's local entitled plan.
  const start = await shellFrame(page);
  await useSavedFixturePlan(page,calendar,start);
  await start.evaluate(() => {
    const marker = document.createElement('span');
    marker.setAttribute('aria-hidden','true');
    marker.style.cssText = 'position:fixed;left:45vw;top:24vh;width:12px;height:12px;z-index:2147483647;background:rgb(17,223,105);pointer-events:none';
    document.body.append(marker);
  });
  await menuLink(page,'index.html');
  await expect.poll(() => failures).toBeGreaterThan(0);
  const retry = page.getByRole('button',{name:'Spróbuj ponownie',exact:true});
  const nativeFormHit = await page.evaluate(async () => {
    await new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
    const pane = document.querySelector('iframe[title="Start"]');
    const rect = pane.getBoundingClientRect();
    return document.elementFromPoint(rect.left + rect.width * .45 + 5,rect.top + rect.height * .24 + 5) === pane && !pane.inert;
  });
  expect({painted:Boolean(await paintedMarker(page)),nativeFormHit}).toEqual({painted:false,nativeFormHit:false});
  await expect(retry).toBeVisible({timeout:30_000});
  await menuLink(page,'terminarz.html');
  await expect(page.locator('iframe.app-pane[title="Terminarz"]')).toBeVisible();
  await expect(retry).toBeHidden();
  await page.unroute(homeScript);
  await menuLink(page,'index.html'); // The failed Start document still needs a reload.
  await retry.click({timeout:30_000});
  await start.waitForFunction(() => window.VildaHomeGabinet && window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked());
  await useSavedFixturePlan(start);
  const launcher = page.frameLocator('iframe[title="Start"]').locator('[data-entry="office"]');
  await expect(launcher).toBeVisible({timeout:30_000});
  await launcher.click();
  await expect(page.frameLocator('iframe[title="Start"]').getByRole('heading',{name:'Gabinet',exact:true})).toBeVisible();
  await menuLink(page,'index.html');
  await readyForPatient(start);
  await start.locator('[data-entry="rapid"]').click();
  const draft = start.locator('#firstName');
  await draft.fill('Fikcyjna');
  let declined;
  page.once('dialog', async confirmation => {
    declined = confirmation.message();
    await confirmation.dismiss();
  });
  await menuLink(page,'index.html');
  expect(declined).toContain('odrzucić niezapisane dane');
  await expect(draft).toHaveValue('Fikcyjna');
  await draft.click({trial:true});
});
