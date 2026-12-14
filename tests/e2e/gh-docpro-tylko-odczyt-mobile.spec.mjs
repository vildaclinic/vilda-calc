// P-GH-DO-KARTY, krok 5a — telefon (projekt mobile-chromium; decyzje właściciela E5 16 i 5A 4, makieta E5-10, plansza 5A7):
// DocPro tylko do odczytu — krótsza belka, przycisk na całą szerokość, stuknięcie w nieaktywny przycisk pokazuje dymek
// i niczego nie zmienia, tabela punktów: Rodzaj, Wiek, Dawka. Tryb produkcyjny (bez ghDocProTrybEdycji). Dane FIKCYJNE.
import { expect, test } from '../support/test-czas.mjs';
import { K10, K8, W7, docPro, punkty } from '../support/gh-wznowienie.mjs';

const POWOD = 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.';
test.use({ serviceWorkers: 'block' });

// Przycisk w miejscu przed stuknięciem z force (aria-disabled — zwykłe stuknięcie odmawia, a force nie czeka na stabilność).
async function przyciskWMiejscu(btn) {
  await btn.evaluate(b => b.scrollIntoView({ block: 'center' }));
  let poprzednie = '';
  await expect.poll(async () => {
    const teraz = JSON.stringify(await btn.boundingBox());
    const stoi = teraz === poprzednie;
    poprzednie = teraz;
    return stoi;
  }, { intervals: [150] }).toBe(true);
}

test('5A 4 (telefon): krótka belka, dymek po stuknięciu bez zmian w punktach, tabela Rodzaj · Wiek · Dawka', async ({ page }) => {
  test.setTimeout(150_000);
  await docPro(page, [W7, K8, K10]);
  const belka = page.locator('#ghTylkoOdczyt');
  await expect(belka).toBeVisible();
  await expect(belka.locator('.gh-odczyt-tekst')).toHaveText('Leczenie hormonem wzrostu prowadzisz w Karcie pacjenta. Tu dane są tylko do odczytu.',
    { useInnerText: true });
  await expect(belka.locator('.gh-odczyt-dalej')).toBeHidden();

  // Stuknięcie w nieaktywne przyciski paska: dymek w oknie, bez okien i bez zmiany listy. Otwarty dymek zasłania rząd
  // przycisków pod nim, więc — jak lekarz — zamykamy go stuknięciem obok (w tekst belki) przed kolejnym przyciskiem.
  for (const sel of ['#btnGhStart', '#btnGhContinue', '#btnGhRetro']) {
    const btn = page.locator(sel);
    await expect(btn).toHaveAttribute('aria-disabled', 'true');
    await przyciskWMiejscu(btn);
    await btn.tap({ force: true });
    const tip = page.locator(`[id="${await btn.getAttribute('aria-describedby')}"]`);
    await expect(tip).toHaveText(POWOD);
    await expect(tip).toBeVisible();
    await expect(tip).toBeInViewport({ ratio: 1 });
    await belka.locator('.gh-odczyt-tekst').tap();
    await expect(tip).toBeHidden();
  }
  await expect(page.locator('#ghDeleteOverlay')).toHaveCount(0);
  await expect(page.locator('#ghInfoOverlay')).toHaveCount(0);
  await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
  expect(await punkty(page)).toEqual([['start', 7, 0], ['continue', 8, 0], ['continue', 10, 0]]);

  // Tabela: widoczne tylko Rodzaj, Wiek i Dawka; od najstarszego; bez kolumny Edytuj/Usuń; bez przewijania w bok.
  const naglowki = await page.locator('#ghTherapyMonitorCard table:has(> #ghTherapyTbody) th').evaluateAll(ths => ths
    .filter(th => getComputedStyle(th).display !== 'none').map(th => th.textContent.trim()));
  expect(naglowki).toHaveLength(3);
  expect(naglowki[1]).toBe('Wiek');
  expect(naglowki[2]).toBe('Dawka');
  await expect(page.locator('#ghTherapyTbody .edit-gh-pt-btn').first()).toBeHidden();
  await expect(page.locator('#ghTherapyTbody .delete-gh-pt-btn').first()).toBeHidden();
  // Wiersze punktów (bez wiersza nagłówka „Program terapeutyczny: …”).
  const wieki = await page.locator('#ghTherapyTbody tr:has(.edit-gh-pt-btn)').evaluateAll(rows => rows.map(r => r.children[1].textContent.trim()));
  expect(wieki).toHaveLength(3);
  expect(wieki[0]).toMatch(/^7\b/);
  expect(wieki[2]).toMatch(/^10\b/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
});

// Pusta lista punktów na telefonie (E5 3, plansza 5A1): pasek przycisków też nieaktywny z dymkiem, opis „Dodaj punkty…”
// ukryty; stuknięcie pokazuje dymek i nie dodaje punktu (wcześniej gałąź pustej listy pomijała tryb odczytu).
test('5A 4 (telefon): pusta lista punktów — przyciski nieaktywne z dymkiem, opis ukryty, stuknięcie bez zmian', async ({ page }) => {
  test.setTimeout(150_000);
  await docPro(page, []);
  const karta = page.locator('#ghTherapyMonitorCard');
  await expect(karta).toHaveClass(/\bgh-odczyt\b/);
  await expect(karta.locator('.gh-monitor-opis')).toBeHidden();
  await expect(page.locator('#ghTherapyTbody')).toContainText('Brak zapisanych punktów leczenia.');
  const belka = page.locator('#ghTylkoOdczyt');
  for (const sel of ['#btnGhStart', '#btnGhContinue', '#btnGhEnd', '#btnGhRetro']) {
    const btn = page.locator(sel);
    await expect(btn).toHaveAttribute('aria-disabled', 'true');
    await przyciskWMiejscu(btn);
    await btn.tap({ force: true });
    const tip = page.locator(`[id="${await btn.getAttribute('aria-describedby')}"]`);
    await expect(tip).toHaveText(POWOD);
    await expect(tip).toBeVisible();
    await expect(tip).toBeInViewport({ ratio: 1 });
    await belka.locator('.gh-odczyt-tekst').tap();
    await expect(tip).toBeHidden();
  }
  await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
  await expect(page.locator('#ghInfoOverlay')).toHaveCount(0);
  expect(await punkty(page)).toEqual([]);
});
