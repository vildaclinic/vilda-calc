// P-OTYLOSC-ZDARZENIA, etap 5, PR 5c: okna „Włączenie leczenia”, „Dopisz Włączenie” i „Zakończ leczenie” na prawdziwej stronie, klikane
// jak przez lekarza (docs/OTYLOSC_ETAP5_USTALENIA.md, § 8 „Testy”). Pełne tabele tekstów i kodów: tests/unit/otylosc-zdarzenia-okna.
// Sejf efemeryczny, osoby i wpisy WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { doAnalizy, dodaj, nowaWizyta, okno, wiersz, zapisana, zapiszOkno } from '../support/otylosc-kontynuacja.mjs';
import { doLeczenia, linia, otworzOstatnia, otworzZDnia, starszaWizyta, wSejfie, widok, zakoncz } from '../support/otylosc-lustro.mjs';
import { LEK_Z_NOTATKI, NIECZYTELNY_WPIS, CHWILA, OKNO, OTYLOSC, ZAKONCZONA, leczenie, nastolatek, otworzOkno as kartaWOknie, wKarcieWOknie } from '../support/otylosc-sekcja.mjs';
import { DZIS, W_UKLADZIE, dorosly, fokus, klik, listy, nowaBezWpisow, odmowa, otworzOkno, poZapisie, przyciski, pustaSekcja, sekcja, spokojna, strona, uklad, wiecej, wynik, wypelnij, zapisane } from '../support/otylosc-zdarzenia-okna.mjs';
import { clickSignOut, expectSignedOut, signOutQuestion, unlocked } from '../support/wylogowanie.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);
const DAWNE = OTYLOSC.map((p) => `${p.type} ${p.dateISO}`), KONIEC_WEGOVY = 'Zakończono leczenie: Wegovy.';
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

test('pusta sekcja: podwójne kliknięcie, nieudany wpis w zapisanej już wizycie i „Zapisz zmiany” nie gaszą „+ Włączenie”', async ({ page }) => {
  const { frame, id } = await strona(page, dorosly());
  const dziala = ['+ Włączenie', 'Anuluj'], przycisk = () => sekcja(frame).getByRole('button', { name: /Włączenie$/ });
  await nowaBezWpisow(frame, id, '124.6', '178');
  await pustaSekcja(frame);
  await expect.poll(() => przyciski(frame)).toEqual(dziala);
  await przycisk().dblclick();
  await expect(okno(frame)).toHaveCount(1);
  await page.waitForTimeout(500);
  await expect(okno(frame)).toHaveCount(1);
  // Wizyta się zapisuje, wpis nie: lekarz zamyka okno i próbuje jeszcze raz.
  await wypelnij(frame, { lek: 'Wegovy', dawka: '0,25 mg / tydz.' });
  await frame.evaluate(() => { const V = window.VildaVault, f = V.savePatientNoteOnce; window.napraw = () => { V.savePatientNoteOnce = f; }; V.savePatientNoteOnce = async () => { throw new Error('fikcyjna awaria'); }; });
  await klik(frame, 'Zapisz Włączenie');
  await expect(odmowa(frame)).toHaveText('Wpisu nie zapisano. Spróbuj ponownie.', { timeout: 30_000 });
  await frame.evaluate(() => window.napraw());
  await klik(frame, 'Anuluj');
  await spokojna(frame, id);
  await expect.poll(() => przyciski(frame)).toEqual(dziala);
  await expect(sekcja(frame).locator('.vpt-slot-why')).toBeHidden();
  // Następna nowa wizyta: sekcja otwarta przed zapisem, a potem otwarta ponownie po nim.
  await zakoncz(frame, id);
  await spokojna(frame, id);
  await nowaBezWpisow(frame, id, '123.9', '178');
  await expect.poll(() => przyciski(frame)).toEqual(dziala);
  await page.locator('#saveDataBtnSidebar').click();
  await zapisana(frame, id);
  await spokojna(frame, id);
  await expect.poll(() => przyciski(frame)).toEqual(dziala);
  await sekcja(frame).getByRole('button', { name: 'Anuluj' }).click();
  await pustaSekcja(frame);
  await expect.poll(() => przyciski(frame)).toEqual(dziala);
  await otworzOkno(frame, '+ Włączenie');
  await wypelnij(frame, { lek: 'Wegovy', dawka: '0,25 mg / tydz.' });
  await klik(frame, 'Zapisz Włączenie');
  await poZapisie(frame, id, 'Zapisano Włączenie: Wegovy.');
  expect((await zapisane(frame, id)).wizyta).toEqual([`start ${DZIS}`]);
});

test('Kontynuacja i Zakończenie w jednej wizycie; nieudany zapis wizyty mówi, co zrobić, a „Zapisz zmiany” kończy sprawę', async ({ page }) => {
  const { frame, id } = await strona(page, nastolatek({ otylosc: OTYLOSC }));
  await nowaWizyta(frame, id, '67.4', '151.6');
  await dodaj(frame);
  await zapiszOkno(frame);
  await zapisana(frame, id);
  await spokojna(frame, id);
  // Lekarz otwiera „Więcej”, a Karta rysuje się od nowa (wpis z innego urządzenia): lista zostaje otwarta, z fokusem.
  await expect(async () => { // tuż po zapisie Karta wymienia przyciski i pierwsze kliknięcie może trafić w stary
    expect(await wiecej(frame).evaluate((b) => { window.dawneWiecej = b; b.focus(); if (b.getAttribute('aria-expanded') !== 'true') b.click(); return b.getAttribute('aria-expanded'); })).toBe('true');
  }).toPass();
  await frame.evaluate(NIECZYTELNY_WPIS, id);
  await expect.poll(() => wiecej(frame).evaluate((b) => b !== window.dawneWiecej)).toBe(true);
  await expect(wiecej(frame)).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => fokus(frame)).toBe('Więcej');
  await wiecej(frame).click();
  await expect(wiecej(frame)).toHaveAttribute('aria-expanded', 'false');
  await otworzOkno(frame, 'Zakończ leczenie');
  await frame.evaluate(() => { const X = window.VildaDataImportExport; window.prawdziwy = X; window.VildaDataImportExport = { ...X, saveUserDataWithReceipt: async () => ({ saved: false, reason: 'not-confirmed' }) }; });
  await klik(frame, 'Zakończ leczenie');
  await poZapisie(frame, id, 'Wpis zapisano, ale wizyty nie. Użyj „Zapisz zmiany”, żeby listy pacjentów były aktualne.');
  await frame.evaluate(() => { window.VildaDataImportExport = window.prawdziwy; });
  // Zdanie zastępuje żółtą linię, dopóki je widać; w innym widoku karty linia wraca.
  await expect(linia(frame)).toBeHidden();
  await widok(frame, 'przeglad').click();
  await expect(linia(frame)).toBeVisible();
  await widok(frame, 'wpisy').click();
  await expect(linia(frame)).toBeHidden();
  expect((await zapisane(frame, id)).dziennik).toEqual([...DAWNE, `continue ${DZIS}`, `end ${DZIS}`]);
  expect(await listy(frame, id)).toEqual(['leczeni', 'wegovy']);
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(() => listy(frame, id), { timeout: 30_000 }).toEqual([]);
  await expect(wynik(frame)).toHaveCount(0);
  await expect(linia(frame)).toBeHidden();
  expect((await zapisane(frame, id)).wizyta).toEqual([...DAWNE, `continue ${DZIS}`, `end ${DZIS}`]);
});

test('bez działań: „Tylko odczyt”, Karta w oknie i starsza wizyta; kliknięcie nieaktywnego przycisku niczego nie robi', async ({ page }) => {
  const { frame, id } = await strona(page, nastolatek({ otylosc: OTYLOSC }));
  await frame.evaluate(starszaWizyta, id);
  await doLeczenia(frame);
  await expect.poll(() => przyciski(frame)).toEqual(['+ Kontynuacja']);
  await expect(sekcja(frame).locator('.vdo-zdarzenia > .vdo-hint')).toHaveCount(0);
  const przed = [await wSejfie(frame, id), await zapisane(frame, id)];
  const nieaktywne = async (gdzie, powod) => {
    await expect.poll(() => przyciski(frame, gdzie)).toEqual(['+ Kontynuacja', 'Więcej [nieaktywny]']);
    const b = gdzie.locator('.vdo-wiecej');
    await expect(b).toHaveAccessibleDescription(powod);
    await expect(gdzie.locator('.vdo-zdarzenia > .vdo-hint')).toHaveText(powod);
    await b.focus();
    await page.keyboard.press('Enter');
    await b.click({ force: true }); // aria-disabled
    await expect(gdzie.locator('.vdo-wiecej-lista')).toHaveCount(0);
    await expect(okno(frame)).toHaveCount(0);
  };
  await kartaWOknie(frame, id);
  await nieaktywne(wKarcieWOknie(frame), 'Lek zmienisz i leczenie zakończysz w Gabinecie, w otwartej wizycie.');
  await frame.locator(OKNO).getByRole('button', { name: 'Zamknij kartę pacjenta', exact: true }).click();
  await expect(frame.locator(OKNO)).toHaveCount(0);
  await otworzZDnia(frame, id, '2026-09-18');
  await doLeczenia(frame);
  await nieaktywne(sekcja(frame), 'Lek zmienisz i leczenie zakończysz w nowej albo ostatnio założonej wizycie.');
  // Od pacjenta w starszej wizycie zostaje tylko „+ Kontynuacja”.
  await dodaj(frame);
  await klik(frame, 'Anuluj');
  expect([await wSejfie(frame, id), await zapisane(frame, id)]).toEqual(przed);
  // Ta sama Karta w nowej wizycie: przycisk ożywa bez odświeżania strony.
  await zakoncz(frame, id);
  await spokojna(frame, id);
  await nowaWizyta(frame, id);
  await expect.poll(() => przyciski(frame)).toEqual(['+ Kontynuacja', 'Więcej']);
});

test('telefon od rodzica: wizyta bez pomiaru, dziecko wymaga wzrostu, Enter w żadnym polu nie zapisuje', async ({ page }) => {
  const { frame, id } = await strona(page, nastolatek({ otylosc: OTYLOSC }));
  await nowaWizyta(frame, id);
  await otworzOkno(frame, 'Zakończ leczenie');
  const o = okno(frame);
  await expect(o.getByRole('radio')).toHaveText(['Od pacjenta', 'Wcześniejszy z\u00a0gabinetu']);
  await expect(o.getByRole('radio', { name: 'Od pacjenta' })).toHaveAttribute('aria-checked', 'true');
  await expect(o.locator('#vdoDate')).toHaveValue(DZIS);
  await expect.poll(() => fokus(frame)).toBe('vdoW');
  await expect(o.locator('.vdo-cala')).toHaveText('Zapisze się też cała ta wizyta.');
  await klik(frame, 'Zakończ leczenie');
  await expect(odmowa(frame)).toHaveText('Podaj masę ciała w kg, np. 74,3.');
  await wypelnij(frame, { masa: '66,2' });
  await klik(frame, 'Zakończ leczenie');
  await expect(odmowa(frame)).toHaveText('Zakończenie u dziecka wymaga wzrostu. Wpisz go w cm, np. 163,5.');
  expect(await fokus(frame)).toBe('vdoH');
  await expect(o.locator('#vdoH')).toHaveAttribute('aria-invalid', 'true');
  await wypelnij(frame, { wzrost: '152', komentarz: 'Lek odstawiony' });
  const przed = await zapisane(frame, id);
  for (const pole of ['#vdoDate', '#vdoW', '#vdoH', '#vdoNote']) {
    await o.locator(pole).focus();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
  }
  await page.waitForTimeout(800);
  await expect(o).toBeVisible();
  expect(await zapisane(frame, id)).toEqual(przed);
  await expect(o.locator('#vdoNote')).toHaveValue('Lek odstawiony\n');
  await wypelnij(frame, { zrodlo: 'Wcześniejszy' });
  await klik(frame, 'Zakończ leczenie');
  await expect(odmowa(frame)).toHaveText('Wcześniejszy pomiar musi być sprzed tej wizyty. Podaj wcześniejszą datę albo wybierz „Od pacjenta”.');
  await wypelnij(frame, { zrodlo: 'Od pacjenta', data: '2026-09-01' });
  await klik(frame, 'Zakończ leczenie');
  await expect(odmowa(frame)).toHaveText('Ostatni wpis jest z 17.09.2026. Podaj tę datę albo późniejszą.');
  await wypelnij(frame, { data: '2026-12-03', masa: '66,2', wzrost: '152' });
  await expect(o.locator('#vdoMasaHint')).toHaveText('Podaj masę z tego dnia albo najbliższą.');
  await klik(frame, 'Zakończ leczenie');
  await poZapisie(frame, id, KONIEC_WEGOVY);
  await expect(wiersz(frame, '2026-12-03')).toContainText('dodano w tej wizycie');
  expect(await listy(frame, id)).toEqual([]);
  const po = await zapisane(frame, id), wizyty = (await wSejfie(frame, id)).wizyty;
  expect(po.ostatni).toMatchObject({ type: 'end', dateISO: '2026-12-03', masa: 66.2, wzrost: 152, zrodlo: 'pacjent', dawka: '2,4 mg / tydz.', komentarz: 'Lek odstawiony' });
  expect([wizyty.length, wizyty[1].data, wizyty[1].masa || null]).toEqual([2, DZIS, null]);
});

test('dorosły bez wzrostu w wizycie: Zakończenie przechodzi, a Włączenie od razu mówi o wzroście', async ({ page }) => {
  const { frame, id } = await strona(page, dorosly(OTYLOSC.map((p) => ({ ...p, ageYears: 47, ageMonths: 0, height: 178 }))));
  await nowaWizyta(frame, id, '118.2', '');
  await otworzOkno(frame, 'Zakończ leczenie');
  await expect(okno(frame).locator('.vdo-linia')).toContainText('118,2 kg · bez wzrostu');
  await expect(odmowa(frame)).toHaveCount(0);
  await klik(frame, 'Zakończ leczenie');
  await poZapisie(frame, id, KONIEC_WEGOVY);
  expect((await zapisane(frame, id)).ostatni).toMatchObject({ masa: 118.2, wzrost: null, zrodlo: 'gabinet' });
  await otworzOkno(frame, '+ Włączenie');
  await expect(odmowa(frame)).toHaveText('Włączenie wymaga wzrostu. Wpisz go w Analizie.');
  await expect(okno(frame).locator('#vdoH')).toBeHidden();
  await okno(frame).getByLabel(/Nie znam daty/).check(); // wzrost przestaje być potrzebny, ale jest to dzień końca dawnego leczenia
  await expect(odmowa(frame)).toHaveText('Poprzednie leczenie trwało do 10.12.2026. Podaj późniejszą datę.');
  await okno(frame).getByLabel(/Nie znam daty/).uncheck();
  await wypelnij(frame, { lek: 'Mounjaro', dawka: '2,5 mg / tydz.' });
  await klik(frame, 'Inna data lub pomiar');
  await wypelnij(frame, { data: DZIS, masa: '118' });
  await klik(frame, 'Zapisz Włączenie');
  await expect(odmowa(frame)).toHaveText('Zaznacz, skąd jest pomiar.');
  await wypelnij(frame, { zrodlo: 'Od pacjenta' });
  await klik(frame, 'Zapisz Włączenie');
  await expect(odmowa(frame)).toHaveText('Włączenie wymaga wzrostu. Wpisz go w cm, np. 163,5.');
  await wypelnij(frame, { wzrost: '178' });
  await klik(frame, 'Zapisz Włączenie');
  await poZapisie(frame, id, 'Zapisano Włączenie: Mounjaro.');
  expect(await listy(frame, id)).toEqual(['leczeni', 'mounjaro']);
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
  await expect(sekcja(frame).locator('.vdo-wiecej-lista button')).toHaveText(['Dopisz Włączenie', 'Zakończ leczenie']);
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
  await expect(sekcja(frame).locator('.vdo-wiecej-lista button')).toHaveText(['Zakończ leczenie']);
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

test('„Nie znam daty włączenia” sprzed końca i z dnia końca dawnego leczenia: odmowa bez zapisu; „Dopisz Włączenie” między leczeniami', async ({ page }) => {
  const { frame, id } = await strona(page, nastolatek({ otylosc: ZAKONCZONA }));
  await nowaWizyta(frame, id, '67.4', '151.6');
  await expect.poll(() => przyciski(frame)).toEqual(['+ Włączenie']);
  await otworzOkno(frame, '+ Włączenie');
  await wypelnij(frame, { lek: 'Wegovy', dawka: '0,25 mg / tydz.' });
  await okno(frame).getByLabel(/Nie znam daty/).check();
  await klik(frame, 'Inna data lub pomiar');
  await wypelnij(frame, { zrodlo: 'Od pacjenta', masa: '68' });
  const przed = [await zapisane(frame, id), await wSejfie(frame, id)];
  for (const data of ['2026-08-20', '2026-09-17']) {
    await wypelnij(frame, { data });
    await klik(frame, 'Zapisz Kontynuację');
    await expect(odmowa(frame)).toHaveText('Poprzednie leczenie trwało do 17.09.2026. Podaj późniejszą datę.');
    expect(await fokus(frame)).toBe('vdoDate');
  }
  expect([await zapisane(frame, id), await wSejfie(frame, id)]).toEqual(przed);
  await wypelnij(frame, { data: '2026-11-10' });
  await klik(frame, 'Zapisz Kontynuację');
  await poZapisie(frame, id, BEZ_WLACZENIA);
  await otworzOkno(frame, 'Dopisz Włączenie');
  await expect(okno(frame).locator('#vdoDateHint')).toHaveText('Od 17.09.2026 do 10.11.2026.');
  await expect(okno(frame).getByRole('radio')).toHaveText(['Od pacjenta', 'Wcześniejszy z\u00a0gabinetu']);
  await wypelnij(frame, { zrodlo: 'Od pacjenta', dawka: '0,25 mg / tydz.', masa: '69', wzrost: '150' });
  for (const data of ['2026-09-10', '2026-11-20']) {
    await wypelnij(frame, { data });
    await klik(frame, 'Zapisz Włączenie');
    await expect(odmowa(frame)).toHaveText('Podaj datę od 17.09.2026 do 10.11.2026.');
  }
  await wypelnij(frame, { data: '2026-10-01' });
  await klik(frame, 'Zapisz Włączenie');
  await poZapisie(frame, id, 'Zapisano Włączenie: Wegovy.');
  expect((await zapisane(frame, id)).wizyta).toEqual(['start 2026-01-17', 'continue 2026-06-17', 'end 2026-09-17', 'start 2026-10-01', 'continue 2026-11-10']);
});

test('klawiatura i fokus: „Więcej”, okno, „Skąd pomiar”, powrót; telefon 390 i 320 px bez przewijania w bok', async ({ page }) => {
  const { frame, id } = await strona(page, nastolatek({ otylosc: OTYLOSC }));
  await nowaWizyta(frame, id, '67.4', '151.6');
  await spokojna(frame, id);
  await wiecej(frame).focus();
  await page.keyboard.press('Enter');
  await expect(wiecej(frame)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(wiecej(frame)).toHaveAttribute('aria-expanded', 'false');
  expect(await fokus(frame)).toBe('Więcej');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  expect(await fokus(frame)).toBe('Zakończ leczenie');
  await page.keyboard.press('Tab'); // wyjście klawiszem Tab zwija
  await expect(wiecej(frame)).toHaveAttribute('aria-expanded', 'false');
  await wiecej(frame).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(okno(frame)).toBeVisible();
  await expect.poll(() => fokus(frame)).toBe('Zakończ leczenie');
  expect(await frame.evaluate(() => document.activeElement.className)).toContain('vdo-dialog-title');
  await page.keyboard.press('Enter'); // fokus jest na tytule, więc Enter nie kończy leczenia
  await page.waitForTimeout(400);
  await expect(okno(frame)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(okno(frame)).toHaveCount(0);
  expect(await fokus(frame)).toBe('Więcej');

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(wiecej(frame)).toBeVisible();
    await wiecej(frame).click();
    await expect.poll(() => uklad(frame, '[data-treatment-module="otylosc"]')).toEqual(W_UKLADZIE);
    const rzad = await sekcja(frame).locator('.vdo-head-buttons > button').evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
    expect(rzad).toHaveLength(2);
    expect(Math.abs(rzad[0] - rzad[1])).toBeLessThanOrEqual(1); // przycisk pod kursorem jest uniesiony o 1 px
    await wiecej(frame).click();
    await otworzOkno(frame, 'Zakończ leczenie');
    await expect.poll(() => uklad(frame, '.vdo-dialog')).toEqual(W_UKLADZIE);
    await klik(frame, 'Inna data lub pomiar');
    await expect(okno(frame).getByRole('radio', { checked: true })).toHaveCount(0);
    await okno(frame).getByRole('radio', { name: 'Z tej wizyty' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(okno(frame).getByRole('radio', { name: 'Od pacjenta' })).toHaveAttribute('aria-checked', 'true');
    expect(await fokus(frame)).toBe('Od pacjenta');
    await expect.poll(() => uklad(frame, '.vdo-dialog')).toEqual(W_UKLADZIE);
    await klik(frame, 'Anuluj');
    await expect(okno(frame)).toHaveCount(0);
  }
  await otworzOkno(frame, 'Zakończ leczenie');
  await klik(frame, 'Zakończ leczenie');
  await poZapisie(frame, id, KONIEC_WEGOVY);
  await otworzOkno(frame, '+ Włączenie'); // najwięcej pól, 320 px
  await expect.poll(() => uklad(frame, '.vdo-dialog')).toEqual(W_UKLADZIE);
  await wypelnij(frame, { lek: 'Mounjaro', dawka: 'Inna dawka…' });
  await expect(okno(frame).locator('#vdoLekWiek')).toHaveText(/^Pacjent ma 13 lat\. Ten lek jest zarejestrowany od \d+ lat\.$/);
  await klik(frame, 'Inna data lub pomiar');
  await expect.poll(() => uklad(frame, '.vdo-dialog')).toEqual(W_UKLADZIE);
});

test('„Wyloguj się” w trakcie zapisu zdarzenia czeka na wpis i na wizytę', async ({ page }) => {
  const { frame, id } = await strona(page, nastolatek({ otylosc: OTYLOSC }));
  await otworzOstatnia(frame, id);
  await doLeczenia(frame);
  await page.waitForTimeout(3500); // do 3,2 s po wczytaniu strona wysyła pola formularza do innych kart (custom-fixes.js)
  await spokojna(frame, id);
  await otworzOkno(frame, 'Zakończ leczenie');
  await frame.evaluate(() => {
    const V = window.VildaVault, wpis = V.savePatientNoteOnce, X = window.VildaDataImportExport, wizyta = X.saveUserDataWithReceipt;
    const czekaj = (k) => new Promise((ok) => { window[k] = ok; });
    // Dawne punkty z wizyt (otylm-) przechodzą do dziennika przed nowym wpisem; wstrzymany jest dopiero on.
    V.savePatientNoteOnce = async (n, ...a) => { if (!n.id.startsWith('otylm-')) await czekaj('puscWpis'); return wpis.call(V, n, ...a); };
    window.VildaDataImportExport = { ...X, saveUserDataWithReceipt: async (...a) => { await czekaj('puscWizyte'); return wizyta.apply(X, a); } };
  });
  await klik(frame, 'Zakończ leczenie');
  await frame.waitForFunction(() => window.puscWpis);
  await clickSignOut(page);
  await expect(signOutQuestion(page)).toHaveAccessibleName('Nie można jeszcze potwierdzić zapisu');
  await frame.evaluate(() => window.puscWpis());
  await frame.waitForFunction(() => window.puscWizyte, null, { timeout: 30_000 });
  await page.waitForTimeout(700); // okno sprawdza stan co 0,25 s: sam wpis bez wizyty nie wystarcza
  expect(await unlocked(page)).toBe(true);
  await expect(signOutQuestion(page)).toBeVisible();
  await frame.evaluate(() => window.puscWizyte());
  await expectSignedOut(page);
});
