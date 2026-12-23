// P-GH-TREND-TELEFON (plansze TD2–TD4 makiety, decyzje właściciela TD 1–5 z 2026-12-23): zakładka „Trend dawki” karty GH
// na telefonie (320, 360, 390 px) i tablecie (820, 1024 px) — osobny wykres dawki i osobny IGF-1 z napisami ≥ 12 px, tabela
// z „% zalecanej”, nic nie nachodzi i nic nie przewija się w bok; na komputerze (1280 px) jeden wykres jak dotąd. Linia
// IGF-1 nie łączy dwóch kursów leczenia. Osoby i punkty są fikcyjne; sejf efemeryczny.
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
const lista = (nazwa, wiersze, dodatki = {}) => wiersze.map(([lata, mies, masa, mg, igf1, typ], k) =>
  point(`fikc-${nazwa}-${k}`, typ || (k ? 'continue' : 'start'), lata, mies, masa, 110 + k * 4, mg, { igf1, ...dodatki }));
// Dwanaście wizyt — podpisy przy każdej wartości nachodziłyby na siebie; „10 l. 10 mies.” to najszerszy wiek w tabeli.
const DLUGIE = lista('dlugie', [[6, 2, 18, 0.45, 82], [6, 8, 19, 0.5, 121], [7, 2, 20.5, 0.6, 148], [7, 9, 22, 0.7, 163], [8, 3, 24, 0.75, 171],
  [8, 9, 25.5, 0.8, 188], [9, 4, 27.5, 0.9, 214], [10, 0, 30, 1.0, 236], [10, 10, 32.5, 1.0, 229], [11, 2, 35, 1.1, 262], [11, 9, 38, 1.2, 291], [12, 4, 41, 1.3, 318]]);
// Zakończony kurs i nowy kurs po dwóch latach przerwy.
const KURSY = lista('kursy', [[6, 0, 18, 0.5, 90], [7, 0, 20, 0.65, 150], [8, 0, 22, 0.7, 171, 'end'], [10, 6, 30, 0.8, 140, 'start'], [11, 6, 34, 1.1, 260]]);
// Increlex — najdłuższy opis dawki w tabeli („2 × 0,6 mg na dobę (0,04 mg/kg na podanie)”).
const INCRELEX = lista('increlex', [[5, 1, 15, 1.2, 38], [5, 7, 16, 2.6, 96], [6, 2, 17.5, 4.2, 171]], { drug: 'Increlex 10 mg/ml', program: 'IGF-1' });
// Lek raz w tygodniu — dłuższa jednostka dawki („0,662 mg/kg/tydz”); trzecia dawka wyżej niż 100% zalecanej.
const NGENLA = [[8, 0, 25, 0.62, 212], [9, 11, 31, 0.662, 298], [10, 10, 35, 0.7, 341]].map(([lata, mies, masa, dawka, igf1], k) =>
  point(`fikc-ngenla-${k}`, k ? 'continue' : 'start', lata, mies, masa, 120 + k * 8, dawka * masa / 7, { igf1, dose: dawka, doseUnit: 'mg/kg/tydz', drug: 'Ngenla 60 mg' }));
// Kontrola po miesiącu i po trzech — podpis pierwszej wartości stoi tuż przy następnych punktach.
const GESTY_POCZATEK = lista('gesty', [[6, 0, 20, 0.41, 80], [6, 1, 20, 0.54, 130], [6, 3, 21, 0.71, 220], [7, 0, 23, 0.78, 260], [9, 0, 29, 0.99, 280], [12, 0, 40, 1.36, 300]]);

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
/** Najmniejszy napis wykresu (px na ekranie); napisy nachodzące na siebie, na punkty albo poza rysunkiem; przewijanie w bok. */
const pomiar = frame => frame.locator(TREND).evaluate(node => {
  const px = [], problemy = [];
  node.querySelectorAll('svg').forEach((svg, nr) => {
    const rys = svg.getBoundingClientRect();
    const napisy = [...svg.querySelectorAll('text')].map(t => ({ t: t.textContent, r: t.getBoundingClientRect(), wartosc: t.getAttribute('font-weight') === '700' }));
    svg.querySelectorAll('text').forEach(t => px.push(parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM().a));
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
  return { najmniejszy: Math.min(...px), problemy };
});
const wiersze = frame => frame.locator(`${TREND} tr`).evaluateAll(rows => rows.map(row => [...row.children].map(cell => cell.textContent)));
const linie = frame => frame.locator(TREND).evaluate(node => ({
  lamane: [...node.querySelectorAll('polyline')].map(line => line.getAttribute('points').trim().split(/\s+/).length),
  odcinki: node.querySelectorAll('line[stroke="#7F77DD"]').length }));

for (const [nazwa, punkty] of Object.entries({ 'dwanaście wizyt': DLUGIE, Increlex: INCRELEX, 'lek raz w tygodniu': NGENLA, 'częste kontrole na początku': GESTY_POCZATEK })) {
  test(`telefon i tablet: dwa wykresy z czytelnymi napisami i tabela mieszczą się na ekranie — ${nazwa}`, async ({ page }) => {
    const frame = await otworzTrend(page, punkty);
    for (const width of [...TELEFON, ...TABLET]) {
      await ustaw(page, frame, width, 2);
      const wynik = await pomiar(frame);
      expect(wynik.problemy, `${width} px`).toEqual([]);
      expect(wynik.najmniejszy, `${width} px: najmniejszy napis wykresu`).toBeGreaterThanOrEqual(11.9);
    }
    const tabela = await wiersze(frame);
    expect(tabela[0]).toEqual(['Wiek', 'Dawka', 'IGF-1 (ng/ml)']);
    expect(tabela).toHaveLength(punkty.length + 1);
    tabela.slice(1).forEach((wiersz, k) => {
      expect(wiersz[1]).toMatch(/\d+% zalecanej$/);
      // 5C 5: lek tygodniowy bez wpisanej doby po dawce ma pod wynikiem ostrzeżenie
      expect(wiersz[2]).toBe(String(punkty[k].igf1) + (/tydz/.test(punkty[k].doseUnit) ? '⚠ bez doby po dawce' : ''));
    });
    // komputer: jeden wykres i tabela jak dotąd, bez kolumny procentów; powrót na telefon — znów dwa
    await ustaw(page, frame, KOMPUTER, 1);
    expect((await wiersze(frame))[0]).toEqual(['Wiek', 'Dawka', 'IGF-1']);
    await expect(frame.locator(TREND)).not.toContainText('% zalecanej)');
    expect((await pomiar(frame)).problemy.filter(p => /poza ramką|w bok/.test(p))).toEqual([]); // układ dotychczasowy — bez oceny napisów
    await ustaw(page, frame, 390, 2);
    expect(await frame.evaluate(() => window.__bledyStrony)).toEqual([]);
  });
}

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

test('dwa kursy leczenia: linia IGF-1 przerwana między kursami na telefonie i na komputerze', async ({ page }) => {
  const frame = await otworzTrend(page, KURSY);
  await ustaw(page, frame, 390, 2);
  expect(await linie(frame)).toEqual({ lamane: [], odcinki: 3 }); // 3 + 2 punkty: dwa odcinki i jeden, bez łącznika
  expect((await pomiar(frame)).problemy).toEqual([]);
  await ustaw(page, frame, KOMPUTER, 1);
  expect((await linie(frame)).lamane).toEqual([3, 2]);
});
