// Decyzje właściciela O 1–8 (2026-12-12; makieta etapu 4c, plansze O1–O4), po uwadze z przeglądu: w unieważnieniu punktu,
// „Połącz punkty”, „Unieważnij cały kurs” i „Połącz kursy” notatka o unieważnieniu zapisuje się PRZED listą punktów
// (decyzja D). Gdy zapis listy się nie uda, Karta od razu usuwa notatki zapisane w tej próbie — Notatki i lista mówią to
// samo. Test odbiorowy (O 8) dla każdego działania: nieudany zapis (przeglądarka nie zapisuje listy punktów) → ponowne
// otwarcie okna → ponowienie z inną przyczyną (inny wybór), które też się nie udaje → ponowienie z pierwszą przyczyną, które
// się udaje → „Zakończ wizytę” i ponowne otwarcie strony. Ani fałszywego unieważnienia, ani podwójnej notatki.
// O 3–4: gdy usunięcie notatki też się nie uda — tekst „…została w Notatkach. Ponów unieważnienie z tą samą przyczyną.”,
// a w Notatkach bursztynowa linia przy notatce punktu, który jest na liście. Wszystkie osoby i punkty są fikcyjne; sejf
// efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { readyForPatient } from '../support/centile-live-fixture.mjs';
import { BLOCK, DIALOG, point, setup, newVisit, visitRow, finishVisit, openEdit, openTreatment, quiet } from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-12T10:00:00Z' });
test.setTimeout(300_000);

const PRZYCZYNY = 'Przyczyna unieważnienia (wymagana)';
const NIE_UNIEWAZNIONO = 'Nie unieważniono: przeglądarka nie zapisała listy punktów. Notatki bez zmian. Spróbuj ponownie.';
const NIE_POLACZONO = 'Nie połączono: przeglądarka nie zapisała listy punktów. Notatki bez zmian. Spróbuj ponownie.';
const PREFIKS = 'gh-uniewaznienie-';
const noteId = (visitId, pointId) => `${PREFIKS}${String(visitId).replace(/[^A-Za-z0-9_.-]/g, '_')}-${pointId}`;
// Notatki o unieważnieniu w sejfie: identyfikator bez przyrostka ponowienia (~pN) i przyczyna z drugiej linii treści.
const notes = (page, id) => page.evaluate(async ({ patientId, prefiks }) => (await window.VildaVault.listPatientNotesForPatient(patientId))
  .filter(note => String(note.id).startsWith(prefiks))
  .map(note => ({ id: String(note.id).replace(/~p\d+$/, ''), reason: String(note.body || '').split('\n')[1] || '' }))
  .sort((a, b) => a.id.localeCompare(b.id)), { patientId: id, prefiks: PREFIKS });
const working = page => page.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => [p.id, p.type]));
const savedTypes = async (page, id, visitId) => ((await visitRow(page, id, visitId))?.points || []).map(p => [p.id, p.type]);
const invalidatedIds = page => page.locator(`${BLOCK} tbody tr.is-invalidated`).evaluateAll(rows => rows.map(row => row.dataset.ghInvalidatedId).sort());
const activeIds = page => page.locator(`${BLOCK} tbody tr[data-gh-point-id]`).evaluateAll(rows => rows.map(row => row.dataset.ghPointId).sort());

// Przeglądarka nie zapisuje listy punktów leczenia (fikcyjny błąd pamięci strony — tylko klucze listy GH).
const psuj = page => page.evaluate(() => {
  if (!window.__ghpPsuj) {
    const P = window.VildaPersistence;
    const st = P.getStorage(P.patientScopedStorageType ? P.patientScopedStorageType() : 'patient-scoped');
    const proto = Object.getPrototypeOf(st), orig = proto.setItem;
    window.__ghpPsuj = { aktywne: false };
    proto.setItem = function (k, v) {
      if (window.__ghpPsuj.aktywne && String(k).indexOf('ghTherapyPoints') === 0) throw new Error('fikcyjny błąd zapisu (test)');
      return orig.apply(this, arguments);
    };
  }
  window.__ghpPsuj.aktywne = true;
});
const napraw = page => page.evaluate(() => { if (window.__ghpPsuj) window.__ghpPsuj.aktywne = false; });

// Ponowne otwarcie okna: zamknięcie przyciskiem „Zamknij” w nagłówku okna (pasek kursu nie ma stopki okna).
async function zamknij(page, dialog) {
  await dialog.getByRole('button', { name: 'Zamknij', exact: true }).first().click();
  await expect(page.locator(DIALOG)).toHaveCount(0);
}
async function sprawdzPoPrzeladowaniu(page, id, visitId, oczekiwane) {
  await finishVisit(page, id);
  expect(await savedTypes(page, id, visitId)).toEqual(oczekiwane.zapisane);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(page, id);
  await quiet(page, id);
  expect(await savedTypes(page, id, visitId)).toEqual(oczekiwane.zapisane);
  await openTreatment(page);
  // Po ponownym otwarciu strony lista pokazuje najnowsze punkty; „Pokaż wszystkie …” odsłania starsze.
  const wszystkie = page.locator(BLOCK).getByRole('button', { name: /^Pokaż wszystkie/ });
  if (await wszystkie.isVisible()) await wszystkie.click();
  await expect.poll(() => invalidatedIds(page), { timeout: 20_000 }).toEqual(oczekiwane.uniewaznione);
  await expect.poll(() => activeIds(page)).toEqual(oczekiwane.aktywne);
  expect(await notes(page, id)).toEqual(oczekiwane.notatki);
}

// Unieważnienie punktu: Kontynuacja 11 l. 3 mies. z wcześniejszej wizyty.
const UW = [point('fikc-o8-w9', 'start', 9, 3, 26, 130, 0.8), point('fikc-o8-k10', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-o8-k11', 'continue', 11, 3, 33, 142, 1.0)];
async function uniewaznijPunkt(page, przyczyna) {
  const dialog = await openEdit(page, 'fikc-o8-k11');
  await dialog.getByRole('button', { name: 'Unieważnij punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź unieważnienie' });
  await bar.getByRole('group', { name: PRZYCZYNY }).getByRole('radio', { name: przyczyna }).check();
  await bar.getByRole('button', { name: 'Unieważnij punkt' }).click();
  return dialog;
}

test('O 8 — „Unieważnij punkt”: nieudany zapis listy cofa notatkę; ponowienie z inną przyczyną (też nieudane) i z pierwszą — jedna notatka; po „Zakończ wizytę” i ponownym otwarciu strony bez zmian', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.accept());
  const { id } = await setup(page, { points: UW, firstName: 'Cofniecie-Uw' });
  const visitId = await newVisit(page, id);
  const przed = UW.map(p => [p.id, p.type]);

  await psuj(page);
  let dialog = await uniewaznijPunkt(page, 'Wpis omyłkowy');
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(NIE_UNIEWAZNIONO, { timeout: 20_000 });
  expect(await notes(page, id)).toEqual([]);
  expect(await working(page)).toEqual(przed);
  await zamknij(page, dialog);

  // Ponowne otwarcie okna, inna przyczyna — notatka poprzedniej próby nie blokuje (bez „konfliktu”), zapis znów się nie udaje.
  dialog = await uniewaznijPunkt(page, 'Punkt zdublowany');
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(NIE_UNIEWAZNIONO, { timeout: 20_000 });
  expect(await notes(page, id)).toEqual([]);
  await zamknij(page, dialog);

  await napraw(page);
  dialog = await uniewaznijPunkt(page, 'Wpis omyłkowy');
  await expect(page.locator(DIALOG)).toHaveCount(0, { timeout: 20_000 });
  await quiet(page, id);
  const po = przed.slice(0, 2);
  expect(await working(page)).toEqual(po);
  const notatki = [{ id: noteId(visitId, 'fikc-o8-k11'), reason: 'Przyczyna: Wpis omyłkowy.' }];
  expect(await notes(page, id)).toEqual(notatki);
  await expect.poll(() => invalidatedIds(page), { timeout: 15_000 }).toEqual(['fikc-o8-k11']);
  await expect.poll(() => savedTypes(page, id, visitId), { timeout: 20_000 }).toEqual(po);

  await sprawdzPoPrzeladowaniu(page, id, visitId, { zapisane: po, uniewaznione: ['fikc-o8-k11'],
    aktywne: ['fikc-o8-k10', 'fikc-o8-w9'], notatki });
  expect(errors).toEqual([]);
});

// „Połącz punkty”: Kontynuacja i Włączenie przy 10 l. 0 mies. (para zapisana w DocPro przed #1261).
const GEN = { drug: 'Genotropin 12 mg' }, OMN = { drug: 'Omnitrope 10 mg' };
const PARA = [point('fikc-o8-k8', 'continue', 8, 6, 23.0, 121.0, 0.6, GEN), point('fikc-o8-k', 'continue', 10, 0, 27.0, 130.0, 0.9, GEN),
  point('fikc-o8-w', 'start', 10, 0, 26.8, 129.6, 0.6, OMN)];
async function polaczPunkty(page, wybor) {
  await page.locator(BLOCK).getByRole('button', { name: 'Połącz punkty z 10 l. 0 mies.' }).click();
  const dialog = page.locator(DIALOG);
  await dialog.getByRole('group', { name: 'Którego punktu dane zostają? (wymagane)' }).getByRole('radio', { name: wybor }).check();
  await dialog.getByRole('button', { name: 'Połącz punkty' }).click();
  return dialog;
}

test('O 8 — „Połącz punkty”: nieudany zapis listy cofa notatkę; ponowienie z innym wyborem (też nieudane) i z pierwszym — jedna notatka; po „Zakończ wizytę” i ponownym otwarciu strony bez zmian', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.accept());
  const { id } = await setup(page, { points: PARA, firstName: 'Cofniecie-Lacz', age: 10, height: 133.0, weight: 28.5 });
  const visitId = await newVisit(page, id, '133.0', '28.5');
  const przed = PARA.map(p => [p.id, p.type]);

  await psuj(page);
  let dialog = await polaczPunkty(page, /^Włączenie leczenia/);
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(NIE_POLACZONO, { timeout: 20_000 });
  expect(await notes(page, id)).toEqual([]);
  expect(await working(page)).toEqual(przed);
  await zamknij(page, dialog);

  dialog = await polaczPunkty(page, /^Kontynuacja leczenia/);
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(NIE_POLACZONO, { timeout: 20_000 });
  expect(await notes(page, id)).toEqual([]);
  await zamknij(page, dialog);

  await napraw(page);
  await polaczPunkty(page, /^Włączenie leczenia/);
  await expect(page.locator(DIALOG)).toHaveCount(0, { timeout: 20_000 });
  await quiet(page, id);
  const po = [['fikc-o8-k8', 'continue'], ['fikc-o8-w', 'start']];
  expect(await working(page)).toEqual(po);
  const notatki = [{ id: noteId(visitId, 'fikc-o8-k'), reason: 'Przyczyna: Punkt zdublowany.' }];
  expect(await notes(page, id)).toEqual(notatki);
  await expect.poll(() => invalidatedIds(page), { timeout: 15_000 }).toEqual(['fikc-o8-k']);
  await expect.poll(() => savedTypes(page, id, visitId), { timeout: 20_000 }).toEqual(po);

  await sprawdzPoPrzeladowaniu(page, id, visitId, { zapisane: po, uniewaznione: ['fikc-o8-k'], aktywne: ['fikc-o8-k8', 'fikc-o8-w'],
    notatki });
  expect(errors).toEqual([]);
});

// Kursy (makieta K5-3, K5-4): kurs 1 — 7 l. 0 mies. – 9 l. 0 mies.; kurs 2 — od 10 l. 0 mies.
const KURSY = [point('fikc-o8-w7', 'start', 7, 0, 21, 115, 0.6), point('fikc-o8-k8b', 'continue', 8, 0, 23, 121, 0.7),
  point('fikc-o8-z9', 'end', 9, 0, 25, 126, 0.7), point('fikc-o8-w10', 'start', 10, 0, 28, 131, 0.8),
  point('fikc-o8-k11b', 'continue', 11, 0, 31, 137, 0.9)];
const KURS1 = ['fikc-o8-w7', 'fikc-o8-k8b', 'fikc-o8-z9'];
async function calyKurs(page, przyczyna) {
  const dialog = await openEdit(page, 'fikc-o8-w7');
  await dialog.getByRole('button', { name: 'Unieważnij punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź unieważnienie' });
  await bar.getByRole('group', { name: PRZYCZYNY }).getByRole('radio', { name: przyczyna }).check();
  await bar.getByRole('button', { name: 'Unieważnij cały kurs (3 punkty)' }).click();
  return dialog;
}

test('O 8 — „Unieważnij cały kurs”: nieudany zapis listy cofa trzy notatki; ponowienie z inną przyczyną (też nieudane) i z pierwszą — trzy notatki; po „Zakończ wizytę” i ponownym otwarciu strony bez zmian', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.accept());
  const { id } = await setup(page, { points: KURSY, firstName: 'Cofniecie-Kurs' });
  const visitId = await newVisit(page, id);
  const przed = KURSY.map(p => [p.id, p.type]);

  await psuj(page);
  let dialog = await calyKurs(page, 'Wpis omyłkowy');
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(NIE_UNIEWAZNIONO, { timeout: 20_000 });
  expect(await notes(page, id)).toEqual([]);
  expect(await working(page)).toEqual(przed);
  await zamknij(page, dialog);

  dialog = await calyKurs(page, 'Punkt zdublowany');
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(NIE_UNIEWAZNIONO, { timeout: 20_000 });
  expect(await notes(page, id)).toEqual([]);
  await zamknij(page, dialog);

  await napraw(page);
  await calyKurs(page, 'Wpis omyłkowy');
  await expect(page.locator(DIALOG)).toHaveCount(0, { timeout: 20_000 });
  await quiet(page, id);
  const po = [['fikc-o8-w10', 'start'], ['fikc-o8-k11b', 'continue']];
  expect(await working(page)).toEqual(po);
  const notatki = KURS1.map(p => ({ id: noteId(visitId, p), reason: 'Przyczyna: Wpis omyłkowy.' })).sort((a, b) => a.id.localeCompare(b.id));
  expect(await notes(page, id)).toEqual(notatki);
  await expect.poll(() => invalidatedIds(page), { timeout: 15_000 }).toEqual([...KURS1].sort());
  await expect.poll(() => savedTypes(page, id, visitId), { timeout: 20_000 }).toEqual(po);

  await sprawdzPoPrzeladowaniu(page, id, visitId, { zapisane: po, uniewaznione: [...KURS1].sort(),
    aktywne: ['fikc-o8-k11b', 'fikc-o8-w10'], notatki });
  expect(errors).toEqual([]);
});

async function polaczKursy(page, przyczyna) {
  const dialog = await openEdit(page, 'fikc-o8-z9');
  await dialog.getByRole('button', { name: 'Unieważnij punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź unieważnienie' });
  await bar.getByRole('group', { name: 'Wybierz, co się stało:' }).getByRole('radio', { name: /^Przerwy w leczeniu nie było — połącz kursy/ }).check();
  await bar.getByRole('group', { name: PRZYCZYNY }).getByRole('radio', { name: przyczyna }).check();
  await bar.getByRole('button', { name: 'Połącz kursy' }).click();
  return dialog;
}

test('O 8 — „Połącz kursy”: nieudany zapis listy cofa notatkę; ponowienie z inną przyczyną (też nieudane) i z pierwszą — jedna notatka; po „Zakończ wizytę” i ponownym otwarciu strony bez zmian', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.accept());
  const { id } = await setup(page, { points: KURSY, firstName: 'Cofniecie-Kursy' });
  const visitId = await newVisit(page, id);
  const przed = KURSY.map(p => [p.id, p.type]);

  await psuj(page);
  let dialog = await polaczKursy(page, 'Punkt zdublowany');
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(NIE_POLACZONO, { timeout: 20_000 });
  expect(await notes(page, id)).toEqual([]);
  expect(await working(page)).toEqual(przed);
  await zamknij(page, dialog);

  dialog = await polaczKursy(page, 'Wpis omyłkowy');
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(NIE_POLACZONO, { timeout: 20_000 });
  expect(await notes(page, id)).toEqual([]);
  await zamknij(page, dialog);

  await napraw(page);
  await polaczKursy(page, 'Punkt zdublowany');
  await expect(page.locator(DIALOG)).toHaveCount(0, { timeout: 20_000 });
  await quiet(page, id);
  const po = [['fikc-o8-w7', 'start'], ['fikc-o8-k8b', 'continue'], ['fikc-o8-w10', 'continue'], ['fikc-o8-k11b', 'continue']];
  expect(await working(page)).toEqual(po);
  const notatki = [{ id: noteId(visitId, 'fikc-o8-z9'), reason: 'Przyczyna: Punkt zdublowany.' }];
  expect(await notes(page, id)).toEqual(notatki);
  await expect.poll(() => invalidatedIds(page), { timeout: 15_000 }).toEqual(['fikc-o8-z9']);
  await expect.poll(() => savedTypes(page, id, visitId), { timeout: 20_000 }).toEqual(po);

  await sprawdzPoPrzeladowaniu(page, id, visitId, { zapisane: po, uniewaznione: ['fikc-o8-z9'],
    aktywne: ['fikc-o8-k11b', 'fikc-o8-k8b', 'fikc-o8-w10', 'fikc-o8-w7'].sort(), notatki });
  expect(errors).toEqual([]);
});

// O 3–4: usunięcie notatki też się nie udaje (sejf odmawia) — notatka zostaje, tekst mówi, co zrobić; w Notatkach linia
// „to unieważnienie nie obowiązuje”, bo punkt jest na liście. Ponowienie z tą samą przyczyną używa tej samej notatki (bez
// drugiego wpisu), a linia znika.
const LINIA = 'Ten punkt jest na liście punktów leczenia — to unieważnienie nie obowiązuje.';
test('O 3–4 — usunięcie notatki też się nie udaje: tekst „…została w Notatkach. Ponów unieważnienie z tą samą przyczyną.”, linia w Notatkach; ponowienie z tą samą przyczyną — jedna notatka, linia znika', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.accept());
  const { id } = await setup(page, { points: UW, firstName: 'Cofniecie-Zostala' });
  const visitId = await newVisit(page, id);

  await psuj(page);
  await page.evaluate(() => {
    const V = window.VildaVault;
    window.__ghpUsuwanie = V.removeExistingPatientNote;
    V.removeExistingPatientNote = async () => ({ removed: false, reason: 'conflict' });
  });
  const dialog = await uniewaznijPunkt(page, 'Wpis omyłkowy');
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie unieważniono: przeglądarka nie zapisała listy punktów, a notatka '
    + 'o unieważnieniu została w Notatkach. Ponów unieważnienie z tą samą przyczyną.', { timeout: 20_000 });
  const notatki = [{ id: noteId(visitId, 'fikc-o8-k11'), reason: 'Przyczyna: Wpis omyłkowy.' }];
  expect(await notes(page, id)).toEqual(notatki);
  expect(await working(page)).toEqual(UW.map(p => [p.id, p.type]));
  await page.evaluate(() => { window.VildaVault.removeExistingPatientNote = window.__ghpUsuwanie; });
  await napraw(page);
  await zamknij(page, dialog);

  // Notatki: notatka punktu, który jest na liście — bursztynowa linia.
  await page.evaluate(() => window.VildaHomeGabinet.openOverview('notes'));
  const linia = page.locator('.vilda-gh-uniew-nieobow');
  await expect(linia).toBeVisible({ timeout: 20_000 });
  await expect(linia).toHaveText(LINIA);

  await openTreatment(page);
  await uniewaznijPunkt(page, 'Wpis omyłkowy');
  await expect(page.locator(DIALOG)).toHaveCount(0, { timeout: 20_000 });
  await quiet(page, id);
  expect(await notes(page, id)).toEqual(notatki);
  await expect.poll(() => invalidatedIds(page), { timeout: 15_000 }).toEqual(['fikc-o8-k11']);
  await page.evaluate(() => window.VildaHomeGabinet.openOverview('notes'));
  await expect(page.locator('.vilda-gh-uniew-nieobow:visible')).toHaveCount(0);
  expect(errors).toEqual([]);
});
