// P-GH-UNIEWAZNIENIE (krok 3, R-02; decyzje właściciela 2026-12-08, makieta U1–U6, T1–T3): w otwartej wizycie punkt leczenia
// GH z wcześniejszej wizyty unieważnia się w Karcie pacjenta z wymaganą przyczyną zamiast usuwać. Najpierw jedna notatka
// w Notatkach (kategoria „Leczenie”, tylko do odczytu, ponowienie bez drugiej notatki), potem lista robocza i zapis wizyty.
// Punkt zostaje na liście przekreślony ze znaczkiem „Unieważniony”. Punkt dodany w tej wizycie usuwa się jak dotąd.
// „Dodaj punkt wsteczny” przy jedynym Włączeniu z miesiąca pomiaru wizyty — nieaktywny z dymkiem. Powody nieaktywnych
// przycisków bloku — w dymkach, bez notki. Telefon: pasek przyczyn w arkuszu. DocPro: gh-docpro-jedyny-punkt-wizyta.spec.mjs.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import {
  BLOCK,
  DIALOG,
  NATIVE,
  point,
  setup,
  newVisit,
  visitRow,
  finishVisit,
  openEdit,
  openTreatment,
  legendLayout
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-uw-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-uw-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-uw-3', 'continue', 11, 3, 33, 142, 1.0)];
const PRZYCZYNY = 'Przyczyna unieważnienia (wymagana)';
const notes = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
  .filter(note => String(note.id).startsWith('gh-uniewaznienie-'))
  .map(note => ({ id: note.id, category: note.category, title: note.title, body: note.body, visitContext: note.visitContext || null })), id);
const noteId = (visitId, pointId) => `gh-uniewaznienie-${String(visitId).replace(/[^A-Za-z0-9_.-]/g, '_')}-${pointId}`;
const invalidated = frame => frame.locator(`${BLOCK} tbody tr.is-invalidated`).evaluateAll(rows => rows.map(row => ({
  id: row.dataset.ghInvalidatedId, chip: row.querySelector('.vpt-ghp-chip')?.textContent || null,
  struck: row.querySelector('td') ? getComputedStyle(row.querySelector('td')).textDecorationLine : null,
  line: row.nextElementSibling?.matches('tr.vpt-ghp-uw2') ? row.nextElementSibling.innerText.replace(/\s+/g, ' ').trim() : null })));
const activeIds = frame => frame.locator(`${BLOCK} tbody tr[data-gh-point-id]`).evaluateAll(rows => rows.map(row => row.dataset.ghPointId));

async function invalidateBar(dialog) {
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Unieważnij punkt', 'Anuluj', 'Zapisz zmiany']);
  await dialog.getByRole('button', { name: 'Unieważnij punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź unieważnienie' });
  await expect(bar).toBeVisible();
  return bar;
}


test('nowa wizyta: „Unieważnij punkt” z przyczyną — odmowy pól, jedna notatka „Leczenie”, wizyta bez punktu, wiersz przekreślony; Notatki tylko do odczytu bez linii programu', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Uniewaznienie' });
  const visitId = await newVisit(frame, id);
  const block = frame.locator(BLOCK);
  const dialog = await openEdit(frame, 'fikc-uw-3');
  const bar = await invalidateBar(dialog);
  // U2: pytanie, skutek i 10 A (kopia pomiaru w danych otwartej wizyty zniknie z punktem — decyzja A).
  await expect(bar).toHaveAccessibleDescription('Unieważnić punkt „Kontynuacja leczenia”, 11 l. 3 mies.? Punkt zostanie na liście przekreślony '
    + 'i przestanie liczyć się do wskaźników — zostaną przeliczone. Przyczyna zapisze się w Notatkach. '
    + 'Pomiar 142,0 cm, 33,0 kg z 11 l. 3 mies. zniknie z historii pomiarów.');
  await expect(bar.getByRole('button', { name: 'Nie unieważniaj' })).toBeFocused();
  await expect(dialog.locator('.vpt-ghp-dbody')).toHaveAttribute('inert', '');
  const group = bar.getByRole('group', { name: PRZYCZYNY });
  await expect(group.getByRole('radio')).toHaveCount(3);
  for (const name of ['Wpis omyłkowy', 'Punkt zdublowany', 'Inna przyczyna']) await expect(group.getByRole('radio', { name })).not.toBeChecked();
  // K5-7: legenda „Przyczyna unieważnienia (wymagana)” nad pierwszą przyczyną, nie na niej.
  expect(await legendLayout(group)).toEqual({ position: 'static', overlap: false });
  await expect(bar.getByRole('textbox', { name: 'Opisz przyczynę' })).toBeHidden();

  // Escape wraca do stopki z fokusem na „Unieważnij punkt”; bez zapisu.
  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Unieważnij punkt' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Unieważnij punkt' }).click();

  // Bez przyczyny i „Inna przyczyna” bez opisu — odmowa w oknie, pasek zostaje, pole oznaczone i z fokusem.
  await bar.getByRole('button', { name: 'Unieważnij punkt' }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie unieważniono: wybierz przyczynę unieważnienia.');
  await expect(group.getByRole('radio', { name: 'Wpis omyłkowy' })).toBeFocused();
  await expect(group.getByRole('radio', { name: 'Wpis omyłkowy' })).toHaveAttribute('aria-invalid', 'true');
  await group.getByRole('radio', { name: 'Inna przyczyna' }).check();
  await expect(dialog.locator('.vpt-ghp-alert')).toBeHidden();
  const opis = bar.getByRole('textbox', { name: 'Opisz przyczynę' });
  await expect(opis).toBeVisible();
  await opis.fill('   ');
  await bar.getByRole('button', { name: 'Unieważnij punkt' }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie unieważniono: opisz przyczynę unieważnienia.');
  await expect(opis).toBeFocused();
  await expect(opis).toHaveAttribute('aria-invalid', 'true');
  expect(await notes(frame, id), 'odmowa pól nie zapisuje notatki').toEqual([]);

  await opis.fill('Dawki nie zmieniono');
  await bar.getByRole('button', { name: 'Unieważnij punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.map(p => p.id) ?? null, { timeout: 20_000 })
    .toEqual(['fikc-uw-1', 'fikc-uw-2']);
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Unieważniono punkt „Kontynuacja leczenia” (11 l. 3 mies.). '
    + 'Przyczyna zapisana w Notatkach. Wskaźniki przeliczone.');
  // Decyzja D: jedna notatka z id wizyty i punktu; bez kontekstu wizyty (decyzja C — Kosz wizyty jej nie zabiera).
  const saved = await notes(frame, id);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ id: noteId(visitId, 'fikc-uw-3'), category: 'treatment',
    title: 'Unieważniono punkt leczenia GH — 11 l. 3 mies.', visitContext: null });
  const lines = saved[0].body.split('\n');
  expect(lines.slice(0, 3)).toEqual([
    'Kontynuacja leczenia, 11 l. 3 mies.: Omnitrope 10 mg, 1,0 mg/d (0,030 mg/kg/d), program SNP; pomiar 142,0 cm · 33,0 kg.',
    'Przyczyna: Inna przyczyna — Dawki nie zmieniono.',
    'Unieważniono w wizycie 03.12.2026. Punkt nie liczy się do wskaźników leczenia; zostaje w zapisie wcześniejszej wizyty.']);
  expect(JSON.parse(lines[3])).toMatchObject({ vildaGhUniewaznienie: 1, visitId, pointId: 'fikc-uw-3', przyczyna: 'inna' });

  // U3: wiersz przekreślony w porządku wieku ze znaczkiem i drugą linią; metryka z liczbą unieważnionych.
  await expect.poll(() => invalidated(frame), { timeout: 15_000 }).toEqual([{ id: 'fikc-uw-3', chip: 'Unieważniony',
    struck: 'line-through', line: 'Unieważniono 03.12.2026 · Przyczyna: Dawki nie zmieniono · zobacz w Notatkach' }]);
  // Seria przebudów Karty po zapisie wizyty wyjmuje blok na chwilę z dokumentu — odczyty jednorazowe trafiałyby w tę chwilę.
  await expect.poll(() => activeIds(frame)).toEqual(['fikc-uw-2', 'fikc-uw-1']);
  await expect.poll(() => block.locator('tbody tr').evaluateAll(rows => rows.map(row => row.dataset.ghPointId || row.dataset.ghInvalidatedId
    || (row.matches('.vpt-ghp-uw2') ? 'linia' : '?')))).toEqual(['fikc-uw-3', 'linia', 'fikc-uw-2', 'fikc-uw-1']);
  // 4c-3 (decyzja 1): karta z listy roboczej ma zakładki, więc blok stoi w zakładce „Punkty leczenia” z widoczną linią
  // „N punktów leczenia · …” (decyzje 2026-12-09, Z6 p. 5); dotąd po unieważnieniu blok stał pod kaflami karty zapisanej.
  await expect(block.locator('.vpt-ghp-meta')).toContainText('2 punkty leczenia · 1 unieważniony · najnowsze na górze');
  // Unieważniony punkt nie ma „Edytuj”.
  await expect(block.locator('tr.is-invalidated [data-treatment-action="gh-edit"]')).toHaveCount(0);

  // Po „Zakończ wizytę” — ten sam stan; wiersz przekreślony zostaje w „Tylko odczyt” tej wizyty.
  await finishVisit(frame, id);
  expect((await visitRow(frame, id, visitId)).points.map(p => p.id)).toEqual(['fikc-uw-1', 'fikc-uw-2']);
  await openTreatment(frame);
  await expect.poll(() => invalidated(frame), { timeout: 15_000 }).toHaveLength(1);
  await expect(block.locator('tr.is-invalidated')).toBeVisible();
  expect(await notes(frame, id)).toHaveLength(1);

  // „zobacz w Notatkach” — karta notatki „Leczenie” tylko do odczytu, bez linii-znacznika.
  await block.getByRole('button', { name: 'zobacz w Notatkach' }).click();
  const card = frame.locator(`${NATIVE} .vilda-patient-note-card[data-note-id="${noteId(visitId, 'fikc-uw-3')}"]`);
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText('Unieważniono punkt leczenia GH — 11 l. 3 mies.');
  await expect(card).toContainText('Przyczyna: Inna przyczyna — Dawki nie zmieniono.');
  await expect(card).not.toContainText('vildaGhUniewaznienie');
  await expect(card.getByRole('button', { name: /^(Edytuj|Usuń)/ })).toHaveCount(0);
});

// Projekt WebKit z CI ma widok komputera — ten blok ustawia rozmiar i dotyk iPhone'a (bez zmiany przeglądarki).
const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.describe('telefon', () => {
  test.use({ ...iphone });
});
