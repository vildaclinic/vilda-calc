import { expect, test } from '../support/test-czas.mjs';
import { K10, K8, W7, docPro, komunikat, punkty, zamknijKomunikat } from '../support/gh-wznowienie.mjs';

// ZM 5–7 (decyzje właściciela 2026-12-11) — telefon (projekt mobile-chromium): odmowa DocPro przy przycisku karty
// w wieku zajętym przez punkt; okno „Informacja” mieści tekst, strona nie przewija się w bok. Dane wyłącznie FIKCYJNE.
// 5a (E5 3–4): GH w DocPro jest tylko do odczytu; odmowa przycisku karty to logika zmian punktów w monitorze DocPro (droga
// cofnięcia 5a do etapu 5b), więc plik działa w trybie edycji (ghDocProTrybEdycji).
test.use({ serviceWorkers: 'block', ghDocProTrybEdycji: true });

test('ZM 5 (telefon): Kontynuacja z karty w wieku Kontynuacji 10 l. 0 mies. — odmowa z tekstem Karty, bez zapisu, bez przewijania w bok', async ({ page }) => {
  test.setTimeout(150_000);
  await docPro(page, [W7, K8, K10]);
  await page.click('#btnGhContinue');
  const tekst = komunikat(page);
  await expect(tekst).toHaveText('W wieku 10 l. 0 mies. pacjent ma już punkt leczenia GH.');
  await expect(tekst).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  await zamknijKomunikat(page);
  expect(await punkty(page)).toEqual([['start', 7, 0], ['continue', 8, 0], ['continue', 10, 0]]);
});
