import { expect, test } from '@playwright/test';
import { createFictionalVault, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';

// P-SPOZYCIE-F5 (docs/clinical/ALGORITHMS.md): nowa wizyta w Gabinecie (PRO), wpis dzisiejszego pomiaru
// i przeładowanie strony, zanim „Szacowane spożycie energii” skończy liczyć. P-SPOZYCIE-F5-WIERSZ: to samo po
// usunięciu lub poprawieniu wcześniejszego pomiaru. Prawdziwa strona index.html,
// fikcyjna kartoteka w efemerycznym sejfie, sieć tylko do 127.0.0.1.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

// Fikcyjny Antoni: cztery pomiary z tabeli wzrastania i pomiar karty z 13. urodzin.
const HISTORY = [[84, 123.6, 23.9], [108, 135, 29.9], [120, 141, 33], [144, 153, 40], [156, 158, 46]];

// Wiersze obu tabel [wiek w miesiącach, wzrost, masa], bez pustych; bieżący pomiar osobno.
const screen = page => page.evaluate(() => {
  const read = (selector, fields) => [...document.querySelectorAll(selector)]
    .map(row => ({ row, values: fields.map(name => Number(row.querySelector(name).value || 0)) }))
    .filter(({ values }) => values[2])
    .map(({ row, values: [years, months, height, weight] }) => ({ current: row.dataset.locked === 'true', point: [12 * years + months, height, weight] }));
  const intake = read('#intakeMeasurements .measure-row-intake', ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt']);
  return {
    current: intake.filter(item => item.current).map(item => item.point.slice(1)),
    intake: intake.filter(item => !item.current).map(item => item.point),
    growth: read('#advMeasurements .measure-row', ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight']).map(item => item.point),
    kcal: window.intakeEstimatedKcalPerDay ?? null,
  };
});

async function newVisit(page) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const dialogs = [];
  page.on('dialog', dialog => {
    // Pytanie przeglądarki o opuszczenie strony z niezapisanym pomiarem jest oczekiwane przy F5.
    if (dialog.type() !== 'beforeunload') dialogs.push(dialog.message());
    dialog.accept().catch(() => {});
  });
  const { ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true });
  await openPatientOverview(page, ids.a);
  await openVisitAnalysis(page, 'new');
  await expect.poll(async () => (await screen(page)).intake).toEqual(HISTORY);
  return { id: ids.a, dialogs };
}

const enter = (page, values) => page.evaluate(values => {
  for (const [id, value] of Object.entries(values)) {
    const field = document.getElementById(id);
    field.value = value;
    for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }));
  }
}, values);

// Wpis i F5, zanim obliczenie się skończy. Obliczenie wstrzymujemy tylko w zamykanym dokumencie, więc test
// nie zależy od tego, czy przeglądarka zdąży go zamknąć przed upływem 200 ms.
async function enterAndReload(page, values) {
  await page.evaluate(() => { window.calcEstimatedIntake = () => {}; });
  await enter(page, values);
  expect(await page.evaluate(() => window.intakeHistory), 'obliczenie jeszcze się nie skończyło').toBeNull();
  await page.reload();
}

test('F5 zaraz po wpisie pomiaru zostawia wszystkie wiersze i wynik kcal, a wizyta zapisuje się z nimi', async ({ page }) => {
  const { id, dialogs } = await newVisit(page);
  // Wynik bez przeładowania jest wzorcem dla wyniku po nim.
  await enter(page, { height: '160', weight: '48' });
  await expect.poll(async () => (await screen(page)).kcal).toBeGreaterThan(0);
  const expected = await screen(page);
  expect(expected).toMatchObject({ current: [[160, 48]], intake: HISTORY, growth: HISTORY });
  await enter(page, { weight: '47' });
  await expect.poll(async () => (await screen(page)).kcal).not.toBe(expected.kcal);
  await expect.poll(async () => (await screen(page)).kcal).toBeGreaterThan(0);

  await enterAndReload(page, { weight: '48' });
  // Drugie F5 od razu po pierwszym, w trakcie odtwarzania.
  await page.reload();
  await readyForPatient(page);
  await expect.poll(() => screen(page)).toEqual(expected);

  const visits = () => page.evaluate(id => window.VildaVault.getPatientVisits(id), id);
  await runCardAction(page, 'finish');
  await expect.poll(async () => (await visits()).length, { timeout: 15_000 }).toBe(2);
  const saved = (await visits()).find(visit => visit.payload.user.weight === 48).payload;
  expect(saved.intake.history.map(row => [row.height, row.weight])).toEqual([...HISTORY.map(row => row.slice(1)), [160, 48]]);
  expect(saved.intake.estKcalPerDay).toBe(expected.kcal);
  expect(dialogs).toEqual([]);
});

test('usunięty pomiar nie wraca po F5 zaraz po wpisie, a „Wyczyść” nadal usuwa wszystko', async ({ page }) => {
  await newVisit(page);
  const kept = HISTORY.filter(([age]) => age !== 108);
  await page.evaluate(() => [...document.querySelectorAll('#intakeMeasurements .measure-row-intake')]
    .find(row => row.querySelector('.intake-ht').value === '135').querySelector('.remove-intake-row').click());
  await expect.poll(() => page.evaluate(() => window.intakeHistory?.map(row => [row.ageMonths, row.height, row.weight]))).toEqual(kept);

  await enterAndReload(page, { height: '160', weight: '48' });
  await readyForPatient(page);
  await expect.poll(() => screen(page)).toMatchObject({ current: [[160, 48]], intake: kept, growth: kept, kcal: expect.any(Number) });

  // „Wyczyść” zaraz po kolejnym wpisie i F5: nic nie wraca z sesji.
  await enter(page, { weight: '49' });
  await page.evaluate(() => { window.clearAllData(); });
  await page.waitForFunction(() => window.VildaPersistence && !window.VildaPersistence.isClearInProgress());
  await page.reload();
  await readyForPatient(page);
  expect(await screen(page)).toEqual({ current: [], intake: [], growth: [], kcal: null });
  expect(await page.evaluate(() => window.VildaPersistence.readMainSession()?.intake?.history?.length ?? 0)).toBe(0);
});

const TABLES = {
  'Spożycie': { row: '#intakeMeasurements .measure-row-intake', height: '.intake-ht', weight: '.intake-wt', remove: '.remove-intake-row' },
  'Wzrastanie': { row: '#advMeasurements .measure-row', height: '.adv-height', weight: '.adv-weight', remove: '.remove-measure' },
};

// Usunięcie (weight: null) lub poprawienie masy wcześniejszego pomiaru i F5, zanim obliczenie się skończy.
async function changeRowAndReload(page, table, height, weight = null) {
  await page.evaluate(() => { window.calcEstimatedIntake = () => {}; });
  const [rows, unchanged] = await page.evaluate(({ table, height, weight }) => {
    const row = [...document.querySelectorAll(table.row)].find(item => item.querySelector(table.height).value === String(height));
    const before = JSON.stringify(window.intakeHistory), field = row.querySelector(table.weight);
    if (weight === null) row.querySelector(table.remove).click();
    else {
      field.value = String(weight);
      for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }));
    }
    return [JSON.parse(before).length, JSON.stringify(window.intakeHistory) === before];
  }, { table: TABLES[table], height, weight });
  expect(rows, 'przed zmianą był policzony wynik').toBeGreaterThan(1);
  expect(unchanged, 'obliczenie jeszcze się nie skończyło').toBe(true);
  await page.reload();
}

const measureToday = async page => {
  await enter(page, { height: '160', weight: '48' });
  await expect.poll(async () => (await screen(page)).kcal).toBe(2436);
};

test('wcześniejszy pomiar usunięty tuż przed F5 nie wraca, a wynik kcal i zapisana wizyta są bez niego', async ({ page }) => {
  const { id, dialogs } = await newVisit(page);
  await measureToday(page);
  const kept = HISTORY.filter(([age]) => age !== 156);

  await changeRowAndReload(page, 'Spożycie', 158);
  // Drugie F5 od razu po pierwszym, w trakcie odtwarzania.
  await page.reload();
  await readyForPatient(page);
  // 2378 kcal/d daje ta sama historia bez przeładowania. Z usuniętym pomiarem byłoby 2436.
  await expect.poll(() => screen(page)).toEqual({ current: [[160, 48]], intake: kept, growth: kept, kcal: 2378 });
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');

  const visits = () => page.evaluate(id => window.VildaVault.getPatientVisits(id), id);
  await runCardAction(page, 'finish');
  await expect.poll(async () => (await visits()).length, { timeout: 15_000 }).toBe(2);
  const saved = (await visits()).find(visit => visit.payload.user.weight === 48).payload;
  expect(saved.intake.history.map(row => [row.height, row.weight])).toEqual([...kept.map(row => row.slice(1)), [160, 48]]);
  expect(saved.intake.estKcalPerDay).toBe(2378);
  expect(dialogs).toEqual([]);
});

test('pomiar poprawiony lub usunięty w dowolnej tabeli tuż przed F5 jest po nim taki sam w obu', async ({ page }) => {
  const { dialogs } = await newVisit(page);
  await measureToday(page);
  let rows = HISTORY;
  for (const [table, height, weight, kcal] of [['Spożycie', 158, 44, 2495], ['Wzrastanie', 158, 45, 2465], ['Wzrastanie', 158, null, 2378]]) {
    rows = rows.flatMap(row => row[1] !== height ? [row] : weight === null ? [] : [[row[0], height, weight]]);
    await changeRowAndReload(page, table, height, weight);
    await readyForPatient(page);
    await expect.poll(() => screen(page), `${table}: ${height} cm, ${weight ?? 'usunięty'}`)
      .toEqual({ current: [[160, 48]], intake: rows, growth: rows, kcal });
  }
  expect(dialogs).toEqual([]);
});

test('„Wyczyść” zaraz po usunięciu pomiaru usuwa wszystko, a F5 niczego nie przywraca', async ({ page }) => {
  await newVisit(page);
  await measureToday(page);
  await page.evaluate(() => {
    [...document.querySelectorAll('#intakeMeasurements .measure-row-intake')]
      .find(row => row.querySelector('.intake-ht').value === '158').querySelector('.remove-intake-row').click();
    window.clearAllData();
  });
  await page.waitForFunction(() => window.VildaPersistence && !window.VildaPersistence.isClearInProgress());
  await page.reload();
  await readyForPatient(page);
  expect(await screen(page)).toEqual({ current: [], intake: [], growth: [], kcal: null });
  expect(await page.evaluate(() => window.VildaPersistence.readMainSession()?.intake?.history?.length ?? 0)).toBe(0);
});
