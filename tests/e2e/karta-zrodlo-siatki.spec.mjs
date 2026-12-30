// P-KARTA-ZRODLO: Karta liczy wzrost, masę i siatki na źródle (OLAF / WHO / Palczewska) z wizyty swojego pacjenta, a nie na źródle pacjenta
// wczytanego na stronie. Dwóch chłopców z tymi samymi pomiarami i różną siatką. Reguły bez przeglądarki:
// tests/unit/karta-zrodlo-siatki.test.mjs. Sejf efemeryczny, osoby i pomiary WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { CHWILA } from '../support/otylosc-sekcja.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);

const OLAF = { wzrost: '18. centyl', waga: '46. centyl', medianaWzrost: 124.6, medianaMasa: 24.4, punkt: [18, 46] };
const WHO = { wzrost: '37. centyl', waga: '63. centyl', medianaWzrost: 121.7, medianaMasa: 22.9, punkt: [37, 63] };
function chlopiec(firstName, dataSource) {
  const name = `Fikcyjny ${firstName}`;
  return { version: 1, name, user: { lastName: 'Fikcyjny', firstName, sex: 'M', age: 7, ageMonths: 0, height: 120, weight: 24 }, zscore: { resultsMode: true, dataSource },
    advanced: { name, data: { name, sex: 'M', currentAgeMonths: 84, currentHeight: 120, currentWeight: 24, measurements: [{ ageMonths: 72, height: 114, weight: 21 }] } } };
}
const DWAJ = { a: chlopiec('Adam-Olaf', 'OLAF'), b: chlopiec('Bogdan-Who', 'WHO') };

async function bezSieci(page) {
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => {
    window.__schowek = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__schowek.push(String(t)); },
      write: async (lista) => { for (const x of lista) window.__schowek.push(await (await x.getType('text/plain')).text()); } } });
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
}

async function sprawdzKarte(page, id, oczekiwane) {
  await page.evaluate((pid) => window.VildaAuthUI.showPatientCard(pid, null, null, { activeTab: 'antro' }), id);
  const karta = page.locator('.vilda-auth-patient-card');
  const kafel = (nazwa) => karta.locator('.vilda-patient-stat').filter({ has: page.locator('.vilda-patient-stat-label', { hasText: new RegExp(`^${nazwa}`) }) }).first();
  await expect(kafel('Wzrost')).toContainText(oczekiwane.wzrost);
  await expect(kafel('(Waga|Masa)')).toContainText(oczekiwane.waga);
  await page.evaluate(() => { window.__schowek.length = 0; });
  await karta.locator('.vilda-copy-summary-btn').click();
  await expect.poll(() => page.evaluate(() => window.__schowek.at(-1) || '')).toContain('120');
  const schowek = await page.evaluate(() => window.__schowek.at(-1));
  for (const c of oczekiwane.punkt) expect(schowek).toContain(`${c} centyl`);
  await karta.locator('.vilda-patient-tab[data-tab="traj"]').click();
  // Linie i punkt pod palcem czytane po narysowaniu Karty, gdy strona ma już z powrotem siatkę swojego pacjenta.
  const siatki = () => karta.evaluate((k) => {
    const s = Object.fromEntries([...k.querySelectorAll('.vilda-siatka-charts svg')].filter((x) => x._vildaScale).map((x) => [x._vildaScale.metric, x._vildaScale]));
    return s.height && s.weight ? [+s.height.lmsAt(84)[1].toFixed(1), +s.weight.lmsAt(84)[1].toFixed(1), Math.round(s.height.tabStatsAt(84, 120).percentile), Math.round(s.weight.tabStatsAt(84, 24).percentile)] : null;
  });
  await expect.poll(siatki).toEqual([oczekiwane.medianaWzrost, oczekiwane.medianaMasa, ...oczekiwane.punkt]);
}

for (const [wczytany, siatka] of [['a', 'OLAF'], ['b', 'WHO']]) {
  test(`DocPro, wczytany pacjent z siatką ${siatka}: Karta każdego z dwóch chłopców na jego własnej siatce`, async ({ page }) => {
    await bezSieci(page);
    const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, DWAJ);
    await openPatientOverview(frame, ids[wczytany]);
    await page.goto('/docpro.html');
    await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
    await expect.poll(() => page.evaluate(() => window.bmiSource)).toBe(siatka);
    await sprawdzKarte(page, ids.a, OLAF);
    await sprawdzKarte(page, ids.b, WHO);
    expect(await page.evaluate(() => window.bmiSource), 'Karta nie zmienia siatki strony').toBe(siatka);
  });
}

test('Klirens bez wczytanego pacjenta: Karta pacjenta z siatką WHO na siatce WHO', async ({ page }) => {
  await bezSieci(page);
  const { ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, DWAJ);
  await page.goto('/kalkulator-klirens.html');
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await sprawdzKarte(page, ids.b, WHO);
  await sprawdzKarte(page, ids.a, OLAF);
});
