import { expect, test } from '../support/test-czas.mjs';
import {
  DETAIL, EMPTY, GH, LINE, MANY, MENU, MENU_BUTTON, NATIVE, OBESITY_ONLY, ONE, ROOT, SWITCHER, TWO_CLOSED,
  controlsAbove, expectGhTiles, ghTab, menuItems, openTreatment, showCardTab, switchTabs,
} from '../support/leczenie-wariant-a.mjs';

// P-LECZENIE-WARIANT-A (makieta „Wariant A”, wybór właściciela 2026-12-10): zakładka „Leczenie” Karty pacjenta w Gabinecie.
// Rozpoznania w jednej linii (chip otwiera okno rozpoznania), działania w menu „⋯”, przełącznik leczeń zamiast kafli
// z „Przebiegiem”, kafel leczenia GH zaraz pod linią rozpoznań. Pacjent i zapisy wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 900 },
  chwila: '2026-12-10T10:00:00Z' });
test.setTimeout(240_000);

test('jedno rozpoznanie i rhGH: linia rozpoznania z „⋯”, bez kafli „Przebieg”, kafel GH zaraz pod linią', async ({ page }) => {
  const { frame } = await openTreatment(page, ONE);
  const line = frame.locator(LINE);
  await expect(line.locator('.vpt-dx-label')).toHaveText('Rozpoznanie');
  const chip = line.locator('.vpt-dx-chip');
  await expect(chip).toHaveCount(1);
  await expect(chip).toHaveText('E23.0 Niedoczynność przysadki· 19.10.2026');
  await expect(chip).toHaveAttribute('aria-label', 'Rozpoznanie E23.0 — Niedoczynność przysadki, 19.10.2026 — szczegóły');
  await expect(frame.locator(MENU_BUTTON)).toHaveAttribute('aria-expanded', 'false');
  // Jedno leczenie: bez przełącznika, bez kafli i bez „Przebiegu”.
  await expect(frame.locator(SWITCHER)).toHaveCount(0);
  await expect(frame.locator(`${ROOT} .vpt-episode-grid`)).toHaveCount(0);
  await expect(frame.locator(ROOT).getByRole('button', { name: /Przebieg/ })).toHaveCount(0);
  await expect(frame.locator(`${ROOT} [data-treatment-action="new-therapy"]:visible`)).toHaveCount(0);
  // Nagłówek kafla GH: tytuł ze stanem, program, początek leczenia i punkty.
  const gh = frame.locator(GH);
  await expect(gh).toBeVisible();
  await expect(gh.locator('.vpt-title-row h4')).toHaveText('Leczenie hormonem wzrostu (rhGH)');
  await expect(gh.locator('.vpt-title-row .vpt-badge')).toHaveText('Aktywne');
  await expect(gh.locator('.vpt-heading .vpt-meta').first()).toHaveText('Program lekowy SGA · od 10 l. 10 mies. · 1 punkt leczenia');
  // Nad kaflem tylko chip rozpoznania i „⋯”; kafel zaczyna się zaraz pod linią.
  expect(await controlsAbove(frame, GH)).toEqual(['Rozpoznanie E23.0 — Niedoczynność przysadki, 19.10.2026 — szczegóły', 'Działania: rozpoznania i leczenie']);
  const gap = await frame.evaluate(({ ROOT, GH }) => document.querySelector(GH).getBoundingClientRect().top - document.querySelector(ROOT).getBoundingClientRect().top, { ROOT, GH });
  expect(gap).toBeLessThan(110);
  await expectGhTiles(frame, false);
});

test('menu „⋯”: pozycje, klawiatura, Escape i klik obok; chip i pozycja menu otwierają okno rozpoznania', async ({ page }) => {
  const { frame } = await openTreatment(page, ONE);
  const button = frame.locator(MENU_BUTTON);
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(frame.locator(MENU)).toHaveAttribute('role', 'menu');
  await expect(menuItems(frame)).toHaveText(['Dodaj rozpoznanie', 'Edytuj rozpoznanie E23.0zmiana w wizycie z 19.10.2026', 'Dodaj leczenie']);
  await expect(menuItems(frame).first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menuItems(frame).nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(menuItems(frame).last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menuItems(frame).first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(menuItems(frame).last()).toBeFocused();
  // Escape zamyka menu, a nie Kartę; fokus wraca na „⋯”.
  await page.keyboard.press('Escape');
  await expect(frame.locator(MENU)).toHaveCount(0);
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toBeFocused();
  await expect(frame.locator(NATIVE)).toBeVisible();
  // Klik obok zamyka menu.
  await button.click();
  await expect(frame.locator(MENU)).toBeVisible();
  await frame.locator(`${GH} .vpt-title-row h4`).click();
  await expect(frame.locator(MENU)).toHaveCount(0);
  // „Edytuj rozpoznanie” z menu i chip otwierają to samo okno rozpoznania.
  const editor = frame.locator('.vhome-treatment-editor');
  await button.click();
  await menuItems(frame).nth(1).click();
  await expect(editor).toBeVisible({ timeout: 15_000 });
  await expect(editor.getByRole('heading', { name: 'Edytuj rozpoznanie' })).toBeVisible();
  await editor.getByRole('button', { name: 'Anuluj' }).click();
  await expect(editor).toBeHidden();
  await expect(button).toBeFocused();
  const chip = frame.locator(`${LINE} .vpt-dx-chip`);
  await chip.click();
  await expect(editor).toBeVisible({ timeout: 15_000 });
  await expect(editor.getByRole('heading', { name: 'Edytuj rozpoznanie' })).toBeVisible();
  await editor.getByRole('button', { name: 'Anuluj' }).click();
  await expect(editor).toBeHidden();
  await expect(chip).toBeFocused();
  // „Dodaj leczenie” z menu otwiera dotychczasowy wybór rodzaju leczenia; zamknięcie wraca na „⋯”.
  await button.click();
  await menuItems(frame).last().click();
  const chooser = frame.locator('#vhomePatientTreatmentChooser');
  await expect(chooser).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(chooser).toBeHidden();
  await expect(button).toBeFocused();
});

test('kilka leczeń: przełącznik zamiast kafli, szczegóły wybranego leczenia, wybór zostaje po zmianie zakładki Karty, wykres „Trend dawki” po powrocie do rhGH', async ({ page }) => {
  const { frame } = await openTreatment(page, MANY);
  await expect(frame.locator(`${LINE} .vpt-dx-label`)).toHaveText('Rozpoznania');
  await expect(frame.locator(`${LINE} .vpt-dx-chip .vpt-dx-name`)).toHaveText(['E23.0 Niedoczynność przysadki', 'E66.0 Otyłość spowodowana nadmierną podażą energii']);
  await expect(frame.locator(`${SWITCHER} .vpt-dx-label`)).toHaveText('Leczenia');
  const tabs = switchTabs(frame);
  await expect(tabs).toHaveText(['rhGH· aktywne', 'Leczenie otyłości· aktywne', 'Zakończone (1)']);
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(`${ROOT} .vpt-episode-grid`)).toHaveCount(0);
  await expect(frame.locator(GH)).toBeVisible();
  await expect(frame.locator(GH)).toHaveAttribute('role', 'tabpanel');
  await expect(frame.locator(DETAIL)).toHaveCount(0);
  // Nad kaflem GH: dwa chipy, „⋯” i trzy pozycje przełącznika — bez „Dodaj…”, „Edytuj” i „Przebieg”.
  expect((await controlsAbove(frame, GH)).length).toBe(6);
  // Wykres „Trend dawki” narysowany przed przełączeniem.
  await ghTab(frame, 'Trend dawki').click();
  const chart = frame.locator(`${GH} .vilda-kg-trend svg`).first();
  await expect(chart).toBeVisible();
  // Leczenie otyłości: kafel GH schowany, szczegóły leczenia w panelu przełącznika.
  await tabs.nth(1).click();
  await expect(switchTabs(frame).nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(GH)).toBeHidden();
  const detail = frame.locator(DETAIL);
  await expect(detail).toHaveAttribute('role', 'tabpanel');
  await expect(detail.locator('.vpt-title-row h4')).toHaveText('Leczenie otyłości');
  await expect(detail.locator('.vpt-title-row .vpt-badge')).toHaveText('Aktywne');
  await expect(detail.locator('.vpt-heading .vpt-meta').first()).toHaveText('Postępowanie niefarmakologiczne · od 20.07.2026');
  await expect(detail.getByRole('button', { name: 'Edytuj leczenie' })).toBeVisible();
  await expect(detail).toContainText('E66.0');
  // Wybór zostaje po przejściu na inną zakładkę Karty i powrocie.
  await showCardTab(frame, 'notes');
  await showCardTab(frame, 'treatment');
  await expect(switchTabs(frame).nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(DETAIL).locator('.vpt-title-row h4')).toHaveText('Leczenie otyłości');
  // Zakończone (1): zakres dat w nagłówku, bez osobnego wiersza „Zakończenie”.
  await switchTabs(frame).nth(2).click();
  await expect(frame.locator(DETAIL).locator('.vpt-title-row h4')).toHaveText('Suplementacja witaminy D');
  await expect(frame.locator(DETAIL).locator('.vpt-title-row .vpt-badge')).toHaveText('Zakończone');
  await expect(frame.locator(DETAIL).locator('.vpt-heading .vpt-meta').first()).toHaveText('Farmakoterapia · 14.01.2025–30.09.2025');
  await expect(frame.locator(`${SWITCHER} .vpt-switcher-sub`)).toHaveCount(0);
  // Klawiatura w przełączniku: strzałki przenoszą fokus między pozycjami.
  await switchTabs(frame).nth(2).focus();
  await page.keyboard.press('ArrowRight');
  await expect(switchTabs(frame).nth(0)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(switchTabs(frame).nth(2)).toBeFocused();
  // Powrót do rhGH: kafel GH widoczny, zakładka „Trend dawki” zostaje, wykres ma wymiary.
  await switchTabs(frame).nth(0).click();
  await expect(frame.locator(GH)).toBeVisible();
  await expect(frame.locator(DETAIL)).toHaveCount(0);
  await expect(ghTab(frame, 'Trend dawki')).toHaveAttribute('aria-selected', 'true');
  await expect(chart).toBeVisible();
  const box = await frame.locator(`${GH} .vilda-kg-trend svg`).first().boundingBox();
  expect(box.width).toBeGreaterThan(300);
  expect(box.height).toBeGreaterThan(100);
  // Menu „⋯” z dwoma rozpoznaniami: osobna pozycja edycji dla każdego.
  await frame.locator(MENU_BUTTON).click();
  await expect(menuItems(frame)).toHaveText(['Dodaj rozpoznanie', 'Edytuj rozpoznanie E23.0zmiana w wizycie z 19.10.2026',
    'Edytuj rozpoznanie E66.0zmiana w wizycie z 20.07.2026', 'Dodaj leczenie']);
  await page.keyboard.press('Escape');
});

test('dwa zakończone leczenia: „Zakończone (2)” rozwija drugi rząd z ich nazwami', async ({ page }) => {
  const { frame } = await openTreatment(page, TWO_CLOSED);
  await expect(switchTabs(frame)).toHaveText(['rhGH· aktywne', 'Zakończone (2)']);
  await switchTabs(frame).nth(1).click();
  const sub = frame.locator(`${SWITCHER} .vpt-switcher-sub [role="tab"]`);
  await expect(sub).toHaveText(['Dieta fikcyjna', 'Suplementacja witaminy D']);
  await expect(sub.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(DETAIL).locator('.vpt-title-row h4')).toHaveText('Dieta fikcyjna');
  // Przegląd PR #1255: zakończone leczenie bez daty początku nie gubi daty zakończenia (brak osobnego wiersza „Zakończenie”).
  await expect(frame.locator(DETAIL).locator('.vpt-heading .vpt-meta').first()).toHaveText('Postępowanie niefarmakologiczne · do 01.09.2024');
  await sub.nth(1).click();
  await expect(frame.locator(`${SWITCHER} .vpt-switcher-sub [role="tab"]`).nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(DETAIL).locator('.vpt-title-row h4')).toHaveText('Suplementacja witaminy D');
  await expect(frame.locator(DETAIL).locator('.vpt-heading .vpt-meta').first()).toHaveText('Farmakoterapia · 14.01.2025–30.09.2025');
  await expect(frame.locator(GH)).toBeHidden();
  await switchTabs(frame).nth(0).click();
  await expect(frame.locator(`${SWITCHER} .vpt-switcher-sub`)).toHaveCount(0);
  await expect(frame.locator(GH)).toBeVisible();
});

test('pacjent bez zapisów: przyciski „Dodaj rozpoznanie” i „Dodaj leczenie” widoczne, bez menu „⋯”', async ({ page }) => {
  const { frame } = await openTreatment(page, EMPTY);
  const line = frame.locator(LINE);
  await expect(line.locator('.vpt-dx-none')).toHaveText('nie uzupełniono');
  await expect(frame.locator(MENU_BUTTON)).toHaveCount(0);
  await expect(line.getByRole('button', { name: 'Dodaj rozpoznanie' })).toBeVisible();
  const empty = frame.locator(`${ROOT} .vpt-no-therapy`);
  await expect(empty).toContainText('Nie zapisano jeszcze leczenia.');
  await empty.getByRole('button', { name: 'Dodaj leczenie' }).click();
  await expect(frame.locator('#vhomePatientTreatmentChooser')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(empty.getByRole('button', { name: 'Dodaj leczenie' })).toBeFocused();
});

test('sam panel monitorowania otyłości, bez rozpoznań i leczeń z listy: „Dodaj leczenie” w menu „⋯”', async ({ page }) => {
  const { frame } = await openTreatment(page, OBESITY_ONLY);
  await expect(frame.locator(`${ROOT} .vpt-legacy .vilda-ko-karta`)).toBeVisible();
  await expect(frame.locator(`${ROOT} .vpt-no-therapy`)).toHaveCount(0);
  await expect(frame.locator(LINE).getByRole('button', { name: 'Dodaj rozpoznanie' })).toBeVisible();
  await frame.locator(MENU_BUTTON).click();
  await expect(menuItems(frame)).toHaveText(['Dodaj rozpoznanie', 'Dodaj leczenie']);
  await menuItems(frame).last().click();
  await expect(frame.locator('#vhomePatientTreatmentChooser')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(frame.locator(MENU_BUTTON)).toBeFocused();
});
