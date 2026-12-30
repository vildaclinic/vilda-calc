import { expect, test } from '../support/test-czas.mjs';
import { bezPrzewijaniaWBok, karta, kartaOtylosci, otworz, paski, widokKarty, zapisz } from '../support/karta-leczenie.mjs';
import { BEZ_PLCI, MYSIMBA_111, NIEODCZYTANA, NIZSZA, OD_17_SAXENDA_3, OD_17_WEGOVY, PRZERWA, PRZERWA_MYSIMBA, PRZERWA_PO_PROGU, PUSTE, Z32_A, Z32_B, ZMNIEJSZENIE_24, ZMNIEJSZENIE_DOROSLY, ZMNIEJSZENIE_KONIEC, ZMNIEJSZENIE_WCZESNE_27, ocena, postepy, wykresDawki } from '../support/otylosc-ocena-od-dawki.mjs';

// P-OCENA-OD-DAWKI (Z32) na telefonie 390 px (projekt mobile-chromium): te same oceny co na komputerze, a nowe pigułki
// i dłuższe zdania mieszczą się bez przewijania w bok. Dane wyłącznie FIKCYJNE; sejf zakładany w teście.
test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test.setTimeout(150_000);

/** Element cały w szerokości ekranu i bez uciętego tekstu. */
const miesciSie = (loc) => loc.evaluate((el) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.left >= -1 && r.right <= document.documentElement.clientWidth + 1 && el.scrollWidth <= el.clientWidth + 1;
});
async function sprawdzUklad(page) {
  const k = kartaOtylosci(page);
  await expect.poll(() => miesciSie(paski(page).first().locator('.vilda-kl-pasek-l2')), { message: 'pasek leczenia' }).toBe(true);
  expect(await miesciSie(k.locator('.vilda-ko-werdykt')), 'linia oceny w „Przeglądzie”').toBe(true);
  expect(await bezPrzewijaniaWBok(page), '„Przegląd”').toBe(true);
  await widokKarty(page, 'analiza').click();
  expect(await miesciSie(k.locator('.vilda-oba-verdict')), 'pole oceny w „Analizie”').toBe(true);
  expect(await bezPrzewijaniaWBok(page), '„Analiza”').toBe(true);
}

for (const [nazwa, chwila, rekord, tytul, pigulka, zdanie] of [
  ['ODM-1 (Z32-A): 4. tydzień na 2,4 mg — „za wcześnie”, z datą oceny', '2026-07-20', Z32_A,
    'Za wcześnie na ocenę — oceń od 14.09.2026', '⏳ oceń od 14.09.2026', 'Dawka 2,4 mg we wpisach od 22.06.2026 (4 tyg.).'],
  ['ODM-2 (Z32-B): dorosły na Saxendzie bez dawki 3,0 mg — „za wcześnie”', '2026-04-27', Z32_B,
    'Za wcześnie na ocenę', '⏳ za wcześnie na ocenę', 'We wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg). Ocena po 12 tyg. stosowania dawki 3,0 mg.'],
  ['ODM-3: 28 tygodni na 1,7 mg — „ocenia lekarz”', '2026-10-12', NIZSZA,
    'Dawki 2,4 mg nie osiągnięto — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz', 'Dawka 1,7 mg we wpisach od 30.03.2026 (28 tyg.), BMI −3,0%.'],
  ['ODM-4: puste dawki — „uzupełnij dawkę”', '2026-04-27', PUSTE,
    'Za mało danych do oceny', '⏳ uzupełnij dawkę', 'We wpisach nie ma dawki, więc nie wiadomo, od kiedy pacjent stosuje 3,0 mg.'],
  ['ODM-5: dawka zmniejszona po pełnych 12 tygodniach, potem 12 tygodni niższej (najdłuższy opis)', '2026-10-12', ZMNIEJSZENIE_24,
    'Dawkę 2,4 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
    'Pełne 12 tyg. dawki 2,4 mg minęło 20.07.2026. BMI −3,0% (wpis z 20.07.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie i poddać je ocenie.'],
  ['ODM-6: dorosły na Saxendzie, dawka zmniejszona po pełnych 12 tygodniach', '2026-07-20', ZMNIEJSZENIE_DOROSLY,
    'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
    'Pełne 12 tyg. dawki 3,0 mg minęło 27.04.2026. Masa ciała −3,0% (wpis z 22.06.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie. Ostatnia dawka: 2,4 mg.'],
  ['ODM-7: ten sam przebieg zakończony — najdłuższy tytuł, bez pigułki', '2026-07-20', ZMNIEJSZENIE_KONIEC,
    'Cykl zakończony — dawkę 3,0 mg zmniejszono po pełnych 12 tyg.', null,
    'Pełne 12 tyg. dawki 3,0 mg minęło 27.04.2026. Masa ciała −3,0% (wpis z 22.06.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie.'],
  ['ODM-8: Mysimba, 111. dzień — „oceń po 16 tyg.”', '2026-04-26', MYSIMBA_111,
    'Przed oknem oceny — oceń po 16 tyg.', '⏳ oceń po 16 tyg.', 'Obecnie 15. tydz.'],
  ['ODM-9: Mysimba, 112. dzień bez nowego wpisu — „oceń teraz” (najdłuższa pigułka)', '2026-04-27', MYSIMBA_111,
    'Czas na ocenę wg ChPL — dodaj wpis z pomiarem', '⏳ oceń teraz (od 27.04.2026)', 'Pełne 16 tyg. od Włączenia minęło 27.04.2026.'],
  ['ODM-10: dawka zmniejszona po pełnych 12 tygodniach, przed terminem ze schematu', '2026-04-27', ZMNIEJSZENIE_WCZESNE_27,
    'Dawkę 3,0 mg zmniejszono — ocenia lekarz', '⚖️ niższa dawka — ocenia lekarz',
    'Pełne 12 tyg. dawki 3,0 mg minęło 30.03.2026. Masa ciała −3,0% (wpis z 30.03.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie. Ostatnia dawka: 2,4 mg.'],
  ['ODM-11: przerwa („0 mg”) po pełnych 12 tygodniach', '2026-07-20', PRZERWA,
    'Leczenie przerwano po pełnych 12 tyg. — ocenia lekarz', '⚖️ przerwa — ocenia lekarz',
    'Pełne 12 tyg. dawki 3,0 mg minęło 27.04.2026. Masa ciała −3,0% (wpis z 22.06.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie. Ostatnia dawka: 0 mg.'],
  ['ODM-12 (P-OTYLOSC-PRZERWA): próg osiągnięty, ale trwa przerwa — bez „kontynuować leczenie”; „0 mg” na wykresie', '2026-07-20', PRZERWA_PO_PROGU,
    'Próg osiągnięty, leczenie przerwane — ocenia lekarz', '⚖️ przerwa — ocenia lekarz', 'Osiągnięto −6,0% (masa ciała) po 28 tyg. od Włączenia · próg ChPL: '],
  ['ODM-12, Mysimba: próg nieosiągnięty, „odstawiono” i „0 tabl.” — „ocenia lekarz” zamiast „odstawić”', '2026-09-14', PRZERWA_MYSIMBA,
    'Próg nieosiągnięty, leczenie przerwane — ocenia lekarz', '⚖️ przerwa — ocenia lekarz', 'Osiągnięto −3,0% (masa ciała) po 36 tyg. · próg ChPL: '],
  ['ODM-14 (P-OTYLOSC-SAXENDA-18): próg BMI nieosiągnięty, zmiany bmiSDS po 18. urodzinach nie policzono', '2026-07-20', OD_17_SAXENDA_3,
    'Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz', '⚖️ ocenia lekarz', 'BMI: −3,0% po 24 tyg. stosowania dawki podtrzymującej. Po 18. urodzinach aplikacja nie liczy bmiSDS.'],
  ['ODM-15 (P-OTYLOSC-OCENIA-LEKARZ): „lek odstawiono” — „Nie odczytano dawki”', '2026-07-20', NIEODCZYTANA,
    'Nie odczytano dawki — ocenia lekarz', '⚖️ ocenia lekarz', 'Osiągnięto −6,0% (masa ciała) po 24 tyg.'],
  ['ODM-16 (P-OTYLOSC-OCENIA-LEKARZ): brak płci w kartotece', '2026-07-20', BEZ_PLCI,
    'Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz', '⚖️ ocenia lekarz', 'BMI: −3,0% po 24 tyg. stosowania dawki podtrzymującej. W kartotece nie ma płci'],
]) {
  test.describe(nazwa, () => {
    test.use({ chwila: `${chwila}T12:00:00Z` });
    test('tekst i układ przy 390 px', async ({ page }) => {
      await otworz(page);
      await karta(page, await zapisz(page, rekord));
      const o = await ocena(page);
      expect(o.tytul).toBe(tytul);
      expect(o.pigulka).toBe(pigulka);
      expect(o.linia).toContain(tytul + zdanie);
      expect(o.opis).toContain(zdanie);
      expect(o.tytul + o.pigulka).not.toMatch(/odstawić|kontynuować/);
      await sprawdzUklad(page);
      if (rekord === NIEODCZYTANA) {
        await kartaOtylosci(page).getByRole('button', { name: 'Kontynuacja' }).click();
        const podpowiedz = page.locator('#vdoDoseHint');
        await podpowiedz.scrollIntoViewIfNeeded();
        expect(await miesciSie(podpowiedz.locator('xpath=..')), 'pole dawki z podpowiedzią').toBe(true);
        expect(await bezPrzewijaniaWBok(page), 'okno wpisu').toBe(true);
        return;
      }
      if (rekord === ZMNIEJSZENIE_24) expect(o.opis).toContain('poddać je ocenie. Dawka 1,7 mg we wpisach od 20.07.2026 (12 tyg.), BMI −4,0%. Jeśli to maksymalna dawka tolerowana,');
      if (rekord === PRZERWA_PO_PROGU) {
        expect(o.opis).toContain('leczenie należy przerwać. Leczenie przerwane we wpisach od 22.06.2026.');
        expect(await wykresDawki(page)).toMatchObject({ dawki: ['0,6 mg', '3 mg', '3 mg', '0 mg', '0 mg'], zachodza: [], naEkranie: true });
        expect(await bezPrzewijaniaWBok(page), 'wykres').toBe(true);
      }
      if (rekord === MYSIMBA_111) expect(o.opis).toContain(chwila === '2026-04-26' ? 'Pełne 16 tyg. od Włączenia: 27.04.2026.' : 'Ostatni wpis jest z 26.04.2026. Do oceny potrzebna jest masa ciała.');
      if (rekord === Z32_B) {
        expect(await postepy(page)).toContain('Punktu oceny wg ChPL nie postawiono: we wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg).');
        expect(await bezPrzewijaniaWBok(page), '„Postępy”').toBe(true);
      }
    });
  });
}

// P-OTYLOSC-WIEK-WLACZENIA (Z37): u tej pacjentki w „Postępach” przybywa najwięcej — znacznik, pas zwiększania dawki i dwa zdania.
test.describe('ODM-13: Wegovy włączone w wieku 17 lat, wizyta po 18. urodzinach', () => {
  test.use({ chwila: '2026-07-20T12:00:00Z' });
  test('tekst i układ przy 390 px', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, OD_17_WEGOVY));
    const o = await ocena(page);
    expect(o.tytul).toBe('Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić');
    expect(o.pigulka).toBe('✗ wg ChPL odstawić i ponownie ocenić');
    await sprawdzUklad(page);
    const p = await postepy(page);
    expect(p).toContain('Punkt oceny wg ChPL: 20.07.2026, 28. tydzień leczenia — 12 tyg. od wpisu z dawką 2,4 mg (27.04.2026).');
    expect(p).toContain('Młodzież: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI o co najmniej 5%');
    expect(await bezPrzewijaniaWBok(page), '„Postępy”').toBe(true);
  });
});
