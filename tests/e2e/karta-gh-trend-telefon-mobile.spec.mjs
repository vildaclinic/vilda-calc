// P-GH-TREND-TELEFON (plansze TD2–TD4 makiety, decyzje właściciela TD 1–5 z 2026-12-23): zakładka „Trend dawki” karty GH
// na telefonie (320, 360, 390 px) i tablecie (820, 1024 px) — osobny wykres dawki i osobny IGF-1, tabela
// z wynikami IGF-1, nic nie nachodzi i nic nie przewija się w bok; na komputerze (1280 px) jeden wykres jak dotąd.
// Osoby i punkty są fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { chooseGhTab, GH, HEADER, NATIVE, point } from '../support/gh-punkty-karta-r3.mjs';

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.use({ ...iphone, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(180_000);

const TELEFON = [320, 360, 390], TABLET = [820, 1024], KOMPUTER = 1280;
const TREND = `${GH} .vilda-kg-trend`;
// Lek raz w tygodniu — dłuższa jednostka dawki („0,662 mg/kg/tydz”); trzecia dawka wyżej niż 100% zalecanej.
const NGENLA = [[8, 0, 25, 0.62, 212], [9, 11, 31, 0.662, 298], [10, 10, 35, 0.7, 341]].map(([lata, mies, masa, dawka, igf1], k) =>
  point(`fikc-ngenla-${k}`, k ? 'continue' : 'start', lata, mies, masa, 120 + k * 8, dawka * masa / 7, { igf1, dose: dawka, doseUnit: 'mg/kg/tydz', drug: 'Ngenla 60 mg' }));

async function otworzTrend(page, punkty, notatki = []) {
  await page.addInitScript(() => {
    window.__bledyStrony = [];
    window.addEventListener('error', event => window.__bledyStrony.push(event.message));
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const { frame } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName: 'Trend-Telefon', age: 13, height: 152, weight: 42 });
  patient.ghTherapyPoints = punkty;
  const id = await frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient);
  for (const notatka of notatki) await frame.evaluate(([patientId, n]) => window.VildaVault.savePatientNote({ patientId, ...n }), [id, notatka]);
  await openPatientOverview(frame, id);
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
  await chooseGhTab(frame, 'Trend dawki');
  return frame;
}
/** Zmienia szerokość ekranu i czeka na układ (liczbę wykresów). */
async function ustaw(page, frame, width, wykresy) {
  await page.setViewportSize({ width, height: 900 });
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
  await expect(frame.locator(`${TREND} svg`), `${width} px: liczba wykresów`).toHaveCount(wykresy);
  // rysunek ma szerokość miejsca (układ dwóch wykresów jest w skali 1:1)
  if (wykresy === 2) await expect.poll(() => frame.locator(TREND).evaluate(node => Math.abs(+node.querySelector('svg').getAttribute('width') - node.clientWidth))).toBeLessThan(1);
}
/** Napisy wykresu nachodzące na siebie, na punkty albo poza rysunkiem; przewijanie w bok. */
const pomiar = frame => frame.locator(TREND).evaluate(node => {
  const problemy = [];
  node.querySelectorAll('svg').forEach((svg, nr) => {
    const rys = svg.getBoundingClientRect();
    const napisy = [...svg.querySelectorAll('text')].map(t => ({ t: t.textContent, r: t.getBoundingClientRect(), wartosc: t.getAttribute('font-weight') === '700' }));
    napisy.forEach((a, j) => {
      if (a.wartosc) svg.querySelectorAll('circle').forEach(kolko => {
        const k = kolko.getBoundingClientRect(), x = (k.left + k.right) / 2, y = (k.top + k.bottom) / 2;
        if (x > a.r.left - 1 && x < a.r.right + 1 && y > a.r.top + 1 && y < a.r.bottom - 1) problemy.push(`${nr}: „${a.t}” zasłania punkt`);
      });
      if (a.r.left < rys.left - 1 || a.r.right > rys.right + 1 || a.r.top < rys.top - 1 || a.r.bottom > rys.bottom + 1) problemy.push(`${nr}: „${a.t}” poza rysunkiem`);
      napisy.slice(j + 1).filter(b => a.wartosc === b.wartosc).forEach(b => {
        if (a.r.left < b.r.right - 0.5 && b.r.left < a.r.right - 0.5 && a.r.top < b.r.bottom - 3 && b.r.top < a.r.bottom - 3) problemy.push(`${nr}: „${a.t}” na „${b.t}”`);
      });
    });
  });
  const ramka = node.getBoundingClientRect(), tabela = node.querySelector('table').getBoundingClientRect(), dok = document.scrollingElement;
  if (tabela.right > ramka.right + 1 || tabela.left < ramka.left - 1) problemy.push('tabela poza ramką');
  if (dok.scrollWidth > dok.clientWidth) problemy.push('przewijanie strony w bok');
  return { problemy };
});
// P-GH-IGF1-W-TRENDZIE (decyzje właściciela 5C 5 i 6, 2026-12-23): doba po dawce, „⚠” przy leku tygodniowym i wynik z wizyty
// kontrolnej osobno, z datą. Reguły sprawdza test jednostkowy; tu prawdziwe notatki z sejfu i miejsce na ekranie.
test('IGF-1 z dobą po dawce i z wizytą kontrolną: linie w tabeli mieszczą się na telefonie, tablecie i komputerze, na wykresie wynik punktu', async ({ page }) => {
  const punkty = NGENLA.map((p, k) => ({ ...p, igf1: [212, 298, null][k], igf1DaysSinceDose: [4, 2, null][k] }));
  const kontrola = (ghPointId, dueDateISO, value) => ({ title: 'Somatropina', body: 'Dawka kontrolna.', category: 'treatment', ghPointId, dueDateISO, igf1: { value, unit: 'ng/ml' } });
  const frame = await otworzTrend(page, punkty, [kontrola('fikc-ngenla-1', '2026-05-14', 510.5), kontrola('fikc-ngenla-1', '2026-02-12', 477), kontrola('fikc-ngenla-2', '2026-11-05', 341)]);
  const PRZYPIS = '⚠ Przy preparacie tygodniowym IGF-1 pobiera się w 3.–5. dobie po dawce.';
  const komorki = () => frame.locator(`${TREND} tr td:last-child`).evaluateAll(list => list.map(td => [...td.children].map(node => node.textContent)));
  for (const width of [...TELEFON, ...TABLET, KOMPUTER]) {
    const jednostka = width === KOMPUTER ? ' ng/ml' : '';
    await ustaw(page, frame, width, width === KOMPUTER ? 1 : 2);
    expect(await komorki(), `${width} px`).toEqual([[`212${jednostka}`, '4. doba po dawce'],
      [`298${jednostka}`, '⚠ 2. doba po dawce', 'kontrola 12.02.2026: 477', 'kontrola 14.05.2026: 510,5'], [`341${jednostka}`, 'z kontroli 05.11.2026']]);
    await expect(frame.locator(`${TREND} .vilda-kg-trend-przypis`)).toHaveText(PRZYPIS);
    const wynik = await pomiar(frame);
    expect(width === KOMPUTER ? wynik.problemy.filter(p => /poza ramką|w bok/.test(p)) : wynik.problemy, `${width} px`).toEqual([]);
    const wykres = await frame.locator(`${TREND} svg`).last().locator('text').allTextContents();
    expect(wykres).toEqual(expect.arrayContaining(['212', '298', '341']));
    expect(wykres.filter(t => ['477', '510,5'].includes(t))).toEqual([]);
  }
  expect(await frame.evaluate(() => window.__bledyStrony)).toEqual([]);
});
