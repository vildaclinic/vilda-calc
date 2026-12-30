// Krok 5-0, C (decyzje właściciela K5 6–10, 2026-12-12; makieta etapu 4c, plansze K5-5, K5-6): w otwartej wizycie okno
// „Dodaj punkt wsteczny” ma odnośnik „Dodaj wcześniejszy kurs leczenia”; okno kursu zapisuje Włączenie i Zakończenie
// wcześniejszego kursu razem (te same reguły kursów co dziś), a Kontynuacje między nimi dopisuje się potem zwykłym „Dodaj
// punkt wsteczny”. Po „Zakończ wizytę” i ponownym otwarciu wizyty ten sam stan. Wszystkie osoby i punkty leczenia są
// fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import {
  BLOCK,
  DIALOG,
  point,
  setup,
  newVisit,
  visitRow,
  finishVisit,
  openRetro,
  quiet,
  fill,
  invalidFields,
  openEdit,
  openTreatment
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-12T10:00:00Z' });
test.setTimeout(240_000);

// Makieta K5-5: pacjent przeniesiony z innego ośrodka — obecny kurs: Włączenie 10 l. 0 mies., Kontynuacja 11 l. 0 mies.
const POINTS = [point('fikc-k50c-w10', 'start', 10, 0, 28, 131, 0.8), point('fikc-k50c-k11', 'continue', 11, 0, 31, 137, 0.9)];
const ZASADA = 'Wcześniejszy kurs musi się zakończyć przed pierwszym punktem obecnego leczenia (10 l. 0 mies.); Zakończenie co '
  + 'najmniej miesiąc po Włączeniu.';
const ZAPISANO = 'Zapisano wcześniejszy kurs leczenia: Włączenie 6 l. 0 mies., Zakończenie 8 l. 0 mies. Kontynuacje między nimi '
  + 'dopiszesz przez „Dodaj punkt wsteczny”.';
const working = frame => frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => [p.type, p.ageYears, p.ageMonths]));
// Zapisana wizyta: rodzaj i wzrost punktu (pomiar rozróżnia punkty fikstury: 131, 137, 108, 121, 123,6 cm).
const savedPoints = async (frame, id, visitId) => ((await visitRow(frame, id, visitId))?.points || []).map(p => [p.type, p.height]);

async function sekcja(dialog, s, { lata, miesiace, wzrost, masa, dawka }) {
  const f = k => dialog.locator(`[data-gh-field="${s}-${k}"]`);
  if (lata != null) await f('lata').fill(lata);
  if (miesiace != null) await f('miesiace').fill(miesiace);
  if (wzrost != null) await f('wzrost').fill(wzrost);
  if (masa != null) await f('masa').fill(masa);
  if (dawka != null) await f('podawana').fill(dawka);
}
async function openCourse(frame, { telefon = false } = {}) {
  const retro = await openRetro(frame);
  const link = retro.getByRole('button', { name: 'Dodaj wcześniejszy kurs leczenia' });
  // Komputer: pytanie i odnośnik pod podpowiedzią okna; telefon (R12): sam krótki odnośnik w wierszu „+ Wynik IGF‑1”.
  await expect(link.locator('xpath=..')).toHaveText(telefon ? '+ Wcześniejszy kurs' : 'Przed obecnym leczeniem był osobny kurs, '
    + 'zakończony przerwą? Dodaj wcześniejszy kurs leczenia', { useInnerText: true });
  if (telefon) {
    const row = await retro.locator('.vpt-ghp-more-row').evaluate(node => {
      const [a, b] = [...node.querySelectorAll('.vpt-ghp-kurs-link button, .vpt-ghp-more')].map(x => x.getBoundingClientRect());
      return { sameRow: Math.abs((a.top + a.bottom) - (b.top + b.bottom)) / 2 < 2, linkHeight: Math.round(a.height),
        noOverlap: a.right <= b.left };
    });
    expect(row).toEqual({ sameRow: true, linkHeight: 44, noOverlap: true });
  }
  await link.click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'kurs-wcz');
  await expect(dialog).toBeVisible();
  return dialog;
}

test('C: „Dodaj wcześniejszy kurs leczenia” z okna punktu wstecznego — Włączenie i Zakończenie razem, odmowy z zasadą kursu, potem Kontynuacja przez „Dodaj punkt wsteczny”; po „Zakończ wizytę” bez zmian', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Kurs-Wczesniejszy' });
  const visitId = await newVisit(frame, id);
  const block = frame.locator(BLOCK);
  const dialog = await openCourse(frame);
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Dodaj wcześniejszy kurs leczenia');
  await expect(dialog).toHaveAccessibleName('Dodaj wcześniejszy kurs leczenia');
  await expect(dialog.locator('.vpt-ghp-owner .vpt-ghp-long')).toHaveText(/ · uzupełnienie dokumentacji$/);
  await expect(dialog.locator('.vpt-ghp-kurs-opis .vpt-ghp-long')).toHaveText('Kurs zakończony przed obecnym leczeniem — np. '
    + 'leczenie w innym ośrodku, potem przerwa. Wpisz jego Włączenie i Zakończenie; Kontynuacje między nimi dopiszesz potem przez '
    + '„Dodaj punkt wsteczny”.');
  await expect(dialog.getByLabel('Program', { exact: true })).toHaveValue('SNP');
  await expect(dialog.getByLabel('Preparat', { exact: true })).toHaveValue('Omnitrope 10 mg');
  await expect(dialog.locator('.vpt-ghp-sect h3')).toHaveText(['Włączenie leczenia', 'Zakończenie leczenia']);
  await expect(dialog.getByRole('group', { name: 'Włączenie leczenia' }).locator('label'))
    .toHaveText(['Wiek: lata', 'miesiące', 'Wzrost (cm)', 'Masa (kg)', 'Dawka (mg/dobę)']);
  await expect(dialog.getByRole('group', { name: 'Zakończenie leczenia' }).locator('label'))
    .toHaveText(['Wiek: lata', 'miesiące', 'Wzrost (cm)', 'Masa (kg)', 'Dawka (mg/dobę)']);
  await expect(dialog.locator('.vpt-ghp-kurs-zasada')).toHaveText(ZASADA);
  await expect(dialog.locator('[data-gh-field="w-lata"]')).toBeFocused();
  await expect(dialog.locator('[data-gh-field="w-lata"]')).toHaveAccessibleDescription(ZASADA);
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Zamknij', 'Zapisz kurs']);

  // Puste pola — wszystkie złe pola naraz (puste miesiące to 0, jak w „Dodaj punkt wsteczny”).
  const save = dialog.getByRole('button', { name: 'Zapisz kurs' });
  await save.click();
  await expect(dialog.locator('.vpt-ghp-alert')).not.toHaveText('');
  expect(await invalidFields(dialog)).toEqual(['w-lata', 'w-wzrost', 'w-masa', 'w-podawana', 'z-lata', 'z-wzrost', 'z-masa',
    'z-podawana']);

  // Zakończenie wchodzi na obecny kurs — odmowa z zasadą kursu, złe pola wieku.
  await sekcja(dialog, 'w', { lata: '6', miesiace: '0', wzrost: '108,0', masa: '17,5', dawka: '0,45' });
  await sekcja(dialog, 'z', { lata: '10', miesiace: '6', wzrost: '134,0', masa: '30,0', dawka: '0,65' });
  await save.click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(ZASADA);
  expect(await invalidFields(dialog)).toEqual(['w-lata', 'w-miesiace', 'z-lata', 'z-miesiace']);
  expect(await working(frame)).toEqual([['start', 10, 0], ['continue', 11, 0]]);

  // Zakończenie przed Włączeniem.
  await sekcja(dialog, 'z', { lata: '5', miesiace: '0' });
  await save.click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(ZASADA);
  expect(await invalidFields(dialog)).toEqual(['z-lata', 'z-miesiace']);

  // „Wybierz z historii pomiarów” w sekcji Zakończenia — jedna lista rozwinięta naraz.
  const histW = dialog.locator('[data-gh-point-action="history"][data-gh-course-section="w"]');
  const histZ = dialog.locator('[data-gh-point-action="history"][data-gh-course-section="z"]');
  await histZ.click();
  await expect(histZ).toHaveAttribute('aria-expanded', 'true');
  await expect(histW).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.locator('#' + await histZ.getAttribute('aria-controls'))).toBeVisible();
  await histW.click();
  await expect(histZ).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.locator('#' + await histZ.getAttribute('aria-controls'))).toBeHidden();
  await histW.click();
  await expect(histW).toHaveAttribute('aria-expanded', 'false');

  await sekcja(dialog, 'z', { lata: '8', miesiace: '0', wzrost: '121,0', masa: '23,0', dawka: '0,65' });
  await save.click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(block.locator('.vpt-ghp-status')).toHaveText(ZAPISANO, { timeout: 20_000 });
  expect(await working(frame)).toEqual([['start', 10, 0], ['continue', 11, 0], ['start', 6, 0], ['end', 8, 0]]);
  const added = await frame.evaluate(() => window.VildaGhPunkty.wczytaj().slice(2));
  expect(added.map(p => [p.program, p.drug, p.height, p.weight, p.doseAbs])).toEqual([['SNP', 'Omnitrope 10 mg', 108, 17.5, 0.45],
    ['SNP', 'Omnitrope 10 mg', 121, 23, 0.65]]);

  // K5 7: Kontynuacja wcześniejszego kursu — zwykłe „Dodaj punkt wsteczny” (pomiar 7 l. 0 mies. z historii pomiarów fikstury).
  const retro = await openRetro(frame);
  await fill(retro, { lata: '7', miesiace: '0', wzrost: '123,6', masa: '23,9', typ: 'continue', dawka: '0,55' });
  await retro.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(() => working(frame)).toEqual([['start', 10, 0], ['continue', 11, 0], ['start', 6, 0], ['end', 8, 0],
    ['continue', 7, 0]]);

  // Aktor zapisał wizytę z oboma punktami kursu i Kontynuacją; potem „Zakończ wizytę” — ten sam stan.
  await expect.poll(() => savedPoints(frame, id, visitId), { timeout: 20_000 }).toEqual([['start', 131], ['continue', 137], ['start', 108], ['end', 121], ['continue', 123.6]]);
  await finishVisit(frame, id);
  await quiet(frame, id);
  expect(await savedPoints(frame, id, visitId)).toEqual([['start', 131], ['continue', 137], ['start', 108], ['end', 121], ['continue', 123.6]]);
  const kursy = await frame.evaluate(() => window.VildaTrajectoryAnalysis.ghKursy(window.VildaGhPunkty.wczytaj())
    .map(k => [k.a, k.b, k.punkty.length]));
  expect(kursy).toEqual([[72, 96, 3], [120, null, 2]]);
  expect(errors).toEqual([]);
});

// 5D 4 (decyzja właściciela 2026-12-23; plansza 5D-3): wcześniejszy kurs dodany pomyłkowo w tej wizycie usuwa się w całości
// jednym przyciskiem — bez przyczyny i bez notatki. Kurs z punktem z wcześniejszej wizyty — odmowa jak dotąd.
const USUNIETO = 'Usunięto kurs leczenia 6 l. 0 mies. – 8 l. 0 mies. (2 punkty). Wskaźniki przeliczone.';
const LISTA_KURSU = ['Włączenie leczenia · 6 l. 0 mies. · 108,0\u00a0cm · 17,5\u00a0kg', 'Zakończenie leczenia · 8 l. 0 mies. · 121,0\u00a0cm · 23,0\u00a0kg'];
const OBECNY = [['start', 10, 0], ['continue', 11, 0]];
const Z_KURSEM = [...OBECNY, ['start', 6, 0], ['end', 8, 0]];
const notatki = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId)).length, id);
async function dodajKurs(frame, { telefon = false } = {}) {
  const dialog = await openCourse(frame, { telefon });
  await sekcja(dialog, 'w', { lata: '6', miesiace: '0', wzrost: '108', masa: '17,5', dawka: '0,45' });
  await sekcja(dialog, 'z', { lata: '8', miesiace: '0', wzrost: '121', masa: '23', dawka: '0,65' });
  await dialog.getByRole('button', { name: 'Zapisz kurs' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(frame.locator(BLOCK).locator('.vpt-ghp-status')).toHaveText(ZAPISANO, { timeout: 20_000 });
  expect(await working(frame)).toEqual(Z_KURSEM);
}
const idWieku = (frame, lata) => frame.evaluate(y => window.VildaGhPunkty.wczytaj().find(p => p.ageYears === y).id, lata);
// Tekst punktów kursu z twardą spacją przed jednostką — toHaveText nie odróżnia jej od zwykłej.
const listaKursu = bar => bar.locator('.vpt-ghp-course-points li').evaluateAll(items => items.map(li => li.textContent));
// Wiersze historii pomiarów z 6 l. i 8 l. (miesiące 72 i 96) w danych formularza Startu i w zapisanej wizycie.
const pomiaryKursu = (frame, id, visitId) => frame.evaluate(async ({ id, visitId }) => {
  const kurs = p => [...((p && p.intake && p.intake.history) || []), ...((p && p.advanced?.data?.measurements) || []), ...((p && p.growthBasic?.data?.measurements) || [])]
    .filter(r => [72, 96].includes(Math.round(Number(r.ageMonths)))).map(r => [Math.round(Number(r.ageMonths)), Number(r.height)]);
  const row = (await window.VildaVault.getPatientVisits(id)).find(r => r.visitId === visitId);
  return { formularz: kurs(window.VildaDataImportExport.captureCurrentUserDataReadOnly()), wizyta: kurs(row?.payload) };
}, { id, visitId });
async function pasekUsuniecia(frame, lata) {
  const dialog = await openEdit(frame, await idWieku(frame, lata));
  await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź usunięcie' });
  await expect(bar).toBeVisible();
  return { dialog, bar };
}

test('5D 4: kurs dodany w tej wizycie — „Usuń punkt” na Włączeniu usuwa cały kurs bez przyczyny i notatki; „Nie usuwaj” nic nie zmienia; po „Zakończ wizytę” bez zmian', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Kurs-Pomylkowy' });
  const visitId = await newVisit(frame, id);
  await dodajKurs(frame);
  await expect.poll(async () => (await pomiaryKursu(frame, id, visitId)).wizyta, { timeout: 20_000 }).toEqual(expect.arrayContaining([[72, 108], [96, 121]]));
  const { dialog, bar } = await pasekUsuniecia(frame, 6);
  await expect(bar).toHaveAccessibleDescription(/^Usunąć cały kurs leczenia 6 l\. 0 mies\. – 8 l\. 0 mies\.\? Tego punktu nie da się usunąć osobno — kurs zostałby bez „Włączenia leczenia”\. Wszystkie jego punkty dodano w tej wizycie, więc znikną z listy\. Kurs od 10 l\. 0 mies\. zostaje bez zmian\. Pomiary tych punktów znikną z historii pomiarów\.$/);
  expect(await listaKursu(bar)).toEqual(LISTA_KURSU);
  await expect(bar.locator('fieldset, input, textarea')).toHaveCount(0);
  await expect(bar.locator('.vpt-ghp-inv-buttons button')).toHaveText(['Nie usuwaj', 'Usuń cały kurs (2\u00a0punkty)']);
  const keep = bar.getByRole('button', { name: 'Nie usuwaj' });
  await expect(keep).toBeFocused();
  await keep.click();
  await expect(bar).toHaveCount(0);
  await expect(dialog).toBeVisible();
  expect(await working(frame)).toEqual(Z_KURSEM);

  await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
  await bar.getByRole('button', { name: /^Usuń cały kurs/ }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(frame.locator(BLOCK).locator('.vpt-ghp-status')).toHaveText(USUNIETO, { timeout: 20_000 });
  expect(await working(frame)).toEqual(OBECNY);
  await expect.poll(() => savedPoints(frame, id, visitId), { timeout: 20_000 }).toEqual([['start', 131], ['continue', 137]]);
  await expect.poll(() => pomiaryKursu(frame, id, visitId), { timeout: 15_000 }).toEqual({ formularz: [], wizyta: [] });

  await finishVisit(frame, id);
  expect(await savedPoints(frame, id, visitId)).toEqual([['start', 131], ['continue', 137]]);
  expect((await pomiaryKursu(frame, id, visitId)).wizyta).toEqual([]);
  await openTreatment(frame);
  await expect(frame.locator(`${BLOCK} tbody tr[data-gh-point-id]`)).toHaveCount(2);
  await expect(frame.locator(`${BLOCK} tbody tr.is-invalidated`)).toHaveCount(0);
  expect(await notatki(frame, id)).toBe(0);
  expect(errors).toEqual([]);
});

test('5D 4: „Usuń punkt” na Zakończeniu — ten sam pasek bez „Połącz kursy”; nieudany zapis listy zostawia oba punkty, ponowna próba usuwa kurs', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Kurs-Pomylkowy-Zakonczenie' });
  const visitId = await newVisit(frame, id);
  await dodajKurs(frame);
  const { dialog, bar } = await pasekUsuniecia(frame, 8);
  await expect(bar).toHaveAccessibleDescription(/ — kursy leczenia stałyby się sprzeczne\. Wszystkie punkty tego kursu dodano w tej wizycie, więc znikną z listy\./);
  expect(await listaKursu(bar)).toEqual(LISTA_KURSU);
  await expect(bar).not.toContainText('połącz kursy', { ignoreCase: true });
  // Fikcyjny błąd pamięci przeglądarki — tylko klucze listy GH.
  await frame.evaluate(() => {
    const P = window.VildaPersistence, st = P.getStorage(P.patientScopedStorageType ? P.patientScopedStorageType() : 'patient-scoped');
    const proto = Object.getPrototypeOf(st), orig = proto.setItem;
    window.__psuj = true;
    proto.setItem = function (k) {
      if (window.__psuj && String(k).indexOf('ghTherapyPoints') === 0) throw new Error('fikcyjny błąd zapisu (test)');
      return orig.apply(this, arguments);
    };
  });
  const confirm = bar.getByRole('button', { name: /^Usuń cały kurs/ });
  await confirm.click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie usunięto: przeglądarka nie zapisała listy punktów. Spróbuj ponownie.');
  await expect(bar).toBeVisible();
  await expect(confirm).toBeEnabled();
  expect(await working(frame)).toEqual(Z_KURSEM);
  await frame.evaluate(() => { window.__psuj = false; });
  await confirm.click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(frame.locator(BLOCK).locator('.vpt-ghp-status')).toHaveText(USUNIETO, { timeout: 20_000 });
  expect(await working(frame)).toEqual(OBECNY);
  await expect.poll(() => savedPoints(frame, id, visitId), { timeout: 20_000 }).toEqual([['start', 131], ['continue', 137]]);
  expect(await notatki(frame, id)).toBe(0);
});

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.describe('telefon', () => {
  test.use({ ...iphone });

});
