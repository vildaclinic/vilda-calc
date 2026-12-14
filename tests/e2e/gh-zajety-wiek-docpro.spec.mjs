import { expect, test } from '../support/test-czas.mjs';
import { K10, K8, W7, docPro, komunikat, punkty, wsteczny, zamknijKomunikat } from '../support/gh-wznowienie.mjs';

// ZM 5–7 (zmiana kliniczna, decyzje właściciela 2026-12-11, makieta etapu 4c WK3, WK5 i WK6 w. 3; docs/clinical/
// ALGORITHMS.md P-GH-JEDEN-WIEK). Monitor GH na DocPro, do etapu 5: jeden punkt leczenia na wiek w latach i miesiącach,
// jak w Karcie pacjenta. Przyciski Włączenie / Kontynuacja / Zakończenie leczenia w wieku wizyty zajętym przez punkt,
// punkt wsteczny w wieku innego punktu i „Edytuj” ze zmianą wieku na wiek innego punktu — okno „Informacja” z tekstem
// „W wieku … pacjent ma już punkt leczenia GH.”, bez zapisu; formularz wsteczny i formularz edycji zostają otwarte.
// Edycja bez zmiany wieku — zapis jak dotąd. Wizyta DocPro: 10 l. 0 mies. (docPro). Dane wyłącznie FIKCYJNE.
// 5a (E5 3–4): GH w DocPro jest tylko do odczytu; ten plik sprawdza logikę zmian punktów w monitorze DocPro (droga cofnięcia
// 5a do etapu 5b), więc działa w trybie edycji (ghDocProTrybEdycji). Tryb produkcyjny: gh-docpro-tylko-odczyt.spec.mjs.
test.use({ serviceWorkers: 'block', ghDocProTrybEdycji: true });

const ZAJETY = (wiek) => `W wieku ${wiek} pacjent ma już punkt leczenia GH.`;
const LISTA = [['start', 7, 0], ['continue', 8, 0], ['continue', 10, 0]];
const modul = (page) => page.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []).map((p) => [p.type, p.ageYears, p.ageMonths]));

async function edytuj(page, id) {
  await page.click(`.edit-gh-pt-btn[data-id="${id}"]`);
  await page.evaluate(() => {
    const o = document.getElementById('ghEditOverlay');
    const b = o && Array.from(o.querySelectorAll('button')).find((x) => x.textContent === 'Rozumiem');
    if (b) b.click();
  });
  await expect(page.locator('#ghTherapyEditContainer')).toBeVisible();
}

test('ZM 5–7: DocPro odmawia punktu w zajętym wieku (przyciski karty, punkt wsteczny, „Edytuj”) z tekstem Karty, bez zapisu', async ({ page }) => {
  test.setTimeout(150_000);
  const bledy = [];
  page.on('pageerror', (e) => bledy.push(String(e && e.message)));
  await docPro(page, [W7, K8, K10]);

  // Przyciski karty w wieku wizyty (10 l. 0 mies.) — zajęty przez Kontynuację.
  for (const przycisk of ['#btnGhContinue', '#btnGhEnd', '#btnGhStart']) {
    await page.click(przycisk);
    await expect(komunikat(page), przycisk).toHaveText(ZAJETY('10 l. 0 mies.'));
    await zamknijKomunikat(page);
  }
  expect(await punkty(page)).toEqual(LISTA);
  expect(await modul(page)).toEqual(LISTA);

  // Punkt wsteczny w wieku Kontynuacji 8 l. 0 mies.: odmowa przed regułą kursów, formularz zostaje otwarty z danymi.
  await wsteczny(page, 'continue', 8, 0, 21, 117);
  await expect(komunikat(page)).toHaveText(ZAJETY('8 l. 0 mies.'));
  await zamknijKomunikat(page);
  await expect(page.locator('#ghTherapyRetroContainer')).toBeVisible();
  await expect(page.locator('#ghRetroAge')).toHaveValue('8');
  // Ten sam formularz, wolny wiek 9 l. 0 mies.: zapis.
  await page.fill('#ghRetroAge', '9');
  await page.fill('#ghRetroHeight', '123');
  await page.fill('#ghRetroWeight', '24');
  await page.click('#btnGhRetroAdd');
  await expect.poll(() => punkty(page)).toEqual([...LISTA, ['continue', 9, 0]]);

  // „Edytuj” Kontynuacji 10;0 na wiek 8;0 (zajęty): odmowa, formularz edycji otwarty, nic nie zapisano.
  await edytuj(page, K10.id);
  await page.fill('#ghEditAge', '8');
  await page.fill('#ghEditAgeMonths', '0');
  await page.click('#btnGhContinue');
  await expect(komunikat(page)).toHaveText(ZAJETY('8 l. 0 mies.'));
  await zamknijKomunikat(page);
  await expect(page.locator('#ghTherapyEditContainer')).toBeVisible();
  expect(await modul(page)).toEqual([...LISTA, ['continue', 9, 0]]);
  // Bez zmiany wieku (tylko wzrost): zapis jak dotąd.
  await page.fill('#ghEditAge', '10');
  await page.fill('#ghEditAgeMonths', '0');
  await page.fill('#ghEditHeight', '130.5');
  await page.click('#btnGhContinue');
  await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
  await expect.poll(() => page.evaluate((id) => window.ghTherapyPoints.find((p) => p.id === id).height, K10.id)).toBe(130.5);
  expect(bledy).toEqual([]);
});
