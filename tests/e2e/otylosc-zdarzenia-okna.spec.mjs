// P-OTYLOSC-ZDARZENIA, etap 5, PR 5c: okna „Włączenie leczenia”, „Dopisz Włączenie”, „Zmień lek” (PR 5d) i „Zakończ leczenie” na prawdziwej stronie, klikane
// jak przez lekarza (docs/OTYLOSC_ETAP5_USTALENIA.md, § 8 „Testy”). Etap 6, PR 6b: poprawienie, usunięcie i przywrócenie wpisu; PR 6c: porządkowanie zapisu. Tu sześć głównych dróg (zasada P-OTYLOSC-MNIEJ-TESTOW). Pozostałe przypadki, teksty i kody: tests/unit/otylosc-zdarzenia-okna, otylosc-zmiana-leku, otylosc-poprawianie, otylosc-usuwanie i otylosc-porzadek-karta.
// Sejf efemeryczny, osoby i wpisy WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { doAnalizy, okno, wiersz } from '../support/otylosc-kontynuacja.mjs';
import { widok } from '../support/otylosc-lustro.mjs';
import { LEK_Z_NOTATKI, CHWILA, OTYLOSC, leczenie } from '../support/otylosc-sekcja.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';
import { DZIS, dorosly, fokus, klik, listy, nowaBezWpisow, odmowa, otworzOkno, poOdswiezeniu, poZapisie, przyciski, pustaSekcja, sekcja, spokojna, strona, uklad, W_UKLADZIE, wiecej, wypelnij, zapisane } from '../support/otylosc-zdarzenia-okna.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);
const KONIEC_WEGOVY = 'Zakończono leczenie: Wegovy.';
const BEZ_WLACZENIA = 'Zapisano Kontynuację. Gdy poznasz datę włączenia: „Więcej” › „Dopisz Włączenie”.';

test('pierwsze Włączenie z pustej sekcji, Zakończenie i następne leczenie w jednej wizycie; listy pacjentów po każdej czynności', async ({ page }) => {
  const { frame, id, bledy } = await strona(page, dorosly());
  await nowaBezWpisow(frame, id, '124.6', '178');
  await pustaSekcja(frame);
  await expect.poll(() => przyciski(frame)).toEqual(['+ Włączenie', 'Anuluj']);
  await otworzOkno(frame, '+ Włączenie');
  await expect.poll(() => fokus(frame)).toBe('vdoLek');
  await page.evaluate(() => history.back()); // „Wstecz” zamyka okno, a nie Kartę
  await expect(okno(frame)).toHaveCount(0);
  await expect(sekcja(frame)).toBeVisible();
  await otworzOkno(frame, '+ Włączenie');
  await expect(okno(frame).locator('.vdo-linia')).toHaveText(/Data włączenia\s*10\.12\.2026\s*Pomiar\s*124,6 kg · 178,?0? cm/);
  await klik(frame, 'Zapisz Włączenie');
  await expect(odmowa(frame)).toHaveText('Wybierz lek.');
  expect(await fokus(frame)).toBe('vdoLek');
  await wypelnij(frame, { lek: 'Wegovy' });
  await klik(frame, 'Zapisz Włączenie');
  await expect(odmowa(frame)).toContainText('Nie podano dawki. Zapisać bez niej?');
  await klik(frame, 'Uzupełnij');
  expect(await fokus(frame)).toBe('vdoDawka');
  await wypelnij(frame, { dawka: '0,25 mg / tydz.' });
  await klik(frame, 'Zapisz Włączenie');
  await poZapisie(frame, id, 'Zapisano Włączenie: Wegovy.');
  await expect.poll(() => fokus(frame)).toBe('Zapisano Włączenie: Wegovy.');
  await expect(widok(frame, 'wpisy')).toHaveAttribute('aria-selected', 'true');
  await expect(wiersz(frame, DZIS)).toContainText('ta wizyta');
  expect(await listy(frame, id)).toEqual(['leczeni', 'wegovy']);
  expect(await przyciski(frame)).toEqual(['+ Kontynuacja', 'Więcej']);

  await otworzOkno(frame, 'Zakończ leczenie');
  await expect(okno(frame).locator('.vdo-value').first()).toHaveText('Wegovy · 0,25 mg / tydz.');
  await klik(frame, 'Zakończ leczenie');
  await poZapisie(frame, id, KONIEC_WEGOVY);
  expect(await listy(frame, id)).toEqual([]);
  await expect(sekcja(frame)).toContainText('Zakończone');
  expect(await przyciski(frame)).toEqual(['+ Włączenie']);

  await otworzOkno(frame, '+ Włączenie');
  await expect(okno(frame)).toContainText('Fikcyjny Marek · cykl\u00a02');
  await wypelnij(frame, { lek: 'Saxenda', dawka: 'Inna dawka…', inna: '0.9' });
  await klik(frame, 'Zapisz Włączenie');
  await poZapisie(frame, id, 'Zapisano Włączenie: Saxenda.');
  expect(await listy(frame, id)).toEqual(['leczeni', 'saxenda']);
  const po = await zapisane(frame, id);
  expect([po.wizyta, po.ostatni.dawka]).toEqual([[`start ${DZIS}`, `end ${DZIS}`, `start ${DZIS}`], '0,9 mg / dobę']);
  expect(bledy).toEqual([]);
});

test('bez daty urodzenia i bez daty włączenia: wiek podaje lekarz, potem „Dopisz Włączenie” z wcześniejszą datą', async ({ page }) => {
  const { frame, id } = await strona(page, dorosly([], { dobISO: '', age: 47, ageMonths: 5 }));
  // Bez daty urodzenia wizyta zapisze się dopiero z wiekiem w formularzu (tak jest też bez zdarzeń).
  await nowaBezWpisow(frame, id, '124.6', '178', ['', '']);
  await pustaSekcja(frame);
  await otworzOkno(frame, '+ Włączenie');
  const o = okno(frame);
  await expect(o.locator('.vdo-wiek')).toContainText('Wiek w dniu włączenia');
  await wypelnij(frame, { lek: 'Wegovy', dawka: '1,0 mg / tydz.' });
  await o.getByLabel(/Nie znam daty/).check();
  await expect(o.locator('.vdo-wiek')).toContainText('Wiek w dniu pomiaru');
  await expect(o.locator('.vdo-linia')).toContainText('Data pomiaru');
  await expect(o.locator('#vdoNieznanaInfo')).toHaveText('Zapisze się Kontynuacja. Ocena leczenia ruszy, gdy dopiszesz Włączenie.');
  await klik(frame, 'Zapisz Kontynuację');
  await expect(odmowa(frame)).toHaveText('Podaj wiek: lata i miesiące (0–11).');
  expect(await fokus(frame)).toBe('vdoLata');
  await wypelnij(frame, { lata: '47', miesiace: '12' });
  await klik(frame, 'Zapisz Kontynuację');
  await expect(odmowa(frame)).toHaveText('Podaj wiek: lata i miesiące (0–11).');
  await wypelnij(frame, { miesiace: '7' });
  await klik(frame, 'Zapisz Kontynuację');
  await expect(odmowa(frame)).toHaveText('Nie zapisano. Uzupełnij wiek w formularzu wizyty i spróbuj ponownie.', { timeout: 30_000 });
  await klik(frame, 'Anuluj');
  await doAnalizy(frame);
  await frame.locator('#age').fill('47');
  await frame.locator('#ageMonths').fill('7');
  await leczenie(frame);
  await otworzOkno(frame, '+ Włączenie');
  await wypelnij(frame, { lek: 'Wegovy', dawka: '1,0 mg / tydz.', lata: '47', miesiace: '7' });
  await o.getByLabel(/Nie znam daty/).check();
  await klik(frame, 'Zapisz Kontynuację');
  await poZapisie(frame, id, BEZ_WLACZENIA);
  expect(await listy(frame, id)).toEqual(['leczeni', 'wegovy']);
  expect((await zapisane(frame, id)).ostatni).toMatchObject({ type: 'continue', wiek: [47, 7] });

  await wiecej(frame).click();
  await expect(sekcja(frame).locator('.vdo-wiecej-lista button')).toHaveText(['Dopisz Włączenie', 'Zmień lek', 'Zakończ leczenie']);
  await wiecej(frame).click();
  await otworzOkno(frame, 'Dopisz Włączenie');
  await expect(o.locator('#vdoNieznana')).toHaveCount(0);
  await expect(o.locator('#vdoLek')).toHaveCount(0);
  await expect(o.locator('.vdo-value').first()).toHaveText('Wegovy');
  await expect(o.locator('#vdoDateHint')).toHaveText('Najpóźniej 10.12.2026, dzień pierwszego wpisu.');
  await wypelnij(frame, { zrodlo: 'Od pacjenta', dawka: '0,25 mg / tydz.', data: '2026-12-11', masa: '131', wzrost: '178' });
  await klik(frame, 'Zapisz Włączenie');
  await expect(odmowa(frame)).toHaveText('Podaj datę nie późniejszą niż 10.12.2026.');
  await wypelnij(frame, { data: '2026-06-10' });
  await klik(frame, 'Zapisz Włączenie');
  await expect(odmowa(frame)).toHaveText('Podaj wiek: lata i miesiące (0–11).'); // wieku z późniejszego wpisu okno nie bierze
  await wypelnij(frame, { lata: '47', miesiace: '1' });
  await klik(frame, 'Zapisz Włączenie');
  await poZapisie(frame, id, 'Zapisano Włączenie: Wegovy.');
  expect((await zapisane(frame, id)).wizyta).toEqual(['start 2026-06-10', `continue ${DZIS}`]);
  await wiecej(frame).click();
  await expect(sekcja(frame).locator('.vdo-wiecej-lista button')).toHaveText(['Zmień lek', 'Zakończ leczenie']);
});

test('leczenie znane tylko z notatek o lekach: „+ Włączenie” pod kartą „wg notatek”', async ({ page }) => {
  const { frame, id, bledy } = await strona(page, dorosly(), { przed: LEK_Z_NOTATKI });
  await nowaBezWpisow(frame, id, '124.6', '178');
  await expect(sekcja(frame).locator('.vpt-heading')).toContainText('Aktywne (wg notatek)');
  await expect.poll(() => przyciski(frame)).toEqual(['+ Włączenie']);
  await otworzOkno(frame, '+ Włączenie');
  await wypelnij(frame, { lek: 'Wegovy', dawka: '0,25 mg / tydz.' });
  await klik(frame, 'Zapisz Włączenie');
  await poZapisie(frame, id, 'Zapisano Włączenie: Wegovy.');
  expect(await przyciski(frame)).toEqual(['+ Kontynuacja', 'Więcej']);
  await expect(sekcja(frame)).not.toContainText('wg notatek');
  expect(bledy).toEqual([]);
});

test('zmiana leku jednym zapisem na telefonie: dwa wpisy z jednego dnia, a na listach pacjentów nowy lek zamiast dawnego', async ({ page }) => {
  const { frame, id, bledy } = await strona(page, dorosly());
  await nowaBezWpisow(frame, id, '124.6', '178');
  await pustaSekcja(frame);
  await otworzOkno(frame, '+ Włączenie');
  await wypelnij(frame, { lek: 'Wegovy', dawka: '2,4 mg / tydz.' });
  await klik(frame, 'Zapisz Włączenie');
  await poZapisie(frame, id, 'Zapisano Włączenie: Wegovy.');
  expect(await listy(frame, id)).toEqual(['leczeni', 'wegovy']);

  await page.setViewportSize({ width: 390, height: 844 });
  await otworzOkno(frame, 'Zmień lek');
  await expect.poll(() => fokus(frame)).toBe('vdoLek');
  await expect(okno(frame)).toContainText('Wegovy · 2,4 mg / tydz.');
  await expect(okno(frame).getByLabel(/^Nowy lek \(cykl.2\)$/)).toBeVisible();
  await wypelnij(frame, { lek: 'Mounjaro', dawka: '2,5 mg / tydz.', komentarz: 'fikcyjny powód zmiany' });
  expect(await uklad(frame, '.vdo-dialog')).toEqual(W_UKLADZIE);
  await klik(frame, 'Zmień lek');
  await poZapisie(frame, id, 'Zmieniono lek: Wegovy → Mounjaro.');
  expect(await listy(frame, id)).toEqual(['leczeni', 'mounjaro']);
  const po = await zapisane(frame, id), wpisy = [`start ${DZIS}`, `end ${DZIS}`, `start ${DZIS}`];
  expect([po.dziennik, po.wizyta]).toEqual([wpisy, wpisy]);
  expect(po.ostatni).toMatchObject({ masa: 124.6, wzrost: 178, dawka: '2,5 mg / tydz.', komentarz: 'fikcyjny powód zmiany' });
  expect(await przyciski(frame)).toEqual(['+ Kontynuacja', 'Więcej']);
  expect(bledy).toEqual([]);
});

test('na telefonie: poprawione Włączenie, zmiana leku usunięta i — po odświeżeniu strony — przywrócona jednym przyciskiem', async ({ page }) => {
  const punkt = (id, type, dateISO, weight) => ({ id, type, dateISO, ageYears: 47, ageMonths: 1, weight, height: 178, bmi: +(weight / 1.78 ** 2).toFixed(1), drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: '', dose: '1,7 mg / tydz.' });
  const { frame, id, bledy } = await strona(page, dorosly([punkt('fikc-w', 'start', '2026-06-10', 131), punkt('fikc-k', 'continue', '2026-09-15', 126.4)]));
  await nowaBezWpisow(frame, id, '124.6', '178');
  await page.setViewportSize({ width: 390, height: 844 });
  await widok(frame, 'wpisy').click();
  await (await rozwin(wiersz(frame, '2026-06-10'))).getByRole('button', { name: 'Popraw Włączenie z 10.06.2026' }).click();
  await expect.poll(() => fokus(frame)).toBe('Popraw Włączenie');
  expect(await uklad(frame, '.vdo-dialog')).toEqual(W_UKLADZIE);
  await wypelnij(frame, { masa: '130,2' });
  await klik(frame, 'Zapisz zmiany');
  await expect(odmowa(frame)).toContainText('Ocena całego leczenia policzy się od nowa.');
  await expect.poll(() => fokus(frame)).toBe('Wróć');
  await klik(frame, 'Zapisz mimo to');
  await poZapisie(frame, id, 'Poprawiono Włączenie z 10.06.2026.');
  await expect.poll(() => fokus(frame)).toBe('Poprawiono Włączenie z 10.06.2026.');

  await otworzOkno(frame, 'Zmień lek');
  await wypelnij(frame, { lek: 'Mounjaro', dawka: '2,5 mg / tydz.' });
  await klik(frame, 'Zmień lek');
  await poZapisie(frame, id, 'Zmieniono lek: Wegovy → Mounjaro.');
  const usun = (await rozwin(sekcja(frame).locator(`.vdo-item[data-date="${DZIS}"]`).first())).getByRole('button', { name: /^Usuń/ });
  await usun.click();
  await expect(okno(frame)).toContainText('Usunąć zmianę leku z 10.12.2026?');
  await expect.poll(() => fokus(frame)).toBe('Wróć');
  await page.keyboard.press('Escape');
  await expect(okno(frame)).toHaveCount(0);
  await expect(usun).toBeFocused();
  await usun.click();
  expect(await uklad(frame, '.vdo-dialog')).toEqual(W_UKLADZIE);
  await klik(frame, 'Usuń');
  await expect(sekcja(frame).locator('.vdo-cofnij')).toHaveText('Usunięto zmianę leku z 10.12.2026.Cofnij', { timeout: 40_000 });
  await spokojna(frame, id);
  await expect.poll(() => fokus(frame)).toBe('Cofnij');
  expect(await listy(frame, id)).toEqual(['leczeni', 'wegovy']);

  const po = await poOdswiezeniu(page, id);
  await widok(po, 'wpisy').click();
  await sekcja(po).getByRole('button', { name: /^Usunięte wpisy \(1\)/ }).click();
  await expect(sekcja(po).locator('.vdo-list-deleted .vdo-item')).toHaveText(/^10\.12\.2026 · Zmiana leku: Wegovy → Mounjaro — usunięto \d\d\.\d\d\.\d{4}Przywróć$/);
  await sekcja(po).getByRole('button', { name: /^Przywróć: / }).click();
  await poZapisie(po, id, 'Przywrócono zmianę leku z 10.12.2026.');
  expect(await listy(po, id)).toEqual(['leczeni', 'mounjaro']);
  expect((await zapisane(po, id)).wizyta).toEqual(['start 2026-06-10', 'continue 2026-09-15', `end ${DZIS}`, `start ${DZIS}`]);
  expect(bledy).toEqual([]);
});

test('na telefonie: Zakończenie z wcześniejszej wizyty unieważnione z przyczyną — leczenie trwa na listach, a po odświeżeniu nie ma „Przywróć”', async ({ page }) => {
  const punkt = (id, type, dateISO, weight) => ({ id, type, dateISO, ageYears: 47, ageMonths: 1, weight, height: 178, bmi: +(weight / 1.78 ** 2).toFixed(1), drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: '', dose: '1,7 mg / tydz.' });
  const { frame, id, bledy } = await strona(page, dorosly([punkt('fikc-w', 'start', '2026-06-10', 131), punkt('fikc-z', 'end', '2026-09-15', 126.4)]));
  await nowaBezWpisow(frame, id, '124.6', '178');
  await page.setViewportSize({ width: 390, height: 844 });
  await widok(frame, 'wpisy').click();
  await (await rozwin(wiersz(frame, '2026-09-15'))).getByRole('button', { name: 'Unieważnij Zakończenie z 15.09.2026' }).click();
  await expect(okno(frame)).toContainText('Unieważnić Zakończenie z 15.09.2026?');
  await expect(okno(frame)).toContainText('Tego nie można cofnąć.');
  expect(await uklad(frame, '.vdo-dialog')).toEqual(W_UKLADZIE);
  await klik(frame, 'Unieważnij');
  await expect(okno(frame)).toContainText('Zaznacz przyczynę.');
  await okno(frame).getByLabel('Wpis omyłkowy').check();
  await klik(frame, 'Unieważnij');
  await poZapisie(frame, id, 'Unieważniono Zakończenie z 15.09.2026.');
  expect(await listy(frame, id)).toEqual(['leczeni', 'wegovy']);

  const po = await poOdswiezeniu(page, id);
  await widok(po, 'wpisy').click();
  await sekcja(po).getByRole('button', { name: /^Usunięte wpisy \(1\)/ }).click();
  const dawny = sekcja(po).locator('.vdo-list-deleted .vdo-item');
  await expect(dawny).toContainText('unieważnion');
  await expect(dawny).toContainText(/omyłkow/i);
  await expect(dawny.getByRole('button', { name: /^Przywróć/ })).toHaveCount(0);
  expect((await zapisane(po, id)).wizyta).toEqual(['start 2026-06-10']);
  expect(bledy).toEqual([]);
});

test('na telefonie: dwa leki bez Zakończenia — pasek w każdej zakładce, naprawa jednym oknem i nowy lek na listach pacjentów', async ({ page }) => {
  const punkt = (id, type, dateISO, weight, drug, dose) => ({ id, type, dateISO, ageYears: 47, ageMonths: 1, weight, height: 178, bmi: +(weight / 1.78 ** 2).toFixed(1), drug, substance: '', dose });
  const { frame, id, bledy } = await strona(page, dorosly([punkt('fikc-w', 'start', '2026-03-10', 131, 'Wegovy (semaglutyd) – s.c. 1×/tydz.', '1,7 mg / tydz.'), punkt('fikc-s', 'start', '2026-07-14', 126.4, 'Saxenda (liraglutyd) – s.c. 1×/dobę', '3,0 mg / dobę')]));
  await nowaBezWpisow(frame, id, '124.6', '178');
  await page.setViewportSize({ width: 390, height: 844 });
  const pasek = sekcja(frame).locator('.vdo-porzadek'), dopisz = pasek.getByRole('button');
  for (const zakladka of ['wpisy', 'analiza', 'przeglad']) {
    await widok(frame, zakladka).click();
    await expect(pasek).toHaveText('14.07.2026 włączono Saxendę, a Wegovy nie zakończono.Dopisz Zakończenie Wegovy');
    await expect(pasek).toBeVisible();
  }
  await expect(sekcja(frame)).not.toContainText('monitorze DocPro');
  await expect(sekcja(frame).locator('.vpt-heading')).not.toContainText('10.03.2026'); // sam aktualny lek, bez daty innego leku
  await expect(dopisz).toBeEnabled();
  expect(await dopisz.evaluate((b) => Math.round(b.getBoundingClientRect().height))).toBeGreaterThanOrEqual(44);
  await dopisz.click();
  await expect(okno(frame)).toContainText('126,4 kg');
  expect(await uklad(frame, '.vdo-dialog')).toEqual(W_UKLADZIE);
  await page.keyboard.press('Escape');
  await expect(dopisz).toBeFocused();
  await dopisz.click();
  await klik(frame, 'Dopisz Zakończenie');
  await poZapisie(frame, id, 'Zapis uporządkowany.');
  await expect(pasek).toHaveCount(0);
  expect(await listy(frame, id)).toEqual(['leczeni', 'saxenda']);
  expect((await zapisane(frame, id)).wizyta).toEqual(['start 2026-03-10', 'end 2026-07-14', 'start 2026-07-14']);
  expect(bledy).toEqual([]);
});
