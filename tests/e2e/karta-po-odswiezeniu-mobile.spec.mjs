import { expect, test } from '@playwright/test';
import { openMenuPatient } from '../support/chrome-menu-fixture.mjs';
import { kartaPoOdswiezeniu, oczekujEdycjiOstatniejWizyty } from '../support/karta-po-odswiezeniu.mjs';

// P-KARTA-PO-ODSWIEZENIU (decyzja właściciela 2026-12-08), telefon: po ponownym
// uruchomieniu aplikacji karta otwarta z szuflady menu albo z okienka pigułki w nagłówku
// pokazuje ostatnią wizytę „Tylko odczyt”, a „Edytuj wizytę z …” jest w okienku pigułki
// (P-NAGLOWKI-TELEFON-A: na telefonie nagłówek karty nie powtarza okienka).
// Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

test('telefon: po ponownym uruchomieniu karta z szuflady ma „Edytuj wizytę z …”', async ({ page }) => {
  const { start, ids, etykieta } = await kartaPoOdswiezeniu(page);
  await openMenuPatient(page);
  const { label } = await oczekujEdycjiOstatniejWizyty(start, ids.a);
  expect(label).toBe(etykieta);
});

test('telefon: po ponownym uruchomieniu „Otwórz kartę pacjenta” w pigułce ma „Edytuj wizytę z …”', async ({ page }) => {
  const { start, ids, etykieta } = await kartaPoOdswiezeniu(page);
  const pill = page.locator('#vildaHeaderSaveStatus');
  await expect(pill).toBeVisible();
  await expect(pill.locator('[data-header-save-label]')).toHaveText('Tylko odczyt');
  await pill.click();
  // P-OKIENKO-PACJENTA-A: poza kartą głównym działaniem okienka jest „Otwórz kartę pacjenta”.
  const open = page.locator('.vilda-save-popover [data-vsp-action="card"]');
  await expect(open).toHaveText('Otwórz kartę pacjenta');
  await open.click();
  const { label } = await oczekujEdycjiOstatniejWizyty(start, ids.a);
  expect(label).toBe(etykieta);
});
