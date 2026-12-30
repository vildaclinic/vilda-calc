// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA): edycja i usuwanie punktu leczenia z bloku „Punkty leczenia” Karty
// pacjenta w Gabinecie, kanał „wizyta” (otwarta wizyta nowa albo edycja najnowszej: lista robocza i jeden zapis wizyty po
// zamknięciu okna). Makieta R10 (okno edycji: wszystkie pola), R11 (potwierdzenie usunięcia w miejscu stopki), stany raty 3:
// Q8 i stan 10 → 13, edycja starszej wizyty (T4), powtórzony identyfikator (T8), ostatni punkt w otwartej wizycie (C3),
// zmiana punktu w innym miejscu (T17), rejestr własnych zmian (bez stanu 6), porównanie zapisanej wizyty z listą Karty,
// zmiana pacjenta w trakcie okna i po jego zamknięciu („Zapisz i wczytaj”, także z importem mostka GH wstrzymanym do zapisu
// w pytaniu o niezapisane dane). Wszystkie osoby i punkty leczenia są fikcyjne;
// sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import {
  BLOCK,
  DIALOG,
  GH,
  HEADER,
  NATIVE,
  point,
  setup,
  newVisit,
  editVisit,
  openTreatment,
  encounter,
  visitRows,
  visitRow,
  finishVisit,
  watchStates,
  seenStates,
  startDeliveryLog,
  deliveries,
  fill,
  fieldValues,
  openEdit,
  openRetro,
  working,
  quiet,
  measure,
  copies,
  rowIds,
  watchBlock,
  blockLog,
  poWyborzeOsoby
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-ed-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-ed-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-ed-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-ed-4', 'continue', 12, 3, 38, 149, 1.1)];
const editButton = (frame, pointId) => frame.locator(`${BLOCK} tbody tr[data-gh-point-id="${pointId}"] [data-treatment-action="gh-edit"]`);

test('zmiana preparatu w edycji dotyczy tylko wybranego punktu, pozostałe zachowują swój preparat', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS.slice(0, 3), firstName: 'Edycja-Preparat' });
  const visitId = await newVisit(frame, id);
  const drugs = frame.locator(`${BLOCK} tbody .vpt-ghp-c-preparat:visible`);
  const oldDrug = 'Omnitrope 10 mg', newDrug = 'Genotropin 5,3 mg';
  await expect(drugs).toHaveText([oldDrug, oldDrug, oldDrug]);
  const dialog = await openEdit(frame, 'fikc-ed-2');
  await fill(dialog, { preparat: newDrug, dawka: '0,9' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.map(p => p.drug), { timeout: 20_000 })
    .toEqual([oldDrug, newDrug, oldDrug]);
  await expect(drugs).toHaveText([oldDrug, newDrug, oldDrug]);
});

test('nowa wizyta: okno R10 z wartościami punktu; zmiana wieku, wzrostu, masy, rodzaju i programu → T9 raz, punkt w zapisanej wizycie, fokus na „Edytuj” tego punktu, bez stanu 6', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Edycja-Nowa' });
  const visitId = await newVisit(frame, id);
  await watchStates(frame);
  const dialog = await openEdit(frame, 'fikc-ed-4');
  // R10: nagłówek, pola wypełnione wartościami punktu, bez „Wybierz z historii pomiarów”, IGF-1 zwinięty (punkt bez wyniku).
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Edytuj punkt leczenia');
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText(/ · punkt z 12 l\. 3 mies\.$/, { useInnerText: true });
  await expect(dialog.getByRole('button', { name: 'Wybierz z historii pomiarów' })).toHaveCount(0);
  await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(['Pomiar', 'Leczenie']);
  expect(await fieldValues(dialog)).toEqual({ lata: '12', miesiace: '3', wzrost: '149,0', masa: '38,0', wiekKostny: '', typ: 'continue',
    program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '1,1', igf1: '', dniIgf: '' });
  expect(await dialog.getByLabel('Rodzaj punktu').locator('option').evaluateAll(list => list.map(o => [o.textContent, o.disabled])))
    .toEqual([['Włączenie leczenia', false], ['Kontynuacja leczenia', false], ['Zakończenie leczenia', false]]);
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Dla 38,0 kg to 0,029 mg/kg/d.');
  await expect(dialog.getByRole('button', { name: '+ Wynik IGF‑1 (opcjonalnie)' })).toHaveAttribute('aria-expanded', 'false');
  // Krok 3 (R-02): punkt z wcześniejszej wizyty (zapisany przed testem) — „Unieważnij punkt” w miejscu „Usuń punkt” (U1).
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Unieważnij punkt', 'Anuluj', 'Zapisz zmiany']);
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toBeFocused();
  expect(Math.round((await dialog.boundingBox()).width)).toBe(760);
  // „Unieważnij punkt” (dawniej „Usuń punkt”) po lewej, „Anuluj” i „Zapisz zmiany” po prawej (R10:112).
  const foot = await dialog.locator('.vpt-ghp-dfoot button').evaluateAll(list => list.map(b => Math.round(b.getBoundingClientRect().left)));
  expect(foot[1] - foot[0]).toBeGreaterThan(200);

  // Program: drugi program z danych (inny niż SNP) — preparat domyślny tego programu.
  // Preparat zostaje, gdy jest w preparatach nowego programu (jak rata 2), inaczej preparat domyślny programu.
  const other = await frame.evaluate(() => {
    const D = window.VildaGhProgramyDane, p = D.programy.find(x => x.kod !== 'SNP');
    const leki = window.VildaGhPunktZWiersza.preparatyProgramu(D, p.kod);
    return { kod: p.kod, lek: leki.includes('Omnitrope 10 mg') ? 'Omnitrope 10 mg' : p.preparatDomyslny };
  });
  await startDeliveryLog(frame);
  await fill(dialog, { lata: '12', miesiace: '6', wzrost: '150,5', masa: '38,6', typ: 'end', program: other.kod });
  await expect(dialog.getByLabel('Preparat', { exact: true })).toHaveValue(other.lek);
  await fill(dialog, { dawka: '1,2' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);

  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(4);
  const saved = (await visitRow(frame, id, visitId)).points;
  expect(saved.map(p => p.id)).toEqual(POINTS.map(p => p.id));
  expect(saved[3]).toMatchObject({ id: 'fikc-ed-4', type: 'end', age: [12, 6], height: 150.5, weight: 38.6, program: other.kod, drug: other.lek, doseAbs: 1.2 });
  expect(saved.slice(0, 3)).toEqual((await visitRows(frame, id)).find(row => row.visitId !== visitId).points.slice(0, 3));
  const message = `Zapisano zmiany punktu „Zakończenie leczenia” (12 l. 6 mies., 1,2 mg/d). Wskaźniki przeliczone.`;
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText(message);
  // Fokus zostaje w bloku: na statusie z wynikiem (komunikat dociera fokusem) albo na „Edytuj” tego samego punktu.
  await expect.poll(() => frame.evaluate(() => {
    const a = document.activeElement;
    return !!a.closest('.vhome-native-patient-card .vpt-ghp') && (a.matches('.vpt-ghp-status, [data-gh-points-focus]')
      || a.dataset.ghPointKey === '0:fikc-ed-4');
  }), { timeout: 10_000 }).toBe(true);
  await page.waitForTimeout(8_000);
  expect(await deliveries(frame, message), 'komunikat T9 dociera raz').toHaveLength(1);
  expect(await seenStates(frame)).not.toContain('6');
});

test('T17: punkt zmieniony w innym miejscu (jak DocPro w drugiej ramce) po otwarciu okna — odmowa, nic nie zapisano; Q8 pojawia się i znika, zmiana wieku punktu „ta wizyta” zwalnia miesiąc (stan 10 → 13)', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Edycja-Odcisk' });
  const visitId = await newVisit(frame, id);
  let dialog = await openEdit(frame, 'fikc-ed-3');
  // Ten sam punkt zmienia się na liście roboczej poza oknem (dawka), zanim lekarz zapisze swoją zmianę.
  await frame.evaluate(() => {
    const A = window.VildaGhPunkty;
    A.zapisz(A.wczytaj().map(p => p.id === 'fikc-ed-3' ? { ...p, doseAbs: 1.05, dose: 1.05 / p.weight } : p));
  });
  await fill(dialog, { masa: '33,3' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie zapisano: ten punkt zmienił się od otwarcia okna. Zamknij okno i otwórz edycję ponownie.');
  expect(await frame.evaluate(() => window.VildaGhPunkty.wczytaj().find(p => p.id === 'fikc-ed-3'))).toMatchObject({ weight: 33, doseAbs: 1.05 });
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);

  // Punkt w miesiącu wieku tej wizyty (13 l. 5 mies.) z inną masą niż pomiar wizyty — stan 10 i Q8 (teksty T1, T2).
  await frame.evaluate(p => { const A = window.VildaGhPunkty; A.zapisz(A.wczytaj().concat([p])); },
    point('fikc-ed-tw', 'continue', 13, 5, 47.1, 160.4, 1.2));
  const block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points-state', '10');
  await expect(block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toHaveAccessibleDescription('Ta wizyta ma już punkt leczenia — popraw go przez „Edytuj”.');
  await expect(block.locator('[data-gh-points-measure-differs]')).toHaveText('Pomiar wizyty różni się od punktu leczenia z tej wizyty. Popraw punkt przez „Edytuj”.');
  await expect(block.locator('tbody tr.is-this-visit')).toHaveAttribute('data-gh-point-id', 'fikc-ed-tw');
  // W stanie 10 wsteczny i „Edytuj” aktywne.
  await expect(block.getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeEnabled();
  dialog = await openEdit(frame, 'fikc-ed-tw');
  await fill(dialog, { masa: '47,6' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(block.locator('[data-gh-points-measure-differs]')).toHaveCount(0);
  await expect(block).toHaveAttribute('data-gh-points-state', /^(3|10)$/);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.find(p => p.id === 'fikc-ed-tw')?.weight, { timeout: 20_000 }).toBe(47.6);
  await expect(block).toHaveAttribute('data-gh-points-state', '10');
  // Wiek punktu na inny miesiąc: plakietka „ta wizyta” znika, miesiąc wolny — stan 13, „Dodaj punkt z tej wizyty” aktywny.
  dialog = await openEdit(frame, 'fikc-ed-tw');
  await fill(dialog, { miesiace: '4' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.find(p => p.id === 'fikc-ed-tw')?.age.join(';'), { timeout: 20_000 }).toBe('13;4');
  await expect(block).toHaveAttribute('data-gh-points-state', '13');
  await expect(block.locator('tbody tr.is-this-visit')).toHaveCount(0);
  await expect(block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toBeEnabled();
});

test('edycja najnowszej wizyty: punkt wsteczny i edycja punktu — jeden zapis wizyty (nowa rewizja), „Wskaźniki przeliczone.”, bez stanu 6; edycja starszej wizyty (stan 8): wsteczny i „Edytuj” nieaktywne z powodem T4', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Edycja-Najnowsza' });
  const first = (await visitRows(frame, id))[0];
  await openTreatment(frame);
  await editVisit(frame, id);
  const { visitId, revision } = await encounter(frame, id);
  expect(visitId).toBe(first.visitId);
  expect(revision).toBe(0);
  await watchStates(frame);
  const dialog = await openRetro(frame);
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText(/ · uzupełnienie dokumentacji$/, { useInnerText: true });
  await fill(dialog, { lata: '8', miesiace: '6', wzrost: '121,0', masa: '22,5', dawka: '0,6' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(dialog.locator('.vpt-ghp-done')).toHaveText('Dodano: Kontynuacja leczenia, 8 l. 6 mies. Wpisz kolejny punkt.');
  await dialog.locator('.vpt-ghp-foot-close').click();
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.rev, { timeout: 20_000 }).toBe(1);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (8 l. 6 mies., 0,6 mg/d). Wskaźniki przeliczone.');
  const edit = await openEdit(frame, 'fikc-ed-2');
  await fill(edit, { wzrost: '136,4' });
  await edit.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.rev, { timeout: 20_000 }).toBe(2);
  expect((await visitRow(frame, id, visitId)).points.find(p => p.id === 'fikc-ed-2').height).toBe(136.4);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano zmiany punktu „Kontynuacja leczenia” (10 l. 3 mies., 0,9 mg/d). Wskaźniki przeliczone.');
  await page.waitForTimeout(1_500);
  expect(await seenStates(frame), 'rejestr przeżywa zapis wizyty przez aktora (nowa rewizja)').not.toContain('6');
  await finishVisit(frame, id);

  // Druga (nowsza) wizyta, potem edycja pierwszej — starszej: stan 8, zmiany nieaktywne z T4.
  await newVisit(frame, id);
  await finishVisit(frame, id);
  await editVisit(frame, id, first.visitId);
  const block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points-state', '8');
  const T4 = 'Punkty dodasz i poprawisz w najnowszej albo nowej wizycie.';
  await expect(block.getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeDisabled();
  await expect(block.getByRole('button', { name: 'Dodaj punkt wsteczny' })).toHaveAccessibleDescription(T4);
  for (const edit2 of await block.locator('tbody [data-treatment-action="gh-edit"]').all()) {
    await expect(edit2).toBeDisabled();
    await expect(edit2).toHaveAccessibleDescription(T4);
  }
});

test('T8 i M 4–5: powtórzony identyfikator — ostrzeżenie nad tabelą z wiekami obu punktów, „Edytuj” nieaktywne z opisem, wsteczny aktywny, „Napraw identyfikatory” daje punktowi nowy identyfikator; identyfikator z cudzysłowem nie psuje fokusu', async ({ page }) => {
  const list = [point('fikc-t8-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-"t8"[2]', 'continue', 10, 3, 29, 136, 0.9),
    point('fikc-t8-3', 'continue', 11, 3, 33, 142, 1.0)];
  const { frame, id } = await setup(page, { points: list, firstName: 'Edycja-Dubel' });
  await newVisit(frame, id);
  // Identyfikator z cudzysłowem i nawiasem: „Edytuj” otwiera okno, fokus wraca na ten przycisk.
  const quoted = await openEdit(frame, 'fikc-"t8"[2]');
  await quoted.getByRole('button', { name: 'Anuluj' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(frame.locator(`${BLOCK} tbody tr`).nth(1).locator('[data-treatment-action="gh-edit"]')).toBeFocused();

  // Drugi punkt o tym samym identyfikatorze (dawne dane z DocPro).
  await frame.evaluate(p => { const A = window.VildaGhPunkty; A.zapisz(A.wczytaj().concat([p])); },
    point('fikc-t8-3', 'continue', 12, 3, 38, 149, 1.1));
  const block = frame.locator(BLOCK);
  // M 4 (makieta M3): ostrzeżenie wymienia oba punkty, wiersze mają dopisek, pod ostrzeżeniem „Napraw identyfikatory”.
  const T8 = 'Dwa punkty na liście (12 l. 3 mies. i 11 l. 3 mies.) mają ten sam identyfikator, więc nie da się ich bezpiecznie edytować ani usuwać. Napraw identyfikatory — dane punktów się nie zmienią.';
  await expect(block.locator('[data-gh-points-duplicate-id]')).toHaveText(T8);
  await expect(block.getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeEnabled();
  for (const edit of await block.locator('tbody [data-treatment-action="gh-edit"]').all()) {
    await expect(edit).toBeDisabled();
    await expect(edit).toHaveAccessibleDescription(T8);
  }
  await expect(block.locator('tbody tr[data-gh-point-duplicate] .vpt-ghp-dup')).toHaveText(['ten sam identyfikator', 'ten sam identyfikator']);
  // Ostrzeżenie stoi nad tabelą.
  expect(await block.evaluate(node => node.querySelector('[data-gh-points-duplicate-id]').compareDocumentPosition(node.querySelector('table')) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();

  // M 5: punkt z innymi danymi dostaje nowy identyfikator; dane punktów i kolejność bez zmian; bez notatki w Notatkach (M 7).
  const przed = await frame.evaluate(() => window.VildaGhPunkty.wczytaj());
  const fix = block.getByRole('button', { name: 'Napraw identyfikatory' });
  await expect(fix).toBeEnabled();
  await fix.click();
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Naprawiono identyfikatory: punkt 12 l. 3 mies. ma nowy identyfikator. Dane punktów się nie zmieniły.', { timeout: 20_000 });
  await expect(block.locator('[data-gh-points-duplicate-id]')).toHaveCount(0);
  await expect(block.locator('tbody tr[data-gh-point-duplicate]')).toHaveCount(0);
  await expect(block.getByRole('button', { name: 'Napraw identyfikatory' })).toHaveCount(0);
  // Przycisk zniknął — fokus na linii stanu.
  await expect(block.locator('.vpt-ghp-status')).toBeFocused();
  const po = await frame.evaluate(() => window.VildaGhPunkty.wczytaj());
  expect(po.map(p => p.id).slice(0, 3)).toEqual(przed.map(p => p.id).slice(0, 3));
  // M 6 (uwaga przeglądu do PR #1260): nowy identyfikator pochodny — pierwotny z dopiskiem „~n1”.
  expect(po[3].id).toBe('fikc-t8-3~n1');
  expect(new Set(po.map(p => p.id)).size).toBe(4);
  expect({ ...po[3], id: przed[3].id }).toEqual(przed[3]);
  for (const edit of await block.locator('tbody [data-treatment-action="gh-edit"]').all()) await expect(edit).toBeEnabled();
  expect(await frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId)).length, id), 'M 7: bez notatki').toBe(0);
});

for (const tryb of ['new', 'edit']) {
  test(`rejestr własnych zmian (${tryb === 'new' ? 'nowa wizyta' : 'edycja najnowszej'}): usunięcie ostatniego punktu (C3, P-GH-PUSTA-LISTA-WIZYTA) — sekcja zostaje ze stanem pacjenta bez punktów, zero przejść przez stan 6; zapisana wizyta ma pustą listę, punkt nie wraca`, async ({ page }) => {
    // Nowa wizyta: punkt fikstury jest z wcześniejszej wizyty — wariant bez unieważniania (krok 3, R-02); w edycji najnowszej
    // punkt należy do edytowanej wizyty i usuwa się w wersji bieżącej.
    const { frame, id } = await setup(page, { points: [point('fikc-rej-1', 'start', 9, 3, 26, 130, 0.8)], firstName: 'Edycja-Rejestr',
      usuwanieWczesniejszych: tryb === 'new' });
    let visitId;
    if (tryb === 'new') visitId = await newVisit(frame, id);
    else { await openTreatment(frame); await editVisit(frame, id); visitId = (await encounter(frame, id)).visitId; }
    await watchStates(frame);
    const dialog = await openEdit(frame, 'fikc-rej-1');
    // Jedyny punkt w otwartej wizycie — „Usuń punkt” aktywny (DECYZJE.usuwanieOstatniegoWWizycie = true).
    await expect(dialog.getByRole('button', { name: 'Usuń punkt' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
    await dialog.getByRole('alertdialog').getByRole('button', { name: 'Usuń punkt' }).click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    // Sekcja GH zostaje; blok — stan pacjenta bez punktów (R6), nie pusta sekcja i nie stan 6.
    await expect(frame.locator(GH)).toBeVisible();
    await expect.poll(async () => (await visitRow(frame, id, visitId)) !== null && !(await encounter(frame, id)).busy, { timeout: 20_000 }).toBe(true);
    // Zapis wizyty przez aktora Karty utrwala pustą listę (do P-GH-PUSTA-LISTA-WIZYTA sesja główna dopełniała ją usuniętym
    // punktem i blok pokazywał błąd TEKSTY.zapisBezZmiany).
    await expect.poll(async () => (await visitRow(frame, id, visitId)).points, { timeout: 20_000 }).toEqual([]);
    const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
    await expect(status).toHaveText(/^Usunięto punkt „Włączenie leczenia” \(9 l\. 3 mies\.\)\./);
    await expect(status).not.toHaveClass(/is-error/);
    expect(await seenStates(frame), 'bez przejścia przez stan 6').not.toContain('6');
    // Kopie listy w stronie (okno, moduł, zrzut formularza, sesja główna) — puste; zakończenie wizyty niczego nie przywraca.
    expect(await copies(frame)).toEqual({ window: [], module: [], capture: [], session: [], working: [] });
    await finishVisit(frame, id);
    expect((await visitRow(frame, id, visitId)).points, 'po „Zakończ wizytę”').toEqual([]);
    expect(await working(frame)).toEqual([]);
  });
}

// Omyłkowo włączone leczenie: pacjent bez punktów, „Włącz leczenie z tej wizyty” w nowej wizycie, potem „Edytuj” → „Usuń
// punkt” w tej samej wizycie. Do P-GH-PUSTA-LISTA-WIZYTA zapis wizyty zostawiał punkt w sejfie (błąd „Wizyta zapisała się bez
// zmiany punktów…”), a „Zakończ wizytę” utrwalała wizytę z punktem.
test('pacjent bez punktów: „Włączenie leczenia” z tej wizyty usunięte w tej samej wizycie — wizyta zapisana i zakończona bez punktów', async ({ page }) => {
  const { frame, id } = await setup(page, { points: [], firstName: 'Omylkowe-Wlaczenie' });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '160.4', '47.6');
  await quiet(frame, id);
  const visitId = (await encounter(frame, id)).visitId;
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await frame.locator(`${NATIVE} [data-treatment-root] [data-treatment-action="new-therapy"]`).click();
  await frame.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  await frame.locator(BLOCK).getByRole('button', { name: 'Włącz leczenie z tej wizyty' }).click();
  const start = frame.locator(DIALOG);
  await start.getByLabel('Dawka podawana (mg/dobę)').pressSequentially('0,7');
  await start.getByRole('button', { name: 'Zapisz Włączenie', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(1);
  const added = (await visitRow(frame, id, visitId)).points[0];
  expect(added).toMatchObject({ type: 'start', doseAbs: 0.7 });

  const dialog = await openEdit(frame, added.id);
  await expect(dialog.getByRole('button', { name: 'Usuń punkt' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
  await dialog.getByRole('alertdialog').getByRole('button', { name: 'Usuń punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId)).points, { timeout: 20_000 }).toEqual([]);
  const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
  await expect(status).toHaveText(/^Usunięto punkt „Włączenie leczenia”/);
  await expect(status).not.toHaveClass(/is-error/);
  expect(await copies(frame)).toEqual({ window: [], module: [], capture: [], session: [], working: [] });

  await finishVisit(frame, id);
  expect((await visitRow(frame, id, visitId)).points, 'po „Zakończ wizytę”').toEqual([]);
  expect(await working(frame)).toEqual([]);
});

// ---- Kanał „poprawka”: edycja i usunięcie w „Tylko odczyt” najnowszej wizyty (projekt raty 3, 4.3; sonda K0, C1; K1, Z3) ----

test('zmiana pacjenta po zamknięciu okna, zanim wizyta się zapisze: start Gabinetu i formularz nowej osoby', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const A = [point('fikc-st-a1', 'start', 9, 3, 26, 130, 0.8), point('fikc-st-a2', 'continue', 10, 3, 29, 136, 0.9)];
  const { frame, id } = await setup(page, { points: A, firstName: 'Start-Pierwszy' });
  const before = await visitRows(frame, id);
  const visitId = await newVisit(frame, id);
  const dialog = await openRetro(frame);
  await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
  // „Zapisz punkt” zamyka okno (lista robocza zmieniona, zapis wizyty czeka na aktora), a zaraz potem — w tym samym kroku —
  // lekarz wychodzi na start Gabinetu.
  expect(await frame.evaluate(() => {
    document.querySelector('#vhomeGhPointDialog [data-gh-point-action="save"]').click();
    return !document.querySelector('#vhomeGhPointDialog') && window.VildaHomeGabinet.showStart();
  })).toBe(true);
  const entry = frame.locator('#vhomeGabinetStart [data-entry="new"]');
  await expect(entry).toBeVisible();
  await entry.click();
  const form = frame.locator('#vhomeGabinetRegistration').getByRole('form', { name: 'Formularz dodawania pacjenta' });
  await expect(form).toBeVisible();
  // Formularz nowej osoby otwarty (bieżąca osoba i wizyta w sesji jeszcze pierwsze): dłużej niż limit gotowości aktora — Karta
  // nie zapisuje wizyty.
  await page.waitForTimeout(10_000);
  expect(await visitRow(frame, id, visitId), 'wizyta pierwszej osoby niezapisana przez Kartę').toBeNull();
  expect(await visitRows(frame, id)).toEqual(before);
  await form.getByLabel('Nazwisko', { exact: true }).fill('Fikcyjna');
  await form.getByLabel('Imię', { exact: true }).fill('Start-Druga');
  await form.getByLabel('Pełna data urodzenia', { exact: true }).fill('17-06-2015');
  await form.getByRole('button', { name: 'Dodaj pacjenta', exact: true }).click();
  // Niezapisana wizyta pierwszej osoby (punkt z okna Karty) — przed wczytaniem nowej osoby okno zakończenia wizyty
  // (P-WIZYTA-ZMIANA-PACJENTA); lekarz odrzuca zmiany.
  const guard = frame.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta' });
  await expect(guard).toBeVisible({ timeout: 15_000 });
  await guard.getByRole('button', { name: 'Odrzuć zmiany i przejdź', exact: true }).click();
  await expect(frame.locator(HEADER)).toContainText('Start-Druga', { timeout: 30_000 });
  const idC = await frame.evaluate(async () => (await window.VildaVault.listPatients({ strict: true })).find(e => e.header.firstName === 'Start-Druga')?.patientId);
  expect(idC).toBeTruthy();
  await page.waitForTimeout(1_500);
  expect((await visitRows(frame, idC)).flatMap(row => row.points.map(p => p.id))).toEqual([]);
  expect(await frame.evaluate(() => (window.ghTherapyPoints || []).map(p => p.id))).toEqual([]);
  expect(await visitRows(frame, id)).toEqual(before);
});

test('zmiana pacjenta po zamknięciu okna punktu — „Zapisz i wczytaj”: wizyta pierwszej osoby zapisana raz z listą Karty, potem druga osoba wczytana; jej sejf bez zmian, blok bez punktów i komunikatów pierwszej', async ({ page }) => {
  // Natywne komunikaty strony (alert, confirm): w tym przebiegu żadnego się nie oczekuje.
  const komunikaty = [];
  page.on('dialog', d => { komunikaty.push(`${d.type()}: ${d.message()}`); d.accept(); });
  const A = [point('fikc-zw-a1', 'start', 9, 3, 26, 130, 0.8), point('fikc-zw-a2', 'continue', 10, 3, 29, 136, 0.9)];
  const B = [point('fikc-zw-b1', 'start', 9, 2, 27, 130, 0.6), point('fikc-zw-b2', 'continue', 10, 2, 30, 136, 0.7)];
  const IDS_B = B.map(p => p.id);
  const { frame, ids } = await setup(page, { points: A, firstName: 'Zapis-Pierwsza', shell: true,
    others: [{ firstName: 'Zapis-Druga', sex: 'F', age: 11, height: 146, weight: 37, points: B }] });
  const [idA, idB] = ids;
  const before = { A: await visitRows(frame, idA), B: await visitRows(frame, idB) };
  const visitId = await newVisit(frame, idA);
  // Zapisy sejfu od tej chwili (metoda i bieżąca osoba w chwili zapisu).
  await frame.evaluate(() => {
    const V = window.VildaVault, log = window.__ghpZapisySejfu = [];
    for (const name of ['savePatient', 'updateSnapshotPayload']) {
      const original = V[name];
      V[name] = function (...args) {
        log.push({ metoda: name, biezaca: sessionStorage.getItem('vildaCurrentPatientId') });
        return original.apply(this, args);
      };
    }
  });
  const dialog = await openEdit(frame, 'fikc-zw-a2');
  await expect(dialog).toHaveAttribute('data-gh-point-channel', 'wizyta');
  await fill(dialog, { masa: '29,4' });
  // „Zapisz zmiany” zamyka okno (lista robocza zmieniona, jeden zapis wizyty czeka na aktora Karty), a lekarz w tym samym kroku
  // wychodzi na start Gabinetu: tam aktor nie zapisuje wizyty (jak w teście wyżej), więc wizyta pierwszej osoby czeka
  // niezapisana na wybór w bazie pacjentów. Bez wyjścia na start aktor zapisuje ją ok. 0,5 s po zamknięciu okna, zanim baza
  // pacjentów się otworzy — pytania wtedy nie ma.
  const zamkniecie = await frame.evaluate(() => {
    document.querySelector('#vhomeGhPointDialog [data-gh-point-action="save"]').click();
    return { okno: !document.querySelector('#vhomeGhPointDialog'), start: window.VildaHomeGabinet.showStart(),
      lista: window.VildaGhPunkty.wczytaj() };
  });
  const zamknietoO = Date.now();
  expect(zamkniecie).toMatchObject({ okno: true, start: true });
  const listaKarty = zamkniecie.lista;
  expect(listaKarty.map(p => [p.id, p.weight])).toEqual([['fikc-zw-a1', 26], ['fikc-zw-a2', 29.4]]);
  expect(await visitRow(frame, idA, visitId)).toBeNull();

  // Baza pacjentów z menu, wybór drugiej osoby: okno zakończenia niezapisanej wizyty pierwszej (P-WIZYTA-ZMIANA-PACJENTA)
  // — „Zapisz, zakończ wizytę i przejdź” (dawniej „Zapisz i wczytaj”).
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  const directory = frame.locator('.vilda-patient-database');
  await expect(directory).toBeVisible();
  await directory.locator(`.pt-row[data-patient-id="${idB}"] .pt-row-open`).click();
  const guard = frame.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta' });
  await expect(guard).toBeVisible({ timeout: 15_000 });
  await expect(guard).toContainText('Zapis-Pierwsza');
  await guard.getByRole('button', { name: 'Zapisz, zakończ wizytę i przejdź', exact: true }).click();
  // Druga osoba wczytana na Starcie, bez kolejnego pytania i bez komunikatu strony.
  expect(await poWyborzeOsoby(page, idB, 'Zapisz i wczytaj', { komunikaty })).toEqual([]);
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(idB);

  // Wizyta pierwszej osoby: jeden zapis, wykonany przed wczytaniem drugiej (bieżąca była wtedy pierwsza); wiersz tej wizyty
  // ma listę Karty z chwili zamknięcia okna (porównanie z sejfem), starsze wiersze bez zmian.
  expect((await frame.evaluate(() => window.__ghpZapisySejfu.slice())).map(entry => entry.biezaca)).toEqual([idA]);
  const rowsA = await visitRows(frame, idA);
  expect(rowsA.filter(row => row.visitId === visitId)).toHaveLength(1);
  expect(rowsA.filter(row => row.visitId !== visitId)).toEqual(before.A);
  const zapisanaA = await frame.evaluate(async ({ patientId, visitId }) => (await window.VildaVault.getPatientVisits(patientId))
    .find(row => row.visitId === visitId).payload.ghTherapyPoints, { patientId: idA, visitId });
  expect(zapisanaA).toEqual(listaKarty);
  // Druga osoba: sejf bez zmian, każda kopia listy w stronie — jej punkty.
  expect(await visitRows(frame, idB)).toEqual(before.B);
  await expect.poll(() => copies(frame), { timeout: 10_000 }).toEqual({ window: IDS_B, module: IDS_B, capture: IDS_B, session: IDS_B, working: IDS_B });

  // Blok drugiej osoby: tylko jej punkty i żadnego komunikatu — obserwacja do upływu limitu gotowości aktora Karty (8 s od
  // zamknięcia okna) z zapasem.
  await openTreatment(frame);
  await watchBlock(frame);
  // Co najmniej 2 s obserwacji bloku, także gdy wczytanie drugiej osoby trwało dłużej niż limit aktora.
  await page.waitForTimeout(Math.max(2_000, 10_000 - (Date.now() - zamknietoO)));
  const block = frame.locator(BLOCK);
  const rows = await rowIds(frame);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every(pointId => IDS_B.includes(pointId))).toBe(true);
  expect((await blockLog(frame)).filter(entry => entry.status), 'komunikaty w bloku drugiej osoby').toEqual([]);
  await expect(block.locator('.vpt-ghp-status')).toHaveText('');
  const tekst = await block.textContent();
  for (const fragment of ['Zapisywanie wizyty', 'Zapisano', 'wizyty nie zapisano', 'bez zmiany punktów']) expect(tekst).not.toContain(fragment);
  // Po tym czasie nadal jeden zapis; sejf obu osób bez dalszych zmian.
  expect(await frame.evaluate(() => window.__ghpZapisySejfu.length)).toBe(1);
  expect(await visitRows(frame, idA)).toEqual(rowsA);
  expect(await visitRows(frame, idB)).toEqual(before.B);
  expect(komunikaty, 'natywne komunikaty strony').toEqual([]);
});

// Wynik zbadania rzadkiego „Formularz zmienił się. Wykonaj tę czynność ponownie.” po „Zapisz i wczytaj” (test wyżej, pod
// obciążeniem): przed decyzją 10 A kopię pomiaru edytowanego punktu w historii wzrastania (growthBasic) poprawiał dopiero
// asynchroniczny import punktów do karty zaawansowanej (rozgłoszenie listy i zwłoka mostka), 0,5–2 s po zamknięciu okna.
// Gdy import wypadał po pytaniu o niezapisane dane, odczyt formularza po zapisie różnił się od odczytu z chwili pytania
// (growthBasic.data.measurements, odcisk obliczeń karty zaawansowanej) i strażnik anulował wczytanie. Od 10 A Karta poprawia
// kopię w tym samym kroku co listę punktów — spóźniony import niczego już nie zmienia. Test wstrzymuje każdy import do
// pierwszego zapisu sejfu (zapis w pytaniu), czyli odtwarza ten układ zdarzeń deterministycznie.
test('zmiana pacjenta po edycji punktu — import punktów do karty zaawansowanej spóźniony do zapisu w pytaniu o niezapisane dane: „Zapisz i wczytaj” wczytuje drugą osobę, wizyta pierwszej z poprawioną kopią pomiaru (10 A)', async ({ page }) => {
  const komunikaty = [];
  page.on('dialog', d => { komunikaty.push(`${d.type()}: ${d.message()}`); d.accept(); });
  const A = [point('fikc-mo-a1', 'start', 9, 3, 26, 130, 0.8), point('fikc-mo-a2', 'continue', 10, 3, 29, 136, 0.9)];
  const B = [point('fikc-mo-b1', 'start', 9, 2, 27, 130, 0.6), point('fikc-mo-b2', 'continue', 10, 2, 30, 136, 0.7)];
  const IDS_B = B.map(p => p.id);
  const { frame, ids } = await setup(page, { points: A, firstName: 'Mostek-Pierwsza', shell: true,
    others: [{ firstName: 'Mostek-Druga', sex: 'F', age: 11, height: 146, weight: 37, points: B }] });
  const [idA, idB] = ids;
  const visitId = await newVisit(frame, idA);
  await frame.evaluate(() => {
    const importuj = window.importTherapyPointsToAdvancedGrowth, V = window.VildaVault, zapisz = V.savePatient, kolejka = [];
    const stan = window.__ghpMostek = { wstrzymane: 0, zwolnione: 0, zapisy: 0 };
    window.importTherapyPointsToAdvancedGrowth = function (...args) {
      if (stan.zapisy) return importuj.apply(this, args);
      stan.wstrzymane += 1;
      kolejka.push(() => { stan.zwolnione += 1; importuj.apply(window, args); });
      return undefined;
    };
    // Ładunek zapisu jest już zebrany — import zmienia formularz w trakcie zapisu w pytaniu.
    V.savePatient = function (...args) {
      stan.zapisy += 1;
      kolejka.splice(0).forEach(fn => fn());
      return zapisz.apply(this, args);
    };
  });
  const dialog = await openEdit(frame, 'fikc-mo-a2');
  await expect(dialog).toHaveAttribute('data-gh-point-channel', 'wizyta');
  await fill(dialog, { masa: '29,4' });
  expect(await frame.evaluate(() => {
    document.querySelector('#vhomeGhPointDialog [data-gh-point-action="save"]').click();
    return !document.querySelector('#vhomeGhPointDialog') && window.VildaHomeGabinet.showStart();
  })).toBe(true);
  // Kopia pomiaru punktu w historii wzrastania okna Startu poprawiona od razu (10 A), zanim jakikolwiek import się wykonał.
  expect(await frame.evaluate(() => (window.intakeHistory || []).filter(m => Number(m.ageMonths) === 123)
    .map(m => Number(m.weight)))).toEqual([29.4]);
  await expect.poll(() => frame.evaluate(() => window.__ghpMostek.wstrzymane), { message: 'warunek testu: import wstrzymany' }).toBeGreaterThan(0);
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  const directory = frame.locator('.vilda-patient-database');
  await expect(directory).toBeVisible();
  await directory.locator(`.pt-row[data-patient-id="${idB}"] .pt-row-open`).click();
  // P-WIZYTA-ZMIANA-PACJENTA: okno zakończenia wizyty zamiast „Zapisać zmiany przed wczytaniem?”.
  const guard = frame.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta' });
  await expect(guard).toBeVisible({ timeout: 15_000 });
  expect(await frame.evaluate(() => window.__ghpMostek.zwolnione), 'warunek testu: import nadal czeka w chwili pytania').toBe(0);
  await guard.getByRole('button', { name: 'Zapisz, zakończ wizytę i przejdź', exact: true }).click();
  expect(await poWyborzeOsoby(page, idB, 'Zapisz i wczytaj', { komunikaty })).toEqual([]);
  expect(komunikaty, 'natywne komunikaty strony').toEqual([]);
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(idB);
  const stan = await frame.evaluate(() => window.__ghpMostek);
  expect(stan.zapisy).toBe(1);
  expect(stan.zwolnione).toBeGreaterThan(0);
  // Wizyta pierwszej osoby: punkt i jego kopia w historii wzrastania z nową masą; dawnej masy nie ma.
  const zapisana = await frame.evaluate(async ({ patientId, visitId }) => {
    const p = (await window.VildaVault.getPatientVisits(patientId)).find(row => row.visitId === visitId).payload;
    const wiersze = list => (Array.isArray(list) ? list : []).filter(m => Number(m.ageMonths) === 123).map(m => Number(m.weight));
    return { punkt: p.ghTherapyPoints.find(x => x.id === 'fikc-mo-a2').weight, basic: Object.hasOwn(p, 'growthBasic'),
      intake: wiersze(p.intake && p.intake.history) };
  }, { patientId: idA, visitId });
  expect(zapisana).toEqual({ punkt: 29.4, basic: false, intake: [29.4] });
  await expect.poll(() => copies(frame), { timeout: 10_000 }).toEqual({ window: IDS_B, module: IDS_B, capture: IDS_B, session: IDS_B, working: IDS_B });
});
