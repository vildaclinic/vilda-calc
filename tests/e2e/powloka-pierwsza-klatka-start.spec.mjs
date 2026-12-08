import { expect, test } from '@playwright/test';
import { FICTIONAL_VAULT_PASSWORD, createFictionalAccount, createFictionalVault, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';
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

// Sample each rendering opportunity while the same readiness check that the
// shell uses is pending. The opaque loading surface can pass pointer events
// through, so test visible pixels and interaction independently.
async function holdReturn(page) {
  return page.evaluateHandle(() => {
    const pane = document.querySelector('iframe.app-pane[title="Start"]');
    const win = pane.contentWindow, api = win.VildaDataImportExport;
    const original = api.isMainSessionRestorePending;
    const probe = {frames:0,restoreChecks:0,exposed:[]};
    api.isMainSessionRestorePending = function(...args) {
      if (location.hash === '#/start') { probe.restoreChecks++; return true; }
      return original.apply(this,args);
    };
    let animation;
    function sample() {
      if (location.hash === '#/start') {
        probe.frames++;
        const box = pane.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 3;
        const paneStyle = getComputedStyle(pane), loader = document.getElementById('appShellSkeleton');
        const cover = loader.getBoundingClientRect(), style = getComputedStyle(loader);
        const opaque = style.visibility === 'visible' && style.opacity === '1' && style.backgroundColor.startsWith('rgb(') &&
          Number(style.zIndex) > (Number(paneStyle.zIndex) || 0) && cover.left <= x && x < cover.right && cover.top <= y && y < cover.bottom;
        const painted = box.width > 0 && box.height > 0 && paneStyle.visibility === 'visible' && paneStyle.opacity !== '0' && !opaque;
        const interactive = !pane.inert && document.elementFromPoint(x,y) === pane;
        if (painted || interactive) {
          const view = pane.contentDocument.querySelector('[data-vhome-screen]')?.dataset.vhomeScreen || 'form';
          if (!probe.exposed.includes(view)) probe.exposed.push(view);
        }
      }
      animation = requestAnimationFrame(sample);
    }
    animation = requestAnimationFrame(sample);
    return {probe,release() {
      cancelAnimationFrame(animation);
      api.isMainSessionRestorePending = original;
      win.document.dispatchEvent(new win.CustomEvent('vilda:main-session-restored'));
    }};
  });
}

async function explicitStart(page, heading, {requiresRestore}) {
  await expect(heading).toBeVisible({timeout:30_000});
  const route = requiresRestore ? ['docpro.html','DocPro'] : ['terminarz.html','Terminarz'];
  await menuLink(page,route[0]);
  await shellFrame(page,route[1]);
  const gate = await holdReturn(page);
  let exposed;
  try {
    await menuLink(page,'index.html');
    await expect.poll(() => gate.evaluate(value => value.probe.frames)).toBeGreaterThanOrEqual(3);
    if (requiresRestore) await expect.poll(() => gate.evaluate(value => value.probe.restoreChecks)).toBeGreaterThan(0);
    exposed = await gate.evaluate(value => value.probe.exposed);
  } finally { await gate.evaluate(value => value.release()); await gate.dispose(); }
  expect.soft(exposed.filter(view => view !== 'start')).toEqual([]);
  if (!requiresRestore) expect.soft(exposed).toContain('start');
  const frame = page.frameLocator('iframe[title="Start"]');
  await expect(frame.getByRole('heading',{name:'Rozpocznij pracę'})).toBeVisible({timeout:30_000});
  await frame.locator('[data-entry="office"]').click({trial:true});
}

test('Desktopowy Start pomija poprzedni widok przed pierwszą klatką, Wstecz przywraca Gabinet', async ({page,context,baseURL}) => {
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, route => route.abort());
  const {frame} = await createFictionalVault(page,{shell:true,waitForAccountReadyBeforeReload:true});
  await useSavedFixturePlan(page,frame);
  const launcher = frame.locator('#vhomeGabinetStart [data-entry="office"]');
  const office = frame.getByRole('heading',{name:'Gabinet',exact:true});
  await launcher.click();
  await expect(office).toBeVisible();
  await menuLink(page,'terminarz.html');
  await shellFrame(page,'Terminarz');
  await page.goBack();
  await expect(page).toHaveURL(/#\/start$/);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect(office).toBeVisible();
  await explicitStart(page,office,{requiresRestore:false});
  await launcher.click();
  await readyForPatient(frame);
  await frame.getByRole('searchbox').fill('Antoni');
  await frame.locator('#vgs-results').getByRole('button',{name:'Fikcyjny Antoni',exact:true}).click();
  const chart = frame.locator('#vhomeGabinetHeader h1');
  await expect(chart).toContainText('Antoni',{timeout:45_000});
  await explicitStart(page,chart,{requiresRestore:true});

});

test('Przy zimnym błędzie Start nadal można użyć menu powłoki i ponowić wczytanie', async ({page,context,baseURL}) => {
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, route => route.abort());
  const account = await createFictionalAccount(page);
  const userId = await account.evaluate(() => window.VildaVault.getCurrentUser().userId);
  await page.goto('/tests/fixtures/service-worker-runner.html'); // Leave the previous document before creating the cold shell.
  const homeScript = url => url.pathname.endsWith('/vilda_home_gabinet.js');
  let failures = 0;
  await page.route(homeScript,route => { failures++; return route.abort('failed'); });
  await page.goto('/app.html#/terminarz',{waitUntil:'domcontentloaded'});
  // The cold shell starts locked: the same account signs in again (#1217).
  await unlockFictionalAccount(page,FICTIONAL_VAULT_PASSWORD,userId);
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
