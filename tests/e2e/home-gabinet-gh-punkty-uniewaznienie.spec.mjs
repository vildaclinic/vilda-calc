// P-GH-UNIEWAZNIENIE (krok 3, R-02; decyzje właściciela 2026-12-08, makieta U1–U6, T1–T3): w otwartej wizycie punkt leczenia
// GH z wcześniejszej wizyty unieważnia się w Karcie pacjenta z wymaganą przyczyną zamiast usuwać. Najpierw jedna notatka
// w Notatkach (kategoria „Leczenie”, tylko do odczytu, ponowienie bez drugiej notatki), potem lista robocza i zapis wizyty.
// Punkt zostaje na liście przekreślony ze znaczkiem „Unieważniony”. Punkt dodany w tej wizycie usuwa się jak dotąd.
// „Dodaj punkt wsteczny” przy jedynym Włączeniu z miesiąca pomiaru wizyty — nieaktywny z dymkiem. Powody nieaktywnych
// przycisków bloku — w dymkach, bez notki. Telefon: pasek przyczyn w arkuszu. DocPro: gh-docpro-jedyny-punkt-wizyta.spec.mjs.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import {
  BLOCK, DIALOG, HEADER, NATIVE, point, setup, newVisit, encounter, visitRow, finishVisit, openEdit, openTreatment, quiet, measure,
  showGhBlock, legendLayout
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


// Przebudowa Karty (VildaHomePatient.refresh): czeka na nową Kartę z blokiem punktów. Blok zachowany przy przebudowie (F)
// jest tym samym elementem — znakiem końca przebudowy jest nowy element Karty.
async function rebuildCard(frame) {
  const card = await frame.locator('.vhome-native-patient-card').elementHandle();
  await frame.evaluate(() => window.VildaHomePatient.refresh());
  await frame.waitForFunction(old => {
    const next = document.querySelector('.vhome-native-patient-card');
    return !!next && next !== old && !old.isConnected && !!next.querySelector('[data-treatment-module="gh-igf"] .vpt-ghp');
  }, card);
  await card.dispose();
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

test('ponowienie po konflikcie: notatka tego unieważnienia z inną przyczyną już jest — odmowa „Wybierz tę samą przyczynę.”; ta sama przyczyna zapisuje, nadal jedna notatka', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Uniewaznienie-Konflikt' });
  const visitId = await newVisit(frame, id);
  // Wcześniejsza próba tej wizyty (np. przerwana po zapisie notatki) — notatka z przyczyną „Punkt zdublowany”.
  const created = await frame.evaluate(async ({ patientId, visitId }) => {
    const M = window.VildaGhPunktyKarta.model, p = window.VildaGhPunkty.wczytaj().find(x => x.id === 'fikc-uw-2');
    const note = M.notatkaUniewaznienia(p, { ok: true, przyczyna: 'zdublowany', opis: '' }, { pid: patientId, visitId, dataISO: '2026-12-03' });
    return window.VildaVault.savePatientNoteOnce(note, { isCurrent: () => true });
  }, { patientId: id, visitId });
  expect(created).toMatchObject({ saved: true, reused: false });
  const dialog = await openEdit(frame, 'fikc-uw-2');
  const bar = await invalidateBar(dialog);
  const group = bar.getByRole('group', { name: PRZYCZYNY });
  await group.getByRole('radio', { name: 'Wpis omyłkowy' }).check();
  await bar.getByRole('button', { name: 'Unieważnij punkt' }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie unieważniono: w tej wizycie zapisano już unieważnienie tego punktu '
    + 'z inną przyczyną — jest w Notatkach. Wybierz tę samą przyczynę.');
  await expect(group.getByRole('radio', { name: 'Wpis omyłkowy' })).toHaveAttribute('aria-invalid', 'true');
  expect((await visitRow(frame, id, visitId))?.points?.map(p => p.id) ?? ['fikc-uw-1', 'fikc-uw-2', 'fikc-uw-3'])
    .toContain('fikc-uw-2');
  await group.getByRole('radio', { name: 'Punkt zdublowany' }).check();
  await bar.getByRole('button', { name: 'Unieważnij punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.map(p => p.id) ?? null, { timeout: 20_000 })
    .toEqual(['fikc-uw-1', 'fikc-uw-3']);
  const saved = await notes(frame, id);
  expect(saved.map(n => n.id)).toEqual([noteId(visitId, 'fikc-uw-2')]);
  expect(saved[0].body.split('\n')[1]).toBe('Przyczyna: Punkt zdublowany.');
  await expect.poll(() => invalidated(frame), { timeout: 15_000 }).toEqual([{ id: 'fikc-uw-2', chip: 'Unieważniony',
    struck: 'line-through', line: 'Unieważniono 03.12.2026 · Przyczyna: Punkt zdublowany · zobacz w Notatkach' }]);
});

test('reguła kursów przed paskiem; punkt dodany w tej wizycie — „Usuń punkt” jak dotąd; jedyne Włączenie z miesiąca pomiaru — „Dodaj punkt wsteczny” nieaktywny z dymkiem; „Ta wizyta ma już punkt…” w dymku', async ({ page }) => {
  const { frame, id } = await setup(page, { points: [], firstName: 'Uniewaznienie-Kurs' });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '160.4', '47.6');
  await quiet(frame, id);
  const visitId = (await encounter(frame, id)).visitId;
  // Pacjent bez punktów: Leczenie → GH → „Włącz leczenie z tej wizyty” → jedyny punkt to Włączenie z miesiąca pomiaru.
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await frame.locator(`${NATIVE} [data-treatment-root] [data-treatment-action="new-therapy"]`).click();
  await frame.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  const block = frame.locator(BLOCK);
  await block.getByRole('button', { name: 'Włącz leczenie z tej wizyty' }).click();
  let dialog = frame.locator(DIALOG);
  await dialog.getByLabel('Dawka podawana (mg/dobę)').pressSequentially('0,7');
  await dialog.getByRole('button', { name: 'Zapisz Włączenie', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(1);

  // Blokada punktu wstecznego (prośba właściciela 2026-12-08, wariant węższy): aria-disabled, powód tylko w dymku.
  const retro = block.getByRole('button', { name: 'Dodaj punkt wsteczny' });
  const RETRO = 'Punkt wsteczny byłby przed Włączeniem leczenia. Jeśli leczenie zaczęło się wcześniej, zmień ten punkt na '
    + 'Kontynuację przez „Edytuj” i dodaj wcześniejsze Włączenie.';
  await expect(retro).toHaveAttribute('aria-disabled', 'true');
  await expect(retro).toHaveAccessibleDescription(RETRO);
  const retroTip = block.locator('.vpt-ghp-tipwrap[data-gh-tip="wsteczny"] .vpt-ghp-tip');
  await expect(retroTip).toBeHidden();
  await retro.hover();
  await expect(retroTip).toBeVisible();
  await expect(retroTip).toHaveText(RETRO);
  await page.mouse.move(0, 0);
  await expect(retroTip).toBeHidden();
  await retro.focus();
  await expect(retroTip).toBeVisible();
  // Przebudowa Karty z fokusem na nieaktywnym przycisku (np. po zapisie wizyty albo synchronizacji): blok przechodzi do nowej
  // Karty tym samym elementem (F, decyzje właściciela 2026-12-10), fokus zostaje na przycisku, dymek z powodem — też (nie
  // fokus zapasowy na statusie albo nagłówku).
  const before = await block.elementHandle();
  await rebuildCard(frame);
  expect(await before.evaluate(node => node.isConnected
    && node === document.querySelector('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vpt-ghp'))).toBe(true);
  await expect(retro).toBeFocused();
  await expect(retroTip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(retroTip).toBeHidden();
  await retro.click({ force: true });
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(retroTip).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(retroTip).toBeHidden();
  // „Dodaj punkt z tej wizyty” — miesiąc zajęty: powód T1 w dymku, bez notki pod przyciskami.
  const main = block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(main).toHaveAttribute('aria-disabled', 'true');
  await expect(main).toHaveAccessibleDescription('Ta wizyta ma już punkt leczenia — popraw go przez „Edytuj”.');
  await expect(block.locator('.vpt-ghp-note')).toHaveCount(0);

  // Punkt dodany w tej wizycie: „Usuń punkt” (nie „Unieważnij”), bez notatki.
  const added = (await visitRow(frame, id, visitId)).points[0].id;
  dialog = await openEdit(frame, added);
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Usuń punkt', 'Anuluj', 'Zapisz zmiany']);
  await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
  await dialog.getByRole('alertdialog', { name: 'Potwierdź usunięcie' }).getByRole('button', { name: 'Usuń punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? null, { timeout: 20_000 }).toBe(0);
  expect(await notes(frame, id)).toEqual([]);
});

test('jedyne Włączenie kursu z innymi punktami — „Nie unieważniono: …” przed paskiem; Włączenie z wcześniejszego miesiąca nie blokuje punktu wstecznego', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS.slice(0, 2), firstName: 'Uniewaznienie-Wlaczenie' });
  await newVisit(frame, id);
  const block = frame.locator(BLOCK);
  await expect(block.getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeEnabled();
  const dialog = await openEdit(frame, 'fikc-uw-1');
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Unieważnij punkt', 'Anuluj', 'Zapisz zmiany']);
  await dialog.getByRole('button', { name: 'Unieważnij punkt' }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie unieważniono: to jedyne „Włączenie leczenia” kursu, który ma inne '
    + 'punkty. Popraw je w edycji albo najpierw unieważnij pozostałe punkty kursu.');
  await expect(dialog.getByRole('alertdialog')).toHaveCount(0);
  expect(await notes(frame, id)).toEqual([]);
});

// Ślady unieważnień przy przebudowach Karty: notatki od nowa przy każdej, wszystkie wizyty pacjenta (pełny odczyt sejfu) —
// raz na otwartą wizytę. Odczyt wizyt przy każdej przebudowie wydłużał serię przebudów po zapisie wizyty na wolnym
// urządzeniu i komunikat zapisu docierał do czytnika drugi raz (CI, home-gabinet-gh-punkty.spec.mjs).
test('przebudowy Karty w tej samej wizycie: ślady unieważnień czytają notatki od nowa, wizyt pacjenta nie', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Uniewaznienie-Odczyt' });
  await newVisit(frame, id);
  await quiet(frame, id);
  // Odczyty sejfu wywołane z modułu bloku (stos wywołania).
  await frame.evaluate(() => {
    const vault = window.VildaVault, log = window.__ghpOdczyty = [];
    for (const name of ['getPatientVisits', 'listPatientNotesForPatient']) {
      const original = vault[name];
      vault[name] = function (...args) {
        if ((new Error().stack || '').includes('vilda_gh_punkty_karta.js')) log.push(name);
        return original.apply(this, args);
      };
    }
  });
  const reads = async name => (await frame.evaluate(() => window.__ghpOdczyty.slice())).filter(entry => entry === name).length;
  const REBUILDS = 3;
  for (let i = 0; i < REBUILDS; i += 1) {
    await rebuildCard(frame);
    await quiet(frame, id);
  }
  // Odczyty w drodze kończą się: liczba stała przez sekundę.
  let last = -1;
  await expect.poll(async () => {
    const count = (await frame.evaluate(() => window.__ghpOdczyty.length));
    const stable = count === last;
    last = count;
    return stable;
  }, { intervals: [1000], timeout: 20_000 }).toBe(true);
  expect(await reads('listPatientNotesForPatient'), 'notatki unieważnień od nowa przy każdej przebudowie').toBeGreaterThanOrEqual(REBUILDS);
  // W otwartej wizycie blok nie czyta wizyt przy przebudowie (najnowsza wersja — odswiezNajnowsza — tylko w „Tylko odczyt”).
  expect(await reads('getPatientVisits'), 'bez odczytu wszystkich wizyt dla śladów').toBe(0);
  // Okno edycji nadal rozpoznaje punkt z wcześniejszej wizyty.
  const dialog = await openEdit(frame, 'fikc-uw-3');
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Unieważnij punkt', 'Anuluj', 'Zapisz zmiany']);
});

// Projekt WebKit z CI ma widok komputera — ten blok ustawia rozmiar i dotyk iPhone'a (bez zmiany przeglądarki).
const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.describe('telefon', () => {
  test.use({ ...iphone });
  test('telefon: pasek unieważnienia w arkuszu — pytanie nad przyczynami w jednej kolumnie i parą „Nie unieważniaj | Unieważnij punkt”, cele dotyku ≥ 44 px, bez przewijania w bok; wiersz przekreślony w dwóch liniach', async ({ page }) => {
    const { frame, id } = await setup(page, { points: POINTS, firstName: 'Uniewaznienie-Telefon', shell: true });
    await openVisitAnalysis(frame, 'new');
    await quiet(frame, id);
    await measure(frame, '160.4', '47.6');
    await quiet(frame, id);
    const visitId = (await encounter(frame, id)).visitId;
    await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
    await expect(frame.locator(NATIVE)).toBeVisible();
    await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
    // Od zakładek karty GH (P-GH-WYDANIE-KARTA, decyzje 2026-12-09) blok punktów jest w zakładce „Punkty leczenia”.
    await showGhBlock(frame, 'Punkty leczenia');
    const block = frame.locator(BLOCK);
    await expect(block).toHaveAttribute('data-gh-points', 'wizyta');
    await block.locator('tbody tr[data-gh-point-id="fikc-uw-3"] .vpt-ghp-edit').click();
    const dialog = frame.locator(DIALOG);
    await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'edycja');
    const bar = await invalidateBar(dialog);
    const layout = await bar.evaluate(node => {
      const box = x => { const r = x.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), w: r.width, h: r.height }; };
      return { text: box(node.querySelector('.vpt-ghp-inv-text')), effect: node.querySelector('.vpt-ghp-inv-effect').innerText,
        legend: node.querySelector('legend').innerText, reasons: [...node.querySelectorAll('.vpt-ghp-reason')].map(box),
        buttons: [...node.querySelectorAll('.vpt-ghp-inv-buttons button')].map(x => ({ text: x.innerText, ...box(x) })) };
    });
    expect(layout.effect).toBe('Zostanie na liście przekreślony i przestanie liczyć się do wskaźników. Przyczyna zapisze się w Notatkach. '
      + 'Pomiar 142,0 cm, 33,0 kg z 11 l. 3 mies. zniknie z historii pomiarów.');
    expect(layout.legend).toBe('Przyczyna (wymagana)');
    expect(await legendLayout(bar.getByRole('group', { name: 'Przyczyna (wymagana)' }))).toEqual({ position: 'static', overlap: false });
    expect(layout.reasons).toHaveLength(3);
    expect(layout.reasons[0].top).toBeGreaterThan(layout.text.top);
    expect(layout.reasons[1].top).toBeGreaterThan(layout.reasons[0].top);
    expect(layout.reasons[2].top).toBeGreaterThan(layout.reasons[1].top);
    expect(layout.buttons.map(b => b.text)).toEqual(['Nie unieważniaj', 'Unieważnij punkt']);
    expect(layout.buttons[0].top).toBeGreaterThan(layout.reasons[2].top);
    expect(layout.buttons[0].top).toBe(layout.buttons[1].top);
    for (const target of [...layout.reasons, ...layout.buttons]) expect(Math.min(target.w, target.h)).toBeGreaterThanOrEqual(43.5);
    expect(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await bar.getByRole('radio', { name: 'Wpis omyłkowy' }).check();
    await bar.getByRole('button', { name: 'Unieważnij punkt' }).click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.map(p => p.id) ?? null, { timeout: 20_000 })
      .toEqual(['fikc-uw-1', 'fikc-uw-2']);
    await expect.poll(() => invalidated(frame), { timeout: 15_000 }).toEqual([{ id: 'fikc-uw-3', chip: 'Unieważniony',
      struck: 'line-through', line: '03.12.2026 · Wpis omyłkowy · zobacz w Notatkach' }]);
    expect(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await notes(frame, id)).toHaveLength(1);
  });
});
