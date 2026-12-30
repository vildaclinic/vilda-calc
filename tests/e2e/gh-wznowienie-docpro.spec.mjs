import { expect, test } from '../support/test-czas.mjs';
import { K8, KONTYNUACJA_PO_Z, W7, Z9, zaloguj } from '../support/gh-wznowienie.mjs';
import { otworzPomiaryWzrostu, przyciskPunktuGh, wczytajWizyteWzrostowa } from '../support/gabinet-gh-wzrost.mjs';

// P-GH-WZNOWIENIE, część 2 (decyzje właściciela 2026-11-20, W2; docs/clinical/ALGORITHMS.md) — komputer. Wpis
// wznowienia leczenia GH na PRAWDZIWYM DocPro: Włączenie po Zakończeniu przyciskiem karty i formularzem wstecznym,
// odmowa Kontynuacji po Zakończeniu bez nowego Włączenia, tabela z wierszem „Kurs 2 — …”, metryki i B.64 z kursu 2;
// lista z monitora w Karcie pacjenta („kurs 2 z 2”); wiersz na Start po Zakończeniu prowadzi do Włączenia (5a: przez okno
// „Dodaj punkt wsteczny” Karty pacjenta zamiast panelu wiersza).
// Listę startową zasiewamy w pamięci modułu, jak inne testy GH. Dane wyłącznie FIKCYJNE; własne konto sejfu.
test.use({ serviceWorkers: 'block' });

// 5a (E5 3–4): GH w DocPro jest tylko do odczytu. GW-E1 i GW-E2 sprawdzają zapis, odmowy i edycję punktów w monitorze
// DocPro (droga cofnięcia 5a do etapu 5b, tests/support/gh-docpro-tryb.mjs), więc działają w trybie edycji DocPro.
test.describe('GW-E1–E2 w trybie edycji DocPro: wznowienie i odmowy w monitorze GH', () => {
  test.use({ ghDocProTrybEdycji: true });

});

// 5a (E5 8, 5A 5–6): panel wiersza („＋ Zapisz jako punkt leczenia GH”) jest zawsze nieaktywny i się nie otwiera — punkt
// z pomiaru wiersza dodaje się w Karcie pacjenta: „Dodaj punkt GH w Karcie pacjenta” otwiera Kartę na „Punktach leczenia”
// z oknem „Dodaj punkt wsteczny” z pomiarem wiersza. Reguła kursów po Zakończeniu bez zmian: Kontynuacja w wieku wiersza —
// odmowa (tekst KONTYNUACJA_PO_Z, nic nie zapisano), Zakończenie nieaktywne, „Włączenie leczenia” (wznowienie) — zapis.
test('GW-E3: wiersz na Start po Zakończeniu — „Dodaj punkt GH w Karcie pacjenta”, okno punktu wstecznego z pomiarem wiersza: Kontynuacja — odmowa, zapis wznowienia „Włączenie leczenia”', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await page.waitForFunction(() => Boolean(window.VildaProAccess) && Boolean(window.VildaGhPunktZWiersza));
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const t = document.getElementById('resultsModeToggle');
    if (t && !t.checked) { t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); }
    const b = document.getElementById('consent-banner');
    if (b) b.remove();
  });
  const name = 'Fikcyjny Wznowiony';
  await wczytajWizyteWzrostowa(page, {
    name, user: { lastName: 'Fikcyjny', firstName: 'Wznowiony', sex: 'M', age: 10, ageMonths: 6, height: 133, weight: 28, measuredAtISO: '2026-06-17' },
    advanced: { name, data: { name, sex: 'M', currentAgeMonths: 126, currentHeight: 133, currentWeight: 28,
      measurements: [{ ageMonths: 120, height: 130, weight: 27 }] } },
    ghTherapyPoints: [W7, K8, Z9],
  });
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await expect(page.locator('#advMeasurements .measure-row[data-gh-id]')).toHaveCount(3);
  const manualIndex = await page.locator('#advMeasurements .measure-row').evaluateAll(rows =>
    rows.findIndex(row => !row.getAttribute('data-gh-id') && row.querySelector('.adv-height').value === '130'));
  // Dawny przycisk panelu wiersza: nieaktywny; stan pomiaru „gotowy” — po Zakończeniu ten wiek przyjmie Włączenie (nie przerwa).
  const dawny = page.locator('#advMeasurements .measure-row').nth(manualIndex).locator('.gh-z-wiersza-btn');
  await expect(dawny).toBeDisabled();
  await expect(dawny).toHaveAttribute('title', 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.');
  await expect(dawny).toHaveAttribute('data-gh-stan', 'gotowy');
  await expect(dawny).toHaveAttribute('data-gh-powod', '');
  const dialog = await otworzPomiaryWzrostu(page);
  const dodaj = await przyciskPunktuGh(dialog, manualIndex);
  await expect(dodaj).toHaveText('Dodaj punkt GH w Karcie pacjenta');
  await expect(dodaj).not.toHaveAttribute('aria-disabled', 'true');
  await expect(dialog.locator(`[id="${await dodaj.getAttribute('aria-describedby')}"]`))
    .toHaveText('Otworzy Kartę pacjenta: „Punkty leczenia” › „Dodaj punkt wsteczny” z tym pomiarem (10 l. 0 mies., 130 cm, 27 kg).');
  await dodaj.click();
  await expect(dialog).toBeHidden();
  const okno = page.locator('#vhomeGhPointDialog');
  await expect(okno).toBeVisible();
  await expect(page.locator('#ghZWierszaPanel')).toHaveCount(0);
  await expect(okno).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
  await expect(page.locator('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vilda-kg-seg')
    .getByRole('tab', { name: 'Punkty leczenia', exact: true })).toHaveAttribute('aria-selected', 'true');
  // Pomiar wiersza w oknie.
  await expect(okno.getByLabel('Wiek: lata', { exact: true })).toHaveValue('10');
  await expect(okno.getByLabel('miesiące', { exact: true })).toHaveValue('0');
  await expect(okno.getByLabel('Wzrost (cm)', { exact: true })).toHaveValue('130,0');
  await expect(okno.getByLabel('Masa (kg)', { exact: true })).toHaveValue('27,0');
  // Rodzaj po Zakończeniu: Zakończenie nieaktywne; Kontynuacja w wieku wiersza — odmowa przy zapisie, lista bez zmian.
  const rodzaj = okno.getByLabel('Rodzaj punktu');
  expect(await rodzaj.locator('option').evaluateAll(list => list.map(o => [o.value, o.disabled])))
    .toEqual([['start', false], ['continue', false], ['end', true]]);
  await okno.getByLabel('Dawka podawana (mg/dobę)', { exact: true }).fill('0.8');
  await rodzaj.selectOption('continue');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno.locator('.vpt-ghp-alert')).toHaveText(KONTYNUACJA_PO_Z);
  await expect(rodzaj).toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate(() => window.VildaGhPunkty.wczytaj().map((p) => [p.type, p.ageYears, p.ageMonths])))
    .toEqual([['start', 7, 0], ['continue', 8, 0], ['end', 9, 0]]);
  // Włączenie leczenia (wznowienie) z pomiaru wiersza — zapis.
  await rodzaj.selectOption('start');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno).toBeHidden();
  await expect(page.locator('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vpt-ghp .vpt-ghp-status'))
    .toHaveText('Zapisano punkt „Włączenie leczenia” (10 l. 0 mies., 0,8 mg/d). Wskaźniki przeliczone.');
  const modul = await page.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []).map((p) => [p.type, p.ageYears, p.ageMonths]));
  expect(modul).toEqual([['start', 7, 0], ['continue', 8, 0], ['end', 9, 0], ['start', 10, 0]]);
  expect(await page.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []).slice(-1)
    .map((p) => [p.height, p.weight, p.doseAbs])[0])).toEqual([130, 27, 0.8]);
});
