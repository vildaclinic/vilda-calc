import { expect, test } from '../support/test-czas.mjs';
import { O1, karta, kartaOtylosci, opisKarty, otworz, widokKarty, zakladki, zapisz } from '../support/karta-leczenie.mjs';

// P-KARTA-LECZENIE, etap 2: z dziesięciu testów karty leczenia otyłości został jeden (polecenie właściciela 2026-12-30,
// P-OTYLOSC-MNIEJ-TESTOW w ALGORITHMS.md). Pilnuje, że „Przegląd” i ocena są z bieżącego cyklu, a nie z zakończonego.
// Dane wyłącznie FIKCYJNE; sejf zakładany w teście.
test.use({ serviceWorkers: 'block', chwila: '2026-11-19T11:00:00Z' });

const O1_PRZEGLAD = [['Aktualna dawka', '2,4 mg', '1×/tydz. · od 10.11.2026'], ['Czas leczenia', '20 tyg.', 'od 23.06.2026 (17 l. 6 mies.)'],
  ['Masa', '84 kg', '−7,9 kg (−8,6%) od włączenia'], ['BMI', '34,1', '−8,6% od włączenia · próg ChPL ≥5%']];
// P-OCENA-OD-DAWKI (Z32): termin z wpisu z 2,4 mg (10.11.2026 + 12 tyg.); dotąd „oceń po 12 tyg.”, liczone z założonego czasu zwiększania dawki.
const O1_LINIA = '⏳Za wcześnie na ocenę — oceń od 02.02.2027Dawka 2,4 mg we wpisach od 10.11.2026.Szczegóły oceny';

async function leczenie(page) {
  await zakladki(page).filter({ hasText: 'Leczenie' }).click();
  await expect(kartaOtylosci(page)).toBeVisible();
}

test('KO-6 dwa cykle: „Przegląd” z bieżącego cyklu, przełącznik cykli w „Analizie” (zmienia panel, nie „Przegląd”)', async ({ page }) => {
  test.setTimeout(150_000);
  await otworz(page);
  const W = O1.obesityTherapyPoints[0];
  const cykl1 = [{ ...W, id: 'c1-w', dateISO: '2025-06-10', ageYears: 16, ageMonths: 6, weight: 95, height: 156 },
    { ...W, id: 'c1-k', type: 'continue', dateISO: '2025-10-14', ageYears: 16, ageMonths: 10, weight: 92, height: 156.5, dose: '1 mg' },
    { ...W, id: 'c1-z', type: 'end', dateISO: '2025-12-09', ageYears: 16, ageMonths: 11, weight: 92.5, height: 156.5, dose: '' }];
  const pid = await zapisz(page, { ...O1, obesityTherapyPoints: [...cykl1, ...O1.obesityTherapyPoints] });
  await karta(page, pid);
  await leczenie(page);
  const k = kartaOtylosci(page);
  await expect(k.locator('.vilda-gh-summary-head .vilda-gh-summary-chip')).toHaveText(['aktywne', 'cykl 2 z 2']);
  expect(await opisKarty(page)).toEqual(expect.objectContaining({ kafelki: O1_PRZEGLAD, linia: O1_LINIA }));
  await widokKarty(page, 'analiza').click();
  await expect(k.locator('.vilda-ko-cicha')).toHaveText('Wegovy (semaglutyd) – s.c. 1×/tydz. · Semaglutyd (agonista receptora GLP‑1) · 2 punkty kontrolne w cyklu (5 łącznie)');
  const cykle = k.locator('.vilda-ob-seg button');
  await expect(cykle).toHaveText(['Cykl 2 · Wegovy · bieżący', 'Cykl 1 · Wegovy']);
  await cykle.nth(1).click();
  await expect(k.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText(/^Cykl zakończony/);
  expect(await opisKarty(page)).toEqual(expect.objectContaining({ wybrany: 'Analiza', kafelki: O1_PRZEGLAD, linia: O1_LINIA }));
  // „Szczegóły oceny” z „Przeglądu” (linia opisuje cykl 2) — panel wraca do bieżącego cyklu
  await widokKarty(page, 'przeglad').click();
  await k.getByRole('button', { name: 'Szczegóły oceny' }).click();
  await expect(widokKarty(page, 'analiza')).toHaveAttribute('aria-selected', 'true');
  await expect(cykle.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(k.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText('Za wcześnie na ocenę — oceń od 02.02.2027');
  await expect(k.locator('.vilda-oba-verdict')).toBeFocused();
});
