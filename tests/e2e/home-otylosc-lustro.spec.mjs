// P-OTYLOSC-DO-KARTY, etap 4, PR B: żółta linia w karcie „Leczenie otyłości” i lista leczenia w zapisie wizyty z dziennika.
// Reguły bez przeglądarki: tests/unit/otylosc-lustro, otylosc-lista-wizyty i otylosc-linia-karty. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { CHWILA, OKNO, OTYLOSC, SEKCJA, nastolatek, otworz, otworzOkno } from '../support/otylosc-sekcja.mjs';
import { KONTYNUACJA, POZA, STARSZA, TA, W_KOSZU, ZAKONCZENIE, doLeczenia, linia, otworzOstatnia, otworzZDnia, sprawdzLinie, starszaWizyta, tryb, wSejfie, widok, wpis,
  wskaznik, wycofajWszystkie, zakoncz, zapisz } from '../support/otylosc-lustro.mjs';
import { trescZWylaczonaLista } from '../support/przelacznik-listy-otylosci.mjs';
import { showCardTab } from '../support/leczenie-wariant-a.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);
const LISTA = OTYLOSC.map((p) => `${p.type} ${p.dateISO}`), ZAK = 'end 2026-12-01', KON = 'continue 2026-12-01';
const pacjent = () => nastolatek({ otylosc: OTYLOSC });

test('Zakończenie w dzienniku: linia w każdym widoku i w Karcie w oknie; nieudany zapis ją zostawia, „Zakończ wizytę” usuwa', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent());
  await expect(linia(frame)).toBeHidden();
  await widok(frame, 'wpisy').click();
  await wpis(frame, id, ZAKONCZENIE); // karta odświeża się sama
  await sprawdzLinie(frame, POZA);
  await expect(widok(frame, 'wpisy')).toHaveAttribute('aria-selected', 'true');
  await otworzOstatnia(frame, id);
  await doLeczenia(frame);
  await sprawdzLinie(frame, TA);
  await widok(frame, 'wpisy').click(); // otwarcie wizyty wczytuje pacjenta od nowa: karta zaczyna od „Przeglądu”
  await otworzOkno(frame, id);
  await sprawdzLinie(frame, POZA, `${OKNO} [data-treatment-module="otylosc"]`);
  await frame.locator(OKNO).getByRole('button', { name: 'Zamknij kartę pacjenta', exact: true }).click();
  const przed = await wSejfie(frame, id);
  expect(przed).toMatchObject({ leczony: true, wizyty: [{ lista: LISTA }] });
  await frame.evaluate(() => { const V = window.VildaDataImportExport; window.__zapis = V.saveUserDataWithReceipt;
    window.VildaDataImportExport = { ...V, saveUserDataWithReceipt: async () => ({ saved: false, reason: 'not-confirmed' }) }; });
  await runCardAction(frame, 'finish');
  await tryb(frame, id, 'edit');
  await doLeczenia(frame);
  await expect(linia(frame)).toHaveText(TA);
  expect(await wSejfie(frame, id)).toEqual(przed);
  await frame.evaluate(() => { window.VildaDataImportExport = { ...window.VildaDataImportExport, saveUserDataWithReceipt: window.__zapis }; });
  await zakoncz(frame, id);
  await doLeczenia(frame);
  await expect(linia(frame)).toBeHidden();
  const po = await wSejfie(frame, id);
  expect(po).toEqual({ leczony: false, wizyty: [{ ...przed.wizyty[0], rev: przed.wizyty[0].rev + 1, lista: [...LISTA, ZAK] }] });
});

test('Kontynuacja „Pacjent”: bez linii, formularz bez zmian, „Zakończ wizytę” niczego nie zapisuje, także po F5', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent());
  // Wizyta zapisana raz z formularza: dopiero ona po F5 jest taka sama jak formularz.
  await otworzOstatnia(frame, id);
  await zapisz(frame, id);
  await zakoncz(frame, id);
  await wpis(frame, id, KONTYNUACJA);
  const przed = await wSejfie(frame, id);
  await otworzOstatnia(frame, id);
  await doLeczenia(frame);
  await expect(frame.locator('.vilda-ko-karta').first()).toContainText('68');
  await expect(linia(frame)).toBeHidden();
  expect(await wskaznik(frame)).toBe('saved');
  await page.reload();
  const po = await shellFrame(page);
  await readyForPatient(po);
  await tryb(po, id, 'edit');
  expect(await wskaznik(po)).toBe('saved');
  await zakoncz(po, id);
  expect(await wSejfie(po, id)).toEqual(przed);
});

test('„Zapisz zmiany”: karta zostaje na wybranym widoku, linia znika', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent());
  await wpis(frame, id, ZAKONCZENIE);
  await otworzOstatnia(frame, id);
  await doLeczenia(frame);
  await widok(frame, 'wpisy').click();
  await expect(linia(frame)).toHaveText(TA);
  await zapisz(frame, id);
  await expect(linia(frame)).toBeHidden();
  await page.waitForTimeout(1500); // przebudowa Karty po zapisie
  await expect(widok(frame, 'wpisy')).toHaveAttribute('aria-selected', 'true');
  await expect(linia(frame)).toBeHidden();
  expect((await wSejfie(frame, id)).leczony).toBe(false);
});

test('nowa wizyta: pusta niczego nie zapisuje, z masą ma listę z dziennika; wpis z drugiego urządzenia dochodzi przy zapisie', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent());
  await wpis(frame, id, KONTYNUACJA);
  const przed = await wSejfie(frame, id);
  await runCardAction(frame, 'start');
  await tryb(frame, id, 'new');
  expect(await wskaznik(frame)).toBe('saved');
  await expect(frame.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeDisabled();
  expect(await wSejfie(frame, id)).toEqual(przed);
  await wpis(frame, id, { ...ZAKONCZENIE, dateISO: '2026-12-08' });
  await doLeczenia(frame);
  await expect(linia(frame)).toHaveText(TA);
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Pomiary', exact: true }).or(frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true })).first().click();
  await fillMeasurement(frame, { height: '151.5', weight: '67' });
  // Wyniki liczą się jeszcze po wpisaniu masy. Gdy formularz zmieni się w trakcie zapisu, wizyta jest zapisana, ale zostaje otwarta
  // z prośbą o sprawdzenie zmian (tak samo przed PR B, na obciążonej maszynie) — kończymy ją wtedy drugi raz.
  await expect(async () => {
    if (await frame.evaluate((i) => window.VildaHomeEncounter.state(i).mode, id) !== 'browse') await runCardAction(frame, 'finish');
    await expect.poll(() => frame.evaluate((i) => window.VildaHomeEncounter.state(i).mode, id), { timeout: 10_000 }).toBe('browse');
  }).toPass({ timeout: 60_000 });
  await tryb(frame, id, 'browse');
  const po = await wSejfie(frame, id);
  expect(po.wizyty).toHaveLength(2);
  expect(po.wizyty[0]).toEqual(przed.wizyty[0]);
  expect(po.wizyty[1]).toMatchObject({ data: '2026-12-10', lista: [...LISTA, KON, 'end 2026-12-08'] });
  expect(po.leczony).toBe(false);
  await doLeczenia(frame);
  await expect(linia(frame)).toBeHidden();
});

test('otwarte okno „+ Kontynuacja”: wpis z innego urządzenia nie przerysowuje karty; po zamknięciu okna jest nowy wpis', async ({ page }) => {
  const { frame, id } = await otworz(page, pacjent());
  // Zwykłą przebudowę Karty po zmianie w sejfie też wstrzymuje okno; tu sprawdzamy rysunek samej karty otyłości.
  const karta = frame.locator(`${SEKCJA} .vilda-ko-karta`), okno = frame.locator('.vdo-dialog');
  await frame.locator(SEKCJA).getByRole('button', { name: /Kontynuacja/ }).first().click();
  await expect(okno).toBeVisible();
  const masa = okno.getByLabel(/^Masa/).first();
  await masa.fill('66,6');
  await karta.evaluate((el) => { window.fikcyjnaKarta = el; });
  await wpis(frame, id, KONTYNUACJA);
  await page.waitForTimeout(2500);
  expect(await karta.evaluate((el) => el === window.fikcyjnaKarta)).toBe(true);
  await expect(masa).toHaveValue('66,6');
  page.on('dialog', (d) => d.accept());
  await page.keyboard.press('Escape');
  await expect(okno).toHaveCount(0);
  await expect(widok(frame, 'wpisy')).toContainText('4');
});

/** Teksty, które dostałby czytnik ekranu: zmiana w stałym elemencie albo element wstawiony (przeniesiony) już z tekstem. */
const sluchaj = (frame) => frame.evaluate(() => {
  window.komunikaty = [];
  new MutationObserver((zmiany) => zmiany.forEach((z) => {
    const el = z.target.nodeType === 1 && z.target.closest('.vpt-slot-live');
    if (el && el.textContent) window.komunikaty.push(el.textContent);
    z.addedNodes.forEach((n) => { if (n.nodeType === 1) [n, ...n.querySelectorAll('*')].forEach((x) => { if (x.matches('.vpt-slot-live') && x.textContent) window.komunikaty.push(`od razu z tekstem: ${x.textContent}`); }); });
  })).observe(document.body, { childList: true, subtree: true });
});

test('czytnik ekranu: linia jest ogłaszana raz, w stałym elemencie; przebudowa Karty jej nie powtarza, a zmiana przy innej zakładce nie jest ogłaszana później', async ({ page }) => {
  const { frame, id } = await otworz(page, pacjent());
  const zywy = frame.locator(`${SEKCJA} > .vpt-slot-live`), powiedziane = () => frame.evaluate(() => window.komunikaty);
  await expect(zywy).toHaveCount(1);
  await expect(zywy).toHaveText('');
  await sluchaj(frame);
  await wpis(frame, id, ZAKONCZENIE);
  await expect.poll(powiedziane, { timeout: 15_000 }).toEqual([POZA]);
  await expect(zywy).toHaveText('', { timeout: 10_000 });
  // Zwykła notatka przebudowuje całą Kartę: ten sam tekst nie wraca.
  await linia(frame).evaluate((el) => { window.dawnaLinia = el; });
  await frame.evaluate((patientId) => window.VildaVault.savePatientNote({ patientId, category: 'other', clinicalDateISO: '2026-12-01', title: 'Fikcyjna', body: 'Fikcyjna notatka.' }), id);
  await expect.poll(() => frame.evaluate(() => window.dawnaLinia.isConnected)).toBe(false);
  await expect(linia(frame)).toHaveText(POZA);
  await page.waitForTimeout(1500);
  expect(await powiedziane()).toEqual([POZA]);
  // Zmiana, gdy lekarz jest w Notatkach: po powrocie linię czyta w karcie, a spóźnionego ogłoszenia nie ma.
  await showCardTab(frame, 'notes');
  await wycofajWszystkie(frame, id);
  await wpis(frame, id, KONTYNUACJA); // znów leczony: listy są zgodne
  await page.waitForTimeout(1500);
  await wpis(frame, id, { ...ZAKONCZENIE, dateISO: '2026-12-05' });
  await page.waitForTimeout(2000);
  await showCardTab(frame, 'treatment');
  await expect(linia(frame)).toHaveText(POZA);
  await frame.evaluate(() => document.body.appendChild(document.createElement('i')));
  await page.waitForTimeout(1500);
  expect(await powiedziane()).toEqual([POZA]);
});

test('czytnik ekranu: przebudowa Karty tuż po ogłoszeniu nie przenosi elementu z tekstem, więc komunikat nie pada drugi raz', async ({ page }) => {
  const { frame, id } = await otworz(page, pacjent());
  const zywy = frame.locator(`${SEKCJA} > .vpt-slot-live`);
  await expect(zywy).toHaveText('');
  await sluchaj(frame);
  await wpis(frame, id, ZAKONCZENIE);
  await expect(zywy).toHaveText(POZA);
  // Ogłoszenie stoi w elemencie 4 s. Notatka zapisana w tym czasie przebudowuje całą Kartę.
  await frame.evaluate(async ({ patientId, sekcja }) => {
    window.dawnaKarta = document.querySelector(sekcja).closest('.vhome-native-patient-card');
    window.przebudowa = new Promise((r) => { new MutationObserver((_, o) => { if (!window.dawnaKarta.isConnected) { o.disconnect(); r(); } }).observe(document.body, { childList: true, subtree: true }); });
    await window.VildaVault.savePatientNote({ patientId, category: 'other', clinicalDateISO: '2026-12-01', title: 'Fikcyjna', body: 'Fikcyjna notatka.' });
  }, { patientId: id, sekcja: SEKCJA });
  await frame.evaluate(() => window.przebudowa);
  await expect(linia(frame)).toHaveText(POZA);
  await page.waitForTimeout(1500);
  expect(await frame.evaluate(() => window.komunikaty)).toEqual([POZA]);
  await expect(zywy).toHaveText('');
});

test('starsza wizyta: linia mówi, która wizyta zmieni listy; zapis starszej zostawia jej listę', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent(), { przed: starszaWizyta });
  await wpis(frame, id, ZAKONCZENIE);
  const przed = await wSejfie(frame, id);
  await otworzZDnia(frame, id, '2026-09-18');
  await doLeczenia(frame);
  await sprawdzLinie(frame, STARSZA.replace('24.11.2026', '02.12.2026'));
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  await fillMeasurement(frame, { height: '150', weight: '69.1' });
  await zakoncz(frame, id);
  const po = await wSejfie(frame, id);
  expect(po.wizyty.map((w) => w.lista)).toEqual(przed.wizyty.map((w) => w.lista));
  expect(po.wizyty.find((w) => w.data === '2026-09-18').masa).toBe(69.1);
  expect(po.leczony).toBe(true);
  await doLeczenia(frame);
  await expect(linia(frame)).toHaveText(POZA.replace('24.11.2026', '02.12.2026'));
});

test('jedyna wizyta w Koszu: linia o braku na listach, po przywróceniu znika', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent());
  await wpis(frame, id, KONTYNUACJA);
  await expect(linia(frame)).toBeHidden();
  await otworzOstatnia(frame, id);
  expect(await frame.evaluate((pid) => window.VildaHomeEncounter.captureVisitTrash(pid).moveToTrash(), id)).toBeTruthy();
  await tryb(frame, id, 'browse');
  await doLeczenia(frame);
  await sprawdzLinie(frame, W_KOSZU);
  expect(await frame.evaluate(async (pid) => window.VildaHomeEncounter.restoreTrashedVisit(pid, (await window.VildaVault.listTrashedVisits(pid))[0], () => true), id)).toBeTruthy();
  await doLeczenia(frame);
  await expect(linia(frame)).toBeHidden();
});

test('wszystkie wpisy wycofane: pusta lista po zapisie zostaje pusta także po F5 i ponownym otwarciu', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, pacjent());
  await wpis(frame, id, KONTYNUACJA);
  await wycofajWszystkie(frame, id);
  await expect(linia(frame)).toHaveText(POZA); // bez karty linia stoi na górze sekcji z usuniętymi wpisami
  await otworzOstatnia(frame, id);
  await zapisz(frame, id);
  await page.reload();
  const po = await shellFrame(page);
  await readyForPatient(po);
  await tryb(po, id, 'edit');
  await zakoncz(po, id);
  await otworzOstatnia(po, id);
  expect(await po.evaluate(() => window.obesityTherapyPoints)).toEqual([]);
  await zakoncz(po, id);
  expect(await wSejfie(po, id)).toMatchObject({ leczony: false, wizyty: [{ lista: [] }] });
});

test('przełącznik wyłączony: bez linii, a „Zakończ wizytę” bez zmian w formularzu niczego nie zapisuje', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.context().route('**/vilda_cykle_leczenia.js*', (r) => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: trescZWylaczonaLista() }));
  const { frame, id } = await otworz(page, pacjent());
  await wpis(frame, id, ZAKONCZENIE);
  const przed = await wSejfie(frame, id);
  await otworzOstatnia(frame, id);
  await doLeczenia(frame);
  await expect(widok(frame, 'wpisy')).toBeVisible();
  await expect(linia(frame)).toBeHidden();
  await zakoncz(frame, id);
  expect(await wSejfie(frame, id)).toEqual(przed);
});
