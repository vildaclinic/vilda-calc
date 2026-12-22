// K13 (decyzje właściciela K13 1–10, 2026-12-21, i K13-5 1–4, 2026-12-22): „Zastosuj dane” w oknie „Zaawansowane obliczenia
// wzrostowe” Gabinetu obejmuje jedyną kopię poprawianego albo usuwanego pomiaru w „Szacowanym spożyciu energii”, po linii
// widocznej przed kliknięciem. Bez tego punkt GH z poprawionego wiersza dostawał odmowę „… ma już dwa różne pomiary …”.
import { expect, test } from '../support/test-czas.mjs';
import { finishDocProVisit } from '../support/gabinet-visit-navigation.mjs';
import { readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { przyciskPunktuGh } from '../support/gabinet-gh-wzrost.mjs';
import { BLOCK, DIALOG, encounter, newVisit, quiet } from '../support/gh-punkty-karta-r3.mjs';
import { CHWILA, LINIA, analiza, drugaWizyta, edytujWizyte, oknoPomiarow, pomiaryW, wiersz, zakoncz, zapisW, zastosuj } from '../support/gabinet-poprawka-historii.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(240_000);

const UID = expect.stringMatching(/\S/);
const stopka = dialog => dialog.locator('#vhomeGrowthCopyStatus');

async function poprawSpozycie(frame, lata, masa) {
  await analiza(frame);
  const tools = frame.locator('#vhomeOtherToolsToggle');
  if (await tools.getAttribute('aria-expanded') === 'false') await tools.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const dialog = frame.locator('#vhomeToolDialog'), body = dialog.frameLocator('iframe[data-home-tool-draft]');
  const row = body.locator('.vhome-tool-intake-row').filter({ has: body.locator('input.intake-ht') });
  await expect(row.first()).toBeVisible();
  const index = await row.evaluateAll((rows, age) => rows.findIndex(r => r.querySelector('.intake-ageY').value === age), String(lata));
  const pole = row.nth(index).locator('input.intake-wt');
  await pole.fill(String(masa)); await pole.blur();
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function punktZWiersza(frame, lata, miesiace) {
  const dialog = await oknoPomiarow(frame), { indeks } = await wiersz(dialog, lata, miesiace);
  await (await przyciskPunktuGh(dialog, indeks)).click();
  await expect(dialog).toBeHidden();
  const okno = frame.locator(DIALOG);
  await expect(okno).toBeVisible({ timeout: 30_000 });
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno).toHaveCount(0, { timeout: 30_000 });
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toContainText('Zapisano punkt');
}

test('poprawka masy: linia przed kliknięciem, jeden pomiar w obu historiach także w kolejnej wizycie, punkt GH bez odmowy', async ({ page }) => {
  const { frame, id, pierwsza, druga } = await drugaWizyta(page);
  const przed = { h: 135, w: 29.9, uid: '', dzien: '', gh: '' };
  expect(await pomiaryW(frame, 108)).toMatchObject({ wzrastanie: [przed], spozycie: [przed] });
  let dialog = await oknoPomiarow(frame), row = await wiersz(dialog, 9, 0);
  await expect(row.linia).toBeHidden();
  await row.pole(3).fill('31');
  await expect(row.linia).toHaveText(LINIA);
  await expect(row.linia).toBeVisible();
  await row.pole(3).fill('29.9');
  await expect(row.linia).toBeHidden();
  await row.pole(3).fill('31');
  expect((await pomiaryW(frame, 108)).spozycie, 'przed „Zastosuj dane” bez zmian').toEqual([przed]);
  await zastosuj(frame, dialog);
  const po = { h: 135, w: 31, uid: UID, gh: '' };
  await expect.poll(() => pomiaryW(frame, 108)).toMatchObject({ wzrastanie: [po], spozycie: [po], kalkulator: [po] });
  const { wzrastanie: [wspolny], spozycie: [kopia] } = await pomiaryW(frame, 108);
  expect(kopia.uid).toBe(wspolny.uid);

  // Kolejna wizyta zna powiązanie z zapisu: poprawka ze „Spożycia” trafia do „Wzrastania”, bez linii K13.
  await zakoncz(frame, id);
  expect(await zapisW(frame, id, druga, 108)).toMatchObject({ wzrastanie: [{ w: 31, uid: wspolny.uid }], spozycie: [{ w: 31, uid: wspolny.uid }] });
  expect(await zapisW(frame, id, pierwsza, 108), 'zapisana wcześniej wizyta bez zmian').toMatchObject({ wzrastanie: [{ w: 29.9, uid: '' }], spozycie: [{ w: 29.9, uid: '' }] });
  const trzecia = await newVisit(frame, id, '160.8', '48');
  await poprawSpozycie(frame, 9, 32);
  await expect.poll(() => pomiaryW(frame, 108)).toMatchObject({ wzrastanie: [{ w: 32, uid: wspolny.uid }], spozycie: [{ w: 32, uid: wspolny.uid }] });

  // Punkt z poprawionego wiersza: pomiar zostaje w obu historiach raz, jako pomiar punktu.
  await punktZWiersza(frame, 9, 0);
  const kopiaPunktu = { h: 135, w: 32, uid: '', gh: '' };
  await expect.poll(() => pomiaryW(frame, 108)).toMatchObject({ wzrastanie: [{ h: 135, w: 32, gh: UID }], spozycie: [kopiaPunktu], kalkulator: [kopiaPunktu] });
  await zakoncz(frame, id);
  expect(await zapisW(frame, id, trzecia, 108)).toEqual({ wzrastanie: [], spozycie: [kopiaPunktu] });
});

test('pomiar poprzedniej wizyty i zmiana wieku: kopia dostaje dzień, identyfikator i nowy wiek', async ({ page }) => {
  const { frame, id, druga } = await drugaWizyta(page);
  const [zDniem] = (await pomiaryW(frame, 161)).wzrastanie;
  expect(zDniem).toMatchObject({ h: 160.4, w: 47.6, uid: UID, dzien: '2026-12-03' });
  expect((await pomiaryW(frame, 161)).spozycie).toEqual([{ h: 160.4, w: 47.6, uid: '', dzien: '', gh: '' }]);
  const dialog = await oknoPomiarow(frame), ostatni = await wiersz(dialog, 13, 5), starszy = await wiersz(dialog, 9, 0);
  await ostatni.pole(3).fill('48.6');
  await starszy.pole(1).fill('1');
  await expect(ostatni.linia).toHaveText(LINIA);
  await expect(starszy.linia).toHaveText(LINIA);
  await zastosuj(frame, dialog);
  await expect.poll(async () => (await pomiaryW(frame, 161)).spozycie).toEqual([{ ...zDniem, w: 48.6 }]);
  expect((await pomiaryW(frame, 161)).wzrastanie).toEqual([{ ...zDniem, w: 48.6 }]);
  expect(await pomiaryW(frame, 108)).toEqual({ wzrastanie: [], spozycie: [], kalkulator: [] });
  const [przeniesiony] = (await pomiaryW(frame, 109)).wzrastanie;
  expect(przeniesiony).toMatchObject({ h: 135, w: 29.9, uid: UID });
  expect((await pomiaryW(frame, 109)).spozycie).toEqual([przeniesiony]);
  await zakoncz(frame, id);
  expect(await zapisW(frame, id, druga, 109)).toMatchObject({ wzrastanie: [{ uid: przeniesiony.uid }], spozycie: [{ uid: przeniesiony.uid }] });
});

test('usunięcie wiersza: linia w stopce okna, pomiar znika z obu historii i z zapisu wizyty', async ({ page }) => {
  const { frame, id, druga } = await drugaWizyta(page);
  const dialog = await oknoPomiarow(frame);
  await expect(stopka(dialog)).toBeHidden();
  await (await wiersz(dialog, 9, 0)).usun.click();
  await expect(stopka(dialog)).toHaveText('Pomiar 135,0 cm, 29,9 kg z 9 l. 0 mies. zniknie też z historii pomiarów.');
  expect((await pomiaryW(frame, 108)).spozycie).toHaveLength(1);
  await zastosuj(frame, dialog);
  await expect.poll(() => pomiaryW(frame, 108)).toEqual({ wzrastanie: [], spozycie: [], kalkulator: [] });
  await zakoncz(frame, id);
  expect(await zapisW(frame, id, druga, 108)).toEqual({ wzrastanie: [], spozycie: [] });
});

test('dwa wiersze w jednym „Zastosuj dane”: poprawiony na wartości usuwanego — pomiar zostaje raz w obu historiach', async ({ page }) => {
  const { frame, id, druga } = await drugaWizyta(page);
  const dialog = await oknoPomiarow(frame), row = await wiersz(dialog, 9, 0), usuwany = await wiersz(dialog, 10, 0);
  await usuwany.usun.click();
  const poprawiany = await wiersz(dialog, 9, 0);
  await poprawiany.pole(2).fill('141'); await poprawiany.pole(3).fill('33'); await row.pole(0).fill('10');
  await expect(row.linia).toHaveText(LINIA);
  await expect(stopka(dialog)).toHaveText('Pomiar 141,0 cm, 33,0 kg z 10 l. 0 mies. zniknie też z historii pomiarów.');
  await zastosuj(frame, dialog);
  const pomiar = [{ h: 141, w: 33, uid: UID, gh: '' }];
  await expect.poll(() => pomiaryW(frame, 120)).toMatchObject({ wzrastanie: pomiar, spozycie: pomiar, kalkulator: pomiar });
  expect(await pomiaryW(frame, 108)).toEqual({ wzrastanie: [], spozycie: [], kalkulator: [] });
  await zakoncz(frame, id);
  expect(await zapisW(frame, id, druga, 120)).toEqual({ wzrastanie: pomiar, spozycie: pomiar });
});

test('kilka pomiarów w tym wieku i sam wiek kostny: historia pomiarów bez zmian', async ({ page }) => {
  const { frame } = await drugaWizyta(page, { zapis: [{ ageYears: 9, ageMonths: 108, height: 134, weight: 29 }] });
  const przed = (await pomiaryW(frame, 108)).spozycie, przed10 = (await pomiaryW(frame, 120)).spozycie;
  expect(przed).toHaveLength(2);
  const dialog = await oknoPomiarow(frame), row = await wiersz(dialog, 9, 0), kostny = await wiersz(dialog, 10, 0);
  await kostny.pole(4).fill('9.5');
  await expect(kostny.linia).toBeHidden();
  await row.pole(3).fill('31');
  await expect(row.linia).toHaveText('Historia pomiarów ma kilka pomiarów z 9 l. 0 mies., więc poprawka obejmie tylko ten wiersz.');
  await zastosuj(frame, dialog);
  await expect.poll(async () => (await pomiaryW(frame, 108)).wzrastanie).toMatchObject([{ w: 31 }]);
  expect((await pomiaryW(frame, 108)).spozycie).toEqual(przed);
  expect((await pomiaryW(frame, 120)).spozycie).toEqual(przed10);
});

test('punkt GH zasłonięty równym wierszem ręcznym: poprawka obejmuje tylko wiersz, kopia zostaje przy punkcie', async ({ page }) => {
  // Mostek nie rysuje wiersza punktu, gdy ręczny wiersz ma te same wartości. Punkt (8 l. 0 mies., 130 cm, 26 kg) i tak istnieje.
  const { frame, id, druga } = await drugaWizyta(page, { obie: [{ ageYears: 8, ageMonths: 96, height: 130, weight: 26 }] });
  const przed = await pomiaryW(frame, 96);
  expect(przed.wzrastanie).toEqual([{ h: 130, w: 26, uid: '', dzien: '', gh: '' }]);
  expect(przed.spozycie).toHaveLength(1);
  const dialog = await oknoPomiarow(frame), row = await wiersz(dialog, 8, 0);
  await row.pole(3).fill('27');
  await expect(row.linia).toHaveText('Historia pomiarów ma kilka pomiarów z 8 l. 0 mies., więc poprawka obejmie tylko ten wiersz.');
  await zastosuj(frame, dialog);
  await expect.poll(async () => (await pomiaryW(frame, 96)).wzrastanie.filter(({ gh }) => !gh)).toMatchObject([{ h: 130, w: 27 }]);
  expect((await pomiaryW(frame, 96)).spozycie).toEqual(przed.spozycie);
  await zakoncz(frame, id);
  expect((await zapisW(frame, id, druga, 96)).spozycie).toMatchObject([{ h: 130, w: 26 }]);
});

// Powrót z DocPro: ekran „Start”, na nim „Wróć do wizyty” do otwartej wizyty.
async function wrocDoWizyty(page, frame, id) {
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').click();
  await quiet(frame, id);
  await frame.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await quiet(frame, id);
}
async function docpro(page) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const pane = await shellFrame(page, 'DocPro');
  await readyForPatient(pane);
  await pane.waitForFunction(() => window.VildaDocproStatePersistence?.isReady() && !window.__vildaPersistRestoring &&
    !window.VildaDataImportExport.isMainSessionRestorePending() && !window.VildaDobAge?.restorePending());
  const confirm = pane.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await expect(pane.locator('#professionalOverlay')).toBeHidden();
  return pane;
}

// Zapis z ramki DocPro porównuje historię kalkulatora Startu z historią wczytaną do DocPro. Poprawka nie może wyglądać jak
// utrata pomiaru („Nie udało się potwierdzić historii pomiarów…”), także gdy DocPro otwarto przed nią.
async function zakonczWDocPro(page, frame, id, masa = null) {
  await quiet(frame, id);
  const pane = await docpro(page);
  if (masa) {
    await pane.locator('#weight').fill(masa);
    await pane.locator('#weight').blur();
    await expect(frame.locator('#weight')).toHaveValue(masa);
  }
  await finishDocProVisit(pane);
  const odmowa = 'Nie udało się potwierdzić historii pomiarów', okna = () => page.frames().map(f => f.getByText(odmowa).count());
  await expect.poll(async () => {
    const { mode, busy } = await encounter(frame, id);
    return (await Promise.all(okna())).some(Boolean) ? odmowa : busy ? 'zapis' : mode;
  }, { timeout: 45_000 }).not.toMatch(/new|edit|zapis/);
  expect(await encounter(frame, id)).toMatchObject({ mode: 'browse' });
}
for (const [dzialanie, edycja] of [['poprawka', false], ['usunięcie', false], ['poprawka', true], ['usunięcie', true]]) {
  test(`„Zakończ wizytę” w DocPro, ${edycja ? 'edycja wizyty' : 'nowa wizyta'}, ${dzialanie} — zapis bez odmowy`, async ({ page }) => {
    const { frame, id, druga } = await drugaWizyta(page, { shell: true, edycja });
    if (!edycja) { await docpro(page); await wrocDoWizyty(page, frame, id); }
    const dialog = await oknoPomiarow(frame), row = await wiersz(dialog, 9, 0);
    if (dzialanie === 'poprawka') await row.pole(3).fill('31'); else await row.usun.click();
    await zastosuj(frame, dialog);
    await zakonczWDocPro(page, frame, id);
    const pomiar = dzialanie === 'poprawka' ? [{ h: 135, w: 31, uid: UID, gh: '' }] : [];
    expect(await zapisW(frame, id, druga, 108)).toEqual({ wzrastanie: pomiar, spozycie: pomiar });
  });
}
test('„Zakończ wizytę” w DocPro otwartym wcześniej po poprawce ze „Spożycia” powiązanego pomiaru — zapis bez odmowy', async ({ page }) => {
  const { frame, id } = await drugaWizyta(page, { shell: true });
  const dialog = await oknoPomiarow(frame);
  await (await wiersz(dialog, 9, 0)).pole(3).fill('31');
  await zastosuj(frame, dialog);
  await zakoncz(frame, id);
  const trzecia = await newVisit(frame, id, '160.8', '48');
  await docpro(page); await wrocDoWizyty(page, frame, id);
  await poprawSpozycie(frame, 9, 32);
  await zakonczWDocPro(page, frame, id);
  const pomiar = [{ h: 135, w: 32, uid: UID, gh: '' }];
  expect(await zapisW(frame, id, trzecia, 108)).toEqual({ wzrastanie: pomiar, spozycie: pomiar });
});
// Poprawka może dać te same wartości, co pomiar otwartej wizyty. Obie obserwacje zostają osobno, każda ze swoim identyfikatorem.
test('pomiar poprzedniej wizyty poprawiony na wartości dzisiejszego, dwa zapisy z DocPro — bez odmowy i bez zamiany pomiarów', async ({ page }) => {
  const { frame, id, druga } = await drugaWizyta(page, { shell: true });
  const [poprzedni] = (await pomiaryW(frame, 161)).wzrastanie;
  await docpro(page); await wrocDoWizyty(page, frame, id);
  const dialog = await oknoPomiarow(frame), ostatni = await wiersz(dialog, 13, 5);
  await ostatni.pole(2).fill('160.6'); await ostatni.pole(3).fill('47.8');
  await expect(ostatni.linia).toHaveText(LINIA);
  await zastosuj(frame, dialog);
  await zakonczWDocPro(page, frame, id);
  const oba = { wzrastanie: [{ h: 160.6, w: 47.8, uid: poprzedni.uid }], spozycie: expect.arrayContaining([
    { h: 160.6, w: 47.8, uid: '', gh: '' }, { h: 160.6, w: 47.8, uid: poprzedni.uid, gh: '' }]) };
  expect(await zapisW(frame, id, druga, 161)).toMatchObject(oba);
  expect((await zapisW(frame, id, druga, 161)).spozycie).toHaveLength(2);
  // Ponowna edycja i drugi zapis z DocPro: identyczne liczby nie blokują porównania historii.
  await edytujWizyte(frame, id, druga);
  await zakonczWDocPro(page, frame, id);
  expect(await zapisW(frame, id, druga, 161)).toMatchObject(oba);
  expect((await zapisW(frame, id, druga, 161)).spozycie).toHaveLength(2);
  // Równe pomiary są już tylko w poprzednim zapisie: jeden wraca do swoich wartości, drugi zmienia masę w DocPro.
  await edytujWizyte(frame, id, druga);
  const okno = await oknoPomiarow(frame), cofany = await wiersz(okno, 13, 5);
  await cofany.pole(2).fill('160.4'); await cofany.pole(3).fill('47.6');
  await zastosuj(frame, okno);
  await zakonczWDocPro(page, frame, id, '48.4');
  const rozne = await zapisW(frame, id, druga, 161);
  expect(rozne).toMatchObject({ wzrastanie: [{ h: 160.4, w: 47.6, uid: poprzedni.uid }], spozycie: expect.arrayContaining([
    { h: 160.6, w: 48.4, uid: '', gh: '' }, { h: 160.4, w: 47.6, uid: poprzedni.uid, gh: '' }]) });
  expect(rozne.spozycie).toHaveLength(2);
});
test('punkt GH z powiązanego wiersza bez zmian, „Zakończ wizytę” w DocPro — kopia zostaje bez identyfikatora, jako kopia punktu', async ({ page }) => {
  const { frame, id } = await drugaWizyta(page, { shell: true });
  const dialog = await oknoPomiarow(frame);
  await (await wiersz(dialog, 9, 0)).pole(3).fill('31');
  await zastosuj(frame, dialog);
  await zakoncz(frame, id);
  const trzecia = await newVisit(frame, id, '160.8', '48');
  const { wzrastanie: [wiersz9] } = await pomiaryW(frame, 108);
  expect(wiersz9.uid).toEqual(UID);
  await punktZWiersza(frame, 9, 0);
  // Zapis punktu zapisuje wizytę z karty. Zmiana masy w DocPro sprawia, że ostatni zapis wychodzi z ramki DocPro.
  await zakonczWDocPro(page, frame, id, '48.4');
  // Identyfikator przeszedł na punkt. Kopia z identyfikatorem nie byłaby kopią punktu (reguła 10 A) i „Edytuj” dostałoby odmowę.
  expect(await zapisW(frame, id, trzecia, 108)).toEqual({ wzrastanie: [], spozycie: [{ h: 135, w: 31, uid: '', gh: '' }] });
});
// P-TEMPO-GH-KOPIA: dawny punkt GH (8 l. 0 mies.) jest kopią wiersza z identyfikatorem, więc nie ma własnego wiersza we
// „Wzrastaniu”. Jedyna kopia tego pomiaru w „Spożyciu” ma jeszcze znacznik punktu, bo tak zapisywała wizyty wersja, która
// pokazywała oba wiersze. Pomiar zostaje w obu historiach raz, bez znacznika, a zapis z DocPro nie dostaje odmowy.
test('punkt GH, który jest kopią wiersza — jedyna kopia pomiaru zostaje w „Spożyciu”, także po zapisie z DocPro i ponownej edycji', async ({ page }) => {
  const wspolny = { ageYears: 8, ageMonths: 96, height: 130, weight: 26, uid: 'fikc-obs-8-0' };
  const { frame, id, pierwsza, druga } = await drugaWizyta(page, { shell: true, wzrastanie: [wspolny] });
  const kopia = { h: 130, w: 26, uid: '', gh: '' }, wzrastanie = [{ ...kopia, uid: wspolny.uid }];
  // Historia kalkulatora odświeża się chwilę po wypełnieniu wizyty.
  const otwarta = () => expect.poll(() => pomiaryW(frame, 96), { timeout: 30_000 }).toMatchObject({ wzrastanie, spozycie: [kopia], kalkulator: [kopia] });
  expect(await zapisW(frame, id, pierwsza, 96)).toEqual({ wzrastanie, spozycie: [{ ...kopia, gh: 'fikc-k13-1' }] });
  await otwarta();
  await zakonczWDocPro(page, frame, id, '48.4');
  expect(await zapisW(frame, id, druga, 96)).toEqual({ wzrastanie, spozycie: [kopia] });
  await edytujWizyte(frame, id, druga);
  await otwarta();
  await zakonczWDocPro(page, frame, id);
  expect(await zapisW(frame, id, druga, 96)).toEqual({ wzrastanie, spozycie: [kopia] });
});
