import { test } from '@playwright/test';
import {
  epikryzaPro, kartaPacjenta, kartyDocpro, klasycznyKalkulator, nowyGabinet, pakietBadan,
} from '../support/przyciski-kopiowania-wyglad.mjs';

// P-KOPIUJ-WYGLAD na telefonie: wariant dotykowy wzorca (jaśniejsze tło, bez cienia) obowiązuje
// każdy przycisk kopiujący podsumowania — te same miejsca co na komputerze
// (tests/e2e/przyciski-kopiowania-wyglad.spec.mjs). Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block' });

test('telefon, wzorzec: „Skopiuj podsumowanie wyników” w zakładce Status karty pacjenta', async ({ page }) => {
  await kartaPacjenta(page, true);
});

test('telefon, docpro: przyciski kopiujące zalecenia w kartach leczenia mają wygląd wzorca', async ({ page }) => {
  test.setTimeout(240_000);
  await kartyDocpro(page, true);
});

test('telefon, nowy Gabinet: kafel podsumowania, dieta i Dokumenty mają wygląd wzorca, a kafel zachowuje układ', async ({ page }) => {
  test.setTimeout(240_000);
  await nowyGabinet(page, true);
});

test('telefon, klasyczny kalkulator: podsumowanie i zalecenia mają wygląd wzorca, epikryza wymaga PRO', async ({ page }) => {
  test.setTimeout(180_000);
  await klasycznyKalkulator(page, true);
});

test('telefon, przelicznik jednostek: „Kopiuj wyniki” w pakiecie badań ma wygląd wzorca', async ({ page }) => {
  await pakietBadan(page, true);
});

test('telefon, epikryza PRO: „Kopiuj tekst” ma wygląd wzorca', async ({ page }) => {
  test.setTimeout(180_000);
  await epikryzaPro(page, true);
});
