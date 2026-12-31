// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA) w powłoce app.html: okno punktu leczenia w bloku „Punkty leczenia” Karty
// pacjenta na Starcie, gdy lekarz w trakcie okna otwiera innego pacjenta z wyszukiwarki w nagłówku powłoki.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import {
  DIALOG, point, setup, newVisit, visitRows, fill, openRetro, encounter
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(Number(process.env.GHP_TIMEOUT || 300_000));

const POINTS_A = [point('fikc-pow-a1', 'start', 9, 3, 26, 130, 0.8), point('fikc-pow-a2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-pow-a3', 'continue', 11, 3, 33, 142, 1.0)];
const POINTS_B = [point('fikc-pow-b1', 'start', 8, 2, 25, 128, 0.7)];
const SEARCH = 'Szukaj we wszystkich pacjentach i sprawach';

const currentPatient = frame => frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
// Wyszukiwarka w nagłówku powłoki: wynik „pacjent” → „Otwórz kartę pacjenta ↗” pokazuje kartę z wyników nad ramką Startu;
// pacjent Startu się nie zmienia.
async function cardFromSearch(page, name, target) {
  await page.locator('#vildaHeaderSearchBtn').click();
  await page.getByRole('searchbox', { name: SEARCH, exact: true }).fill(name);
  await page.locator(`[data-search-id="patient:${target}"]`).click();
  await page.getByRole('button', { name: 'Otwórz kartę pacjenta ↗', exact: true }).click();
  const card = page.locator('.vilda-auth-patient-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Fikcyjny ' + name);
  return card;
}
// Ramka Startu na wierzchu powłoki w środku swojej widocznej części (karta z wyszukiwarki ją zasłania).
const startOnTop = page => page.evaluate(() => {
  const f = document.querySelector('iframe.app-pane[title="Start"]'), r = f.getBoundingClientRect();
  return document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 1)) === f;
});

test('zmiana pacjenta z wyszukiwarki powłoki w trakcie okna: (a) nowa wizyta, okno punktu wstecznego po „Zapisz i dodaj kolejny”', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame: start, ids } = await setup(page, { points: POINTS_A, firstName: 'Szukaj-Pierwsza', shell: true,
    others: [{ firstName: 'Szukaj-Druga', sex: 'F', age: 11, height: 146, weight: 37, points: POINTS_B }] });
  const [idA, idB] = ids;
  const beforeA = await visitRows(start, idA), beforeB = await visitRows(start, idB);
  const visitId = await newVisit(start, idA);
  const dialog = await openRetro(start);
  await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(dialog.locator('.vpt-ghp-done')).toHaveText('Dodano: Kontynuacja leczenia, 8 l. 3 mies. Wpisz kolejny punkt.');
  await fill(dialog, { lata: '8', miesiace: '6', wzrost: '118,5', masa: '20,4', dawka: '0,5' });
  const card = await cardFromSearch(page, 'Szukaj-Druga', idB);
  expect(await startOnTop(page), 'karta z wyszukiwarki nad ramką Startu').toBe(false);
  // Dłużej niż limit gotowości aktora zapisu wizyty: karta z wyszukiwarki zostaje, nic się nie zapisuje.
  await page.waitForTimeout(9_000);
  await expect(card).toBeVisible();
  await expect(card).toContainText('Fikcyjny Szukaj-Druga');
  expect(await startOnTop(page)).toBe(false);
  expect(await currentPatient(start), 'Start zostaje przy swoim pacjencie').toBe(idA);
  expect((await encounter(start, idA)).visitId).toBe(visitId);
  expect(await visitRows(start, idA), 'kartoteka A bez zmian').toEqual(beforeA);
  expect(await visitRows(start, idB), 'kartoteka B bez zmian').toEqual(beforeB);
  // Okno Startu (pod kartą z wyszukiwarki) nadal ma wpisane wartości i swoją listę.
  expect(await start.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => String(p.id).startsWith('fikc-pow-a') ? p.id : 'nowy')))
    .toEqual(['fikc-pow-a1', 'fikc-pow-a2', 'fikc-pow-a3', 'nowy']);
  await expect(start.locator(DIALOG)).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
  // Powrót do Startu (karta z wyszukiwarki → wyszukiwarka → zamknięcie): zamknięcie okna zapisuje JEDNĄ wizytę kartoteki A
  // z punktem zapisanym przed wyszukiwaniem (niezapisany drugi punkt odrzucony); kartoteka B bez zmian.
  await card.getByRole('button', { name: '← Wróć do Szukaj', exact: true }).click();
  await page.locator('dialog.vb22-modal').getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
  await expect(page.locator('dialog.vb22-modal')).toHaveCount(0);
  await expect.poll(() => startOnTop(page)).toBe(true);
  expect(await currentPatient(start)).toBe(idA);
  await start.locator(DIALOG).getByRole('button', { name: 'Zamknij' }).first().click();
  await expect(start.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRows(start, idA)).find(row => row.visitId === visitId)?.points
    .map(p => String(p.id).startsWith('fikc-pow-a') ? p.id : [p.age, p.weight]) ?? null, { timeout: 20_000 })
    .toEqual(['fikc-pow-a1', 'fikc-pow-a2', 'fikc-pow-a3', [[8, 3], 20.1]]);
  expect(await visitRows(start, idB)).toEqual(beforeB);
  expect(await currentPatient(start)).toBe(idA);
});
