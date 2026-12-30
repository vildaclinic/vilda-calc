// P-OTYLOSC-DO-KARTY, etap 4, PR C: „+ Kontynuacja”, „Popraw” i „Usuń” z pomiarem otwartej wizyty, od pacjenta i poza wizytą.
// Reguły i teksty bez przeglądarki: tests/unit/otylosc-wizyta-reguly, otylosc-karta-teksty i otylosc-karta-zapis. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { doAnalizy, dodaj, komunikatNaWierzchu, komunikaty, niezapisane, nowaWizyta, numerRewizji, okno, pomiar, sekcja, wiersz, zakonczPoZmianie, zapisana, zapiszOkno } from '../support/otylosc-kontynuacja.mjs';
import { runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { doLeczenia, linia, otworzOstatnia, otworzZDnia, starszaWizyta, tryb, wSejfie, widok, wpis } from '../support/otylosc-lustro.mjs';
import { trescZWylaczonaLista } from '../support/przelacznik-listy-otylosci.mjs';
import { CHWILA, OKNO, OTYLOSC, nastolatek, otworz, otworzOkno } from '../support/otylosc-sekcja.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);
const KONIEC = ' Na koniec zapisz wizytę jak zwykle: „Zapisz zmiany” albo „Zakończ wizytę”.', DZIS = '2026-12-10';
const pacjent = () => nastolatek({ otylosc: OTYLOSC });
/** Kontynuacja z gabinetu, dodana dawniej bez wizyty. */
const Z_GABINETU = { type: 'continue', dateISO: '2026-12-01', weightSource: 'gabinet', heightSource: 'gabinet' };
const ZOSTANIE = 'Dodany wpis leczenia otyłości zostanie.';
/** „Zamknij kartę” przy niezapisanych zmianach: okno odrzucenia. */
async function oknoOdrzucenia(frame) {
  await frame.locator('#vhomeGabinetHeader [data-close-patient]').click();
  const o = frame.locator('.vug-backdrop');
  await expect(o).toBeVisible({ timeout: 15_000 });
  return o;
}

test('nowa wizyta: wpis z jej pomiarem zapisuje ją, zmiana masy ostrzega, „Popraw” uzgadnia', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent());
  await nowaWizyta(frame, id, '67.4', '151.6');
  await expect(widok(frame, 'przeglad')).toHaveAttribute('aria-selected', 'true');
  await dodaj(frame);
  const o = okno(frame);
  await expect(o.getByRole('radiogroup', { name: 'Skąd pomiar' }).getByRole('radio')).toHaveText(['Z tej wizyty', 'Od pacjenta', 'Wcześniejszy z\u00a0gabinetu']);
  await expect(o.getByRole('radio', { name: 'Z tej wizyty' })).toHaveAttribute('aria-checked', 'true');
  await expect(o.locator('.vdo-skad-pomiar')).toHaveText('10.12.2026 · 67,4 kg · 151,6 cm');
  await expect(o.locator('#vdoW')).toBeHidden();
  await expect(o.locator('.vdo-note')).toHaveText('Wpis zapisuje się od razu, także na innych Twoich urządzeniach. Razem z nim zapisze się ta wizyta ze wszystkim, co jest już w formularzu.');
  expect(await niezapisane(frame)).toBe(false);
  await o.getByRole('radio', { name: 'Od pacjenta' }).click();
  expect(await niezapisane(frame)).toBe(true);
  await expect(o.locator('#vdoW')).toBeVisible();
  await o.getByRole('radio', { name: 'Z tej wizyty' }).click();
  await zapiszOkno(frame);

  await zapisana(frame, id);
  await expect(widok(frame, 'wpisy')).toHaveAttribute('aria-selected', 'true');
  await expect(komunikaty(frame)).toHaveText(`Dodano wpis z 10.12.2026.${KONIEC}`);
  await expect(wiersz(frame, DZIS)).toContainText('ta wizyta');
  await page.waitForTimeout(1500); // przebudowa Karty po pierwszym zapisie wizyty
  await expect(komunikaty(frame)).toHaveText(`Dodano wpis z 10.12.2026.${KONIEC}`);
  await expect(widok(frame, 'wpisy')).toHaveAttribute('aria-selected', 'true');
  const po = await wSejfie(frame, id);
  expect(po.wizyty.map((w) => [w.data, w.masa])).toEqual([['2026-11-24', 68.5], [DZIS, 67.4]]);
  await dodaj(frame); // drugi wpis z pomiarem tej samej wizyty
  await expect(okno(frame).getByRole('radio', { name: 'Z tej wizyty' })).toBeDisabled();
  await expect(okno(frame)).toContainText('Ta wizyta ma już wpis leczenia — popraw go przez „Popraw”.');
  await okno(frame).getByRole('button', { name: 'Anuluj', exact: true }).click();

  await pomiar(frame, '67.9', '151.6');
  await doLeczenia(frame);
  await widok(frame, 'wpisy').click();
  await expect(komunikaty(frame).last()).toHaveText(/^W wizycie jest 67,9\s?kg, a we wpisie 67,4\s?kg\.\s*Popraw$/);
  await expect(komunikaty(frame).last()).toHaveCSS('background-color', 'rgb(255, 247, 228)');
  await expect(komunikaty(frame).last().getByRole('button', { name: 'Popraw wpis z 10.12.2026' })).toBeVisible(); // zwinięty wiersz przycisku nie pokazuje
  await (await rozwin(wiersz(frame, DZIS))).getByRole('button', { name: /Popraw/ }).click();
  await expect(okno(frame).locator('.vdo-skad-pomiar')).toHaveText('10.12.2026 · 67,9 kg · 151,6 cm');
  await expect(okno(frame)).toContainText('We wpisie jest jeszcze 67,4 kg. „Zapisz poprawkę” wstawi pomiar z wizyty.');
  await zapiszOkno(frame, 'Zapisz poprawkę');
  await expect(wiersz(frame, DZIS)).toContainText('67,9 kg');
  await expect(komunikaty(frame)).toHaveCount(0);
  await zakonczPoZmianie(frame, id);
  const koniec = await wSejfie(frame, id);
  expect(koniec.wizyty[1]).toMatchObject({ data: DZIS, masa: 67.9 });
  expect(koniec.wizyty[1].lista).toEqual([...OTYLOSC.map((p) => `${p.type} ${p.dateISO}`), `continue ${DZIS}`]);
  await doLeczenia(frame);
  await expect(linia(frame)).toBeHidden();
});

test('wizyta bez masy: „Z tej wizyty” nieaktywne; wpis od pacjenta jej nie zapisuje i ma krótki komunikat', async ({ page }) => {
  const { frame, id } = await otworz(page, pacjent());
  const przed = await wSejfie(frame, id);
  await nowaWizyta(frame, id);
  await dodaj(frame);
  await expect(okno(frame).getByRole('radio', { name: 'Z tej wizyty' })).toBeDisabled();
  await expect(okno(frame)).toContainText('„Z tej wizyty” włączy się, gdy wpiszesz masę w Analizie.');
  await okno(frame).locator('#vdoDate').fill('2026-12-05');
  await okno(frame).locator('#vdoW').fill('68,1');
  await zapiszOkno(frame);
  await expect(widok(frame, 'wpisy')).toHaveAttribute('aria-selected', 'true');
  await expect(komunikaty(frame)).toHaveText('Dodano wpis z 05.12.2026.');
  await tryb(frame, id, 'new');
  expect(await wSejfie(frame, id)).toEqual(przed);
});

test('nowa wizyta bez masy, „Wcześniejszy z gabinetu”: lek i dawka z wpisu sprzed daty, „dodano w tej wizycie”, wizyta zapisana', async ({ page }) => {
  const { frame, id } = await otworz(page, pacjent());
  await nowaWizyta(frame, id);
  await dodaj(frame);
  const o = okno(frame);
  await expect(o.locator('#vdoDose')).toHaveValue('2,4 mg / tydz.');
  await o.getByRole('radio', { name: 'Wcześniejszy z gabinetu' }).click();
  await expect(o.locator('.vdo-note')).toHaveText('Wpis zapisuje się od razu, także na innych Twoich urządzeniach. Razem z nim zapisze się ta wizyta, choć nie ma w niej jeszcze masy.');
  await o.locator('#vdoW').fill('69,6');
  await o.locator('#vdoDate').fill(DZIS);
  await o.getByRole('button', { name: 'Zapisz wpis', exact: true }).click();
  await expect(o.locator('#vdoDateErr')).toHaveText('To data pomiaru z tej wizyty albo późniejsza. Podaj wcześniejszą datę albo wybierz „Z tej wizyty”.');
  await o.locator('#vdoDate').fill('2026-08-01');
  await expect(o.locator('#vdoDose')).toHaveValue('1,7 mg / tydz.');
  await expect(o).toContainText('Z wpisu z 17.06.2026. Zmiana leku — w DocPro.');
  await expect(o).toContainText('Podpowiedziana z wpisu z 17.06.2026.');
  await zapiszOkno(frame);
  await zapisana(frame, id);
  await expect(wiersz(frame, '2026-08-01')).toContainText('dodano w tej wizycie');
  await expect(komunikaty(frame)).toHaveText(`Dodano wpis z 01.08.2026.${KONIEC}`);
  const po = await wSejfie(frame, id);
  expect(po.wizyty).toHaveLength(2);
  expect(po.wizyty[1].masa || null).toBe(null);
});

test('wpis mieszany w nowej wizycie: „Popraw” i „Usuń” bez wizyty; odrzucenie zmian zostawia dodany wpis od pacjenta', async ({ page }) => {
  const pytania = [];
  page.on('dialog', (d) => { pytania.push(d.message()); d.accept(); });
  const { frame, id } = await otworz(page, pacjent());
  await wpis(frame, id, { ...Z_GABINETU, heightSource: 'pacjent' });
  const przed = await wSejfie(frame, id);
  await nowaWizyta(frame, id, '67.4', '151.6');
  await widok(frame, 'wpisy').click();
  await (await rozwin(wiersz(frame, '2026-12-01'))).getByRole('button', { name: /Popraw/ }).click();
  await expect(okno(frame)).toContainText('Źródło pomiaru zostaje bez zmian: masa – gabinet, wzrost – pacjent.');
  await expect(okno(frame).locator('.vdo-note')).toHaveText('Wpis zapisuje się od razu w dzienniku leczenia, także na innych Twoich urządzeniach. Nie tworzy wizyty i nie zmienia pomiarów z gabinetu.');
  await okno(frame).locator('#vdoW').fill('68,2');
  await zapiszOkno(frame, 'Zapisz poprawkę');
  await expect(wiersz(frame, '2026-12-01')).toContainText('68,2 kg');
  await expect(wiersz(frame, '2026-12-01')).not.toContainText('wizyt');
  await (await rozwin(wiersz(frame, '2026-12-01'))).getByRole('button', { name: /Usuń/ }).click();
  await expect(wiersz(frame, '2026-12-01')).toHaveCount(0);
  expect(pytania).toEqual(['Usunąć wpis z 01.12.2026? Usunięcie można cofnąć.']);
  expect(await wSejfie(frame, id)).toEqual(przed);
  await dodaj(frame);
  await okno(frame).getByRole('radio', { name: 'Od pacjenta' }).click();
  await okno(frame).locator('#vdoDate').fill('2026-12-05');
  await okno(frame).locator('#vdoW').fill('68,1');
  await zapiszOkno(frame);
  await tryb(frame, id, 'new');
  const o = await oknoOdrzucenia(frame);
  await expect(o).toContainText(ZOSTANIE);
  await o.getByRole('button', { name: 'Odrzuć niezapisane zmiany i zamknij', exact: true }).click();
  await expect(o).toHaveCount(0);
  await expect.poll(() => frame.evaluate((i) => window.VildaHomeEncounter.state(i).mode, id)).not.toBe('new');
  expect(await wSejfie(frame, id)).toEqual(przed);
  expect(await frame.evaluate(async (i) => { const D = window.VildaDziennikOtylosci; return (await D.wczytaj(i, [])).wpisy.filter((w) => w.punkt && w.punkt.dateISO === '2026-12-05').map((w) => w.punkt.weight); }, id)).toEqual([68.1]);
});

test('wpis od pacjenta przy edycji z niezapisaną zmianą: rewizja bez zmian, a okno odrzucenia wie o wpisie także po F5', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent());
  await otworzOstatnia(frame, id);
  await pomiar(frame, '67.2', '151');
  const rev = await numerRewizji(frame, id);
  await doLeczenia(frame);
  await dodaj(frame);
  await okno(frame).getByRole('radio', { name: 'Od pacjenta' }).click();
  await okno(frame).locator('#vdoDate').fill('2026-12-05');
  await okno(frame).locator('#vdoW').fill('68,1');
  await zapiszOkno(frame);
  await expect(komunikaty(frame)).toHaveText('Dodano wpis z 05.12.2026.');
  expect(await numerRewizji(frame, id)).toBe(rev);
  expect(await frame.evaluate(() => window.VildaOtyloscKartaUI.dodanyPoZapisie())).toBe(true);
  await page.reload();
  const po = await shellFrame(page);
  await readyForPatient(po);
  await tryb(po, id, 'edit');
  expect(await po.evaluate(() => window.VildaOtyloscKartaUI.dodanyPoZapisie())).toBe(true);
  expect(await numerRewizji(po, id)).toBe(rev);
  await doAnalizy(po);
  await expect(po.locator('#weight')).toHaveValue('67.2');
  const odrzuc = await oknoOdrzucenia(po);
  await expect(odrzuc).toContainText(ZOSTANIE);
  await odrzuc.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(odrzuc).toHaveCount(0);
  await zakonczPoZmianie(po, id);
  expect(await po.evaluate(() => window.VildaOtyloscKartaUI.dodanyPoZapisie())).toBe(false);
});

test('„Usuń” w nowej wizycie przy wolnym zapisie: wpis usunięty, „Cofnij” w Karcie, wizyta zapisana raz', async ({ page }) => {
  const pytania = [];
  page.on('dialog', (d) => { pytania.push(d.message()); d.accept(); });
  const { frame, id } = await otworz(page, pacjent());
  await wpis(frame, id, Z_GABINETU);
  await nowaWizyta(frame, id, '67.4', '151.6');
  await widok(frame, 'wpisy').click();
  await frame.evaluate(() => { const V = window.VildaVault, zapisz = V.savePatientNoteOnce;
    V.savePatientNoteOnce = async function (...a) { await new Promise((ok) => { setTimeout(ok, 800); }); return Reflect.apply(zapisz, this, a); }; });
  await (await rozwin(wiersz(frame, '2026-12-01'))).getByRole('button', { name: /Usuń/ }).click();
  await expect(sekcja(frame).getByRole('button', { name: 'Cofnij', exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(wiersz(frame, '2026-12-01')).toHaveCount(0);
  expect(pytania).toEqual(['Usunąć wpis z 01.12.2026? Usunięcie można cofnąć. Razem z tym zapisze się ta wizyta.']);
  await zapisana(frame, id);
  await page.waitForTimeout(1500);
  await expect(sekcja(frame).getByRole('button', { name: 'Cofnij', exact: true })).toBeVisible();
  expect((await wSejfie(frame, id)).wizyty).toHaveLength(2);
  await sekcja(frame).getByRole('button', { name: 'Cofnij', exact: true }).click();
  await expect(wiersz(frame, '2026-12-01')).toBeVisible({ timeout: 30_000 });
  await expect(widok(frame, 'wpisy')).toHaveAttribute('aria-selected', 'true');
  expect([(await wSejfie(frame, id)).wizyty.length, pytania.length]).toEqual([2, 1]);
});

for (const [napis, zrob] of [['Zakończ wizytę', (frame) => runCardAction(frame, 'finish')], ['Zamknij kartę', (frame) => frame.locator('#vhomeGabinetHeader [data-close-patient]').click()]]) {
  test(`„${napis}” tuż po „Usuń” w nowej wizycie: czeka na zapis wpisu i działa; drugie „Usuń” nic nie robi`, async ({ page }) => {
    const pytania = [];
    page.on('dialog', (d) => { pytania.push(d.message()); d.accept(); });
    const { frame, id } = await otworz(page, pacjent());
    await wpis(frame, id, Z_GABINETU);
    await nowaWizyta(frame, id, '67.4', '151.6');
    await widok(frame, 'wpisy').click();
    await frame.evaluate(() => { const V = window.VildaVault, zapisz = V.savePatientNoteOnce; window.zapisy = 0;
      V.savePatientNoteOnce = async function (...a) { window.zapisy += 1; await new Promise((ok) => { setTimeout(ok, 2500); }); return Reflect.apply(zapisz, this, a); }; });
    await (await rozwin(wiersz(frame, '2026-12-01'))).getByRole('button', { name: /Usuń/ }).dblclick();
    await expect(wiersz(frame, '2026-12-01').getByRole('button', { name: /Usuń/ })).toBeDisabled();
    await zrob(frame);
    expect(await frame.evaluate((i) => !!window.VildaOtyloscKartaUI.zapisBezOkna(i), id)).toBe(true);
    if (napis === 'Zakończ wizytę') await tryb(frame, id, 'browse');
    else await expect(frame.locator('.vug-backdrop')).toContainText('W otwartej wizycie są niezapisane zmiany.', { timeout: 30_000 }); // lista leczenia w formularzu
    const po = await wSejfie(frame, id);
    expect([po.wizyty.length, po.wizyty[1].masa, pytania.length, await frame.evaluate(() => window.zapisy)]).toEqual([2, 67.4, 1, 1]);
    expect(await frame.evaluate(async (i) => (await window.VildaDziennikOtylosci.wczytaj(i, [])).punkty.some((w) => w.dateISO === '2026-12-01'), id)).toBe(false);
  });
}

test('nieudany zapis: komunikat na wierzchu, fokus na „Zapisz wpis”, notka nie obiecuje zapisu zapisanej już wizyty; odświeżenie strony pyta', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const { frame, id } = await otworz(page, pacjent());
  await nowaWizyta(frame, id, '67.4', '151.6');
  await dodaj(frame);
  await expect(okno(frame).getByRole('radio', { name: 'Z tej wizyty' })).toBeFocused();
  await frame.evaluate(() => { const V = window.VildaVault; window.zapiszNotatke = V.savePatientNoteOnce; V.savePatientNoteOnce = async () => { throw new Error('fikcyjna przerwa.'); }; });
  await okno(frame).getByRole('button', { name: 'Zapisz wpis', exact: true }).click();
  await komunikatNaWierzchu(frame, 'fikcyjna przerwa.');
  await expect(okno(frame).getByRole('button', { name: 'Zapisz wpis', exact: true })).toBeFocused();
  await expect(okno(frame).locator('.vdo-note')).toHaveText('Wpis zapisuje się od razu, także na innych Twoich urządzeniach.');
  const pytania = [];
  page.once('dialog', (d) => { pytania.push(d.type()); d.dismiss(); });
  await page.reload({ timeout: 5000 }).catch(() => {}); // „Zostań” przerywa odświeżenie
  expect(pytania).toEqual(['beforeunload']);
  await expect(okno(frame)).toBeVisible();
  await frame.evaluate(() => { window.VildaVault.savePatientNoteOnce = window.zapiszNotatke; });
  await zapiszOkno(frame);
  await expect(wiersz(frame, DZIS)).toContainText('ta wizyta');
  expect((await wSejfie(frame, id)).wizyty).toHaveLength(2);
});

test('dawna wizyta bez dnia pomiaru: „Z tej wizyty” nieaktywne z powodem, bez daty zapisania karty', async ({ page }) => {
  const osoba = pacjent();
  osoba.user.measuredAtISO = '';
  const { frame, id } = await otworz(page, osoba);
  await otworzOstatnia(frame, id);
  await doLeczenia(frame);
  await dodaj(frame);
  await expect(okno(frame).getByRole('radio', { name: 'Z tej wizyty' })).toBeDisabled();
  await expect(okno(frame)).toContainText('Nie wiadomo, z którego dnia jest pomiar tej wizyty, więc nie można go użyć we wpisie.');
  await expect(okno(frame).locator('.vdo-skad-pomiar')).toBeHidden();
});

test('potwierdzenie dodania trafia raz do stojącego obszaru role="status", gdy karta pokazuje „Wpisy”', async ({ page }) => {
  const { frame, id } = await otworz(page, pacjent());
  await nowaWizyta(frame, id, '67.4', '151.6');
  await expect(widok(frame, 'przeglad')).toHaveAttribute('aria-selected', 'true');
  await dodaj(frame);
  await frame.evaluate(() => { window.ogloszenia = [];
    new MutationObserver((ms) => ms.forEach((m) => { const live = m.target.nodeType === 1 && m.target.closest('[role="status"]');
      if (live && live.getClientRects().length && live.textContent.includes('Dodano wpis')) window.ogloszenia.push(live.className); })).observe(document.body, { childList: true, characterData: true, subtree: true }); });
  await zapiszOkno(frame);
  await zapisana(frame, id);
  await page.waitForTimeout(3000);
  expect(await frame.evaluate(() => window.ogloszenia)).toEqual(['vpt-slot-live']);
  await expect(komunikaty(frame)).toHaveText(`Dodano wpis z 10.12.2026.${KONIEC}`);
});

test('poza wizytą i w Karcie w oknie wpisów z gabinetu się nie zmienia; otwarcie wizyty oddaje przyciski', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent());
  await wpis(frame, id, Z_GABINETU);
  await widok(frame, 'wpisy').click();
  const przyciski = wiersz(frame, '2026-12-01').locator('.vdo-szcz').getByRole('button');
  await expect(await rozwin(wiersz(frame, '2026-12-01'))).toContainText('Wpis poprawisz lub usuniesz w otwartej wizycie.');
  await expect(przyciski).toHaveCount(0);
  await expect(sekcja(frame)).toContainText('Wpisy z pomiarem z gabinetu poprawisz i usuniesz w otwartej wizycie.');
  await otworzOstatnia(frame, id);
  await doLeczenia(frame);
  await widok(frame, 'wpisy').click();
  await rozwin(wiersz(frame, '2026-12-01'));
  await expect(przyciski).toHaveCount(2);
  await otworzOkno(frame, id);
  const wOknie = frame.locator(`${OKNO} [data-treatment-module="otylosc"]`);
  await wOknie.locator('.vilda-ko-seg [data-widok="wpisy"]').click();
  await expect(await rozwin(wOknie.locator('.vdo-item[data-date="2026-12-01"]'))).toContainText('Wpis poprawisz lub usuniesz w Gabinecie, w otwartej wizycie.');
  await expect(wOknie.locator('.vdo-item[data-date="2026-12-01"] .vdo-szcz button')).toHaveCount(0);
  await expect(wOknie).toContainText('Wpisy z pomiarem z gabinetu poprawisz i usuniesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.');

  // Karta w oknie nie widzi otwartej wizyty: dodaje tylko pomiar od pacjenta i nie zapisuje wizyty.
  const rev = await numerRewizji(frame, id);
  await wOknie.getByRole('button', { name: /Kontynuacja/ }).first().click();
  await expect(okno(frame).getByRole('radio')).toHaveCount(0);
  await expect(okno(frame)).toContainText('Pomiar podany przez pacjenta. Pomiar z gabinetu wpiszesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
  await okno(frame).locator('#vdoDate').fill('2026-12-05');
  await okno(frame).locator('#vdoW').fill('68,1');
  await zapiszOkno(frame);
  await expect((await rozwin(wOknie.locator('.vdo-item[data-date="2026-12-05"]'))).getByRole('button')).toHaveText(['Popraw', 'Usuń']);
  await expect(wOknie.locator('.vdo-karta > .vdo-msg:not(.vdo-listy):visible')).toHaveText('Dodano wpis z 05.12.2026.');
  expect(await numerRewizji(frame, id)).toBe(rev);
});

test('starsza wizyta: dwa źródła, dawka z wpisu sprzed jej dnia, krótki komunikat, lista ostatniej wizyty bez zmian', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent(), { przed: starszaWizyta });
  await wpis(frame, id, { type: 'continue', dateISO: '2026-11-05', dose: '1,7 mg / tydz.', weightSource: 'pacjent', heightSource: 'pacjent' });
  await otworzZDnia(frame, id, '2026-09-18');
  await doLeczenia(frame);
  await dodaj(frame);
  await expect(okno(frame).getByRole('radio')).toHaveText(['Z tej wizyty', 'Od pacjenta']);
  await expect(okno(frame).locator('#vdoDose')).toHaveValue('2,4 mg / tydz.');
  await expect(okno(frame)).toContainText('Podpowiedziana z wpisu z 17.09.2026.');
  const przed = await wSejfie(frame, id);
  await zapiszOkno(frame);
  await expect(komunikaty(frame)).toHaveText('Dodano wpis z 18.09.2026.');
  expect((await wSejfie(frame, id)).wizyty).toEqual(przed.wizyty);
});

test('przełącznik listy wyłączony: wpis z gabinetu zapisuje się z wizytą, komunikat krótki, bez linii, lista wizyty jak dotąd', async ({ page }) => {
  await page.context().route('**/vilda_cykle_leczenia.js*', (r) => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: trescZWylaczonaLista() }));
  const { frame, id } = await otworz(page, pacjent());
  await nowaWizyta(frame, id, '67.4', '151.6');
  await dodaj(frame);
  await zapiszOkno(frame);
  await zapisana(frame, id);
  await expect(wiersz(frame, DZIS)).toContainText('ta wizyta');
  await expect(komunikaty(frame)).toHaveText('Dodano wpis z 10.12.2026.');
  await expect(linia(frame)).toBeHidden();
  const { wizyty } = await wSejfie(frame, id);
  expect([wizyty.length, wizyty[1].lista]).toEqual([2, OTYLOSC.map((p) => `${p.type} ${p.dateISO}`)]);
});
