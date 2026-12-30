import { expect, test } from '../support/test-czas.mjs';
import { karta, kartaOtylosci, otworz, paski, widokKarty, zapisz } from '../support/karta-leczenie.mjs';
import { BEZ_PLCI, MYSIMBA_111, NIEODCZYTANA, NIZSZA, OD_17_SAXENDA, OD_17_SAXENDA_3, OD_17_WEGOVY, PRZERWA, PRZERWA_MYSIMBA, PRZERWA_NA_OCENIE, PRZERWA_PO_PROGU, PRZERWA_WCZESNA, PUSTE, Z32_A, Z32_B, ZMNIEJSZENIE, ZMNIEJSZENIE_DOROSLY, ZMNIEJSZENIE_KONIEC, ZMNIEJSZENIE_WCZESNE, ocena, postepy, wykresDawki } from '../support/otylosc-ocena-od-dawki.mjs';

// P-OCENA-OD-DAWKI (Z32, przyjęte przez właściciela 2026-12-23) na PRAWDZIWEJ stronie (komputer). ChPL ocenia odpowiedź po
// 12 tygodniach dawki podtrzymującej, a Karta liczyła je od końca zwiększania dawki wg schematu. Każdy z tych pacjentów miał
// więc „odstawić”, choć tych 12 tygodni nie było. OD-6–OD-8: 12 tygodni było, ale dawkę potem zmniejszono — decyduje lekarz,
// a Karta podaje wynik tamtego okresu. OD-9: Mysimba czeka na pełne 112 dni (decyzja właściciela 2026-12-24). OD-10: tak samo, gdy
// dawkę zmniejszono przed terminem ze schematu. OD-11 i OD-12: „0 mg” to przerwa w leczeniu, a nie niższa dawka.
// OD-13 (P-OTYLOSC-PRZERWA): próg osiągnięty, ale trwa przerwa — Karta nie pisze „kontynuować leczenie”, a wykres pokazuje przerwę.
// Dane wyłącznie FIKCYJNE; sejf zakładany w teście.
test.use({ serviceWorkers: 'block' });
test.setTimeout(150_000);

const ZALECENIE = /odstawić|kontynuować/;
const ODSTAWIC = 'Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić';
// Od P-OTYLOSC-WIEK-WLACZENIA (Z38) u dorosłych bez „i ponownie ocenić”: ChPL mówi o tym tylko u dzieci i młodzieży.
const ODSTAWIC_DOROSLY = 'Odpowiedź niewystarczająca — wg ChPL odstawić';

/** Wpis „+ Kontynuacja” z masą i wzrostem; dawka zostaje podpowiedziana z poprzedniego wpisu, chyba że podano inną. */
async function kontynuacja(page, { data, masa, wzrost, dawka, podpowiedz, razem }) {
  await kartaOtylosci(page).getByRole('button', { name: 'Kontynuacja' }).click();
  const okno = page.getByRole('dialog', { name: /Nowy wpis leczenia/ });
  await expect(okno.locator('#vdoDose'), 'dawka podpowiedziana z poprzedniego wpisu').toHaveValue(podpowiedz);
  await okno.locator('#vdoDate').fill(data);
  await okno.locator('#vdoW').fill(masa);
  await okno.locator('#vdoH').fill(wzrost);
  if (dawka) await okno.locator('#vdoDose').fill(dawka);
  await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
  await expect(okno).toBeHidden();
  await expect(widokKarty(page, 'wpisy')).toHaveText(`Wpisy (${razem})`);
}

test.describe('w dniu wizyty z 20.07.2026', () => {
  test.use({ chwila: '2026-07-20T12:00:00Z' });
  test('OD-1 (Z32-A): nastolatek w 28. tygodniu Wegovy, ale w 4. na 2,4 mg — „za wcześnie”, z datą oceny; nie „odstawić”', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, Z32_A));
    const o = await ocena(page);
    expect(o.tytul).toBe('Za wcześnie na ocenę — oceń od 14.09.2026');
    expect(o.pigulka).toBe('⏳ oceń od 14.09.2026');
    expect(o.linia).toBe('⏳Za wcześnie na ocenę — oceń od 14.09.2026Dawka 2,4 mg we wpisach od 22.06.2026 (4 tyg.).Szczegóły oceny');
    expect(o.opis).toContain('Dawka 2,4 mg we wpisach od 22.06.2026 (4 tyg.). Ocena po 12 tyg. tej dawki.');
    for (const tekst of [o.tytul, o.pigulka, o.linia]) expect(tekst).not.toMatch(ZALECENIE);
    expect(o.dawka, 'kafelek dawki ma tę samą datę co zdanie oceny').toEqual(['Aktualna dawka', '2,4 mg', '1×/tydz. · od 22.06.2026']);
  });
});

test.describe('w dniu, w którym mija 12 tygodni na 2,4 mg (14.09.2026)', () => {
  test.use({ chwila: '2026-09-14T12:00:00Z' });
  test('OD-2: ten sam nastolatek — „oceń teraz”, a wpis z tego dnia daje ocenę wg ChPL', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, Z32_A));
    const przed = await ocena(page);
    expect(przed.tytul).toBe('Czas na ocenę wg ChPL — dodaj wpis z pomiarem');
    expect(przed.pigulka).toBe('⏳ oceń teraz (od 14.09.2026)');
    expect(przed.opis).toContain('a 12 tyg. od tego wpisu minęło 14.09.2026. Ostatni wpis jest z 20.07.2026. Do oceny potrzebne są masa i wzrost.');

    await kartaOtylosci(page).getByRole('button', { name: 'Kontynuacja' }).click();
    const okno = page.getByRole('dialog', { name: /Nowy wpis leczenia/ });
    await expect(okno.locator('#vdoDose'), 'dawka podpowiedziana z poprzedniego wpisu').toHaveValue('2,4 mg');
    await okno.locator('#vdoDate').fill('2026-09-14');
    await okno.locator('#vdoW').fill('87,3');
    await okno.locator('#vdoH').fill('165');
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno).toBeHidden();
    await expect(widokKarty(page, 'wpisy')).toHaveText('Wpisy (5)');

    const po = await ocena(page);
    expect(po.tytul).toBe('Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić');
    expect(po.opis).toContain('Osiągnięto −3,0% (BMI) po 12 tyg. stosowania dawki podtrzymującej');
    await expect(paski(page).locator('.vilda-kl-pigulka')).toHaveText('✗ wg ChPL odstawić i ponownie ocenić');
  });
});

test.describe('w dniu wizyty z 27.04.2026', () => {
  test.use({ chwila: '2026-04-27T12:00:00Z' });
  test('OD-3 (Z32-B): dorosły na Saxendzie bez dawki 3,0 mg — „za wcześnie” ze zdaniem ChPL o złej tolerancji; w „Postępach” bez znacznika', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, Z32_B));
    const o = await ocena(page);
    expect(o.tytul).toBe('Za wcześnie na ocenę');
    expect(o.pigulka).toBe('⏳ za wcześnie na ocenę');
    expect(o.linia).toBe('⏳Za wcześnie na ocenęWe wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg). Ocena po 12 tyg. stosowania dawki 3,0 mg.Szczegóły oceny');
    expect(o.opis).toContain('ChPL: jeśli po zwiększeniu dawki lek jest źle tolerowany przez kolejne 2 tygodnie, należy rozważyć zakończenie leczenia.');
    for (const tekst of [o.tytul, o.pigulka, o.linia]) expect(tekst).not.toMatch(ZALECENIE);

    const p = await postepy(page);
    expect(p).toContain('Punktu oceny wg ChPL nie postawiono: we wpisach nie ma dawki 3,0 mg (ostatnia: 2,4 mg). Ocena po 12 tyg. stosowania dawki 3,0 mg.');
    expect(p, 'bez znacznika oceny w legendzie').not.toMatch(/ocena wg ChPL (od|najwcześniej)/);
  });
});

test.describe('dzień po tej wizycie', () => {
  test.use({ chwila: '2026-04-28T12:00:00Z' });
  test('OD-4: puste dawki — prośba o uzupełnienie; po wpisie z 3,0 mg Karta i „Postępy” podają ten sam termin', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, PUSTE));
    const o = await ocena(page);
    expect(o.tytul).toBe('Za mało danych do oceny');
    expect(o.pigulka).toBe('⏳ uzupełnij dawkę');
    expect(o.linia).toBe('⏳Za mało danych do ocenyWe wpisach nie ma dawki, więc nie wiadomo, od kiedy pacjent stosuje 3,0 mg.Szczegóły oceny');
    expect(o.opis).toBe('We wpisach nie ma dawki, więc nie wiadomo, od kiedy pacjent stosuje 3,0 mg. Uzupełnij dawkę we wpisach.');

    await kartaOtylosci(page).getByRole('button', { name: 'Kontynuacja' }).click();
    const okno = page.getByRole('dialog', { name: /Nowy wpis leczenia/ });
    await okno.locator('#vdoDate').fill('2026-04-28');
    await okno.locator('#vdoW').fill('107,4');
    await okno.locator('#vdoDose').fill('3,0 mg');
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno).toBeHidden();
    await expect(widokKarty(page, 'wpisy')).toHaveText('Wpisy (4)');
    expect((await ocena(page)).tytul).toBe('Za wcześnie na ocenę — oceń od 21.07.2026');
    expect(await postepy(page)).toContain('Punkt oceny wg ChPL: 21.07.2026, 28. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (28.04.2026).');
  });
});

test.describe('w dniu wizyty z 12.10.2026', () => {
  test.use({ chwila: '2026-10-12T12:00:00Z' });
  test('OD-5: nastolatka od 28 tygodni na 1,7 mg — „ocenia lekarz”, ze zdaniem ChPL o maksymalnej dawce tolerowanej', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, NIZSZA));
    const o = await ocena(page);
    const zdania = 'Dawka 1,7 mg we wpisach od 30.03.2026 (28 tyg.), BMI −3,0%. Jeśli to maksymalna dawka tolerowana, ChPL każe przerwać leczenie i poddać je ocenie, gdy BMI nie spadło o co najmniej 5%.';
    expect(o.tytul).toBe('Dawki 2,4 mg nie osiągnięto — ocenia lekarz');
    expect(o.pigulka).toBe('⚖️ niższa dawka — ocenia lekarz');
    expect(o.linia).toBe(`⚖️Dawki 2,4 mg nie osiągnięto — ocenia lekarz${zdania}Szczegóły oceny`);
    expect(o.opis).toBe(zdania);
    for (const tekst of [o.tytul, o.pigulka]) expect(tekst).not.toMatch(ZALECENIE);
  });
});

test.describe('dawka zmniejszona po pełnych 12 tygodniach, wizyta 17.08.2026', () => {
  test.use({ chwila: '2026-08-17T12:00:00Z' });
  test('OD-6: nastolatek — na wizycie zmniejszenia „odstawić”, na następnej „ocenia lekarz” z wynikiem tamtych 12 tygodni', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, ZMNIEJSZENIE));
    expect((await ocena(page)).tytul, 'ostatni wpis to wizyta oceny').toBe(ODSTAWIC);

    await kontynuacja(page, { data: '2026-08-17', masa: '87,3', wzrost: '165', podpowiedz: '1,7 mg', razem: 4 });
    const o = await ocena(page);
    const zdania = 'Pełne 12 tyg. dawki 2,4 mg minęło 20.07.2026. BMI −3,0% (wpis z 20.07.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie i poddać je ocenie. Ostatnia dawka: 1,7 mg.';
    expect(o.tytul).toBe('Dawkę 2,4 mg zmniejszono — ocenia lekarz');
    expect(o.pigulka).toBe('⚖️ niższa dawka — ocenia lekarz');
    expect(o.linia).toBe(`⚖️Dawkę 2,4 mg zmniejszono — ocenia lekarz${zdania}Szczegóły oceny`);
    expect(o.opis).toBe(zdania);
    expect(o.dawka).toEqual(['Aktualna dawka', '1,7 mg', '1×/tydz. · od 20.07.2026']);
  });
});

test.describe('dawka zmniejszona po pełnych 12 tygodniach, wizyta 20.07.2026', () => {
  test.use({ chwila: '2026-07-20T12:00:00Z' });
  const wynik = 'Pełne 12 tyg. dawki 3,0 mg minęło 27.04.2026. Masa ciała −3,0% (wpis z 22.06.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie.';
  const znacznik = 'Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (02.02.2026).';
  test('OD-7: dorosły na Saxendzie — „ocenia lekarz”, a znacznik w „Postępach” zostaje w dniu, w którym minęło 12 tygodni', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, ZMNIEJSZENIE_DOROSLY));
    const o = await ocena(page);
    expect(o.tytul).toBe('Dawkę 3,0 mg zmniejszono — ocenia lekarz');
    expect(o.pigulka).toBe('⚖️ niższa dawka — ocenia lekarz');
    expect(o.opis).toBe(`${wynik} Ostatnia dawka: 2,4 mg.`);
    expect(o.dawka).toEqual(['Aktualna dawka', '2,4 mg', '1×/dobę · od 22.06.2026']);
    expect(await postepy(page)).toContain(znacznik);
  });
  test('OD-8: ten sam przebieg zakończony — wynik tamtych 12 tygodni zostaje, bez zaleceń na dziś', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, ZMNIEJSZENIE_KONIEC));
    const o = await ocena(page);
    expect(o.tytul).toBe('Cykl zakończony — dawkę 3,0 mg zmniejszono po pełnych 12 tyg.');
    expect(o.pigulka).toBeNull();
    expect(o.opis).toBe(`${wynik} Cykl zakończony 20.07.2026 — bez zaleceń na dziś.`);
    expect(await postepy(page)).toContain(znacznik);
  });
});

test.describe('Mysimba, 112. dzień od Włączenia (27.04.2026)', () => {
  test.use({ chwila: '2026-04-27T12:00:00Z' });
  // Zmienione oczekiwanie (poprawka po kontroli z 2026-12-24): w dniu, w którym minęło 112 dni, Karta pisała jeszcze „oceń po
  // 16 tyg.”, bo ostatni wpis jest ze 111. dnia. Teraz prosi o wpis z pomiarem, tak jak przy dawce podtrzymującej (OD-2).
  // Tekstu ze 111. dnia pilnuje ODM-8.
  test('OD-9: ostatni wpis ze 111. dnia — „oceń teraz”; wpis ze 112. dnia daje „odstawić”', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, MYSIMBA_111));
    const o = await ocena(page);
    expect(o.tytul).toBe('Czas na ocenę wg ChPL — dodaj wpis z pomiarem');
    expect(o.pigulka).toBe('⏳ oceń teraz (od 27.04.2026)');
    expect(o.opis).toContain('Pełne 16 tyg. od Włączenia minęło 27.04.2026. Ostatni wpis jest z 26.04.2026. Do oceny potrzebna jest masa ciała. Próg (Mysimba dorośli):');
    for (const tekst of [o.tytul, o.pigulka, o.linia]) expect(tekst).not.toMatch(ZALECENIE);

    await kontynuacja(page, { data: '2026-04-27', masa: '105,6', wzrost: '170', podpowiedz: '4 tabl.', razem: 3 });
    const po = await ocena(page);
    expect(po.tytul).toBe(ODSTAWIC_DOROSLY);
    expect(po.pigulka).toBe('✗ wg ChPL odstawić');
    expect(po.opis).toContain('Osiągnięto −4,0% (masa ciała) po 16 tyg.');
  });
});

test.describe('dawka zmniejszona po pełnych 12 tygodniach, ale przed terminem ze schematu; wizyta 27.04.2026', () => {
  test.use({ chwila: '2026-04-27T12:00:00Z' });
  test('OD-10: 3,0 mg od Włączenia do 30.03 — od terminu ze schematu „ocenia lekarz”, a 12 tygodni liczy się od wpisu z dawką', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, ZMNIEJSZENIE_WCZESNE));
    expect((await ocena(page)).tytul, 'ostatni wpis z 30.03, przed terminem ze schematu').toBe('Za wcześnie na ocenę');

    await kontynuacja(page, { data: '2026-04-27', masa: '116,4', wzrost: '170', podpowiedz: '2,4 mg', razem: 3 });
    const o = await ocena(page);
    expect(o.tytul).toBe('Dawkę 3,0 mg zmniejszono — ocenia lekarz');
    expect(o.pigulka).toBe('⚖️ niższa dawka — ocenia lekarz');
    expect(o.opis).toBe('Pełne 12 tyg. dawki 3,0 mg minęło 30.03.2026. Masa ciała −3,0% (wpis z 30.03.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie. Ostatnia dawka: 2,4 mg.');
    expect(o.dawka).toEqual(['Aktualna dawka', '2,4 mg', '1×/dobę · od 30.03.2026']);
    expect(await postepy(page)).toContain('Punkt oceny wg ChPL: 30.03.2026, 12. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (05.01.2026).');
  });
});

test.describe('przerwa w leczeniu („0 mg”)', () => {
  test.describe('po pełnych 12 tygodniach, wizyta 20.07.2026', () => {
    test.use({ chwila: '2026-07-20T12:00:00Z' });
    test('OD-11: tytuł i pigułka mówią o przerwie, a nie o niższej dawce; wynik 12 tygodni zostaje', async ({ page }) => {
      await otworz(page);
      await karta(page, await zapisz(page, PRZERWA));
      const o = await ocena(page);
      expect(o.tytul).toBe('Leczenie przerwano po pełnych 12 tyg. — ocenia lekarz');
      expect(o.pigulka).toBe('⚖️ przerwa — ocenia lekarz');
      expect(o.opis).toBe('Pełne 12 tyg. dawki 3,0 mg minęło 27.04.2026. Masa ciała −3,0% (wpis z 22.06.2026), próg 5% nieosiągnięty — ChPL każe wtedy przerwać leczenie. Ostatnia dawka: 0 mg.');
      expect(o.linia).not.toContain('zmniejszono');
      expect(await postepy(page)).toContain('Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (02.02.2026).');
    });
  });
  test.describe('próg osiągnięty, wizyta 17.08.2026', () => {
    test.use({ chwila: '2026-08-17T12:00:00Z' });
    test('OD-13: „ocenia lekarz”, a linia dawki schodzi do zera; powrót do 3,0 mg — „kontynuować leczenie” i linia wraca', async ({ page }) => {
      await otworz(page);
      await karta(page, await zapisz(page, PRZERWA_PO_PROGU));
      const o = await ocena(page);
      const zdanie = 'Osiągnięto −6,0% (masa ciała) po 28 tyg. od Włączenia · próg ChPL: redukcja początkowej masy ciała ≥5% po 12 tyg. stosowania dawki 3,0 mg/dobę — inaczej leczenie należy przerwać.';
      expect(o.tytul).toBe('Próg osiągnięty, leczenie przerwane — ocenia lekarz');
      expect(o.pigulka).toBe('⚖️ przerwa — ocenia lekarz');
      expect(o.opis).toBe(`${zdanie} Leczenie przerwane we wpisach od 22.06.2026.`);
      expect(o.linia).toBe(`⚖️${o.tytul}${zdanie}Szczegóły oceny`);
      expect(o.dawka).toEqual(['Aktualna dawka', '0 mg', 'od 22.06.2026']);
      const w = await wykresDawki(page), os = Math.max(...w.linia.map(([, y]) => y));
      expect(w.dawki).toEqual(['0,6 mg', '3 mg', '3 mg', '0 mg', '0 mg']);
      expect(w.linia.slice(-3).map(([, y]) => y), 'zero od pierwszego do ostatniego wpisu „0 mg”').toEqual([os, os, os]);
      expect(w.zachodza).toEqual([]);

      await kontynuacja(page, { data: '2026-08-17', masa: '112,8', wzrost: '175', dawka: '3,0 mg', podpowiedz: '0 mg', razem: 6 });
      expect((await ocena(page)).tytul).toBe('Odpowiedź wystarczająca — kontynuować leczenie');
      const po = await wykresDawki(page), pelna = po.linia[2][1];
      expect(po.dawki).toEqual(['0,6 mg', '3 mg', '3 mg', '0 mg', '0 mg', '3 mg']);
      expect(po.linia.slice(-2).map(([, y]) => y), 'powrót do poziomu 3 mg w dniu wpisu').toEqual([Math.max(...po.linia.map(([, y]) => y)), pelna]);
      expect(po.linia[po.linia.length - 1][0]).toBe(po.linia[po.linia.length - 2][0]);
    });
  });
  test.describe('Mysimba, próg nieosiągnięty, wizyta 14.09.2026', () => {
    test.use({ chwila: '2026-09-14T12:00:00Z' });
    test('OD-13, Mysimba: „odstawiono” i „0 tabl.” to przerwa — „ocenia lekarz” zamiast „odstawić”, a linia dawki schodzi do zera', async ({ page }) => {
      await otworz(page);
      await karta(page, await zapisz(page, PRZERWA_MYSIMBA));
      const o = await ocena(page);
      expect(o.tytul).toBe('Próg nieosiągnięty, leczenie przerwane — ocenia lekarz');
      expect(o.pigulka).toBe('⚖️ przerwa — ocenia lekarz');
      expect(o.opis).toMatch(/^Osiągnięto −3,0% \(masa ciała\) po 36 tyg\. · próg ChPL: .*\. Leczenie przerwane we wpisach od 22\.06\.2026\.$/);
      for (const tekst of [o.tytul, o.pigulka]) expect(tekst).not.toMatch(ZALECENIE);
      expect(o.dawka.slice(0, 2)).toEqual(['Aktualna dawka', '0 tabl.']);
      expect(o.dawka[2]).toContain('od 22.06.2026');
      const w = await wykresDawki(page), os = Math.max(...w.linia.map(([, y]) => y));
      expect(w.dawki).toEqual(['1 mg', '4 mg', '4 mg', '0 mg', '0 mg']);
      expect(w.linia.slice(-3).map(([, y]) => y), 'zero od „odstawiono” do „0 tabl.”').toEqual([os, os, os]);
    });
  });
  test.describe('przed upływem 12 tygodni, wizyta 27.04.2026', () => {
    test.use({ chwila: '2026-04-27T12:00:00Z' });
    test('OD-12: „za wcześnie”, a Karta i „Postępy” mówią o przerwie tym samym zdaniem', async ({ page }) => {
      await otworz(page);
      await karta(page, await zapisz(page, PRZERWA_WCZESNA));
      const o = await ocena(page);
      expect(o.tytul).toBe('Za wcześnie na ocenę');
      expect(o.linia).toBe('⏳Za wcześnie na ocenęLeczenie przerwano (ostatnia dawka: 0 mg). 12 tyg. liczy się od powrotu do dawki 3,0 mg.Szczegóły oceny');
      for (const tekst of [o.tytul, o.pigulka, o.linia]) expect(tekst).not.toMatch(ZALECENIE);
      expect(await postepy(page)).toContain('Punktu oceny wg ChPL nie postawiono: leczenie przerwano (ostatnia dawka: 0 mg). 12 tyg. liczy się od powrotu do dawki 3,0 mg.');
    });
  });
});

// P-OTYLOSC-WIEK-WLACZENIA (Z37, przyjęte przez właściciela 2026-12-24): leczenie włączone w wieku 17 lat, pacjent jest już dorosły.
// Karta i „Postępy” pokazują to samo kryterium ChPL i ten sam termin; dotąd „Postępy” brały kryterium dorosłych.
test.describe('włączone w wieku 17 lat, wizyta po 18. urodzinach (20.07.2026)', () => {
  test.use({ chwila: '2026-07-20T12:00:00Z' });
  test('OD-14: Wegovy — „Postępy” podają termin oceny i zdanie dla młodzieży, a Karta ocenę z BMI', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, OD_17_WEGOVY));
    const o = await ocena(page);
    expect(o.tytul).toBe(ODSTAWIC);
    expect(o.pigulka).toBe('✗ wg ChPL odstawić i ponownie ocenić');
    expect(o.opis).toContain('Osiągnięto −3,0% (BMI) po 12 tyg. stosowania dawki podtrzymującej');

    const p = await postepy(page);
    expect(p).toContain('Punkt oceny wg ChPL: 20.07.2026, 28. tydzień leczenia — 12 tyg. od wpisu z dawką 2,4 mg (27.04.2026).');
    expect(p).toContain('ocena wg ChPL od 20.07.2026 (28. tydz.)');
    expect(p).toContain('Młodzież: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI o co najmniej 5% po 12 tyg. stosowania dawki 2,4 mg (lub maks. tolerowanej) — ChPL, pkt 4.1.');
    expect(p).not.toContain('Dorośli: ChPL nie podaje progu skuteczności');
  });
  test('OD-15: Saxenda, BMI i masa −4,5% — próg 4% BMI w Karcie i w „Postępach”, a nie 5% masy', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, OD_17_SAXENDA));
    const o = await ocena(page);
    expect(o.tytul).toBe('Odpowiedź wystarczająca — kontynuować leczenie');
    expect(o.opis).toContain('próg ChPL: redukcja BMI lub Z-score BMI o ≥4% po 12 tyg. dawki 3,0 mg/d');

    const p = await postepy(page);
    expect(p).toContain('Młodzież 12–17 lat: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI lub Z-score BMI o co najmniej 4% po 12 tyg. stosowania dawki 3,0 mg/dobę');
    expect(p).toContain('Punkt oceny wg ChPL: 27.04.2026, 16. tydzień leczenia — 12 tyg. od wpisu z dawką 3,0 mg (02.02.2026).');
    expect(p).not.toContain('Dorośli: leczenie należy przerwać');
  });
  // P-OTYLOSC-SAXENDA-18 (Z41, przyjęte przez właściciela 2026-12-28): dotąd „wg ChPL odstawić i ponownie ocenić”.
  test('OD-16: Saxenda, BMI −3,0% — zmiany bmiSDS nie policzono, więc „ocenia lekarz” zamiast „odstawić”', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, OD_17_SAXENDA_3));
    const o = await ocena(page);
    expect(o.tytul).toBe('Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz');
    expect(o.pigulka).toBe('⚖️ ocenia lekarz');
    expect(o.linia).toContain('Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz');
    expect(o.opis).toContain('BMI: −3,0% po 24 tyg. stosowania dawki podtrzymującej. Po 18. urodzinach aplikacja nie liczy bmiSDS. ChPL: BMI lub Z-score BMI o ≥ 4%.');
  });
});

// P-OTYLOSC-OCENIA-LEKARZ (Z44 a i d, Z46, przyjęte przez właściciela 2026-12-30): dotąd „odstawić”, „kontynuować” i „odstawić”.
test.describe('„ocenia lekarz” w miejscach, w których Karta nie ma podstaw do zalecenia; wizyta 20.07.2026', () => {
  test.use({ chwila: '2026-07-20T12:00:00Z' });
  test('OD-17: „0 mg” wpisane na wizycie oceny, próg nieosiągnięty', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, PRZERWA_NA_OCENIE));
    const o = await ocena(page);
    expect(o.tytul).toBe('Próg nieosiągnięty, leczenie przerwane — ocenia lekarz');
    expect(o.pigulka).toBe('⚖️ przerwa — ocenia lekarz');
    expect(o.opis).toContain('Leczenie przerwane we wpisach od 20.07.2026.');
  });
  test('OD-19: brak płci w kartotece — bez bmiSDS, z prośbą o płeć', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, BEZ_PLCI));
    const o = await ocena(page);
    expect(o.tytul).toBe('Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz');
    expect(o.pigulka).toBe('⚖️ ocenia lekarz');
    expect(o.linia).toContain('W kartotece nie ma płci, więc aplikacja nie liczy bmiSDS. Uzupełnij płeć w kartotece.');
  });
});
test.describe('„lek odstawiono” w ostatnim wpisie, wizyta 27.07.2026', () => {
  test.use({ chwila: '2026-07-27T12:00:00Z' });
  test('OD-18: „lek odstawiono” — „Nie odczytano dawki”; po wpisie „odstawiono” wraca ocena z przerwą', async ({ page }) => {
    await otworz(page);
    await karta(page, await zapisz(page, NIEODCZYTANA));
    const o = await ocena(page);
    expect(o.tytul).toBe('Nie odczytano dawki — ocenia lekarz');
    expect(o.pigulka).toBe('⚖️ ocenia lekarz');
    expect(o.linia).toContain('Nie odczytano dawki „lek odstawiono” z wpisu 20.07.2026. Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.');
    for (const tekst of [o.tytul, o.pigulka]) expect(tekst).not.toMatch(ZALECENIE);

    await kartaOtylosci(page).getByRole('button', { name: 'Kontynuacja' }).click();
    const okno = page.getByRole('dialog', { name: /Nowy wpis leczenia/ });
    await expect(okno.locator('#vdoDose')).toHaveAccessibleDescription('Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.');
    await expect(okno.locator('#vdoDoseHint')).toBeVisible();
    await expect(okno.locator('#vdoDose'), 'podpowiedziany zapis z poprzedniego wpisu').toHaveValue('lek odstawiono');
    await okno.locator('#vdoDate').fill('2026-07-27');
    await okno.locator('#vdoW').fill('112,8');
    await okno.locator('#vdoH').fill('175');
    await okno.locator('#vdoDose').fill('odstawiono');
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno).toBeHidden();
    await expect(widokKarty(page, 'wpisy')).toHaveText('Wpisy (4)');
    expect((await ocena(page)).tytul).toBe('Próg osiągnięty, leczenie przerwane — ocenia lekarz');
  });
});
