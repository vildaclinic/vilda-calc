import { test } from '@playwright/test';
import {
  epikryzaPro, kartaPacjenta, kartyDocpro, klasycznyKalkulator, nowyGabinet, pakietBadan,
} from '../support/przyciski-kopiowania-wyglad.mjs';

// P-KOPIUJ-WYGLAD (decyzja właściciela 2026-12-02): przyciski kopiujące podsumowania, wyniki
// i zalecenia wyglądają jak „Skopiuj podsumowanie wyników” z zakładki Status karty pacjenta.
// Na komputerze: fioletowe tło, ciemnofioletowe pismo, obrys, zaokrąglenie 14 px i cień.
// Wariant dotykowy: tests/e2e/przyciski-kopiowania-wyglad-mobile.spec.mjs. Strażnik źródeł:
// tests/unit/przyciski-kopiowania-wyglad.test.mjs. Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block' });

test('wzorzec: „Skopiuj podsumowanie wyników” w zakładce Status karty pacjenta', async ({ page }) => {
  await kartaPacjenta(page, false);
});

test('docpro: przyciski kopiujące zalecenia w kartach leczenia mają wygląd wzorca', async ({ page }) => {
  test.setTimeout(240_000);
  await kartyDocpro(page, false);
});

test('nowy Gabinet: kafel podsumowania, dieta i Dokumenty mają wygląd wzorca, a kafel zachowuje układ', async ({ page }) => {
  test.setTimeout(240_000);
  await nowyGabinet(page, false);
});

test('klasyczny kalkulator: podsumowanie i zalecenia mają wygląd wzorca, epikryza wymaga PRO', async ({ page }) => {
  test.setTimeout(180_000);
  await klasycznyKalkulator(page, false);
});

test('przelicznik jednostek: „Kopiuj wyniki” w pakiecie badań ma wygląd wzorca', async ({ page }) => {
  await pakietBadan(page, false);
});

test('epikryza PRO: „Kopiuj tekst” ma wygląd wzorca', async ({ page }) => {
  test.setTimeout(180_000);
  await epikryzaPro(page, false);
});
