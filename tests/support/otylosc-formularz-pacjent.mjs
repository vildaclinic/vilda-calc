import { expect } from '@playwright/test';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient, useSavedFixturePlan } from './centile-live-fixture.mjs';
import { rozwin } from './otylosc-wiersz.mjs';

// P-OTYLOSC-FORMULARZ-PACJENT — formularz „Dodaj punkt” monitora leczenia otyłości należy do wczytanego pacjenta.
// Wspólne scenariusze samodzielnej strony docpro.html: komputer (otylosc-formularz-pacjent.spec.mjs) i telefon
// (otylosc-formularz-pacjent-mobile.spec.mjs). Gotowość strony, wczytanie, pola i F5 bierze stąd też
// otylosc-monitor-lek.spec.mjs. Wyłącznie fikcyjni pacjenci, sejf w efemerycznym profilu, prawdziwe wpisy.

const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const P = (id, type, dateISO, ageYears, ageMonths, weight, height) => ({
  id, type, dateISO, ageYears, ageMonths, weight, height, bmi: +(weight / (height / 100) ** 2).toFixed(1),
  drug: WEGOVY, substance: '', dose: '2,4 mg / tydz.',
});
export const POLA = ['obesityAge', 'obesityAgeMonths', 'obesityWeight', 'obesityHeight', 'obesityDate', 'obesityDose', 'obesityMonDrug'];
export const PUSTE = ['', '', '', '', '', '', ''];
// Wpis lekarza u pacjenta A, jeszcze niedodany jako punkt.
export const WPIS_A = ['13', '7', '74,3', '163,4', '2026-06-16', '2,4 mg / tydz.', 'wegovy'];
const PUNKTY_A = [P('wspolny-start', 'start', '2026-01-14', 12, 6, 80, 156), P('wspolny-maj', 'continue', '2026-05-14', 12, 10, 76, 157)];
const PUNKTY_B = [P('b-start', 'start', '2026-03-05', 13, 8, 95, 150)];

// A — wpisywany pacjent; B — następny, z innymi punktami; kopia — następny, z punktami o tych samych numerach co A.
export const pacjenci = () => ({
  a: { ...fictionalPatient(), obesityTherapyPoints: structuredClone(PUNKTY_A) },
  b: { ...fictionalPatient({ firstName: 'Beata', sex: 'F', age: 14, height: 150, weight: 41, note: 'E2E-LIVE-B' }), obesityTherapyPoints: structuredClone(PUNKTY_B) },
  kopia: { ...fictionalPatient({ firstName: 'Celina', sex: 'F', age: 13, height: 151, weight: 60, note: 'E2E-LIVE-C' }), obesityTherapyPoints: structuredClone(PUNKTY_A) },
});

export const pola = page => page.evaluate(ids => ids.map(id => document.getElementById(id).value), POLA);
export const lista = page => page.evaluate(() => window.obesityTherapyPoints.map(p => `${p.type} ${p.dateISO} ${p.weight}`));
const przycisk = (page, nazwa) => page.locator('#obesityMonitorSection .obm-visit button', { hasText: nazwa });

/** Strona wczytana i spokojna: konto otwarte, plan PRO, pacjent i kopia robocza odtworzone. */
export async function gotowa(page) {
  await page.waitForLoadState('load');
  await useSavedFixturePlan(page);
  await readyForPatient(page);
  if (new URL(page.url()).pathname.endsWith('/docpro.html')) {
    await page.waitForFunction(() => window.VildaDocproStatePersistence.isReady() && typeof window.obesityAddTherapyPoint === 'function');
    // Numer PWZ jest zapisany; przycisk potwierdzenia pokazuje się dopiero po odczycie konta.
    await expect(async () => {
      const potwierdz = page.locator('#professionalConfirmBtn');
      if (await potwierdz.isVisible()) await potwierdz.click();
      await expect(page.locator('#toggleObesityTherapy')).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 20_000 });
  }
}

/** Karta „Leczenie otyłości” na zakładce monitora. */
export async function otworzMonitor(page) {
  await expect(async () => {
    if (!await page.locator('#obesityCard').isVisible()) await page.locator('#toggleObesityTherapy').click();
    if (!await page.locator('#obesityMonitorSection').isVisible()) await page.locator('#obesityTabMonBtn').click();
    await expect(page.locator('#obesityMonitorSection')).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
}

export async function wpisz(page, wartosci = WPIS_A) {
  for (const [i, id] of POLA.entries()) {
    if (id === 'obesityMonDrug') await page.locator(`#${id}`).selectOption(wartosci[i]);
    else await page.locator(`#${id}`).fill(wartosci[i]);
  }
  expect(await pola(page)).toEqual(wartosci);
}

/** Samodzielna docpro.html z pacjentem A i otwartym monitorem. */
export async function docproZPacjentemA(page) {
  const dialogi = [];
  page.on('dialog', d => { dialogi.push(d.message()); d.accept().catch(() => {}); });
  const { ids } = await createFictionalVault(page, { pwzNumber: '6000001' }, pacjenci());
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await gotowa(page);
  await wczytaj(page, ids.a);
  await expect.poll(() => lista(page)).toEqual(['start 2026-01-14 80', 'continue 2026-05-14 76']);
  return { ids, dialogi };
}

export async function wczytaj(page, id, wybor = 'restore') {
  await loadPatient(page, id, wybor);
  if (new URL(page.url()).pathname.endsWith('/docpro.html')) await otworzMonitor(page);
}

/** Formularz jest pusty od razu i zostaje pusty, gdy skończą się opóźnione odświeżenia monitora (najdłuższe: 900 ms). */
export async function formularzPusty(page, opis) {
  expect(await pola(page), opis).toEqual(PUSTE);
  await page.waitForTimeout(1500);
  expect(await pola(page), `${opis} — po opóźnionych odświeżeniach`).toEqual(PUSTE);
}

/** Lekarz klika „Kontynuacja leczenia” bez żadnego wpisu: u wczytanego pacjenta nie może powstać punkt. */
export async function samoKliknieciaNieDodaje(page) {
  const przed = await lista(page);
  await przycisk(page, 'Kontynuacja leczenia').click();
  await page.waitForTimeout(300);
  expect(await lista(page), 'kliknięcie przy pustym formularzu nie dodaje punktu').toEqual(przed);
}

/** Nowy punkt, zapisany w dzienniku leczenia. Pacjenta zmieniamy dopiero po komunikacie o zapisie, jak lekarz. */
export async function dodaj(page, wartosci = WPIS_A) {
  await wpisz(page, wartosci);
  await przycisk(page, 'Kontynuacja leczenia').click();
  await expect(page.locator('#obesityTherapyActionMsg')).toContainText('Zapisano w dzienniku leczenia', { timeout: 20_000 });
}

/** Pola tak, jak trzyma je kopia robocza karty przeglądarki (z niej wraca wpis tego samego pacjenta). */
export const kopiaRobocza = page => page.evaluate(ids => {
  const byId = window.VildaPersistence.readSharedPersist({ ensurePersist: false })?.byId || {};
  return ids.map(id => byId[id] ?? '');
}, POLA);

export async function wpiszIPoczekajNaKopie(page) {
  await wpisz(page);
  await expect.poll(() => kopiaRobocza(page), { timeout: 10_000 }).toEqual(WPIS_A);
}

// --- Scenariusze ---------------------------------------------------------------------------------------------------

/** Wpisane i niedodane u A, potem B w tym samym dokumencie. */
export async function innyPacjentWTymSamymDokumencie(page, wybor) {
  const { ids } = await docproZPacjentemA(page);
  await wpisz(page);
  await wczytaj(page, ids.b, wybor);
  await formularzPusty(page, 'formularz po wczytaniu B');
  await samoKliknieciaNieDodaje(page);
  expect(await lista(page)).toEqual(['start 2026-03-05 95']);
  // „Uzupełnij z formularza” dalej podpowiada — dane B, nie A.
  await page.locator('#weight').fill('92.5');
  await page.locator('#height').fill('151');
  const wiek = await page.locator('#age').inputValue(); // z daty urodzenia B
  expect(wiek).toMatch(/^1[34]$/);
  await page.locator('#obesityPrefillBtn').click();
  const [lata, , masa, wzrost] = await pola(page);
  expect([lata, masa.replace(',', '.'), wzrost]).toEqual([wiek, '92.5', '151']);
}

/** Punkt dodany u A (wiek i lek zostają wtedy w formularzu), potem B. */
export async function innyPacjentPoDodaniuPunktu(page) {
  const { ids } = await docproZPacjentemA(page);
  await dodaj(page);
  await expect.poll(() => lista(page)).toEqual(['start 2026-01-14 80', 'continue 2026-05-14 76', 'continue 2026-06-16 74.3']);
  await wczytaj(page, ids.b);
  await formularzPusty(page, 'formularz po wczytaniu B');
  await samoKliknieciaNieDodaje(page);
}

/** „Edytuj w DocPro →” z Karty B, gdy w DocPro jest otwarty A z niedodanym wpisem. */
export async function edytujWDocProZKartyB(page) {
  const { ids } = await docproZPacjentemA(page);
  await wpisz(page);
  await page.evaluate(id => window.VildaAuthUI.showPatientCard(id), ids.b);
  await page.locator('.vilda-patient-tab[data-tab="leczenie"]').click();
  await page.locator('.vilda-ko-seg').getByRole('tab', { name: /^Wpisy/ }).click();
  await expect(page.locator('.vdo')).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => history.state?.vildaNavSentinel === true); // Karta zajęła już swój wpis historii
  await (await rozwin(page.locator('.vdo-list:not(.vdo-list-deleted) > .vdo-item[data-date="2026-03-05"]'))).getByRole('button', { name: 'Edytuj w DocPro →' }).click();
  const straznik = page.getByRole('button', { name: /^Odrzuć (dane|zmiany)/ });
  const pasek = page.locator('#obesityEditBar');
  await expect(straznik.or(pasek.filter({ hasText: 'Edytujesz punkt: Włączenie' }))).toBeVisible({ timeout: 20_000 });
  if (await straznik.isVisible()) await straznik.click();
  await expect(pasek).toContainText('Edytujesz punkt: Włączenie', { timeout: 20_000 });
  expect((await pola(page)).slice(0, 6), 'w formularzu jest wyłącznie punkt B').toEqual(['13', '8', '95', '150', '2026-03-05', '2,4 mg / tydz.']);
}

/** Powrót przyciskiem „Wstecz” do samodzielnej DocPro. Strona wczytuje się od nowa, a przeglądarka pamięta wpisy z pól. */
async function wsteczDoDocPro(page) {
  await expect(async () => {
    if (!page.url().includes('docpro.html')) await page.evaluate(() => { setTimeout(() => history.back(), 0); });
    await page.waitForURL(/docpro\.html/, { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await gotowa(page);
  // Zegar testu podstawia własne `performance`, więc rodzaj wejścia czytamy z Navigation API.
  expect(await page.evaluate(() => navigation.activation.navigationType), 'powrót przyciskiem „Wstecz”').toBe('traverse');
}

/**
 * „Wyczyść” na samodzielnej DocPro zamyka kartę pacjenta i przechodzi do Gabinetu. Potem powrót do DocPro: „Wstecz”
 * (`wroc: 'wstecz'`) albo zwykłe wejście. Formularz jest pusty bez pacjenta i potem u B.
 */
export async function wyczysc(page, { poDodaniu = false, wroc = 'wejscie' } = {}) {
  const { ids } = await docproZPacjentemA(page);
  if (poDodaniu) {
    await dodaj(page);
    await expect.poll(() => lista(page)).toHaveLength(3);
  } else await wpiszIPoczekajNaKopie(page);
  await (await visibleChromeMenu(page)).getByRole('button', { name: /^Wyczyść/ }).first().click();
  // Dodany punkt to niezapisana zmiana wizyty — aplikacja pyta. Sam niedodany wpis nią nie jest.
  if (poDodaniu) await page.getByRole('button', { name: 'Odrzuć niezapisane zmiany i zamknij', exact: true }).click();
  await page.waitForURL(/index\.html/, { timeout: 20_000 });
  await gotowa(page);
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  if (wroc === 'wstecz') await wsteczDoDocPro(page);
  else { await page.goto('/docpro.html', { waitUntil: 'load' }); await gotowa(page); }
  await otworzMonitor(page);
  await formularzPusty(page, 'formularz po „Wyczyść”');
  await wczytaj(page, ids.b);
  await formularzPusty(page, 'formularz B po „Wyczyść”');
}

/** Samodzielna strona Start, tam inny (albo ten sam) pacjent, potem „Wstecz” do DocPro. */
async function naStartIWstecz(page, naStart) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await gotowa(page);
  await naStart();
  await wsteczDoDocPro(page);
}

export async function wsteczPoZmianiePacjenta(page) {
  const { ids } = await docproZPacjentemA(page);
  await wpiszIPoczekajNaKopie(page);
  await naStartIWstecz(page, () => loadPatient(page, ids.b, 'restore'));
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.b);
  await otworzMonitor(page);
  await formularzPusty(page, 'formularz B po „Wstecz”');
  await samoKliknieciaNieDodaje(page);
}

/** Ten sam pacjent: niedodany wpis zostaje po zapisie wizyty, „Wstecz” i F5. */
export async function tenSamPacjentZachowujeWpis(page) {
  const { ids } = await docproZPacjentemA(page);
  await wpiszIPoczekajNaKopie(page);
  await page.evaluate(id => { document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: id } })); }, ids.a);
  await page.evaluate(() => { document.dispatchEvent(new CustomEvent('vilda:sync-merged', { detail: {} })); });
  await page.waitForTimeout(1500);
  expect(await pola(page), 'po odświeżeniu danych tego samego pacjenta').toEqual(WPIS_A);
  await naStartIWstecz(page, async () => {});
  await otworzMonitor(page);
  await expect.poll(() => pola(page), 'po „Wstecz”').toEqual(WPIS_A);
  // Kilka razy: kopia robocza bywa odtwarzana przed wypełnieniem listy leków i lek wtedy znikał (kolejność się zmienia).
  for (const ktory of [1, 2, 3]) {
    await page.reload({ waitUntil: 'load' });
    await gotowa(page);
    await otworzMonitor(page);
    await expect.poll(() => pola(page), `po F5 (${ktory})`).toEqual(WPIS_A);
    await expect(page.locator('#obesityDoseHints button').first(), 'podpowiedzi dawki wybranego leku').toBeVisible();
  }
}

/** Niedokończona edycja punktu A, potem wczytany pacjent, którego lista ma punkt o tym samym numerze. */
export async function edycjaNiePrzechodziDoWczytanego(page, ktory) {
  const { ids } = await docproZPacjentemA(page);
  await page.locator('#obesityTherapyTableWrap').getByRole('button', { name: /^Edytuj/ }).nth(1).click();
  await expect(page.locator('#obesityEditBar')).toContainText('Edytujesz punkt: Kontynuacja');
  if (ktory === 'a') await wczytajPonownie(page, ids.a); else await wczytaj(page, ids[ktory]);
  // Sprawdzenia „soft”: gdy edycja trwa, test idzie dalej i pokazuje skutek — nadpisany punkt.
  await expect.soft(page.locator('#obesityEditBar'), 'pasek edycji').toBeHidden();
  expect.soft(await page.evaluate(() => window.obesityTherapyPointEditingId()), 'edytowany punkt').toBe('');
  await formularzPusty(page, 'formularz po wczytaniu');
  await dodaj(page);
  await expect.poll(() => lista(page), 'nowa wizyta jest nowym punktem, a wcześniejszy zostaje')
    .toEqual(['start 2026-01-14 80', 'continue 2026-05-14 76', 'continue 2026-06-16 74.3']);
}

/** Karta wczytanego pacjenta → „Wczytaj ponownie”. */
async function wczytajPonownie(page, id) {
  await page.evaluate(pid => window.VildaAuthUI.showPatientCard(pid, rekord => { if (rekord) window.applyLoadedData(rekord); }, null), id);
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await page.getByRole('button', { name: /^Wczytaj ponownie/ }).click();
  await page.locator('#vildaLcmNew').click();
  await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await otworzMonitor(page);
}

// --- P-OTYLOSC-FORMULARZ-KOPIA: wyczyszczone pola nie wracają po F5 ---------------------------------------------------

export async function f5(page) {
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
  await otworzMonitor(page);
  await page.waitForTimeout(1500); // opóźnione odtworzenia i odświeżenia monitora
}

/** Dwa razy F5: formularz jest taki jak przed odświeżeniem, a samo kliknięcie nie dodaje wizyty drugi raz. */
async function f5NiczegoNiePrzywraca(page, formularz, punkty) {
  expect(await pola(page), 'formularz przed F5').toEqual(formularz);
  for (const ktory of [1, 2]) {
    await f5(page);
    expect(await pola(page), `po F5 (${ktory})`).toEqual(formularz);
  }
  await expect.poll(() => lista(page)).toEqual(punkty);
  // Bez daty przycisk jest wyszarzony (aria-disabled), ale klikalny — stąd `force`.
  await przycisk(page, 'Kontynuacja leczenia').click({ force: true });
  await page.waitForTimeout(300);
  expect(await lista(page), 'kliknięcie po F5 nie dodaje wizyty drugi raz').toEqual(punkty);
}

const PO_DODANIU = ['13', '7', '', '', '', '2,4 mg / tydz.', 'wegovy'];
const TRZY_PUNKTY = ['start 2026-01-14 80', 'continue 2026-05-14 76', 'continue 2026-06-16 74.3'];
const edytujMaj = page => page.locator('#obesityTherapyTableWrap').getByRole('button', { name: /^Edytuj/ }).nth(1).click();

/** „Kontynuacja leczenia” czyści masę, wzrost i datę; wiek, lek i dawka zostają w formularzu na następną wizytę. */
export async function f5PoDodaniuPunktu(page) {
  await docproZPacjentemA(page);
  await wpiszIPoczekajNaKopie(page);
  await przycisk(page, 'Kontynuacja leczenia').click();
  await expect(page.locator('#obesityTherapyActionMsg')).toContainText('Zapisano w dzienniku leczenia', { timeout: 20_000 });
  await f5NiczegoNiePrzywraca(page, PO_DODANIU, TRZY_PUNKTY);
}

export async function f5PoZapisieEdycji(page) {
  await docproZPacjentemA(page);
  await edytujMaj(page);
  const zmiana = { obesityWeight: '75,5', obesityHeight: '157,5', obesityDate: '2026-05-15', obesityDose: '1,7 mg / tydz.' };
  for (const [id, wartosc] of Object.entries(zmiana)) await page.locator(`#${id}`).fill(wartosc);
  await page.waitForTimeout(1500); // kopia robocza zapisuje się z opóźnieniem
  expect(await kopiaRobocza(page), 'niezapisana poprawka nie trafia do kopii (P-OTYLOSC-MONITOR-LEK)').toEqual(PUSTE);
  await przycisk(page, 'Kontynuacja leczenia').click();
  await expect(page.locator('#obesityEditBar')).toBeHidden();
  await expect(page.locator('#obesityTherapyActionMsg')).toContainText('Zapisano w dzienniku leczenia', { timeout: 20_000 });
  await f5NiczegoNiePrzywraca(page, ['12', '10', '', '', '', '', 'wegovy'], ['start 2026-01-14 80', 'continue 2026-05-15 75.5']);
}

/** Niedodany wpis, potem edycja punktu (zastępuje go na ekranie) i „Anuluj edycję”. Anulowanie nie jest zmianą wizyty. */
export async function f5PoAnulowaniuEdycji(page) {
  await docproZPacjentemA(page);
  await wpiszIPoczekajNaKopie(page);
  const stanZapisu = () => page.evaluate(() => window.VildaSaveStatusIndicator.getState());
  await expect.poll(stanZapisu).toBe('saved');
  await edytujMaj(page);
  await page.getByRole('button', { name: 'Anuluj edycję' }).click();
  await expect(page.locator('#obesityEditBar')).toBeHidden();
  await page.waitForTimeout(1500);
  expect(await stanZapisu(), 'wizyta nadal bez niezapisanych zmian').toBe('saved');
  await f5NiczegoNiePrzywraca(page, ['12', '10', '', '', '', '', 'wegovy'], ['start 2026-01-14 80', 'continue 2026-05-14 76']);
}

/** Niedodany wpis wraca po F5 i lekarz dodaje go w pierwszej chwili, gdy autozapis po starcie strony jeszcze bywa wstrzymany. */
export async function f5PoDodaniuTuzPoStarcie(page) {
  await docproZPacjentemA(page);
  await wpiszIPoczekajNaKopie(page);
  await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => document.getElementById('obesityWeight')?.value === '74,3' && document.getElementById('obesityMonDrug').value === 'wegovy'
    && typeof window.obesityAddTherapyPoint === 'function' && window.obesityTherapyPoints?.length === 2, null, { polling: 20 });
  await page.evaluate(() => window.obesityAddTherapyPoint('continue'));
  await gotowa(page);
  await otworzMonitor(page);
  await expect.poll(async () => (await kopiaRobocza(page)).slice(2, 5), { message: 'kopia robocza przyjęła czyszczenie', timeout: 10_000 }).toEqual(['', '', '']);
  await f5NiczegoNiePrzywraca(page, PO_DODANIU, TRZY_PUNKTY);
}
