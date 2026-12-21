import { createFictionalAccount, loadPatient } from '../support/centile-live-fixture.mjs';
import { expect, test } from '../support/test-czas.mjs';

// P-TEMPO etap 1 — „jedna liczba": ten sam pacjent daje IDENTYCZNE tempo (cm/rok) i odstęp
// w karcie zaawansowanej, w karcie podstawowej, w modelu trajektorii i w danych do zapisu.
//
// Audyt 2026-09-15: trzy karty liczyły tempo trzema kopiami tej samej logiki. Od SW 1.0.944
// liczy je wyłącznie vilda_tempo_wzrastania.js; ten plik patrzy na to, co realnie trafia
// na ekran i do window.*Data, nie na funkcje wołane wprost.
test.use({ serviceWorkers: 'block' });

async function otworzPomiar(page, pro, {wiekLat, wzrost, hLat, hWzrost}) {
  await createFictionalAccount(page, {pro});
  expect(await page.evaluate(() => window.VildaProAccess.hasAccess())).toBe(pro);
  const pomiar = {ageYears: hLat, ageMonths: 12 * hLat, height: hWzrost, weight: 27};
  const id = await page.evaluate(async record => (await window.VildaVault.savePatient(record, {dedup: false})).patientId, {
    name: 'Fikcyjna Anna',
    user: {firstName: 'Anna', lastName: 'Fikcyjna', sex: 'F', age: wiekLat, ageMonths: 0, height: wzrost, weight: 30},
    zscore: {resultsMode: pro, dataSource: 'OLAF'},
    [pro ? 'advanced' : 'growthBasic']: {data: {measurements: [pomiar]}},
  });
  await loadPatient(page, id, 'restore');
  expect(await page.evaluate(() => window.VildaGrowthMode.pro())).toBe(pro);
  await expect(page.locator('#basicGrowthMeasurements')).toHaveCount(pro ? 0 : 1);
  if (pro) expect(await page.evaluate(() => Object.hasOwn(window.collectUserData(), 'growthBasic'))).toBe(false);
}

// Każda karta korzysta z własnego zapisu tych samych pomiarów i faktycznych
// uprawnień swojego konta. Oba odczyty pochodzą z widocznych wyników.
async function porownajKarty(page, browser, baseURL, dane) {
  await otworzPomiar(page, true, dane);
  await page.locator('[data-growth-open="analysis"]').click();
  const wynikPro = page.locator('#vhomeGrowthPanel-analysis .vhome-a2-growth-tempo');
  await expect(wynikPro).toBeVisible();
  const wiersz = (await wynikPro.innerText()).replace(/\s+/gu, ' ').trim();
  const {adv, traj} = await page.evaluate(() => {
    const a = window.advancedGrowthData, t = window.advancedGrowthTrajectory.velocity;
    return {
      adv: {v: a.growthVelocity, gap: a.growthVelocityGapM, okno: a.growthVelocityUsedLastYear,
        tempo: {v: a.tempo.cmPerYear, gap: a.tempo.gapM, rodzaj: a.tempo.rodzaj}},
      traj: {v: t.cmPerYear, gap: t.gapM, rodzaj: t.rodzaj},
    };
  });
  const context = await browser.newContext({baseURL, locale: 'pl-PL', serviceWorkers: 'block'});
  try {
    const podstawowaStrona = await context.newPage();
    await otworzPomiar(podstawowaStrona, false, dane);
    if (!await podstawowaStrona.locator('#growthCalculationsForm').isVisible()) {
      await podstawowaStrona.locator('#toggleGrowthCalculations').click();
    }
    const wynik = podstawowaStrona.locator('#basicGrowthResults');
    await expect(wynik).toBeVisible();
    await expect(wynik).toContainText('cm/rok');
    const basic = await podstawowaStrona.evaluate(() => {
      const b = window.basicGrowthData;
      return {v: b.growthVelocity, gap: b.growthVelocityGapM,
        tempo: {v: b.tempo.cmPerYear, gap: b.tempo.gapM, rodzaj: b.tempo.rodzaj}};
    });
    return {wiersz, podstawowa: (await wynik.innerText()).replace(/\s+/gu, ' ').trim(), adv, traj, basic};
  } finally {
    await context.close();
  }
}

test.describe('Tempo wzrastania — jedna liczba w całej aplikacji', () => {
  test('tempo roczne: karta zaawansowana, podstawowa, trajektoria i dane do zapisu zgadzają się co do liczby i odstępu', async ({ page, browser, baseURL }) => {
    test.setTimeout(120_000);
    // 9 lat, 135 cm; rok wcześniej 128 cm → 7,0 cm/rok z 12 mies., norma 5–10 lat ≥5 cm/rok.
    const o = await porownajKarty(page, browser, baseURL, { wiekLat: 9, wzrost: 135, hLat: 8, hWzrost: 128 });

    expect(o.wiersz, 'wiersz karty zaawansowanej').toContain('7,0 cm/rok');
    expect(o.wiersz).toContain('z 12 mies.');
    expect(o.wiersz).toContain('w normie');
    expect(o.wiersz, 'bez starego słownictwa').not.toMatch(/ostatnich|Aktualne|średni/);

    expect(o.podstawowa, 'wiersz karty podstawowej — to samo zdanie').toContain('Tempo wzrastania: 7,0 cm/rok (z 12 mies.) — w normie (norma ≥5 cm/rok)');
    expect(o.podstawowa).not.toMatch(/Aktualne tempo|obliczono jako średnią/);

    expect(o.adv.v).toBe(7);
    expect(o.adv.gap).toBe(12);
    expect(o.adv.okno).toBe(true);
    expect(o.adv.tempo).toEqual({ v: 7, gap: 12, rodzaj: 'roczne' });
    expect(o.basic.tempo, 'karta podstawowa niesie ten sam model').toEqual(o.adv.tempo);
    expect(o.basic.v).toBe(o.adv.v);
    expect(o.traj, 'trajektoria to to samo liczenie').toEqual(o.adv.tempo);
  });

  test('tempo 4,0 cm/rok: osobne konta otrzymują ocenę dla lekarza i wskazanie konsultacji dla rodzica', async ({ page, browser, baseURL }) => {
    test.setTimeout(120_000);
    const wyniki = await porownajKarty(page, browser, baseURL, { wiekLat: 9, wzrost: 135, hLat: 8, hWzrost: 131 });
    expect(wyniki.wiersz).toContain('4,0 cm/rok');
    expect(wyniki.wiersz).toContain('poniżej normy');
    expect(wyniki.wiersz).not.toMatch(/umów wizytę|konsultacja endokrynologiczna/);
    expect(wyniki.podstawowa).toContain('4,0 cm/rok');
    expect(wyniki.podstawowa).toContain('Tempo wzrastania poniżej normy dla wieku, wskazana konsultacja endokrynologiczna, umów wizytę');
    expect(wyniki.traj).toEqual({ v: 4, gap: 12, rodzaj: 'roczne' });
    expect(wyniki.basic.tempo).toEqual(wyniki.traj);
  });

  test('ostatni odcinek: 3 lata wstecz → liczba opisowa, „poza oknem oceny normy", bez alarmu, bez „średniej"', async ({ page, browser, baseURL }) => {
    test.setTimeout(120_000);
    // 9 lat, 135 cm; trzy lata wcześniej 120 cm → 5,0 cm/rok z 36 mies.
    const o = await porownajKarty(page, browser, baseURL, { wiekLat: 9, wzrost: 135, hLat: 6, hWzrost: 120 });

    expect(o.wiersz).toContain('5,0 cm/rok');
    expect(o.wiersz).toContain('z 36 mies.');
    expect(o.wiersz).toContain('poza oknem oceny normy');
    expect(o.wiersz).not.toMatch(/w normie|poniżej normy/);

    expect(o.podstawowa).toContain('Tempo wzrastania: 5,0 cm/rok (z 36 mies., poza oknem oceny normy)');
    expect(o.podstawowa, 'liczba z dwóch punktów nie jest „średnią"').not.toMatch(/obliczono jako średnią|ostatnich 3 lat/);
    expect(o.podstawowa, 'bez czerwonego banera tempa').not.toContain('Tempo wzrastania poniżej normy');

    expect(o.adv.okno).toBe(false);
    expect(o.adv.tempo).toEqual({ v: 5, gap: 36, rodzaj: 'ostatni-odcinek' });
    expect(o.basic.tempo).toEqual(o.adv.tempo);
    expect(o.traj).toEqual(o.adv.tempo);
  });
});
