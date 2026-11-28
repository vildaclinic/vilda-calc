import { expect, test } from '../support/test-czas.mjs';
import { A, B, C, bezPrzewijaniaWBok, geometriaPomiaru, karta, kartaOtylosci, otworz, sekcjaPomiaru, zakladki, zapiszPacjenta } from '../support/status-dziennik.mjs';

// P-STATUS-DZIENNIK — telefon (projekt mobile-chromium; makieta zaakceptowana 2026-11-28). Kafelki sekcji „Pomiar”
// w dwóch kolumnach, jednego rozmiaru; linie „data + źródło”, blok pod kreską i „≈” mieszczą się w kafelku; kafelek BMI
// „Przeglądu” łamie podpis na części; nigdzie nie ma przewijania w bok. Dane wyłącznie FIKCYJNE; sejf zakładany w teście.
test.use({ serviceWorkers: 'block', chwila: '2026-11-28T12:00:00Z' });

test.describe('Karta pacjenta — „Status” z masą z dziennika leczenia (telefon)', () => {
  test('SDM-1 dziecko i dorosły: dwie kolumny, kafelki jednego rozmiaru, treść w kafelku, bez przewijania w bok', async ({ page }) => {
    test.setTimeout(180_000);
    await otworz(page);
    const tryby = [];
    for (const p of [A, B, C]) {
      const id = await zapiszPacjenta(page, p);
      await karta(page, id);
      tryby.push((await sekcjaPomiaru(page)).tryb);
      const g = await geometriaPomiaru(page);
      expect(g.kolumny, 'dwie kolumny').toBe(2);
      expect(g.szerokosci, 'jedna szerokość').toHaveLength(1);
      expect(g.wysokosci, 'jedna wysokość').toHaveLength(1);
      expect(g.wylewa, 'treść mieści się w kafelku').toBe(false);
      expect(await bezPrzewijaniaWBok(page)).toBe(true);
    }
    expect(tryby).toEqual(['szacunek', 'zmierzone', 'pelne']);
  });

  test('SDM-2 „Przegląd”: kafelek BMI „≈” łamie podpis na części, bez wylewania i przewijania w bok', async ({ page }) => {
    test.setTimeout(150_000);
    await otworz(page);
    const pid = await zapiszPacjenta(page, A);
    await karta(page, pid);
    await zakladki(page).filter({ hasText: 'Leczenie' }).click();
    const bmi = kartaOtylosci(page).locator('.vilda-ko-kafel').nth(3);
    await expect(bmi.locator('.vilda-ko-v')).toHaveText('≈ 27,7');
    await expect(bmi.locator('.vilda-ko-sub')).toHaveText('masa 12.11 · wzrost 13.10 · zmierzone 13.10: 28,3 · próg ChPL ≥5%');
    await expect(bmi.locator('.vilda-ko-sub')).toHaveClass(/vilda-ko-sub--stos/);
    const wylewa = await bmi.evaluate((t) => t.scrollWidth > t.clientWidth + 1 || [...t.querySelectorAll('.vilda-ko-cz')]
      .some((c) => c.getBoundingClientRect().right > t.getBoundingClientRect().right + 1));
    expect(wylewa, 'podpis mieści się w kafelku').toBe(false);
    expect(await bezPrzewijaniaWBok(page)).toBe(true);
  });
});
