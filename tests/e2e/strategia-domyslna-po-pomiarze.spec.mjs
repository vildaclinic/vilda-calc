import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';

// P-STRATEGIA-DOMYSLNA (docs/clinical/ALGORITHMS.md). Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000, chwila: '2026-12-17T13:00:00Z' });
test.setTimeout(240_000);

const przycisk = (gdzie, name) => gdzie.getByRole('button', { name, exact: true });
/** Karta diety na „Analizie”: nazwa strategii i limit kcal na dobę. */
async function plan(page, strategia, kcal) {
  const karta = page.locator('#vhomeDietCard');
  await expect(karta).toContainText(strategia);
  await expect(karta).toContainText(new RegExp(`≤\\s${kcal.replace(' ', '\\s')}\\skcal`));
}
async function wybierz(page, strategia) {
  await przycisk(page, 'Otwórz plan żywieniowy').click();
  const okno = page.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
  await okno.locator('[data-home-diet-field="strategy"]').selectOption(strategia);
  const zastosuj = okno.getByRole('button', { name: /^(Zastosuj założenia|Zastosuj dane)$/ });
  await zastosuj.click();
  await expect(zastosuj).toBeDisabled();
  await przycisk(okno, 'Zamknij zalecenia dietetyczne').click();
  await expect(okno).toBeHidden();
}
async function odswiez(page) {
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
}

test('dawny pomiar dopisany, poprawiony i usunięty od razu przelicza strategię domyślną, a wybranej nie zmienia', async ({ page }) => {
  await createFictionalVault(page);
  await openAnonymousForm(page);
  for (const [id, value] of Object.entries({ age: '8', ageMonths: '0', height: '130', weight: '48' })) await page.locator('#' + id).fill(value);
  await page.locator('#sex').selectOption('F');
  await page.locator('#weight').blur();
  const wzrastanie = async praca => {
    await page.locator('[data-growth-open="data"]').first().click();
    const okno = page.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
    await praca(okno);
    await przycisk(okno, 'Zastosuj dane').click();
    await expect(okno).toBeHidden();
  };
  const pomiar = (wzrost, masa = '42') => async okno => {
    if (!await okno.locator('[data-growth-row]').count()) await okno.locator('[data-growth-add]').click();
    for (const [i, v] of ['7', '0', wzrost, masa].entries()) await okno.locator(`[data-growth-history-field="${i}"]`).fill(v);
  };
  await wzrastanie(async okno => {
    await okno.locator('[data-growth-field="advMotherHeight"]').fill('160');
    await okno.locator('[data-growth-field="advFatherHeight"]').fill('172');
  });
  await plan(page, 'Redukcja masy', '1 650');

  // 2 cm w ciągu roku to tempo poniżej normy: domyślna jest stabilizacja (P-DIETA, raty G1 i G3). 7 cm/rok jest w normie.
  await wzrastanie(pomiar('128'));
  await plan(page, 'Stabilizacja masy', '1 900');
  await odswiez(page);
  await plan(page, 'Stabilizacja masy', '1 900');
  await wzrastanie(pomiar('123'));
  await plan(page, 'Redukcja masy', '1 650');
  await wzrastanie(pomiar('128'));
  await plan(page, 'Stabilizacja masy', '1 900');
  // Sama masa dawnego pomiaru nie zmienia strategii, ale plan ostrzega o zbyt szybkim ubytku. Po poprawce ostrzeżenie znika.
  const ubytek = async jest => {
    await przycisk(page, 'Otwórz plan żywieniowy').click();
    const okno = page.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
    await expect(okno.getByText(/Ubytek masy ok\. 3,9/).filter({ visible: true })).toHaveCount(jest ? 1 : 0);
    await przycisk(okno, 'Zamknij zalecenia dietetyczne').click();
    await expect(okno).toBeHidden();
  };
  await ubytek(false);
  await wzrastanie(pomiar('128', '95'));
  await ubytek(true);
  await wzrastanie(pomiar('128'));
  await ubytek(false);
  await plan(page, 'Stabilizacja masy', '1 900');
  await wzrastanie(okno => okno.locator('.vhome-growth-remove').first().click());
  await plan(page, 'Redukcja masy', '1 650');

  await wzrastanie(pomiar('128'));
  await plan(page, 'Stabilizacja masy', '1 900');
  await wybierz(page, 'reduction');
  await plan(page, 'Redukcja masy', '1 650');
  await wzrastanie(pomiar('127.5'));
  await plan(page, 'Redukcja masy', '1 650');
  await wybierz(page, 'stabilization');
  await wzrastanie(pomiar('123'));
  await plan(page, 'Stabilizacja masy', '1 900');
});

test('okno zaleceń otwarte przed końcem przeliczenia: stare ostrzeżenie znika, a nowe się pojawia bez zamykania okna', async ({ page }) => {
  await createFictionalVault(page);
  await openAnonymousForm(page);
  for (const [id, value] of Object.entries({ age: '8', ageMonths: '0', height: '130', weight: '48' })) await page.locator('#' + id).fill(value);
  await page.locator('#sex').selectOption('F');
  await page.locator('#weight').blur();
  const okno = page.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
  const ostrzezenie = okno.locator('.vhome-diet-plan-notices').getByText(/Ubytek masy ok\. 3,9/).filter({ visible: true });
  const pomiar = async masa => {
    await page.locator('[data-growth-open="data"]').first().click();
    const dane = page.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
    if (!await dane.locator('[data-growth-row]').count()) await dane.locator('[data-growth-add]').click();
    for (const [i, v] of ['7', '0', '128', masa].entries()) await dane.locator(`[data-growth-history-field="${i}"]`).fill(v);
    await przycisk(dane, 'Zastosuj dane').click();
    await expect(dane).toBeHidden();
  };
  await pomiar('42');
  await plan(page, 'Stabilizacja masy', '1 900');
  // Wolny komputer: przeliczenie planu po zmianie dawnego pomiaru czeka, aż okno zaleceń będzie otwarte.
  for (const [masa, bylo, jest] of [['95', 0, 1], ['42', 1, 0]]) {
    await page.evaluate(() => {
      const przelicz = window.debouncedUpdate;
      window.czeka = 0;
      window.debouncedUpdate = () => { window.czeka += 1; };
      window.dokoncz = () => { window.debouncedUpdate = przelicz; przelicz(); };
    });
    await pomiar(masa);
    await expect.poll(() => page.evaluate(() => window.czeka)).toBeGreaterThan(0);
    await przycisk(page, 'Otwórz plan żywieniowy').click();
    await expect(okno).toBeVisible();
    await expect(ostrzezenie).toHaveCount(bylo);
    // Rozwinięty pełny wynik, fokus i przewinięcie zostają.
    const pelny = okno.locator('#vhomeDietNativePlan'), naglowek = pelny.locator(':scope > summary');
    await okno.locator('#vhomeDietPlanSummary details > summary').first().click();
    await naglowek.click();
    await expect(naglowek).toBeFocused();
    await pelny.evaluate(el => { window.dawnyWynik = el; });
    const przewiniete = await okno.locator('.vhome-dialog-body').evaluate(el => el.scrollTop);
    await page.evaluate(() => window.dokoncz());
    await expect(ostrzezenie).toHaveCount(jest);
    await expect.poll(() => page.evaluate(() => window.dawnyWynik.isConnected)).toBe(false);
    await expect(pelny).toHaveJSProperty('open', true);
    await expect(naglowek).toBeFocused();
    expect(przewiniete).toBeGreaterThan(0);
    expect(await okno.locator('.vhome-dialog-body').evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await expect(okno).toBeVisible();
    await przycisk(okno, 'Zamknij zalecenia dietetyczne').click();
    await expect(okno).toBeHidden();
  }
});
