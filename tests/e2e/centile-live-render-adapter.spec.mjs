import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

async function open(page) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.buildPalczewskaExtendedCanvases && window.VildaPublicationCreator?.computeSnapshotLayout);
  if (!await page.evaluate(() => Boolean(window.VildaCentileLiveRender))) await page.addScriptTag({ url: '/vilda_centile_live_render.js' });
  await page.evaluate(() => document.fonts.ready);
}

// Entirely fictional growth data. Every reference calculation is performed by
// the actual loaded production generators and clinical APIs.
const fixture = {
  sex: 'M', ageMonths: 158, exactAgeMonths: 158.2, currentHeight: null, currentWeight: null,
  professionalMode: true, source: 'OLAF',
  measurements: [
    { ageMonths: 84, height: 123.6, weight: 23.9 },
    { ageMonths: 96, height: 129.4, weight: 26.8 },
    { ageMonths: 108, height: 135, weight: 29.9 },
    { ageMonths: 120, height: 141, weight: 33 },
    { ageMonths: 132, height: 146.5, weight: 36.5 },
    { ageMonths: 144, height: 152.2, weight: 40 },
    { ageMonths: 152, height: 156, weight: 43 },
  ],
  advanced: { motherHeight: 165, fatherHeight: 180, targetHeight: 179 },
  chartCreatorData: { growth: { version: 1, shared: { a120: { txt: 'Kontrola' } },
    layout: { height: { a120: { frame: { ageMonths: 117, value: 121 } } }, weight: {} },
    free: { height: [{ id: 1, ageMonths: 152, value: 156, txt: 'Notatka', arrow: true,
      frame: { ageMonths: 171, value: 139 } }, { id: 2, br: 1, a1: 96, a2: 144, txt: 'Obserwacja' }], weight: [] } } },
};

test('explicit snapshot draws history/annotations and probe without reading patient globals or changing Creator caches', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(snapshot => {
    const pc = window.VildaPublicationCreator;
    const before = JSON.stringify(snapshot);
    const sentinels = { height: { sentinel: 'height' }, weight: { sentinel: 'weight' } };
    Object.assign(pc._geomStore, sentinels);
    pc._geomByContext.olaf = { height: sentinels.height };
    const contextIdentity = pc._geomByContext.olaf;
    const descriptors = new Map();
    for (const key of ['advancedGrowthData', 'basicGrowthData', 'chartCreatorData']) {
      descriptors.set(key, Object.getOwnPropertyDescriptor(window, key));
      Object.defineProperty(window, key, { configurable: true, get() { throw Error(`Stale patient read: ${key}`); }, set() { throw Error(`Patient mutation: ${key}`); } });
    }
    let output;
    try {
      output = window.VildaCentileLiveRender.render(snapshot);
      const interpolated = output.height.probe(126);
      const expected = window.getCentilePercentileStatsForSource(interpolated.value, 'M', 126, 'HT', 'OLAF');
      return { status: output.status, count: output.height.points.length, annotations: output.height.annotations.length,
        plot: output.height.plot, mph: output.height.mph, interpolated, expected,
        noExtrapolation: output.height.probe(153), unchanged: JSON.stringify(snapshot) === before,
        cacheUnchanged: pc._geomStore.height === sentinels.height && pc._geomStore.weight === sentinels.weight
          && pc._geomByContext.olaf === contextIdentity && contextIdentity.height === sentinels.height,
        dimensions: [output.height.width, output.height.height], bounds: output.height.contentBounds };
    } finally {
      for (const [key, descriptor] of descriptors) {
        if (descriptor) Object.defineProperty(window, key, descriptor); else delete window[key];
      }
    }
  }, fixture);
  expect(result.status).toBe('ready');
  expect(result.count).toBe(7);
  expect(result.annotations).toBe(3);
  expect(result.unchanged).toBe(true);
  expect(result.cacheUnchanged).toBe(true);
  expect(result.interpolated.value).toBeCloseTo(143.75, 8);
  expect(result.interpolated.percentile).toBe(result.expected.percentile);
  expect(result.interpolated.exact).toBe(false);
  expect(result.noExtrapolation).toBeNull();
  expect(result.mph.value).toBe(179);
  expect(result.mph.ageMonths).toBe(216);
  expect(result.bounds.x + result.bounds.width).toBeLessThanOrEqual(result.dimensions[0]);
  expect(result.bounds.y + result.bounds.height).toBeLessThanOrEqual(result.dimensions[1]);
});

test('MPH uses current explicit parents, matches the legacy API and clears when either parent is absent', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(snapshot => {
    const mother = document.getElementById('advMotherHeight');
    const father = document.getElementById('advFatherHeight');
    mother.value = '165'; father.value = '180';
    const legacy = window.advGrowthBuildTargetHeightForReport('M');
    const explicit = window.VildaAdvancedGrowth.advGrowthBuildTargetHeightForReport('M', { motherHeight: 165, fatherHeight: 180 });
    const stale = window.VildaCentileLiveRender.render({ ...snapshot, advanced: { motherHeight: 165, fatherHeight: 180, targetHeight: 190 } });
    const missing = window.VildaCentileLiveRender.render({ ...snapshot, advanced: { motherHeight: 165, fatherHeight: null, targetHeight: 190 } });
    return { legacy, explicit, stale: stale.height.mph?.value, missing: missing.height.mph,
      noMother: window.VildaAdvancedGrowth.advGrowthBuildTargetHeightForReport('M', { motherHeight: null, fatherHeight: 180 }),
      noFather: window.VildaAdvancedGrowth.advGrowthBuildTargetHeightForReport('M', { motherHeight: 165, fatherHeight: null }) };
  }, fixture);
  expect(result.legacy).toBe(179);
  expect(result.explicit).toBe(result.legacy);
  expect(result.stale).toBe(179);
  expect(result.missing).toBeNull();
  expect(result.noMother).toBeNull();
  expect(result.noFather).toBeNull();
});

