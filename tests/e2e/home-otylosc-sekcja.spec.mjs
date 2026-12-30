// P-OTYLOSC-DO-KARTY, etap 2: „Leczenie otyłości” ma pozycję w oknie „Wybierz rodzaj leczenia” i na liście leczeń oraz
// własną sekcję z jednym nagłówkiem (DO7; makieta z sześcioma odpowiedziami przyjęta przez właściciela 2026-12-23).
// Ten plik: stany sekcji, lista i kolejność leczeń. Przejścia i zapis — home-otylosc-sekcja-przejscia.spec.mjs. Dane fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { GH, HEADER, NATIVE, ROOT, SWITCHER, showCardTab, waitReady } from '../support/leczenie-wariant-a.mjs';
import { treatmentAdd } from '../support/leczenie-dzialania.mjs';
import { CHOOSER, CHWILA, DIETA, DWA_CYKLE, DWIE_WERSJE, LEK_Z_NOTATKI, NAGLOWEK, OKNO, OTYLOSC, RECZNE, SEKCJA, USUNIETY_WPIS, ZAKONCZONA,
  leczenie, lista, naLiscie, nastolatek, otworz, otworzOkno, wOknie, wSejfie } from '../support/otylosc-sekcja.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);

test('sama otyłość: jeden nagłówek z nazwą, stanem, lekiem, datą i liczbą wpisów, „+ Kontynuacja” w tym samym wierszu', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  const przed = await wSejfie(frame, id), sekcja = frame.locator(SEKCJA);
  await expect(sekcja).toBeVisible();
  await expect(sekcja).toHaveAccessibleName('Leczenie otyłości');
  await expect(frame.locator(`${NAGLOWEK} .vpt-badge`)).toHaveText('Aktywne');
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · od 17.01.2026');
  await expect(frame.locator(`${SEKCJA} [data-widok="wpisy"]`)).toHaveText('Wpisy (3)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  await expect(frame.locator(SWITCHER)).toHaveCount(0);
  await expect(frame.getByText('Nie zapisano jeszcze leczenia.')).toHaveCount(0);
  // Nagłówek karty zastępuje nagłówek sekcji: widać z niego tylko przyciski, w tym samym wierszu.
  await expect(sekcja.locator('.vilda-gh-summary-badge')).toBeHidden();
  await expect(sekcja.locator('.vilda-gh-summary-chip')).toBeHidden();
  const uklad = await sekcja.evaluate(node => {
    const box = sel => node.querySelector(sel).getBoundingClientRect();
    const tytul = box('.vpt-heading h4'), przycisk = box('.vdo-btn-add'), zakladki = box('.vilda-ko-seg'), ramka = node.getBoundingClientRect();
    return { wiersz: przycisk.top < tytul.bottom && przycisk.bottom > tytul.top, prawa: ramka.right - przycisk.right, nadZakladkami: przycisk.bottom <= zakladki.top, wsrod: tytul.left < przycisk.left };
  });
  expect(uklad).toMatchObject({ wiersz: true, nadZakladkami: true, wsrod: true }); expect(uklad.prawa).toBeLessThan(30);
  // Karta ma swoje trzy widoki; zmiana widoku nie przebudowuje sekcji.
  await sekcja.getByRole('tab', { name: /^Wpisy/ }).click();
  await expect(sekcja.locator('.vdo-item')).toHaveCount(3);
  await sekcja.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(sekcja.locator('.vilda-gha-panel')).toBeVisible();
  // Okno wyboru zna stan i prowadzi do sekcji.
  await treatmentAdd(frame, ROOT, 'new-therapy');
  await expect(wOknie(frame)).toHaveAccessibleDescription('Aktywne · pokaż przebieg leczenia');
  await wOknie(frame).click();
  await expect(frame.locator(CHOOSER)).toHaveCount(0);
  await expect(sekcja).toBeFocused();
  await expect(sekcja.getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
  expect(await wSejfie(frame, id)).toEqual(przed);
});

test('GH i otyłość: na liście najpierw GH, wybór klawiaturą, jedna widoczna sekcja, wybór pamiętany do zamknięcia Karty', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }));
  const przed = await wSejfie(frame, id), sekcja = frame.locator(SEKCJA), gh = frame.locator(GH);
  await expect(lista(frame)).toHaveText(['rhGH· aktywne', 'Wegovy· aktywne']);
  await expect(lista(frame).nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(gh).toBeVisible(); await expect(sekcja).toBeHidden();
  await lista(frame).nth(0).focus(); await page.keyboard.press('ArrowRight');
  await expect(naLiscie(frame, 'Wegovy')).toBeFocused(); await page.keyboard.press('Enter');
  await expect(naLiscie(frame, 'Wegovy')).toBeFocused();
  await expect(naLiscie(frame, 'Wegovy')).toHaveAttribute('aria-selected', 'true');
  await expect(sekcja).toBeVisible(); await expect(gh).toBeHidden();
  await expect(sekcja).toHaveAttribute('role', 'tabpanel');
  await expect(naLiscie(frame, 'Wegovy')).toHaveAttribute('aria-controls', await sekcja.getAttribute('id'));
  await sekcja.getByRole('tab', { name: /^Wpisy/ }).click();
  // Inna zakładka Karty i powrót: to samo leczenie i ten sam widok karty.
  await showCardTab(frame, 'notes'); await expect(sekcja).toBeHidden();
  await showCardTab(frame, 'treatment'); await waitReady(frame);
  await expect(sekcja).toBeVisible(); await expect(gh).toBeHidden();
  await expect(sekcja.getByRole('tab', { name: /^Wpisy/ })).toHaveAttribute('aria-selected', 'true');
  await naLiscie(frame, 'rhGH').click();
  await expect(gh).toBeVisible(); await expect(sekcja).toBeHidden();
  await expect(frame.locator(`${ROOT} [role="tabpanel"]:visible`).filter({ has: frame.locator('.vpt-heading') })).toHaveCount(1);
  expect(await wSejfie(frame, id)).toEqual(przed);
});

test('zakończona otyłość przy trwającym GH stoi pod „Zakończone (1)”', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true, otylosc: ZAKONCZONA }));
  await expect(lista(frame)).toHaveText(['rhGH· aktywne', 'Zakończone (1)']);
  await naLiscie(frame, 'Zakończone').click();
  const sekcja = frame.locator(SEKCJA);
  await expect(sekcja).toBeVisible();
  await expect(frame.locator(`${NAGLOWEK} .vpt-badge`)).toHaveText('Zakończone');
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · 17.01.2026 – 17.09.2026');
  await expect(frame.locator(`${SEKCJA} [data-widok="wpisy"]`)).toHaveText('Wpisy (3)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  // Bez aktywnego cyklu karta ma dwa przyciski z wyjaśnieniem — zostają widoczne pod nagłówkiem.
  await expect(sekcja.getByRole('button', { name: 'Włączenie w DocPro →' })).toBeVisible();
  await expect(sekcja).toContainText('Brak aktywnego cyklu');
});

test('dwa cykle: nagłówek mówi o bieżącym cyklu', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ otylosc: DWA_CYKLE }));
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · cykl 2 z 2 · od 17.01.2026');
  await expect(frame.locator(`${NAGLOWEK} .vpt-badge`)).toHaveText('Aktywne');
});

test('kolejność: GH, leczenie otyłości, wpisy ręczne — także ręczny wpis o tej samej nazwie', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }), { episodes: [DIETA, RECZNE] });
  await expect(lista(frame)).toHaveText(['rhGH· aktywne', 'Wegovy· aktywne', 'Dieta fikcyjna· aktywne', 'Leczenie otyłości· aktywne']);
  await naLiscie(frame, 'Leczenie otyłości').click();
  await expect(frame.locator(`${ROOT} [data-treatment-detail-id]`)).toContainText('Fikcyjny plan postępowania.');
  await expect(frame.locator(SEKCJA)).toBeHidden();
  await naLiscie(frame, 'Wegovy').click();
  await expect(frame.locator(SEKCJA)).toBeVisible();
  await expect(frame.locator(`${ROOT} [data-treatment-detail-id]`)).toHaveCount(0);
});

test('wpis z dwiema wersjami: „sprawdź” widać na liście także przy wybranym GH', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true }), { przed: DWIE_WERSJE });
  await expect(frame.locator(GH)).toBeVisible();
  const pozycja = naLiscie(frame, 'Wegovy');
  await expect(pozycja).toHaveText('!Wegovy· sprawdź');
  await expect(pozycja).toHaveAttribute('title', 'Wpis leczenia ma różne wersje. Wybierz prawidłową.');
  await pozycja.click();
  await expect(frame.locator(`${SEKCJA} .vdo-wersje`)).toBeVisible();
});

test('lek znany tylko z notatek: „wg notatek” zamiast „aktywne”, bez daty Włączenia i liczby wpisów', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true }), { przed: LEK_Z_NOTATKI });
  await expect(lista(frame)).toHaveText(['rhGH· aktywne', 'Wegovy· wg notatek']);
  await naLiscie(frame, 'Wegovy').click();
  await expect(frame.locator(`${NAGLOWEK} .vpt-badge`)).toHaveText('Aktywne (wg notatek)');
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · dane tylko z notatek o lekach');
  await treatmentAdd(frame, ROOT, 'new-therapy');
  await expect(wOknie(frame)).toHaveAccessibleDescription('Aktywne wg notatek · pokaż przebieg leczenia');
});

test('same usunięte wpisy: sekcja bez stanu leczenia, na liście za GH', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true }), { przed: USUNIETY_WPIS });
  await expect(lista(frame)).toHaveText(['rhGH· aktywne', 'Otyłość· usunięte wpisy']);
  await naLiscie(frame, 'Otyłość').click();
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Nie ma teraz żadnego wpisu leczenia.');
  await expect(frame.locator(`${NAGLOWEK} .vpt-badge`)).toHaveCount(0);
  await expect(frame.locator(SEKCJA).getByRole('button', { name: /^Usunięte wpisy \(1\)/ })).toBeVisible();
});

test('zakończone GH i same usunięte wpisy otyłości: Karta otwiera się na GH, nie na pustej otyłości', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: 'zakonczone' }), { przed: USUNIETY_WPIS });
  await expect(lista(frame)).toHaveText(['Otyłość· usunięte wpisy', 'Zakończone (1)']);
  await expect(naLiscie(frame, 'Zakończone (1)')).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(GH)).toBeVisible(); await expect(frame.locator(SEKCJA)).toBeHidden();
  await naLiscie(frame, 'Otyłość').click();
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Nie ma teraz żadnego wpisu leczenia.'); await expect(frame.locator(GH)).toBeHidden();
});

test('Karta w oknie: kafel otyłości z datami i zawsze widoczna sekcja; „Przebieg” przenosi do niej fokus', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }), { episodes: [DIETA] });
  await otworzOkno(frame, id);
  const okno = frame.locator(OKNO), sekcja = okno.locator('[data-treatment-module="otylosc"]'), kafel = okno.locator('[data-treatment-therapy-module="otylosc"]');
  await expect(okno.locator('[data-treatment-module="gh-igf"]')).toBeVisible();
  await expect(sekcja).toBeVisible();
  await expect(sekcja.locator('> .vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.01.2026');
  await expect(sekcja.locator('[data-widok="wpisy"]')).toHaveText('Wpisy (3)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  await expect(sekcja.locator('.vilda-gh-summary-badge')).toBeHidden();
  await expect(kafel).toContainText('Leczenie otyłości'); await expect(kafel).toContainText('Aktywne');
  await expect(kafel.locator('.vpt-episode-dates')).toHaveText('Włączenie17.01.2026Ostatni wpis17.09.2026');
  await expect(okno.locator('.vpt-episode-card h4')).toHaveText(['Leczenie hormonem wzrostu (rhGH)', 'Leczenie otyłości', 'Dieta fikcyjna']);
  await kafel.getByRole('button', { name: 'Przebieg', exact: true }).click();
  await expect(sekcja).toBeFocused();
  await expect(sekcja.locator('> .vpt-heading')).toBeInViewport({ ratio: 1 });
  // Ten sam przycisk przy GH (dotąd przewijał stronę pod oknem).
  await okno.locator('.vpt-gh-card').getByRole('button', { name: 'Przebieg', exact: true }).click();
  await expect(okno.locator('[data-treatment-module="gh-igf"] > .vpt-heading')).toBeInViewport({ ratio: 1 });
});

test('Analiza i powrót do Przeglądu: sekcja wraca bez drugiej karty otyłości', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  await frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeHidden();
  await leczenie(frame);
  await expect(frame.locator(SEKCJA)).toBeVisible();
  await expect(frame.locator(`${ROOT} .vilda-ko-karta`)).toHaveCount(1);
  await expect(frame.locator(`${SEKCJA} .vilda-ko-karta`)).toHaveCount(1);
});
