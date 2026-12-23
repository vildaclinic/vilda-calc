// Pola kalkulatora „Dawka GH / IGF-1” bez pacjenta (decyzja właściciela 5B 3 z 2026-12-22, plansze 5B-2–5B-5): brak masy,
// błędna masa, dawka wpisana przed masą i po niej, preparat tygodniowy, IGF-1 oraz zmiana programu i preparatu.
// Liczy ten sam blok co „Wydanie leku” Karty (home-gabinet-gh-wydanie.spec.mjs), tu bez wizyty. Sama strona, bez konta.
import { expect, test } from '../support/test-czas.mjs';
import { LINIA_BEZ_MASY, czysty, linia, ostrzezenia, otworzStrone, pole, wpisz } from '../support/kalkulator-gh.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-22T10:00:00Z' });

const INNA_MASA = (dawka, masa) => `Dawka ${dawka} była ustalona dla masy ${masa} kg. Jeśli liczysz dla innego pacjenta, kliknij „Wyczyść pola”.`;
const BLEDNA_MASA = 'Sprawdź masę ciała (2–300 kg).';

test('Komputer: Program i Masa ciała w jednym rzędzie, Preparat i obie dawki w następnym; na dole stały tekst zamiast okna „Moduł profesjonalny”', async ({ page }) => {
  await otworzStrone(page);
  const gora = async nazwa => Math.round((await pole(page, nazwa).boundingBox()).y);
  const [program, preparat] = [await gora('program'), await gora('preparat')];
  expect(await gora('masa')).toBe(program);
  expect([await gora('podawana'), await gora('kg')]).toEqual([preparat, preparat]);
  expect(preparat).toBeGreaterThan(program);
  await expect(page.locator('#ghKalkKarta .gh-kalk-foot')).toContainText('Informacje prezentowane w tym kalkulatorze mają charakter wyłącznie edukacyjny i są przeznaczone dla lekarzy. '
    + 'Nie powinny one stanowić podstawy do podejmowania decyzji diagnostycznych ani terapeutycznych.');
  await expect(page.locator('#professionalOverlay')).toHaveCount(0);
});

test('Bez masy jest tylko zalecana dawka na kg; błędna masa nie daje dawki ani zaleceń, a wyjście z pola nie przywraca starej', async ({ page }) => {
  await otworzStrone(page);
  await czysty(page);
  // SGA: 0,036, a nie 0,03571428571428571 — także po wejściu do pola i wyjściu z niego; błędny wpis wraca do zalecanej dawki.
  await pole(page, 'program').selectOption('SGA');
  await expect(pole(page, 'kg')).toHaveValue('0,036');
  await pole(page, 'kg').click();
  await pole(page, 'kg').blur();
  await expect(pole(page, 'kg')).toHaveValue('0,036');
  await wpisz(page, 'kg', 'abc');
  await expect(pole(page, 'kg')).toHaveValue('0,036');
  await wpisz(page, 'masa', '20');
  await expect(pole(page, 'podawana')).toHaveValue('0,7');

  await page.getByRole('button', { name: 'Wyczyść pola' }).click();
  await pole(page, 'program').selectOption('SNP');
  await czysty(page);
  await wpisz(page, 'kg', '0,035');
  await wpisz(page, 'masa', '40,2');
  await expect(pole(page, 'podawana')).toHaveValue('1,4');
  // Powyżej 300 kg komunikat od razu, jeszcze przed wyjściem z pola.
  await pole(page, 'masa').fill('402');
  await expect(ostrzezenia(page)).toHaveText([BLEDNA_MASA]);
  const opis = await pole(page, 'masa').getAttribute('aria-describedby');
  expect(opis.split(' ')).toContain(await ostrzezenia(page).getAttribute('id'));
  for (const masa of ['402', '0,5', '4 0', 'abc']) {
    await wpisz(page, 'masa', masa);
    await expect(ostrzezenia(page)).toHaveText([BLEDNA_MASA]);
    await expect(pole(page, 'masa')).toHaveAttribute('aria-invalid', 'true');
    await expect(pole(page, 'podawana')).toHaveValue('');
    await expect(linia(page)).toBeHidden();
    await expect(pole(page, 'kopiuj')).toBeHidden();
  }
  await pole(page, 'podawana').click();
  await pole(page, 'podawana').blur();
  await expect(pole(page, 'podawana')).toHaveValue('');
  // Pusta masa to nie błąd, a poprawna daje znów wynik. Masa z kropką pokazuje się z przecinkiem, tak jak ją odczytano.
  await wpisz(page, 'masa', '');
  await expect(ostrzezenia(page)).toHaveCount(0);
  await expect(linia(page)).toHaveText(LINIA_BEZ_MASY);
  await wpisz(page, 'masa', '3.200');
  await expect(pole(page, 'masa')).toHaveValue('3,2');
  await expect(pole(page, 'masa')).toHaveAttribute('aria-invalid', 'false');
  await expect(pole(page, 'kopiuj')).toBeVisible();
});

test('Dawka wpisana przed masą zostaje; po zmianie masy mg się nie zmieniają, a linia mówi, dla jakiej masy je ustalono', async ({ page }) => {
  await otworzStrone(page);
  await wpisz(page, 'kg', '0,03');
  await wpisz(page, 'masa', '33');
  await expect(pole(page, 'podawana')).toHaveValue('1,0');

  await page.getByRole('button', { name: 'Wyczyść pola' }).click();
  await wpisz(page, 'podawana', '1,4');
  await expect(pole(page, 'kg')).toHaveValue('');
  await wpisz(page, 'masa', '40,2');
  await expect(pole(page, 'kg')).toHaveValue('0,035');
  await expect(ostrzezenia(page)).toHaveCount(0);
  await wpisz(page, 'masa', '32');
  await expect(pole(page, 'podawana')).toHaveValue('1,4');
  await expect(pole(page, 'kg')).toHaveValue('0,044');
  await expect(ostrzezenia(page)).toHaveText([INNA_MASA('1,4 mg/d', '40,2')]);
  // Zmiana preparatu przenosi dawkę razem z linią; dawka ustalona dla obecnej masy linii nie ma.
  await pole(page, 'preparat').selectOption({ label: 'Genotropin 5,3 mg' });
  await expect(pole(page, 'podawana')).toHaveValue('1,40');
  await expect(ostrzezenia(page)).toContainText([INNA_MASA('1,4 mg/d', '40,2')]);
  await wpisz(page, 'podawana', '0,8');
  await expect(ostrzezenia(page)).toHaveCount(0);

  // Dawka na kg wpisana przed masą zostaje także po zmianie preparatu z ostrzeżenia, razem z ilością leku.
  await page.getByRole('button', { name: 'Wyczyść pola' }).click();
  await pole(page, 'preparat').selectOption({ label: 'Genotropin 5,3 mg' });
  await wpisz(page, 'kg', '0,045');
  await wpisz(page, 'masa', '60');
  await page.getByRole('button', { name: 'Zmień na Genotropin 12 mg' }).click();
  await expect(pole(page, 'preparat')).toHaveValue('Genotropin 12 mg');
  await expect(pole(page, 'podawana')).toHaveValue('2,70');
  await expect(pole(page, 'kg')).toHaveValue('0,045');
  await expect(page.locator('#ghKalkulator .vpt-gw-supply')).toContainText('wkładów: 21');

  // Zalecana dawka, której lekarz nie zmieniał, idzie za masą.
  await page.getByRole('button', { name: 'Wyczyść pola' }).click();
  await wpisz(page, 'masa', '40,2');
  await expect(pole(page, 'podawana')).toHaveValue('1,0');
  await wpisz(page, 'masa', '32');
  await expect(pole(page, 'podawana')).toHaveValue('0,8');
  await expect(ostrzezenia(page)).toHaveCount(0);
});

test('Preparat tygodniowy, IGF-1 i zmiana programu: masa zostaje, dawka zaczyna się od zalecanej', async ({ page }) => {
  await otworzStrone(page);
  await wpisz(page, 'masa', '40,2');
  await wpisz(page, 'podawana', '1,4');
  await pole(page, 'preparat').selectOption({ label: 'Ngenla 24 mg' });
  await expect(pole(page, 'podawana')).toHaveValue('26,6');
  await expect(pole(page, 'kg')).toHaveValue('0,66');
  await expect(page.locator('#ghKalkulator')).toContainText('Zmień na Ngenla 60 mg');

  await pole(page, 'program').focus();
  await pole(page, 'program').selectOption('IGF-1');
  await expect(pole(page, 'program')).toBeFocused();
  await expect(pole(page, 'masa')).toHaveValue('40,2');
  await expect(pole(page, 'podawana')).toHaveValue('1,6');
  await expect(page.locator('#ghKalkulator .vpt-gw-supply')).toContainText('fiolek: 8');
  await expect(ostrzezenia(page)).toHaveCount(0);
  await wpisz(page, 'masa', '32');
  await expect(pole(page, 'podawana')).toHaveValue('1,3');
});
