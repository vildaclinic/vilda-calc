import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { prepareGabinet as prepare, showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';

// P-GABINET-PODSUMOWANIE: w Gabinecie karta „Zmiana od poprzedniej wizyty” nie zabiera
// „Podsumowania” z karty Podsumowanie / Siatka centylowa. Przy nowej wizycie dawna karta
// „Porównanie z poprzednim pomiarem” budowała się w tle, CSS ją chował, a Podsumowanie
// przenosiło do niej swoje wiersze i znikało. Dane FIKCYJNE.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

// Pusta nowa wizyta zapisanego pacjenta (decyzja właściciela 2026-12-21): obie zakładki są od razu,
// a Podsumowanie bez pomiaru pokazuje jedno zdanie.
const GUIDANCE = 'Wpisz pomiary z wizyty, aby zobaczyć podsumowanie.';
const ANY_GUIDANCE = /aby zobaczyć podsumowanie/;
const summaryTab = (frame, name) => frame.locator('#currentSummaryCard').getByRole('tab', { name, exact: true });

async function expectEmptyVisitSummary(frame, sentence = GUIDANCE) {
  await expect(frame.locator('#currentSummaryCard')).toBeVisible();
  await expect(frame.locator('#currentSummaryCard').getByRole('tab')).toHaveText(['Podsumowanie', 'Siatka centylowa']);
  await expect(summaryTab(frame, 'Podsumowanie')).toHaveAttribute('aria-selected', 'true');
  // Cała treść karty to jedno zdanie: żadnego wyniku z poprzednich wizyt, np. „Tempo wzrastania”.
  await expect(frame.locator('#currentSummaryContent')).toBeVisible();
  await expect(frame.locator('#currentSummaryContent')).toHaveText(sentence);
  expect(await frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

async function saveFictional(frame, record) {
  return frame.evaluate(async payload => (await window.VildaVault.savePatient(payload, { dedup: false })).patientId, record);
}

test('1440 px: pusta wizyta kolejnej osoby nie pokazuje wyników poprzedniej, także po F5 i blokadzie', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true });
  const content = page.locator('#currentSummaryContent');
  await loadPatient(page, ids.a, 'new');
  await page.locator('#height').fill('159');
  await page.locator('#weight').fill('47');
  await page.locator('#weight').blur();
  await expect(content).toContainText('Wzrost: 159 cm');
  await expect(content).toContainText('Waga: 47 kg');

  // Każda klatka po wyborze Beaty: widoczna karta nie może mieć liczb Antoniego.
  await page.evaluate(id => {
    window.__foreignSummary = [];
    (function frame() {
      const card = document.getElementById('currentSummaryCard'), text = document.getElementById('currentSummaryContent').textContent;
      const visible = sessionStorage.getItem('vildaCurrentPatientId') === id && card.getClientRects().length;
      if (visible && /159|47 kg/.test(text)) window.__foreignSummary.push(text);
      requestAnimationFrame(frame);
    })();
  }, ids.b);
  await loadPatient(page, ids.b, 'new');
  await expectEmptyVisitSummary(page);
  expect(await page.evaluate(() => window.__foreignSummary)).toEqual([]);

  await page.reload();
  await readyForPatient(page);
  await expect.poll(() => page.evaluate(id => window.VildaHomeEncounter.state(id), ids.b), { timeout: 30_000 })
    .toMatchObject({ mode: 'new', busy: false });
  await showRestoredAnalysis(page);
  await expectEmptyVisitSummary(page);

  await page.evaluate(() => window.VildaVault.lock());
  await expect(page.locator('#currentSummaryCard')).toBeHidden();
  await expect(content).toHaveText('');
});

// Fikcyjna Celina bez żadnego wcześniejszego pomiaru i bez wzrostu rodziców: sam wzrost nie daje jej
// ani tempa wzrastania, ani hSDS - mpSDS, więc nie ma jeszcze żadnego wyniku.
function patientWithoutMeasurements() {
  const record = fictionalPatient({ firstName: 'Celina', sex: 'F' });
  record.user.height = record.user.weight = null;
  Object.assign(record.advanced, { motherHeight: null, fatherHeight: null });
  Object.assign(record.advanced.data, { currentHeight: null, currentWeight: null, motherHeight: null, fatherHeight: null, measurements: [] });
  record.chartCreator.growth.free.height = [];
  return record;
}

test('samo ciśnienie, sama masa i sam wzrost: zdanie nazywa brakujący pomiar, a komplet pokazuje wyniki', async ({ page }) => {
  const { frame } = await prepare(page);
  await loadPatient(frame, await saveFictional(frame, patientWithoutMeasurements()), 'new');
  await expectEmptyVisitSummary(frame);
  const height = frame.locator('#height'), weight = frame.locator('#weight');
  // Samo ciśnienie nie ma wiersza w Podsumowaniu. Czekamy na jego przeliczenie, żeby sprawdzać stan po wpisie.
  const enterPressure = value => frame.evaluate(text => new Promise(resolve => {
    document.addEventListener('vilda:professional-summary-updated', () => resolve(), { once: true });
    const field = document.getElementById('bpSystolic');
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }), value);
  await enterPressure('116');
  await expectEmptyVisitSummary(frame);
  await enterPressure('');
  await weight.fill('47');
  await expectEmptyVisitSummary(frame, 'Wpisz także wzrost, aby zobaczyć podsumowanie.');
  await weight.fill('');
  await expectEmptyVisitSummary(frame);
  await page.setViewportSize({ width: 390, height: 844 });
  await height.fill('159');
  await expectEmptyVisitSummary(frame, 'Wpisz także masę, aby zobaczyć podsumowanie.');
  await weight.fill('47');
  await expect(frame.locator('#currentSummaryContent')).toContainText('Waga: 47 kg');
  await expect(frame.locator('#currentSummaryContent')).toContainText('Wzrost: 159 cm');
  await expect(frame.locator('#currentSummaryContent')).not.toContainText(ANY_GUIDANCE);
});

test('uwaga dla dzieci młodszych niż 2 lata nie zostaje w pustej wizycie starszego dziecka', async ({ page }) => {
  const { frame } = await prepare(page);
  // Ostatni pomiar w wieku roku; dziś to samo dziecko ma ponad trzy lata.
  const infant = fictionalPatient({ firstName: 'Ignacy', age: 1, height: 76, weight: 9.6 });
  Object.assign(infant.user, { dobISO: '2023-06-17', measuredAtISO: '2024-06-17' });
  infant.advanced.data.measurements = [];
  infant.chartCreator.growth.free.height = [];
  const infantId = await saveFictional(frame, infant);
  const olderId = await saveFictional(frame, patientWithoutMeasurements());
  const reminder = frame.locator('#currentSummaryWrap .vhome-summary-reminder');

  for (const [name, id] of [['inne dziecko, też bez pomiaru w ostatniej wizycie', olderId], ['to samo dziecko po przerwie', infantId]]) {
    await test.step(name, async () => {
      await loadPatient(frame, infantId, 'restore');
      await expect(reminder).toBeVisible();
      await expect(reminder).toContainText('dzieci młodszych');
      await loadPatient(frame, id, 'new');
      await expectEmptyVisitSummary(frame);
      await expect(reminder).toBeHidden();
      await expect(reminder).toHaveText('');
    });
  }
  // Ostatnia jest wizyta tego samego dziecka: sam wzrost daje już wynik, ale uwaga nie wraca.
  await frame.locator('#height').fill('98');
  await expect(frame.locator('#currentSummaryContent')).toContainText('Tempo wzrastania');
  await expect(frame.locator('#currentSummaryContent')).not.toContainText(ANY_GUIDANCE);
  await expect(reminder).toBeHidden();
});

test('po wygaśnięciu PRO zdanie nie zastępuje wpisanych pomiarów', async ({ page }) => {
  // Domyślny skarbiec testów włącza PRO w każdym nowym dokumencie. To konto ma PRO tylko do odwołania,
  // więc strona przeładowana po wygaśnięciu już go nie dostaje.
  await page.addInitScript(() => {
    const currentPlan = () => {
      if (!window.VildaProAccess || localStorage.getItem('e2e-fikcyjne-pro') === 'wygasło') return;
      window.useFictionalPlan(window.VildaProAccess);
      window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
    };
    document.addEventListener('DOMContentLoaded', currentPlan, { once: true });
    document.addEventListener('vilda:session-changed', currentPlan);
  });
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true });
  await loadPatient(page, ids.a, 'new');
  await expectEmptyVisitSummary(page);
  await page.locator('#height').fill('159');
  await page.locator('#weight').fill('47');
  await page.locator('#weight').blur();
  await expect(page.locator('#currentSummaryContent')).toContainText('Wzrost: 159 cm');

  const guidance = page.getByText(ANY_GUIDANCE);
  await page.evaluate(() => {
    localStorage.setItem('e2e-fikcyjne-pro', 'wygasło');
    window.VildaProAccess.setPlan('free');
  });
  const reopen = page.getByRole('button', { name: 'Otwórz kalkulator podstawowy', exact: true });
  await expect(reopen).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('#height')).toBeVisible();
    await expect(page.locator('#height')).toHaveValue('159');
    await expect(page.locator('#weight')).toHaveValue('47');
    await expect(page.locator('#results')).toBeVisible();
    await expect(guidance).toHaveCount(0);
  }

  // Kalkulator podstawowy to nowy dokument, już bez PRO i bez Gabinetu. O szkicu z planu PRO decydują inne testy.
  const expired = await page.evaluate(() => performance.timeOrigin);
  await reopen.click();
  await expect.poll(() => page.evaluate(() => performance.timeOrigin).catch(() => expired)).not.toBe(expired);
  await readyForPatient(page);
  expect(await page.evaluate(() => window.VildaProAccess.hasAccess())).toBe(false);
  await expect(page.locator('html')).not.toHaveClass(/vilda-home-workspace/);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('#height')).toBeVisible();
    await expect(page.locator('#currentSummaryCard')).toBeHidden();
    await expect(guidance).toHaveCount(0);
  }
});
