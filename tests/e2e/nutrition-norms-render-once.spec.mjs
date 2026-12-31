import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

async function ready(page) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaNutritionNorms && window.VildaUpdatePrep
    && window.VildaAuthUI?.isBootReady?.() && window.VildaHtml
    && window.macroPracticeGetResources?.()?.dictionary);
  await page.waitForFunction(() => !window.vildaGetNutritionNormsAfterUpdateCoalescingSnapshot().pending
    && !window.vildaGetNutritionNormsDirectRenderCoalescingSnapshot().pending);
  await page.evaluate(() => {
    // Fictional form values, with the real nutrition model and energy engines.
    for (const [id, value] of Object.entries({ age: '40', ageMonths: '0', sex: 'F', weight: '110', height: '165', palFactor: '1.6' })) {
      document.getElementById(id).value = value;
    }
    window.professionalMode = false;
    window.nutritionNormsUiState = { palSelector: '1.6', bodyMode: 'actual', includeInSummary: true };
    window.clearNutritionNormsCard();
    const proof = { commits: [], events: [] };
    window.__normsRenderProof = proof;
    const writer = window.VildaHtml.setTrustedHtml;
    window.VildaHtml.setTrustedHtml = function (element, markup, options) {
      const result = writer.apply(this, arguments);
      if (options?.context === 'nutrition-norms:card' && result) {
        proof.commits.push({ markup, serialized: element.innerHTML, firstChild: element.firstChild });
      }
      return result;
    };
    window.addEventListener('nutritionNormsModelUpdated', event => {
      proof.events.push(JSON.parse(JSON.stringify(event.detail)));
    });
  });
}

async function read(page) {
  return page.evaluate(() => {
    const proof = window.__normsRenderProof;
    return {
      commits: proof.commits.length, events: proof.events,
      model: JSON.parse(JSON.stringify(window.nutritionNormsLastModel)),
      sameFirstChild: proof.commits.length > 0
        && proof.commits[0].firstChild === document.getElementById('nutritionNormsMount').firstChild,
      pending: window.vildaGetNutritionNormsAfterUpdateCoalescingSnapshot().pending,
    };
  });
}

async function hook(page, source = 'window.update') {
  await page.evaluate(async source => {
    window.nutritionNormsRenderAfterUpdate({ source });
    // The production hook owns the first callback; observe after that actual
    // browser frame, without replacing requestAnimationFrame or its scheduler.
    await new Promise(requestAnimationFrame);
  }, source);
  return read(page);
}

test('weight changed between Prep and its hook cannot reuse a stale view/model', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => window.VildaUpdatePrep.runMainUpdate());
  const before = await read(page);
  const expected = await page.evaluate(() => {
    document.getElementById('weight').value = '111';
    return window.nutritionNormsBuildCardModel(window.nutritionNormsReadBasicsFromDom(), window.nutritionNormsGetUiState());
  });
  expect(expected).not.toEqual(before.model);
  const after = await hook(page);
  expect(after.commits).toBe(2);
  expect(after.events).toHaveLength(2);
  expect(after.sameFirstChild).toBe(false);
  expect(after.model).toEqual(expected);
  expect(after.events[1]).toEqual(expected);
});

test('clear card invalidates a matching Prep view before the real hook', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => window.VildaUpdatePrep.runMainUpdate());
  const before = await read(page);
  await page.evaluate(() => window.clearNutritionNormsCard());
  const after = await hook(page);
  expect(after.commits).toBe(2);
  expect(after.events).toHaveLength(2);
  expect(after.model).toEqual(before.model);
});
