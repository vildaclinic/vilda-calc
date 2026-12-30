import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { f5, gotowa, kopiaRobocza, pola, wczytaj, wpisz } from '../support/otylosc-formularz-pacjent.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';

// P-OTYLOSC-MONITOR-LEK (docs/clinical/ALGORITHMS.md; zgoda właściciela 2026-12-23: „Popraw lek w monitorze”): lek wpisu
// zmienia się tylko wtedy, gdy wybierze go lekarz. Zapisany pacjent, prawdziwy docpro.html i prawdziwa Karta:
//   ML-1 na liście jest Saxenda z poprzedniej czynności, a lekarz poprawia masę wpisów bez leku — w dzienniku i w Karcie
//        dalej są bez leku, ocena wg ChPL się nie włącza, a po zapisie na liście znów jest Saxenda,
//   ML-2 „Dodaj ponownie w DocPro →” dla usuniętego Zakończenia bez leku — nowy wpis też bez leku,
//   ML-3 to samo z lekiem spoza listy (Orlistat) i poprawka masy takiego wpisu — lek zostaje, a wiersz pod listą leków
//        mówi, co się zapisze; zostaje tam po odmowie reguły cyklu i po anulowanym ✕ innego wpisu (ML-5),
//   ML-4 M12: dawka bez leku — odmowa i fokus na liście leków; u pacjentki z Orlistatem odmowa kieruje do Karty, a „+
//        Kontynuacja” w Karcie naprawdę zapisuje Orlistat z dawką (ML-7); na telefonie widać listę i całą odmowę (ML-8),
//   ML-6 F5 w trakcie edycji: niedodana wizyta wraca z lekiem, który wybrał lekarz, a nie z lekiem edytowanego wpisu.
// Kopia robocza niedodanej wizyty (część z 2026-12-24) — po F5 wraca dokładnie to, co stało w polach:
//   ML-9 ołówek tuż po ostatnim wpisanym polu, ML-10 wartości zmienione w trakcie edycji i niezapisane (przepadają),
//   ML-11 ołówek, gdy pole „Dawka” dalej ma fokus, ML-12 „Uzupełnij z formularza”.
// Konto ma zapisany plan PRO jak u lekarza: plan włączany dopiero po starcie strony zafałszowywał odtworzenie pól po F5.
// Reguły bez przeglądarki: tests/unit/monitor-otylosci-lek.test.mjs. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', chwila: '2026-11-18T12:00:00Z' });
test.setTimeout(150_000);

const SAXENDA = 'Saxenda (liraglutyd) – s.c. 1×/dobę';
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const ORLISTAT = { drug: 'Orlistat', substance: 'Orlistat (inhibitor lipaz)', dose: '120 mg 3× dziennie' };
const ZDANIE = 'Lek z wpisu: Orlistat (spoza listy) – zostanie, jeśli nie wybierzesz innego.';
const ZAPISANO = 'Zapisano w dzienniku leczenia';
const DAWKA_BEZ_LEKU = 'Wpisano dawkę, ale nie wybrano leku. Wybierz lek z listy albo usuń dawkę.';
const DAWKA_BEZ_LEKU_ORLISTAT = 'Wpisano dawkę, ale nie wybrano leku. Leku Orlistat nie ma na liście – Kontynuację z tym lekiem dodasz '
  + 'w Karcie pacjenta („+ Kontynuacja”). Możesz też wybrać lek z listy albo usunąć dawkę.';
const P = (id, type, dateISO, mies, weight, height, lek) => ({ id, type, dateISO, ageYears: 13, ageMonths: mies, weight, height,
  bmi: +(weight / (height / 100) ** 2).toFixed(1), drug: '', substance: '', dose: '', ...lek });
const punkty = (typOstatniego, lek = {}) => [P('p-start', 'start', '2026-04-14', 0, 80, 160, lek), P('p-lip', 'continue', '2026-07-14', 3, 77, 161.5, lek),
  P('p-paz', typOstatniego, '2026-10-13', 6, 75.2, 162.9, lek)];

const pole = (page, id) => page.locator(`#${id}`);
const przycisk = (page, nazwa) => page.locator('#obesityMonitorSection .obm-visit button', { hasText: nazwa });
const komunikat = (page) => pole(page, 'obesityTherapyActionMsg');
/** Wiersz pod listą leków: „Lek z wpisu: … – zostanie, jeśli nie wybierzesz innego.” */
const lekWpisu = (page) => pole(page, 'obesityMonDrugInfo');
const lekNaLiscie = (page) => pole(page, 'obesityMonDrug').evaluate((s) => s.options[s.selectedIndex].text);

/** Pacjentka zapisana w sejfie i wczytana jak przez „Odtwórz zapis”; otwarty monitor. Okna z pytaniem przyjmujemy, chyba że
    test dopisał do `odpowiedzi` false („Anuluj”). */
async function wczytana(page, pts, odpowiedzi = []) {
  page.on('dialog', (d) => (odpowiedzi.shift() === false ? d.dismiss() : d.accept()));
  await createFictionalAccount(page, { pwzNumber: '6000001' });
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await gotowa(page);
  const pid = await page.evaluate(async (lista) => (await window.VildaVault.savePatient({
    name: 'Testowa Zuzanna',
    user: { lastName: 'Testowa', firstName: 'Zuzanna', sex: 'F', age: 13, ageMonths: 7, height: 162.9, weight: 75.2, dobISO: '2013-04-11' },
    obesityTherapyPoints: lista,
  }, { dedup: false })).patientId, pts);
  await wczytaj(page, pid);
  await expect.poll(() => page.evaluate(() => (window.obesityTherapyPoints || []).length)).toBe(pts.length);
  return pid;
}

/** Wpisy dziennika z sejfu — to samo czytają Karta i drugie urządzenie: rodzaj, data, masa, lek, substancja, dawka. */
const dziennik = (page, pid) => page.evaluate(async (id) => (await window.VildaDziennikOtylosci.wczytaj(id, [])).punkty
  .map((p) => [p.type, p.dateISO, p.weight, p.drug || '', p.substance || '', p.dose || '']), pid);

async function kartaLeczenia(page, pid, widok) {
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), pid);
  await page.locator('.vilda-patient-tab[data-tab="leczenie"]').click();
  await page.locator('.vilda-ko-seg').getByRole('tab', { name: widok }).click();
  // Karta dopisuje wpis do historii; skok do DocPro sprzed tej chwili jest odrzucany (jak w otylosc-skok-docpro.spec.mjs).
  await page.waitForFunction(() => history.state?.vildaNavSentinel === true);
}

/** Przycisk wiersza (ołówek albo ✕) po dacie wizyty: po pierwszym zapisie w dzienniku punkty dostają nowe identyfikatory. */
const wWierszu = async (page, klasa, data) => {
  const id = await page.evaluate((d) => String(window.obesityTherapyPoints.find((p) => p.dateISO === d).id), data);
  return page.locator(`#obesityTherapyTableWrap button.${klasa}[data-id="${id}"]`);
};

/** Ołówek myszą: między naciśnięciem a puszczeniem mija chwila, więc ostatnie wpisane pole trafia jeszcze do kopii roboczej.
    Tabela przerysowana w tej chwili (po odczycie dziennika) gubi kliknięcie — wtedy klikamy drugi raz. */
async function olowek(page, data) {
  const pasek = pole(page, 'obesityEditBar');
  await expect(async () => {
    if (!await pasek.isVisible()) await (await wWierszu(page, 'obm-edit', data)).click({ delay: 100 });
    await expect(pasek).toContainText('Edytujesz punkt:', { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
}

async function edytuj(page, data, masa) {
  await olowek(page, data);
  await pole(page, 'obesityWeight').fill(masa);
}

/** Nowa wizyta 17.11.2026 w kolejności pól wpisz(): wiek, miesiące, masa, wzrost, data, dawka, lek. */
const listopad = (dawka, lek = '') => ['13', '7', '74,3', '163,4', '2026-11-17', dawka, lek];

/** Usunięte ✕ Zakończenie, Saxenda wybrana na liście, potem z Karty „Dodaj ponownie w DocPro →”. */
async function usunIDodajPonownie(page, pid) {
  await (await wWierszu(page, 'obm-del', '2026-10-13')).click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  await pole(page, 'obesityMonDrug').selectOption('saxenda');
  await kartaLeczenia(page, pid, /^Wpisy/);
  await page.getByRole('button', { name: /Usunięte wpisy \(1\)/ }).click();
  await page.getByRole('button', { name: 'Dodaj ponownie w DocPro →' }).click();
  await expect(komunikat(page)).toContainText('Uzupełniono z usuniętego wpisu: Zakończenie, 13.10.2026.', { timeout: 20_000 });
}

/** Telefon 390 px: pasek albo komunikat mieści się w ekranie, strona się nie przewija w bok. */
async function miesciSieNaTelefonie(page, cel) {
  await page.setViewportSize({ width: 390, height: 844 });
  await cel.scrollIntoViewIfNeeded();
  const u = await cel.evaluate((el) => {
    const r = el.getBoundingClientRect(), d = document.documentElement;
    return { lewy: r.left >= 0, prawy: r.right <= d.clientWidth, tresc: el.scrollWidth <= el.clientWidth + 1, strona: d.scrollWidth <= d.clientWidth };
  });
  expect(u).toEqual({ lewy: true, prawy: true, tresc: true, strona: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
}

test('ML-1: poprawka masy wpisów bez leku, gdy na liście jest Saxenda — wpisy dalej bez leku, na liście znów Saxenda', async ({ page }) => {
  const pid = await wczytana(page, punkty('continue'));
  await pole(page, 'obesityMonDrug').selectOption('saxenda');

  await edytuj(page, '2026-07-14', '76,4');
  expect(await lekNaLiscie(page)).toBe('– wybierz –');
  await expect(lekWpisu(page)).toBeHidden();
  await przycisk(page, 'Kontynuacja leczenia').click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  expect(await lekNaLiscie(page)).toBe(SAXENDA);

  // Ostatni wpis: od jego leku zależy ocena wg ChPL. Przed poprawką pojawiała się tu ocena dla Saxendy.
  await edytuj(page, '2026-10-13', '75,4');
  await przycisk(page, 'Kontynuacja leczenia').click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  expect(await lekNaLiscie(page)).toBe(SAXENDA);
  await expect.poll(() => dziennik(page, pid)).toEqual([['start', '2026-04-14', 80, '', '', ''], ['continue', '2026-07-14', 76.4, '', '', ''],
    ['continue', '2026-10-13', 75.4, '', '', '']]);

  await kartaLeczenia(page, pid, 'Analiza');
  await expect(page.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText('Brak dopasowania do progów ChPL');
  await page.locator('.vilda-ko-seg').getByRole('tab', { name: /^Wpisy/ }).click();
  const wpis = page.locator('.vdo-item[data-date="2026-07-14"]');
  await expect(wpis).toContainText('76,4 kg');
  // Od P-OTYLOSC-KONTYNUACJA wpis z gabinetu poprawia się w Karcie tylko w otwartej wizycie, a tu jej nie ma (okno „Popraw” wpisu
  // bez leku: tests/unit/otylosc-podpowiedz-leku.test.mjs). Brak leku widać w „+ Kontynuacja”.
  await expect(wpis.locator('.vdo-k-lek')).toHaveText('lek nie podany');
  await rozwin(wpis);
  await expect(wpis.getByRole('button', { name: /^(Popraw|Usuń)/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Kontynuacja$/ }).filter({ hasText: '+' }).click();
  await expect(page.locator('.vdo-form')).toContainText('Lek—');
});

test('ML-2: „Dodaj ponownie w DocPro →” dla usuniętego Zakończenia bez leku — nowy wpis bez leku', async ({ page }) => {
  const pid = await wczytana(page, punkty('end'));
  await usunIDodajPonownie(page, pid);
  expect(await lekNaLiscie(page)).toBe('– wybierz –');
  await expect(lekWpisu(page)).toBeHidden();
  const uzupelnione = await pola(page);
  expect(uzupelnione.slice(2, 5)).toEqual(['75.2', '162.9', '2026-10-13']);
  await expect.poll(() => kopiaRobocza(page), 'te same wartości wrócą po F5').toEqual(uzupelnione);
  await przycisk(page, 'Zakończenie leczenia').click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  expect((await dziennik(page, pid)).at(-1)).toEqual(['end', '2026-10-13', 75.2, '', '', '']);
});

test('ML-3: lek spoza listy (Orlistat) zostaje przy „Dodaj ponownie w DocPro →” i przy poprawce masy', async ({ page }) => {
  const pid = await wczytana(page, punkty('end', ORLISTAT));
  const { drug, substance, dose } = ORLISTAT;
  await usunIDodajPonownie(page, pid);
  expect(await lekNaLiscie(page)).toBe('– wybierz –');
  await expect(lekWpisu(page)).toHaveText(ZDANIE);
  await expect(komunikat(page)).toContainText('13.10.2026. Sprawdź pola i zapisz przyciskiem „Zakończenie leczenia”.');
  await miesciSieNaTelefonie(page, lekWpisu(page));
  await przycisk(page, 'Zakończenie leczenia').click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  await expect(lekWpisu(page)).toBeHidden();
  expect((await dziennik(page, pid)).at(-1)).toEqual(['end', '2026-10-13', 75.2, drug, substance, dose]);

  await pole(page, 'obesityMonDrug').selectOption('saxenda');
  await edytuj(page, '2026-07-14', '76,4');
  expect(await lekNaLiscie(page)).toBe('– wybierz –');
  await expect(lekWpisu(page)).toHaveText(ZDANIE);
  await przycisk(page, 'Kontynuacja leczenia').click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  expect((await dziennik(page, pid))[1]).toEqual(['continue', '2026-07-14', 76.4, drug, substance, dose]);
  expect(await lekNaLiscie(page)).toBe(SAXENDA);
  await expect(lekWpisu(page)).toBeHidden();
});

test('ML-4: dawka bez leku — odmowa i fokus na liście leków; bez dawki wizyta się zapisuje (M12)', async ({ page }) => {
  const pid = await wczytana(page, punkty('continue'));
  await wpisz(page, listopad('3,0 mg / dobę'));
  await przycisk(page, 'Kontynuacja leczenia').click();
  await expect(komunikat(page)).toHaveText(DAWKA_BEZ_LEKU);
  await expect(pole(page, 'obesityMonDrug')).toBeFocused();
  expect(await page.evaluate(() => window.obesityTherapyPoints.length)).toBe(3);
  await miesciSieNaTelefonie(page, komunikat(page));

  await pole(page, 'obesityDose').fill('');
  await przycisk(page, 'Kontynuacja leczenia').click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  expect((await dziennik(page, pid)).at(-1)).toEqual(['continue', '2026-11-17', 74.3, '', '', '']);
});

test('ML-5: po „Dodaj ponownie” Orlistatu odmowa reguły cyklu i anulowane ✕ innego wpisu nie zabierają zdania o leku', async ({ page }) => {
  const odpowiedzi = [];
  const pid = await wczytana(page, punkty('end', ORLISTAT), odpowiedzi);
  await usunIDodajPonownie(page, pid);
  await expect(lekWpisu(page)).toHaveText(ZDANIE);

  // Przycisk rodzaju zablokowany regułą cyklu ma aria-disabled, ale jest klikalny i mówi dlaczego — stąd `force`.
  await przycisk(page, 'Włączenie leczenia').click({ force: true });
  await expect(komunikat(page)).toContainText('Cykl 1 ma już Włączenie (14.04.2026).');
  await expect(lekWpisu(page)).toHaveText(ZDANIE);

  odpowiedzi.push(false);
  await (await wWierszu(page, 'obm-del', '2026-07-14')).click();
  await expect(komunikat(page)).toBeHidden();
  expect(odpowiedzi, 'monitor zapytał przed usunięciem').toEqual([]);
  expect(await page.evaluate(() => window.obesityTherapyPoints.length)).toBe(2);
  await expect(lekWpisu(page)).toHaveText(ZDANIE);

  await przycisk(page, 'Zakończenie leczenia').click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  expect((await dziennik(page, pid)).at(-1)).toEqual(['end', '2026-10-13', 75.2, ORLISTAT.drug, ORLISTAT.substance, ORLISTAT.dose]);
});

test('ML-6: F5 w trakcie edycji — niedodana wizyta wraca z lekiem wybranym przez lekarza i tak się zapisuje', async ({ page }) => {
  const saxenda = { drug: SAXENDA, substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '3,0 mg / dobę' };
  const [start, lipiec, koniec] = punkty('end', saxenda);
  const pid = await wczytana(page, [start, { ...lipiec, drug: '', substance: '', dose: '' }, koniec]);
  const wizyta = listopad('0,25 mg / tydz.', 'wegovy');
  await wpisz(page, wizyta);
  await expect.poll(() => kopiaRobocza(page), { timeout: 10_000 }).toEqual(wizyta);
  for (const [data, naLiscie] of [['2026-07-14', '– wybierz –'], ['2026-10-13', SAXENDA]]) {
    // Podpowiedź leku z notatek (rysuje ją obesity_therapy.js) znika, gdy edytowany wpis ma lek z listy.
    const podpowiedz = pole(page, 'obesityMonDrugSuggest');
    await podpowiedz.evaluate((e) => { e.style.display = 'block'; });
    await olowek(page, data);
    expect(await lekNaLiscie(page)).toBe(naLiscie);
    await expect(podpowiedz).toBeVisible({ visible: naLiscie !== SAXENDA });
    await page.waitForTimeout(1500); // kopia robocza zapisuje się z opóźnieniem
    await f5(page);
    await expect(pole(page, 'obesityEditBar')).toBeHidden();
    expect(await pola(page), `po ołówku przy wpisie z ${data} i F5`).toEqual(wizyta);
  }
  await przycisk(page, 'Włączenie leczenia').click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  expect((await dziennik(page, pid)).at(-1)).toEqual(['start', '2026-11-17', 74.3, WEGOVY, 'Semaglutyd (agonista receptora GLP‑1)', '0,25 mg / tydz.']);
});

test('ML-7: pacjentka z Orlistatem — odmowa kieruje do Karty, a „+ Kontynuacja” w Karcie zapisuje Orlistat z dawką', async ({ page }) => {
  const pid = await wczytana(page, punkty('continue', ORLISTAT));
  const { drug, substance, dose } = ORLISTAT;
  await wpisz(page, listopad(dose));
  await przycisk(page, 'Kontynuacja leczenia').click();
  await expect(komunikat(page)).toHaveText(DAWKA_BEZ_LEKU_ORLISTAT);
  await expect(pole(page, 'obesityMonDrug')).toBeFocused();
  expect(await page.evaluate(() => window.obesityTherapyPoints.length)).toBe(3);

  await kartaLeczenia(page, pid, /^Wpisy/);
  await page.getByRole('button', { name: 'Kontynuacja', exact: true }).click();
  const formularz = page.locator('.vdo-form');
  await expect(formularz).toContainText('LekOrlistat');
  await expect(formularz.locator('#vdoDose')).toHaveValue(dose);
  await formularz.locator('#vdoDate').fill('2026-11-17');
  await formularz.locator('#vdoW').fill('74,3');
  await formularz.locator('button[type="submit"]').click();
  await expect(page.locator('.vdo-item[data-date="2026-11-17"]')).toContainText('74,3 kg');
  await expect.poll(async () => (await dziennik(page, pid)).at(-1)).toEqual(['continue', '2026-11-17', 74.3, drug, substance, dose]);
});

test('ML-9: ostatnie wpisane pole i ołówek w tej samej chwili (dotyk, wolny komputer) — po F5 wraca dawka niedodanej wizyty', async ({ page }) => {
  const saxenda = { drug: SAXENDA, substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '3,0 mg / dobę' };
  await wczytana(page, punkty('end', saxenda));
  const wizyta = listopad('0,25 mg / tydz.', 'wegovy');
  await wpisz(page, wizyta);
  await expect.poll(() => kopiaRobocza(page), { timeout: 10_000 }).toEqual(wizyta);
  // Bez przerwy między zdarzeniami: kopia robocza czyta pole jeszcze raz dopiero po nich, gdy stoi w nim już dawka wpisu.
  const olowekWpisu = await wWierszu(page, 'obm-edit', '2026-10-13');
  await olowekWpisu.evaluate((przyciskWpisu) => {
    document.getElementById('obesityDose').dispatchEvent(new Event('change', { bubbles: true }));
    przyciskWpisu.click();
  });
  await expect(pole(page, 'obesityEditBar')).toContainText('Edytujesz punkt:');
  await expect(pole(page, 'obesityDose')).toHaveValue(saxenda.dose);
  await page.waitForTimeout(1500); // kopia robocza zapisuje się z opóźnieniem
  expect(await kopiaRobocza(page)).toEqual(wizyta);
  await f5(page);
  await expect(pole(page, 'obesityEditBar')).toBeHidden();
  expect(await pola(page)).toEqual(wizyta);
});

/** Niedodana wizyta z Wegovy w polach i w kopii roboczej; obok wpisy z Saxendą, ostatni z dawką 3,0 mg / dobę. */
async function niedodanaWizyta(page) {
  const saxenda = { drug: SAXENDA, substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '3,0 mg / dobę' };
  const pid = await wczytana(page, punkty('end', saxenda));
  const wizyta = listopad('0,25 mg / tydz.', 'wegovy');
  await wpisz(page, wizyta);
  await expect.poll(() => kopiaRobocza(page), { timeout: 10_000 }).toEqual(wizyta);
  return { pid, saxenda, wizyta };
}

/** Po ołówku monitor sprawdza kopię co sekundę, aż będzie zgodna, i sam ją poprawia. Lekarz poprawia wpis dłużej, więc zmiany
    robimy już po tym sprawdzaniu: niedodaną wizytę ma chronić samo zgłoszenie przy zmianie pola. */
const poSprawdzeniuKopii = (page) => page.waitForTimeout(3000);

test('ML-10: niezapisana poprawka wpisu i F5 — wraca niedodana wizyta, a poprawka przepada', async ({ page }) => {
  const { pid, saxenda, wizyta } = await niedodanaWizyta(page);
  await olowek(page, '2026-10-13');
  await poSprawdzeniuKopii(page);
  await pole(page, 'obesityWeight').fill('75,9');
  await pole(page, 'obesityHeight').fill('163,1');
  await pole(page, 'obesityDate').fill('2026-10-14');
  await pole(page, 'obesityDose').fill('2,4 mg / dobę');
  await pole(page, 'obesityMonDrug').selectOption('');
  await page.waitForTimeout(1500); // kopia robocza zapisuje się z opóźnieniem
  expect(await pola(page), 'w polach stoi poprawiany wpis').toEqual(['13', '6', '75,9', '163,1', '2026-10-14', '2,4 mg / dobę', '']);
  expect(await kopiaRobocza(page)).toEqual(wizyta);
  await f5(page);
  await expect(pole(page, 'obesityEditBar')).toBeHidden();
  expect(await pola(page)).toEqual(wizyta);
  // Dziennik w sejfie powstaje przy pierwszym zapisie: dodana teraz wizyta ma swoje dane, a poprawiany wpis – dawne.
  await przycisk(page, 'Włączenie leczenia').click();
  await expect(komunikat(page)).toContainText(ZAPISANO);
  expect((await dziennik(page, pid)).slice(-2)).toEqual([
    ['end', '2026-10-13', 75.2, saxenda.drug, saxenda.substance, saxenda.dose],
    ['start', '2026-11-17', 74.3, WEGOVY, 'Semaglutyd (agonista receptora GLP‑1)', '0,25 mg / tydz.'],
  ]);
});

test('ML-11: ołówek, gdy pole „Dawka” dalej ma fokus — zejście z pola nie wpisuje dawki wpisu do niedodanej wizyty', async ({ page }) => {
  const { saxenda, wizyta } = await niedodanaWizyta(page);
  const wpisana = wizyta.with(5, '0,5 mg / tydz.');
  await pole(page, 'obesityDose').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type(wpisana[5]);
  // Przycisk naciśnięty bez zabrania fokusu, jak na iPadzie. „Zmiana” dawki przychodzi dopiero po zejściu z pola.
  await (await wWierszu(page, 'obm-edit', '2026-10-13')).evaluate((przyciskWpisu) => przyciskWpisu.click());
  await expect(pole(page, 'obesityEditBar')).toContainText('Edytujesz punkt:');
  await expect(pole(page, 'obesityDose')).toBeFocused();
  await poSprawdzeniuKopii(page);
  const zmiana = page.evaluate(() => new Promise((gotowe) => {
    document.getElementById('obesityDose').addEventListener('change', (e) => gotowe(e.target.value), { once: true });
  }));
  await pole(page, 'obesityWeight').click();
  expect(await zmiana, 'przeglądarka zgłosiła dawkę edytowanego wpisu').toBe(saxenda.dose);
  await page.waitForTimeout(1500); // kopia robocza zapisuje się z opóźnieniem
  expect(await kopiaRobocza(page)).toEqual(wpisana);
  await f5(page);
  expect(await pola(page)).toEqual(wpisana);
});

test('ML-12: „Uzupełnij z formularza” i F5 — wraca to, co stało na ekranie', async ({ page }) => {
  const { wizyta } = await niedodanaWizyta(page);
  await page.locator('#weight').fill('73.8');
  await page.locator('#height').fill('163.6');
  await pole(page, 'obesityPrefillBtn').click();
  const uzupelniona = await pola(page);
  expect(uzupelniona.slice(2)).toEqual(['73.8', '163.6', '2026-11-18', wizyta[5], 'saxenda']);
  await page.waitForTimeout(1500); // kopia robocza zapisuje się z opóźnieniem
  expect(await kopiaRobocza(page)).toEqual(uzupelniona);
  await f5(page);
  expect(await pola(page)).toEqual(uzupelniona);
});

test.describe('telefon 375×667', () => {
  test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });

  test('ML-8: odmowa po naciśnięciu przycisku przy dolnej krawędzi — na ekranie jest lista leków i cały komunikat', async ({ page }) => {
    await wczytana(page, punkty('continue', ORLISTAT));
    await wpisz(page, listopad(ORLISTAT.dose));
    for (const [rodzaj, tekst] of [['Zakończenie leczenia', DAWKA_BEZ_LEKU], ['Kontynuacja leczenia', DAWKA_BEZ_LEKU_ORLISTAT]]) {
      // Na telefonie custom-fixes.js wyłącza scrollIntoView, więc przycisk na dół ekranu stawia okno.
      await przycisk(page, rodzaj).evaluate((b) => {
        window.scrollBy({ top: b.getBoundingClientRect().bottom - window.innerHeight, behavior: 'instant' });
        b.click();
      });
      await expect(komunikat(page)).toHaveText(tekst);
      await expect(pole(page, 'obesityMonDrug')).toBeFocused();
      // W całości w oknie, a lewego skraju nic nie zasłania (dolny pasek ma całą szerokość; strzałka „w górę” stoi po prawej).
      await expect.poll(() => page.evaluate(() => ['obesityMonDrug', 'obesityTherapyActionMsg'].map((id) => {
        const e = document.getElementById(id), r = e.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= window.innerHeight
          && [r.top + 4, r.bottom - 4].every((y) => e.contains(document.elementFromPoint(r.left + 4, y)));
      })), rodzaj).toEqual([true, true]);
    }
  });
});
