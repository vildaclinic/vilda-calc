// P-GH-DO-KARTY etap 3 na telefonie, w powłoce app.html z dolnym menu (plansze T1–T3 makiety etapu 3, decyzje właściciela
// 2026-12-07): pola dawki w dwóch kolumnach, preparat na całą szerokość; jednostki i wartości mieszczą się w polach (także
// Ngenla — długa jednostka, pola jedno pod drugim); chipy okresu w trzech kolumnach; „Inny okres” z systemowym polem daty;
// przyciski „Kopiuj zalecenia” i „Zaplanuj kontrolę” obok siebie w jednym wierszu, notka ChPL pod nimi; okno Terminarza
// jako arkusz; „Tylko odczyt” (T3). Blok w zakładce „Wydanie leku” (decyzje 2026-12-09, Z4), pasek zakładek przewija się
// w bok tylko w sobie. Bez przewijania strony w bok, cele dotyku ≥ 44 px. Osoby i punkty są fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

const HEADER = '#vhomeGabinetHeader';
const NATIVE = '.vhome-native-patient-card';
const GH = `${NATIVE} [data-treatment-root] [data-treatment-module="gh-igf"]`;
const GW = `${GH} .vpt-gw`;
const TOUCH = 44;

// Projekt WebKit z CI ma widok komputera — ten plik zawsze ustawia rozmiar i dotyk iPhone'a (bez zmiany przeglądarki).
const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.use({ ...iphone, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const POINTS = [point('fikc-gwt-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-gwt-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-gwt-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-gwt-4', 'continue', 12, 3, 38, 149, 1.1)];

async function setup(page, { visit = true } = {}) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName: 'Wydanie-Telefon', age: 13, height: 158, weight: 46 });
  patient.ghTherapyPoints = POINTS;
  const frame = fixture.frame;
  const id = await frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient);
  await openPatientOverview(frame, id);
  if (visit) {
    await openVisitAnalysis(frame, 'new');
    for (const [field, value] of [['#weight', '47.6'], ['#height', '160.4']]) {
      await frame.locator(field).fill(value); await frame.locator(field).dispatchEvent('change');
    }
    await frame.locator('#height').blur();
    await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  }
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
  // Blok dawki w zakładce „Wydanie leku” karty leczenia GH (decyzje właściciela 2026-12-09, Z4–Z5).
  const tab = frame.locator(`${GH} .vilda-kg-seg`).getByRole('tab', { name: 'Wydanie leku', exact: true });
  await tab.tap();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(GW)).toBeVisible();
  return { ...fixture, frame, id };
}
// Pasek zakładek karty GH: przewija się w bok tylko w sobie; wybrana zakładka cała w widocznej części paska.
const tabBar = frame => frame.evaluate(() => {
  const seg = document.querySelector('.vilda-kg-seg'), box = seg.getBoundingClientRect();
  const selected = seg.querySelector('[aria-selected="true"]').getBoundingClientRect();
  const tabs = [...seg.querySelectorAll('[role="tab"]')].filter(tab => tab.getClientRects().length);
  return { scrolls: seg.scrollWidth > seg.clientWidth, overflowX: getComputedStyle(seg).overflowX,
    selectedInside: selected.left >= box.left - 1 && selected.right <= box.right + 1,
    inCard: box.right <= seg.parentElement.getBoundingClientRect().right + 1,
    heights: tabs.map(tab => Math.round(tab.getBoundingClientRect().height)), oneRow: new Set(tabs.map(tab => Math.round(tab.getBoundingClientRect().top))).size === 1,
    // Stuknięta zakładka zostaje w stanie najechania — bez podniesienia i powiększenia (decyzje G1–G2, 2026-12-10).
    transforms: [...new Set(tabs.map(tab => getComputedStyle(tab).transform))],
    topSpread: Math.max(...tabs.map(tab => tab.getBoundingClientRect().top)) - Math.min(...tabs.map(tab => tab.getBoundingClientRect().top)) };
});
// Pola bloku, w których wartość nie mieści się obok jednostki (wartość przewinięta albo ucięta).
const cramped = frame => frame.evaluate(() => [...document.querySelectorAll('.vpt-gw .vpt-gw-input')]
  .filter(input => input.getClientRects().length && input.scrollWidth > input.clientWidth).map(input => input.dataset.gw));
// Elementy bloku, których tekst nie mieści się w szerokości (chipy, przyciski) albo wychodzi poza blok.
const overflowing = frame => frame.evaluate(() => {
  const block = document.querySelector('.vpt-gw'), edge = block.getBoundingClientRect();
  return [...block.querySelectorAll('button, input, select')].filter(node => node.getClientRects().length).filter(node => {
    const rect = node.getBoundingClientRect();
    return node.scrollWidth > node.clientWidth + 1 || rect.left < edge.left - 1 || rect.right > edge.right + 1;
  }).map(node => node.dataset.gw || node.textContent.trim());
});
const rows = (frame, selector) => frame.locator(selector).evaluateAll(nodes => nodes.filter(node => node.getClientRects().length)
  .map(node => Math.round(node.getBoundingClientRect().top)));
const smallTargets = frame => frame.evaluate(min => [...document.querySelectorAll('.vpt-gw button, .vpt-gw input, .vpt-gw select')]
  .filter(node => node.getClientRects().length && !node.classList.contains('vpt-ghp-link'))
  .filter(node => node.getBoundingClientRect().height < min).map(node => node.dataset.gw || node.textContent.trim()), TOUCH);
const horizontalScroll = frame => frame.evaluate(() => document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth);

test('T1: nowa wizyta na telefonie — układ pól, chipów i przycisków; wartości mieszczą się w polach', async ({ page }) => {
  const { frame } = await setup(page);
  const gw = frame.locator(GW);
  await expect(gw.locator('.vpt-gw-meta')).toHaveText('Masa 47,6 kg · pomiar z tej wizyty (03.12.2026)');
  // Preparat na całą szerokość, dawki w dwóch kolumnach w jednym wierszu.
  const [podawana, kg] = await rows(frame, `${GW} :is(.vpt-gw-f-podawana, .vpt-gw-f-kg)`);
  expect(podawana).toBe(kg);
  await expect(gw.locator('.vpt-gw-swap-dawka')).toBeHidden();
  await expect(gw.locator('[data-gw="kg"]')).toHaveValue('0,025');
  // Chipy okresu w jednym wierszu, przyciski obok siebie, notka ChPL pod przyciskami.
  expect(new Set(await rows(frame, `${GW} .vpt-gw-chip`)).size).toBe(1);
  expect(new Set(await rows(frame, `${GW} .vpt-gw-actions > .vpt-button`)).size).toBe(1);
  const below = await frame.evaluate(() => {
    const actions = document.querySelector('.vpt-gw .vpt-gw-actions').getBoundingClientRect();
    return document.querySelector('.vpt-gw .vpt-gw-chpl').getBoundingClientRect().top >= actions.bottom;
  });
  expect(below).toBe(true);
  await expect(gw.locator('.vpt-gw-control')).toHaveCSS('text-align', 'center');
  expect(await cramped(frame)).toEqual([]);
  expect(await overflowing(frame)).toEqual([]);
  expect(await smallTargets(frame)).toEqual([]);
  expect(await horizontalScroll(frame)).toBe(false);
  // Pięć zakładek w jednym rzędzie, pasek przewijany w sobie (Z4); cele dotyku ≥ 44 px.
  const bar = await tabBar(frame);
  expect(bar).toMatchObject({ scrolls: true, overflowX: 'auto', selectedInside: true, inCard: true, oneRow: true, transforms: ['none'] });
  expect(bar.heights.every(height => height >= TOUCH)).toBe(true);
  const analiza = frame.locator(`${GH} .vilda-kg-seg`).getByRole('tab', { name: 'Analiza', exact: true });
  await analiza.tap();
  await expect(analiza).toHaveAttribute('aria-selected', 'true');
  // Przeglądarka ustawia stan najechania chwilę po stuknięciu; pomiar po jego ustawieniu i końcu przejść.
  await expect.poll(() => analiza.evaluate(tab => tab.matches(':hover'))).toBe(true);
  await analiza.evaluate(tab => Promise.all(tab.getAnimations().map(animation => animation.finished)));
  const poStuknieciu = await tabBar(frame);
  expect(poStuknieciu).toMatchObject({ selectedInside: true, transforms: ['none'] });
  expect(poStuknieciu.topSpread).toBeLessThan(0.5);
  expect(await horizontalScroll(frame)).toBe(false);
  await frame.locator(`${GH} .vilda-kg-seg`).getByRole('tab', { name: 'Wydanie leku', exact: true }).tap();
  await expect(gw).toBeVisible();

  // Ngenla: długa jednostka — pola dawki jedno pod drugim, nic nie jest ucięte.
  await gw.locator('[data-gw="preparat"]').selectOption('Ngenla 24 mg');
  await expect(gw.locator('[data-gw="kg"]')).toHaveValue('0,66');
  const [ngPodawana, ngKg] = await rows(frame, `${GW} :is(.vpt-gw-f-podawana, .vpt-gw-f-kg)`);
  expect(ngKg).toBeGreaterThan(ngPodawana);
  expect(await cramped(frame)).toEqual([]);
  expect(await overflowing(frame)).toEqual([]);
  expect(await horizontalScroll(frame)).toBe(false);
});

test('T2: „Inny okres” na telefonie — liczba dni ⇄ systemowe pole daty, bez ucięć; „Zaplanuj kontrolę” jako arkusz', async ({ page }) => {
  const { frame } = await setup(page);
  const gw = frame.locator(GW);
  await gw.locator('[data-gw="okres-inny"]').tap();
  await expect(gw.locator('[data-gw="okres-inny"]')).toHaveAttribute('aria-pressed', 'true');
  await gw.locator('[data-gw="dni"]').fill('120');
  await expect(gw.locator('[data-gw="data"]')).toHaveValue('2027-04-02');
  await expect(gw.locator('[data-gw="data"]')).toHaveAttribute('type', 'date');
  // 1,2 mg/d (propozycja programu) × 120 dni.
  await expect(gw.locator('.vpt-gw-supply')).toHaveText('≈ 144 mg → wkładów: 15; opakowań: 3 (po 5 wkładów)');
  expect(await cramped(frame)).toEqual([]);
  expect(await overflowing(frame)).toEqual([]);
  expect(await smallTargets(frame)).toEqual([]);
  expect(await horizontalScroll(frame)).toBe(false);
  await gw.locator('[data-gw="zaplanuj"]').tap();
  const dialog = frame.locator('#vhomeGhControlDialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('02.04.2027');
  const box = await dialog.boundingBox(), viewport = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  await dialog.getByRole('button', { name: 'Anuluj' }).tap();
  await expect(dialog).toBeHidden();
});

test('T3: „Tylko odczyt” na telefonie — masa z ostatniej wizyty, „Zaplanuj kontrolę” nieaktywne', async ({ page }) => {
  const { frame } = await setup(page, { visit: false });
  const gw = frame.locator(GW);
  await expect(gw.locator('.vpt-gw-meta')).toContainText('Masa 46 kg · pomiar z wizyty');
  await expect(gw.locator('[data-gw="kopiuj"]')).toBeEnabled();
  await expect(gw.locator('[data-gw="zaplanuj"]')).toBeDisabled();
  expect(await cramped(frame)).toEqual([]);
  expect(await overflowing(frame)).toEqual([]);
  expect(await horizontalScroll(frame)).toBe(false);
});
