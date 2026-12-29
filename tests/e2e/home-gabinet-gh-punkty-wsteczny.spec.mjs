// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA): punkt wsteczny w bloku „Punkty leczenia” Karty pacjenta w Gabinecie,
// kanał „wizyta” (otwarta wizyta: lista robocza i jeden zapis wizyty po zamknięciu okna, decyzja 1). Makieta R1 (przyciski,
// ostatnia kolumna „Edytuj”), R5 („Tylko odczyt”: notka i przyciski), R6 (pacjent bez punktów), R9 (okno 760 px: POMIAR,
// LECZENIE, podpowiedź, status w oknie, stopka); teksty otwartej wizyty — decyzja właściciela P-4. Przecinek dziesiętny w każdym
// polu („20,1” kg, „117,5” cm). Walidacja przy kliknięciu: wszystkie złe pola naraz z aria-invalid. Wszystkie osoby i punkty
// leczenia są fikcyjne; sejf efemeryczny. Wiek pacjenta 13 lat, punkty poza miesiącami pomiarów fikstury.
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import {
  BLOCK, DIALOG, GH, HEADER, NATIVE, TREATMENT, quiet, measure, point, setup, newVisit, openTreatment, encounter, visitRows, visitRow, watchStates, seenStates,
  startDeliveryLog, deliveries, fill, fieldValues, invalidFields, openRetro, working, watchBlock, blockLog, comparison,
  showSavedVisit, correctInVault, historyRows, copies, editVisitFromHeader, addVisitPoint
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-wst-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-wst-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-wst-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-wst-4', 'continue', 12, 3, 38, 149, 1.1)];
const WARTOSCI = 'Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.';

test('nowa wizyta: okno R9 z tekstami otwartej wizyty, „20,1”/„117,5” → 20.1/117.5 w zapisanym wierszu; „Zapisz i dodaj kolejny” ×2 i okno dłużej niż 8 s → jeden zapis wizyty po zamknięciu, status w oknie i komunikat T11 raz, bez stanu 6', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wsteczny-Nowa' });
  const visitId = await newVisit(frame, id);
  await watchStates(frame);
  const block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points-state', '13');

  // R1: „Dodaj punkt wsteczny” (drugorzędny) przed „Dodaj punkt z tej wizyty”; ostatnia kolumna z „Edytuj” w każdym wierszu.
  await expect(block.locator('.vpt-ghp-actions [data-treatment-action]')).toHaveText(['Dodaj punkt wstecznyPunkt wsteczny', 'Dodaj punkt z tej wizytyZ tej wizyty']);
  const retro = block.getByRole('button', { name: 'Dodaj punkt wsteczny' });
  await expect(retro).toBeEnabled();
  await expect(retro).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(retro).not.toHaveClass(/vpt-primary/);
  await expect(block.locator('thead th')).toHaveText(['Wiek', 'Preparat', 'Dawka', 'Dawka na kilogram', 'Pomiar', 'Rodzaj', 'Działania']);
  await expect(block.locator('thead th.vpt-ghp-c-akcje')).toHaveText('Działania');
  await expect(block.locator('thead th.vpt-ghp-c-akcje .vpt-ghp-sr')).toHaveCount(1);
  const edits = block.locator('tbody [data-treatment-action="gh-edit"]');
  await expect(edits).toHaveCount(3);
  await expect(edits.first()).toHaveText('Edytuj');
  await expect(edits.first()).toHaveAccessibleName('Edytuj punkt „Kontynuacja leczenia”, 12 l. 3 mies.');
  await expect(edits.first()).toHaveAttribute('aria-haspopup', 'dialog');

  const dialog = await openRetro(frame);
  // Fokus po otwarciu: pole „Wiek: lata” (komputer).
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toBeFocused();
  // R9 z tekstami otwartej wizyty (P-4): podtytuł bez „bez nowej wizyty”, notka w stopce, tytuł, nagłówki sekcji (h3).
  await expect(dialog).toHaveAttribute('aria-labelledby', /vptGhpDlgTitle-/);
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Dodaj punkt wsteczny');
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText(/ · uzupełnienie dokumentacji$/, { useInnerText: true });
  await expect(dialog.locator('.vpt-ghp-owner')).not.toContainText('bez nowej wizyty', { useInnerText: true });
  await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(['Pomiar', 'Leczenie']);
  expect(await dialog.locator('.vpt-ghp-sect h3').first().evaluate(node => getComputedStyle(node).textTransform)).toBe('uppercase');
  const history = dialog.getByRole('button', { name: 'Wybierz z historii pomiarów' });
  await expect(history).toHaveAttribute('aria-expanded', 'false');
  await history.click();
  await expect(history).toHaveAttribute('aria-expanded', 'true');
  // Kanał „wizyta”: tylko ZAPISANE pomiary tej osoby (pomiar zapisanej wizyty i wiersze karty zaawansowanej najnowszej
  // wizyty) — bez niezapisanego pomiaru otwartej wizyty; najnowsze na górze (P-1, P-2).
  await expect(dialog.locator('.vpt-ghp-history-list')).toHaveAccessibleName('Wybierz z historii pomiarów');
  await expect(dialog.locator('.vpt-ghp-history-row')).toHaveCount(5);
  expect(await historyRows(dialog)).toEqual([
    { text: '17.06.2026 · 13 l. 0 mies. · 158,0 cm · 46,0 kg', disabled: false, why: null },
    { text: '12 l. 0 mies. · 153,0 cm · 40,0 kg', disabled: false, why: null },
    { text: '10 l. 0 mies. · 141,0 cm · 33,0 kg', disabled: false, why: null },
    { text: '9 l. 0 mies. · 135,0 cm · 29,9 kg', disabled: false, why: null },
    { text: '7 l. 0 mies. · 123,6 cm · 23,9 kg', disabled: false, why: null }]);
  await history.click();
  await expect(dialog.locator('.vpt-ghp-history')).toBeHidden();
  await expect(dialog.locator('.vpt-ghp-history-row')).toHaveCount(0);
  for (const [label, placeholder] of [['Wiek: lata', 'lata'], ['miesiące', '0–11'], ['Wzrost (cm)', ''], ['Masa (kg)', ''],
    ['Wiek kostny', 'opcjonalnie'], ['Dawka podawana (mg/dobę)', 'np. 0,5']]) {
    await expect(dialog.getByLabel(label, { exact: true })).toHaveValue('');
    expect(await dialog.getByLabel(label, { exact: true }).evaluate(node => node.placeholder), label).toBe(placeholder);
  }
  // Rodzaj — lista rozwijalna, kolejność R9 (RW-8); w trwającym kursie Włączenie nieaktywne, domyślnie Kontynuacja.
  const kind = dialog.getByLabel('Rodzaj punktu');
  expect(await kind.evaluate(node => node.tagName)).toBe('SELECT');
  expect(await kind.locator('option').evaluateAll(list => list.map(o => [o.textContent, o.disabled])))
    .toEqual([['Włączenie leczenia', true], ['Kontynuacja leczenia', false], ['Zakończenie leczenia', false]]);
  await expect(kind).toHaveValue('continue');
  await expect(dialog.getByLabel('Program', { exact: true })).toHaveValue('SNP');
  await expect(dialog.getByLabel('Preparat', { exact: true })).toHaveValue('Omnitrope 10 mg');
  // Dawka pusta (P-3) z podpowiedzią i zdaniem o regule rodzaju. 5a (E5 10, tabela E5-8): bez „— jak dziś w DocPro”.
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Wpisz dawkę podawaną. Rodzaj sprawdzany według wieku punktu.');
  await expect(dialog.locator('.vpt-ghp-done')).toBeHidden();
  await expect(dialog.locator('.vpt-ghp-foot-note')).toHaveText('Zapisze się z wizytą po zamknięciu okna.');
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Zamknij', 'Zapisz i dodaj kolejnyZapisz i kolejny', 'Zapisz punkt']);
  await expect(dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' })).toHaveAccessibleName('Zapisz i dodaj kolejny');
  // Okno R9: 760 px.
  expect(Math.round((await dialog.boundingBox()).width)).toBe(760);

  await startDeliveryLog(frame);
  await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Dla 20,1 kg to 0,025 mg/kg/d. Rodzaj sprawdzany według wieku punktu.'); // 5a (E5 10)
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  const status = dialog.locator('.vpt-ghp-done');
  await expect(status).toHaveText('Dodano: Kontynuacja leczenia, 8 l. 3 mies. Wpisz kolejny punkt.');
  await expect(status).toHaveAttribute('role', 'status');
  // Okno zostaje: pomiar i IGF-1 wyczyszczone, program i preparat zostają, rodzaj domyślny, dawka pusta; fokus na wieku.
  expect(await fieldValues(dialog)).toMatchObject({ lata: '', miesiace: '', wzrost: '', masa: '', wiekKostny: '', typ: 'continue',
    program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '', igf1: '', dniIgf: '' });
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toBeFocused();
  // Lista robocza ma punkt z liczbami z przecinka (VildaGhPunkty czyta parseFloat — bez normalizacji „20,1” dałoby 20).
  const first = await frame.evaluate(() => window.VildaGhPunkty.wczytaj().slice(-1)[0]);
  expect(first).toMatchObject({ type: 'continue', ageYears: 8, ageMonths: 3, weight: 20.1, height: 117.5, doseAbs: 0.5 });

  await fill(dialog, { lata: '8', miesiace: '6', wzrost: '119,0', masa: '20,6', dawka: '0,5' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(status).toHaveText('Dodano: Kontynuacja leczenia, 8 l. 6 mies. Wpisz kolejny punkt.');
  // Okno otwarte dłużej niż limit gotowości aktora (8 s): wizyta jeszcze niezapisana, żadnego błędu.
  await page.waitForTimeout(9_000);
  expect(await visitRow(frame, id, visitId)).toBeNull();
  await expect(block.locator('.vpt-ghp-status')).toHaveText('');
  await dialog.locator('.vpt-ghp-foot-close').click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);

  // Jeden zapis wizyty po zamknięciu okna (rewizja 0 nowej wizyty) z oboma punktami.
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(6);
  const saved = await visitRow(frame, id, visitId);
  expect(saved.rev).toBe(0);
  expect(saved.points.slice(0, 4).map(p => p.id)).toEqual(POINTS.map(p => p.id));
  expect(saved.points[4]).toMatchObject({ type: 'continue', age: [8, 3], weight: 20.1, height: 117.5, doseAbs: 0.5, drug: 'Omnitrope 10 mg', program: 'SNP' });
  expect(saved.points[5]).toMatchObject({ type: 'continue', age: [8, 6], weight: 20.6, height: 119, doseAbs: 0.5 });
  await page.waitForTimeout(1_500);
  expect((await visitRow(frame, id, visitId)).rev, 'jeden zapis wizyty').toBe(0);
  const message = 'Zapisano 2 punkty leczenia (ostatni: „Kontynuacja leczenia”, 8 l. 6 mies.). Wskaźniki przeliczone.';
  await expect(block.locator('.vpt-ghp-status')).toHaveText(message);
  await page.waitForTimeout(8_000);
  expect(await deliveries(frame, message), 'komunikat T11 dociera raz').toHaveLength(1);
  expect(await deliveries(frame, 'Dodano: Kontynuacja leczenia, 8 l. 3 mies.'), 'status w oknie — raz').toHaveLength(1);
  expect(await deliveries(frame, 'Dodano: Kontynuacja leczenia, 8 l. 6 mies.'), 'drugi status w oknie — raz').toHaveLength(1);
  expect(await deliveries(frame, 'nie zapisano'), 'bez błędu zapisu wizyty').toHaveLength(0);
  expect(await seenStates(frame), 'bez stanu 6 (lista robocza zawsze zgodna)').not.toContain('6');
  // Fokus wrócił do bloku (przycisk otwierający albo status z wynikiem).
  expect(await frame.evaluate(() => !!document.activeElement?.closest('.vhome-native-patient-card .vpt-ghp'))).toBe(true);
  expect(await encounter(frame, id)).toMatchObject({ mode: 'new', visitId });
});

// Dwa kursy: W 9;3, K 10;3, Z 11;3 (kurs zamknięty), W 12;0, K 12;6.
const KURSY = [point('fikc-wal-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-wal-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-wal-3', 'end', 11, 3, 33, 142, 1.0), point('fikc-wal-4', 'start', 12, 0, 37, 147, 1.1),
  point('fikc-wal-5', 'continue', 12, 6, 39, 150, 1.1)];

test('walidacja przy kliknięciu: wszystkie złe pola naraz z aria-invalid (także napis nieczytelny w wieku kostnym i IGF-1); zajęty miesiąc przy polach wieku; odmowa reguły kursów tekstem modelu; status po zapisie znika przy odmowie; zapisuje się tylko punkt przyjęty', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame, id } = await setup(page, { points: KURSY, firstName: 'Wsteczny-Walidacja' });
  const visitId = await newVisit(frame, id);
  const before = await working(frame);
  const dialog = await openRetro(frame);
  const alert = dialog.locator('.vpt-ghp-alert');
  // Przyciski zapisu aktywne od początku (KR-11) — powód przy kliknięciu.
  await expect(dialog.getByRole('button', { name: 'Zapisz punkt' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(alert).toHaveText(WARTOSCI);
  await expect(alert).toHaveAttribute('role', 'alert');
  expect(await invalidFields(dialog)).toEqual(['lata', 'wzrost', 'masa', 'podawana']);
  // Poprawa pola zdejmuje jego aria-invalid.
  await fill(dialog, { lata: '8' });
  expect(await invalidFields(dialog)).toEqual(['wzrost', 'masa', 'podawana']);

  // Napis, którego nie da się odczytać, nie znika po cichu: wiek kostny „8.5.1” i IGF-1 „3l0” — odmowa przy obu polach.
  await fill(dialog, { miesiace: '1', wzrost: '117,5', masa: '20,1', wiekKostny: '8.5.1', dawka: '0,5' });
  await dialog.getByRole('button', { name: '+ Wynik IGF‑1 (opcjonalnie)' }).click();
  await fill(dialog, { igf1: '3l0' });
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(alert).toHaveText(WARTOSCI);
  expect(await invalidFields(dialog)).toEqual(['wiekKostny', 'igf1']);

  // Zajęty miesiąc (decyzja 4): punkt 10 l. 3 mies. już jest — odmowa przy polach wieku, z wiekiem (WK6 w. 3).
  await fill(dialog, { lata: '10', miesiace: '3', wiekKostny: '', igf1: '' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(alert).toHaveText('W wieku 10 l. 3 mies. pacjent ma już punkt leczenia GH.');
  expect(await invalidFields(dialog)).toEqual(['lata', 'miesiace']);

  // Udany zapis „i kolejny” (Kontynuacja 12;3 w drugim kursie).
  await fill(dialog, { lata: '12', miesiace: '3', wzrost: '148,0', masa: '38,0', dawka: '1,1' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(dialog.locator('.vpt-ghp-done')).toHaveText('Dodano: Kontynuacja leczenia, 12 l. 3 mies. Wpisz kolejny punkt.');
  // Odmowa reguły kursów: Kontynuacja 11;6 — po Zakończeniu 11;3, przed Włączeniem 12;0. Tekst = model na tej liście.
  await fill(dialog, { lata: '11', miesiace: '6', wzrost: '145,0', masa: '35,0', dawka: '1,0' });
  const expected = await frame.evaluate(() => {
    const M = window.VildaGhPunktyKarta.model;
    return M.ocenWstecznego(window.VildaGhPunkty.wczytaj(), M.pomiarZPol({ lata: '11', miesiace: '6', wzrost: '145,0', masa: '35,0', wiekKostny: '' }),
      { typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '1,0' });
  });
  expect(expected).toMatchObject({ ok: false, kod: 'rodzaj', pola: ['typ'] });
  expect(expected.komunikat).toBe('Po „Zakończeniu leczenia” dodaj najpierw „Włączenie leczenia” (wznowienie leczenia).');
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(alert).toHaveText(expected.komunikat);
  await expect(dialog.locator('.vpt-ghp-done')).toBeHidden();
  expect(await invalidFields(dialog)).toEqual(['typ']);
  await dialog.locator('.vpt-ghp-foot-close').click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);

  // Zapisał się wyłącznie punkt 12 l. 3 mies.; wizyta zapisuje się raz, po zamknięciu okna.
  const after = await frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => [p.id, p.type, p.ageYears, p.ageMonths]));
  expect(after.slice(0, before.length).map(p => p[0])).toEqual(before);
  expect(after.slice(before.length).map(p => p.slice(1))).toEqual([['continue', 12, 3]]);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(after.length);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (12 l. 3 mies., 1,1 mg/d). Wskaźniki przeliczone.');
});

test('„Tylko odczyt” najnowszej wizyty (R5, stan 5a): „Dodaj punkt wsteczny” i „Edytuj” aktywne, notka R5 dosłownie, bez linków wizyty (decyzja właściciela 2026-12-05); okno R9 z tekstami „Tylko odczyt”', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wsteczny-Odczyt', kanalPoprawki: true });
  const before = await visitRows(frame, id);
  await openTreatment(frame);
  const block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points', 'odczyt');
  const retro = block.getByRole('button', { name: 'Dodaj punkt wsteczny' });
  await expect(retro).toBeEnabled();
  await expect(retro).not.toHaveAttribute('aria-describedby', /./);
  const add = block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(add).toBeDisabled();
  const note = 'Punkt z tej wizyty dodasz w rozpoczętej lub edytowanej wizycie. Punkt wsteczny i edycję możesz zrobić teraz.';
  await expect(add).toHaveAccessibleDescription(note);
  // Powód w dymku przycisku (decyzja właściciela 2026-12-08, bez notki w bloku).
  await expect(block.locator('.vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip')).toHaveText(note);
  // Bez „Nowa wizyta” i „Edytuj wizytę z …” w powodzie — te działania są w nagłówku Gabinetu (odstępstwo od R5, 2026-12-05).
  await expect(block.locator('.vpt-ghp-tip').getByRole('button')).toHaveCount(0);
  await expect(block.locator('[data-treatment-action^="gh-visit-"]')).toHaveCount(0);
  await expect(block.locator('tbody [data-treatment-action="gh-edit"]')).toHaveCount(3);
  for (const edit of await block.locator('tbody [data-treatment-action="gh-edit"]').all()) await expect(edit).toBeEnabled();
  // Przy 1440 px szerokości dopasowują się do treści. „Edytuj” ma 36 px i odstępy po 10 px.
  const table = await block.evaluate(node => ({ width: Math.round(node.getBoundingClientRect().width),
    overflow: Math.max(...[node, ...node.querySelectorAll('th, td')].map(cell => cell.scrollWidth - cell.clientWidth)),
    rows: [...node.querySelectorAll('tbody tr')].map(tr => Math.round(tr.getBoundingClientRect().height)),
    align: [...new Set([...node.querySelectorAll('tbody td')].map(td => getComputedStyle(td).verticalAlign))] }));
  expect(table.width).toBeGreaterThan(800);
  expect(table.width).toBeLessThanOrEqual(1000);
  expect(table.overflow, JSON.stringify(table)).toBe(0);
  expect(table.rows, JSON.stringify(table)).toEqual([57, 57, 57]);
  expect(table.align).toEqual(['middle']);

  // W bloku powyżej 1000 px elastyczna jest kolumna rodzaju.
  await page.setViewportSize({ width: 1920, height: 1000 });
  await expect.poll(async () => (await block.boundingBox()).width).toBeGreaterThan(1000);
  const widths = await block.locator('thead th').evaluateAll(cells => cells.map(c => Math.round(c.getBoundingClientRect().width)));
  expect([0, 1, 2, 3, 4, 6].map(i => widths[i])).toEqual([150, 170, 120, 150, 200, 90]);
  await page.setViewportSize({ width: 1440, height: 1000 });

  const dialog = await openRetro(frame);
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText(/ · uzupełnienie dokumentacji, bez nowej wizyty$/, { useInnerText: true });
  await expect(dialog.locator('.vpt-ghp-foot-note')).toHaveText('Zapisuje się od razu w karcie pacjenta.');
  await dialog.locator('.vpt-ghp-foot-close').click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(retro).toBeFocused();
  expect(await visitRows(frame, id)).toEqual(before);
});

test('pacjent bez punktów (R6): bez „Dodaj punkt wsteczny” i bez „Edytuj” — także w otwartej wizycie', async ({ page }) => {
  const { frame, id } = await setup(page, { points: [], firstName: 'Wsteczny-Bez' });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '160.4', '47.6');
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await frame.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`).click();
  await frame.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  const block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points', 'nieleczony');
  await expect(block.getByRole('button', { name: 'Włącz leczenie z tej wizyty' })).toBeEnabled();
  await expect(block.getByRole('button', { name: /wsteczny/ })).toHaveCount(0);
  await expect(block.locator('[data-treatment-action="gh-edit"], table')).toHaveCount(0);
  await expect(frame.locator(GH)).toBeVisible();
});

test('szerokości komputera 1440/1280/1024/820 px: tabela z „Edytuj” w ostatniej kolumnie albo lista z „Edytuj” w drugiej linii i preparatem w trzeciej; okno R9 w ekranie, bez przewijania w bok', async ({ page }) => {
  // Reguła V (2026-12-10): plakietka „ta wizyta” tylko przy punkcie dodanym w tej wizycie — punkt 13;5 dodany oknem Karty.
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Wsteczny-Szerokosci' });
  await newVisit(frame, id);
  await addVisitPoint(frame, '1,2');
  const block = frame.locator(BLOCK);
  await expect(block.locator('tbody tr.is-this-visit')).toHaveCount(1);
  // Poczekaj na gotowość do edycji. Nieaktywny przycisk ma ukryty dymek, którego tekst też zwraca Range.getClientRects().
  await expect(block.locator('tbody tr.is-this-visit .vpt-ghp-edit')).toBeEnabled();
  const layout = () => block.evaluate(node => {
    const row = node.querySelector('tbody tr.is-this-visit'), edit = row.querySelector('.vpt-ghp-edit');
    const lines = cell => {
      const tops = [], walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (text.parentElement.closest('.vpt-ghp-badge') || !text.textContent.trim()) continue;
        const range = document.createRange(); range.selectNodeContents(text);
        for (const rect of range.getClientRects()) if (rect.width > 0 && !tops.some(top => Math.abs(top - rect.top) < 4)) tops.push(rect.top);
      }
      return tops.length;
    };
    const cells = Object.fromEntries(['wiek', 'preparat', 'dawka', 'nakg', 'pomiar', 'rodzaj', 'akcje'].map(k => [k, row.querySelector('.vpt-ghp-c-' + k)]));
    return { head: getComputedStyle(node.querySelector('thead')).display, block: Math.round(node.getBoundingClientRect().width),
      lines: Object.fromEntries(Object.entries(cells).map(([k, c]) => [k, lines(c)])),
      editTop: Math.round(edit.getBoundingClientRect().top), measureTop: Math.round(cells.pomiar.getBoundingClientRect().top),
      drugTop: Math.round(cells.preparat.getBoundingClientRect().top),
      wiekTop: Math.round(cells.wiek.getBoundingClientRect().top), editRight: Math.round(edit.getBoundingClientRect().right),
      rowRight: Math.round(row.getBoundingClientRect().right), overflow: Math.round(node.querySelector('table').getBoundingClientRect().right - node.getBoundingClientRect().right),
      underline: getComputedStyle(edit).textDecorationLine, side: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  for (const width of [1440, 1280, 1024, 820]) {
    await page.setViewportSize({ width, height: 1000 });
    // Po zmianie szerokości blok na chwilę znika. Poczekaj, aż jest widoczny i dwa kolejne odczyty układu są takie same.
    let l = null;
    await expect(async () => {
      await expect(block.locator('tbody tr.is-this-visit .vpt-ghp-edit')).toBeVisible();
      const poprzedni = l;
      l = await layout();
      expect(l.block).toBeGreaterThan(0);
      expect(l).toEqual(poprzedni);
    }).toPass({ intervals: [300], timeout: 20_000 });
    expect(l.overflow, `${width} px: tabela w bloku`).toBeLessThanOrEqual(0);
    expect(l.side, `${width} px: bez przewijania w bok`).toBeLessThanOrEqual(0);
    if (l.head !== 'none') {
      // Tabela (blok szerszy niż 800 px): każda komórka w jednej linii, „Edytuj” przy prawej krawędzi wiersza.
      expect(l.lines, `${width} px (blok ${l.block} px)`).toEqual({ wiek: 1, preparat: 1, dawka: 1, nakg: 1, pomiar: 1, rodzaj: 1, akcje: 1 });
      expect(l.rowRight - l.editRight, `${width} px: „Edytuj” do prawej`).toBeLessThanOrEqual(16);
      expect(l.underline).toBe('none');
    } else {
      // „Edytuj” jako link na końcu drugiej linii (z pomiarem), nad preparatem.
      expect(Math.abs(l.editTop - l.measureTop), `${width} px: „Edytuj” w linii pomiaru`).toBeLessThanOrEqual(4);
      expect(l.editTop, `${width} px`).toBeGreaterThan(l.wiekTop + 10);
      expect(l.drugTop, `${width} px`).toBeGreaterThan(l.editTop + 10);
      expect(l.underline).toBe('underline');
    }
    if (width === 1440) expect(l.head, '1440 px: tabela R1').toBe('table-header-group');
    if (width !== 1440) expect(l.head, `${width} px: lista trzyliniowa`).toBe('none');
    const dialog = await openRetro(frame);
    const box = await dialog.boundingBox();
    expect(Math.round(box.width), `${width} px: okno R9`).toBe(Math.min(760, width - 32));
    expect(await dialog.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
    await dialog.locator('.vpt-ghp-foot-close').click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
  }
});

// ---- Kanał „poprawka”: „Tylko odczyt” najnowszej wizyty (stan 5a; projekt raty 3, 4.3–4.4; sonda K0, C1) ----
// Starsze wizyty tej samej osoby (porównanie w Analizie ma poprzednią wizytę); punkty listy jak POINTS.
const STARSZE = [['2024-06-17', 11, 143, 36, 2], ['2025-06-17', 12, 150, 41, 3]];

test('„Tylko odczyt” (5a): „Zapisz i dodaj kolejny” ×2 i „Zamknij” → dwie poprawki w miejscu najnowszej wizyty (ten sam zapis, rewizja +2, bez nowej wizyty); status w oknie i T11 raz; przeładowanie widoku z aria-busy: nowa lista, „Edytuj wizytę z …” i porównanie w Analizie działają', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Poprawka-Wsteczny', older: STARSZE, kanalPoprawki: true });
  const before = await visitRows(frame, id);
  expect(before).toHaveLength(3);
  const latest = before[0];
  expect(latest.points.map(p => p.id)).toEqual(POINTS.map(p => p.id));
  await openTreatment(frame);
  const block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points', 'odczyt');
  expect(await encounter(frame, id)).toMatchObject({ mode: 'browse', visitId: latest.visitId, snapshotId: latest.snapshotId, revision: latest.rev });
  await startDeliveryLog(frame);
  const dialog = await openRetro(frame);
  await expect(dialog).toHaveAttribute('data-gh-point-channel', 'poprawka');
  await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  const status = dialog.locator('.vpt-ghp-done');
  await expect(status).toHaveText('Zapisano: Kontynuacja leczenia, 8 l. 3 mies. Wpisz kolejny punkt.');
  // Poprawka w miejscu: ten sam zapis najnowszej wizyty, rewizja +1, lista z nowym punktem na końcu (liczby z przecinka).
  let rows = await visitRows(frame, id);
  expect(rows.map(r => r.visitId)).toEqual(before.map(r => r.visitId));
  expect(rows[0]).toMatchObject({ snapshotId: latest.snapshotId, rev: latest.rev + 1 });
  expect(rows[0].points.slice(0, 4).map(p => p.id)).toEqual(POINTS.map(p => p.id));
  expect(rows[0].points[4]).toMatchObject({ type: 'continue', age: [8, 3], weight: 20.1, height: 117.5, doseAbs: 0.5 });
  expect(rows.slice(1)).toEqual(before.slice(1));
  // Pola wyczyszczone, fokus na wieku; formularz wizyty i pamięć modułu nietknięte (bez VildaGhPunkty.zapisz).
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toBeFocused();
  expect(await working(frame)).toEqual(POINTS.map(p => p.id));
  await fill(dialog, { lata: '8', miesiace: '6', wzrost: '119,0', masa: '20,6', dawka: '0,5' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(status).toHaveText('Zapisano: Kontynuacja leczenia, 8 l. 6 mies. Wpisz kolejny punkt.');
  rows = await visitRows(frame, id);
  expect(rows).toHaveLength(3);
  expect(rows[0]).toMatchObject({ snapshotId: latest.snapshotId, rev: latest.rev + 2 });
  expect(rows[0].points.map(p => p.age)).toEqual([[9, 3], [10, 3], [11, 3], [12, 3], [8, 3], [8, 6]]);
  // Widok nieprzeładowany do zamknięcia okna (wizyta pokazana w starej rewizji).
  expect((await encounter(frame, id)).revision).toBe(latest.rev);

  await watchBlock(frame);
  await dialog.locator('.vpt-ghp-foot-close').click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  // Przeładowanie: wizyta pokazana w rewizji łańcucha, blok z wynikiem T11 („Wskaźniki przeliczone.”).
  await expect.poll(async () => (await encounter(frame, id)).revision, { timeout: 30_000 }).toBe(latest.rev + 2);
  expect(await encounter(frame, id)).toMatchObject({ mode: 'browse', visitId: latest.visitId, snapshotId: latest.snapshotId });
  const message = 'Zapisano 2 punkty leczenia (ostatni: „Kontynuacja leczenia”, 8 l. 6 mies.). Wskaźniki przeliczone.';
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText(message, { timeout: 20_000 });
  // W czasie przeładowania blok miał aria-busy i status „Odświeżam widok wizyty…” (wizyta zajęta — stan 7); potem bez
  // aria-busy. Gabinet w tym czasie przebudowuje Kartę („Wczytywanie karty pacjenta…”), więc status bywa niewidoczny.
  const log = await blockLog(frame);
  expect(log.some(e => e.busy && e.status === 'Odświeżam widok wizyty…' && e.state === '7'), JSON.stringify(log)).toBe(true);
  await expect(frame.locator(BLOCK)).not.toHaveAttribute('aria-busy', 'true');
  await page.waitForTimeout(8_000);
  expect(await deliveries(frame, message), 'T11 raz').toHaveLength(1);
  expect(await deliveries(frame, 'Zapisano: Kontynuacja leczenia, 8 l. 3 mies.'), 'status w oknie raz').toHaveLength(1);
  expect(await deliveries(frame, 'Zapisano: Kontynuacja leczenia, 8 l. 6 mies.'), 'drugi status w oknie raz').toHaveLength(1);
  expect((await deliveries(frame, 'Odświeżam widok wizyty…')).length, 'status przeładowania najwyżej raz').toBeLessThanOrEqual(1);
  // Karta z nową listą (6 punktów), formularz po przeładowaniu ma nową listę; stan 5a (najnowsza = pokazana).
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points-state', '5');
  await expect(frame.locator(`${BLOCK} .vpt-ghp-meta`)).toContainText('6 punktów leczenia · najnowsze na górze');
  expect(await working(frame)).toEqual([...POINTS.map(p => p.id), rows[0].points[4].id, rows[0].points[5].id]);
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeEnabled();
  expect((await visitRows(frame, id)).length, 'bez nowej wizyty').toBe(3);
  // Porównanie w Analizie (wymaga zgodnej rewizji pokazanej) i „Edytuj wizytę z …” z nagłówka Gabinetu (notka bez linków wizyty).
  await comparison(frame);
  await expect(frame.locator(`${BLOCK} [data-treatment-action^="gh-visit-"]`)).toHaveCount(0);
  await editVisitFromHeader(frame, 'Edytuj wizytę z 17.06.2026');
  await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 30_000 }).toBe('edit');
  expect(await encounter(frame, id)).toMatchObject({ visitId: latest.visitId, revision: latest.rev + 2 });
  await expect(frame.locator('.vhome-gabinet-message')).toHaveText('');
});

test('„Tylko odczyt”: stany 5c (pokazana starsza wizyta), 5d (zmiana rewizji w sejfie — inna karta albo urządzenie) i 5e (błąd odczytu najnowszej) — wsteczny i „Edytuj” nieaktywne z powodem w notce', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Poprawka-Stany', older: STARSZE, kanalPoprawki: true });
  const [latest, older] = await visitRows(frame, id);
  const block = frame.locator(BLOCK);
  const retro = block.getByRole('button', { name: 'Dodaj punkt wsteczny' });
  const note = block.locator('.vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip');
  // 5c: starsza wizyta w „Tylko odczyt”.
  await showSavedVisit(frame, id, older.visitId);
  await expect(block).toHaveAttribute('data-gh-points-state', '5');
  await expect(note).toHaveText(/ Punkt wsteczny i edycję zrobisz w najnowszej wizycie\.$/);
  await expect(block.locator('[data-treatment-action^="gh-visit-"]')).toHaveCount(0);
  await expect(retro).toBeDisabled();
  await expect(retro).toHaveAccessibleDescription(/Punkt wsteczny i edycję zrobisz w najnowszej wizycie\.$/);
  for (const edit of await block.locator('tbody [data-treatment-action="gh-edit"]').all()) await expect(edit).toBeDisabled();
  // Najnowsza — 5a.
  await showSavedVisit(frame, id, latest.visitId);
  await expect(retro).toBeEnabled();
  await expect(note).toHaveText('Punkt z tej wizyty dodasz w rozpoczętej lub edytowanej wizycie. Punkt wsteczny i edycję możesz zrobić teraz.');
  // 5d: ta sama wizyta zmieniona w sejfie (nowa rewizja), widok przy starej rewizji.
  const rev = await correctInVault(frame, id, { weight: 46.2 });
  expect(rev).toBe(latest.rev + 1);
  await expect(retro).toBeDisabled({ timeout: 15_000 });
  await expect(note).toHaveText(/ Ta wizyta zmieniła się w innym miejscu\. Otwórz ją ponownie z historii, aby dodać albo poprawić punkt\.$/);
  await expect(block.locator('[data-treatment-action^="gh-visit-"]')).toHaveCount(0);
  for (const edit of await block.locator('tbody [data-treatment-action="gh-edit"]').all()) await expect(edit).toBeDisabled();
  expect((await visitRows(frame, id))[0].points).toEqual(latest.points);
  // Ponowne otwarcie najnowszej (nowa rewizja) — znowu 5a.
  await showSavedVisit(frame, id, latest.visitId);
  await expect(retro).toBeEnabled();
  // 5e: odczyt najnowszej wizyty przez blok odrzucony (jak po zmianie sesji sejfu).
  await frame.evaluate(() => {
    const vault = window.VildaVault, read = vault.getPatientVisits;
    vault.getPatientVisits = function (...args) {
      if (/vilda_gh_punkty_karta\.js/.test(new Error().stack || '')) return Promise.reject(new Error('fikcyjna odmowa odczytu'));
      return read.apply(vault, args);
    };
  });
  await showSavedVisit(frame, id, older.visitId);
  await showSavedVisit(frame, id, latest.visitId);
  await expect(note).toHaveText(/ Nie można teraz sprawdzić, czy to najnowsza wizyta\. Otwórz ją ponownie z historii\.$/, { timeout: 15_000 });
  await expect(block.locator('[data-treatment-action^="gh-visit-"]')).toHaveCount(0);
  await expect(retro).toBeDisabled();
});

test('konflikt rewizji między otwarciem okna a zapisem (zmiana tej wizyty w innej karcie): T13 w oknie, nic nie zapisano; „Zamknij” bez przeładowania', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Poprawka-Konflikt', kanalPoprawki: true });
  await openTreatment(frame);
  const dialog = await openRetro(frame);
  await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
  const obcy = point('fikc-inna-karta', 'continue', 12, 9, 41, 152, 1.1);
  await correctInVault(frame, id, { append: obcy });
  const before = await visitRows(frame, id);
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie zapisano: wizyta zmieniła się w innym miejscu (inna karta albo urządzenie). Zamknij okno i otwórz wizytę ponownie z historii.');
  await expect(dialog.getByRole('button', { name: 'Zapisz punkt' })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Zapisz punkt' })).toBeFocused();
  expect(await visitRows(frame, id)).toEqual(before);
  const st = await encounter(frame, id);
  await dialog.locator('.vpt-ghp-foot-close').click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await page.waitForTimeout(1_500);
  expect(await encounter(frame, id)).toEqual(st);
  expect(await visitRows(frame, id)).toEqual(before);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('');
});

test('przeładowanie widoku nieudane: „Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.” z „Odśwież widok wizyty” — bez ponowienia automatycznego; ponowienie po kliknięciu przeładowuje widok', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Poprawka-Bez-Odswiezenia', kanalPoprawki: true });
  const [latest] = await visitRows(frame, id);
  await openTreatment(frame);
  // Jedno wczytanie wizyty przez VildaHomeEncounter odrzucone (jak chwilowy błąd odczytu sejfu).
  await frame.evaluate(() => {
    const vault = window.VildaVault, read = vault.getPatientVisits;
    window.__ghpOdmowWczytanie = 1;
    vault.getPatientVisits = function (...args) {
      if (window.__ghpOdmowWczytanie > 0 && /vilda_home_encounter\.js/.test(new Error().stack || '')) {
        window.__ghpOdmowWczytanie -= 1;
        return Promise.reject(new Error('fikcyjna odmowa odczytu'));
      }
      return read.apply(vault, args);
    };
  });
  await startDeliveryLog(frame);
  const dialog = await openRetro(frame);
  await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  const block = frame.locator(BLOCK), status = block.locator('.vpt-ghp-status');
  const failed = 'Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.';
  await expect(status).toHaveText(failed, { timeout: 20_000 });
  await expect(status).toHaveClass(/is-error/);
  expect((await visitRows(frame, id))[0]).toMatchObject({ snapshotId: latest.snapshotId, rev: latest.rev + 1 });
  expect(await encounter(frame, id)).toMatchObject({ mode: 'browse', revision: latest.rev });
  const retry = block.getByRole('button', { name: 'Odśwież widok wizyty' });
  await expect(retry).toBeVisible();
  // Notka bez „zmieniła się w innym miejscu” (to zmiana z tej karty); zmiany nieaktywne do przeładowania.
  await expect(block.locator('.vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip')).toHaveText('Punkt z tej wizyty dodasz w rozpoczętej lub edytowanej wizycie.');
  await expect(block.locator('[data-treatment-action^="gh-visit-"]')).toHaveCount(0);
  await expect(block.getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeDisabled();
  // Bez ponowienia automatycznego.
  await page.waitForTimeout(4_000);
  expect(await encounter(frame, id)).toMatchObject({ revision: latest.rev });
  expect(await deliveries(frame, failed), 'komunikat raz').toHaveLength(1);
  await retry.click();
  await expect.poll(async () => (await encounter(frame, id)).revision, { timeout: 30_000 }).toBe(latest.rev + 1);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (8 l. 3 mies., 0,5 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Odśwież widok wizyty' })).toHaveCount(0);
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeEnabled();
  expect(await working(frame)).toEqual([...POINTS.map(p => p.id), (await visitRows(frame, id))[0].points[4].id]);
});

// Lista z punktem w 10 l. 0 mies. (miesiąc wiersza karty zaawansowanej — wiersz nieaktywny z dopiskiem).
const HISTORIA = [point('fikc-his-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-his-2', 'continue', 10, 0, 33, 141, 0.9),
  point('fikc-his-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-his-4', 'continue', 12, 3, 38, 149, 1.1)];

test('„Wybierz z historii pomiarów” (komputer, „Tylko odczyt”): lista pod nagłówkiem „Pomiar” z zapisanych wizyt tej osoby, najnowsze na górze, zajęty miesiąc nieaktywny z dopiskiem; wybór wpisuje wartości, zwija listę i stawia fokus na wieku; punkt zapisuje się z tymi wartościami', async ({ page }) => {
  const { frame, id } = await setup(page, { points: HISTORIA, firstName: 'Poprawka-Historia', older: STARSZE, kanalPoprawki: true,
    others: [{ firstName: 'Historia-Druga', sex: 'F', age: 11, height: 146, weight: 37, points: [] }] });
  await openTreatment(frame);
  const dialog = await openRetro(frame);
  const history = dialog.getByRole('button', { name: 'Wybierz z historii pomiarów' });
  const list = dialog.locator('.vpt-ghp-history');
  await expect(history).toHaveAttribute('aria-controls', await list.getAttribute('id'));
  await history.click();
  await expect(history).toHaveAttribute('aria-expanded', 'true');
  // Lista zaraz pod nagłówkiem „Pomiar”, nad polami pomiaru.
  expect(await dialog.evaluate(node => {
    const sect = node.querySelector('.vpt-ghp-sect'), list = node.querySelector('.vpt-ghp-history'), pomiar = node.querySelector('.vpt-ghp-pomiar');
    return sect.nextElementSibling === list && list.nextElementSibling === pomiar;
  })).toBe(true);
  const why = 'W wieku 10 l. 0 mies. pacjent ma już punkt leczenia GH.';
  await expect(dialog.locator('.vpt-ghp-history-row')).toHaveCount(7);
  await expect(list).not.toHaveAttribute('aria-busy', 'true');
  expect(await historyRows(dialog)).toEqual([
    { text: '17.06.2026 · 13 l. 0 mies. · 158,0 cm · 46,0 kg', disabled: false, why: null },
    { text: '17.06.2025 · 12 l. 0 mies. · 150,0 cm · 41,0 kg', disabled: false, why: null },
    { text: '12 l. 0 mies. · 153,0 cm · 40,0 kg', disabled: false, why: null },
    { text: '17.06.2024 · 11 l. 0 mies. · 143,0 cm · 36,0 kg', disabled: false, why: null },
    { text: '10 l. 0 mies. · 141,0 cm · 33,0 kg', disabled: true, why },
    { text: '9 l. 0 mies. · 135,0 cm · 29,9 kg', disabled: false, why: null },
    { text: '7 l. 0 mies. · 123,6 cm · 23,9 kg', disabled: false, why: null }]);
  await expect(dialog.locator('.vpt-ghp-history-why')).toHaveText(why);
  // Bez przewijania w bok, lista w oknie.
  expect(await dialog.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
  await dialog.getByRole('button', { name: '17.06.2024 · 11 l. 0 mies. · 143,0 cm · 36,0 kg' }).click();
  await expect(history).toHaveAttribute('aria-expanded', 'false');
  await expect(list).toBeHidden();
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toBeFocused();
  expect(await fieldValues(dialog)).toMatchObject({ lata: '11', miesiace: '0', wzrost: '143,0', masa: '36,0', wiekKostny: '' });
  // Wartości dalej edytowalne; zapis z wybranym pomiarem.
  await fill(dialog, { dawka: '1,0' });
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText(/^Dla 36,0 kg to /);
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRows(frame, id))[0].points.length, { timeout: 20_000 }).toBe(5);
  expect((await visitRows(frame, id))[0].points[4]).toMatchObject({ type: 'continue', age: [11, 0], height: 143, weight: 36, doseAbs: 1 });
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (11 l. 0 mies., 1,0 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
});

test('„Wybierz z historii pomiarów” w otwartej wizycie (kanał „wizyta”): tylko zapisane pomiary (bez niezapisanego pomiaru tej wizyty); po „Zapisz i dodaj kolejny” miesiąc nowego punktu nieaktywny z dopiskiem; jeden zapis wizyty z wybranym pomiarem', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame, id } = await setup(page, { points: HISTORIA, firstName: 'Wizyta-Historia', older: STARSZE });
  const visitId = await newVisit(frame, id);
  const dialog = await openRetro(frame);
  await expect(dialog).toHaveAttribute('data-gh-point-channel', 'wizyta');
  const history = dialog.getByRole('button', { name: 'Wybierz z historii pomiarów' });
  await history.click();
  await expect(dialog.locator('.vpt-ghp-history-row')).toHaveCount(7);
  const rows = await historyRows(dialog);
  expect(rows.map(r => r.text)).not.toContain(expect.stringContaining('160,4 cm'));
  expect(rows.find(r => r.text.startsWith('17.06.2024'))).toEqual({ text: '17.06.2024 · 11 l. 0 mies. · 143,0 cm · 36,0 kg', disabled: false, why: null });
  await dialog.getByRole('button', { name: '17.06.2024 · 11 l. 0 mies. · 143,0 cm · 36,0 kg' }).click();
  await expect(history).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toBeFocused();
  expect(await fieldValues(dialog)).toMatchObject({ lata: '11', miesiace: '0', wzrost: '143,0', masa: '36,0' });
  await fill(dialog, { dawka: '1,0' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(dialog.locator('.vpt-ghp-done')).toHaveText('Dodano: Kontynuacja leczenia, 11 l. 0 mies. Wpisz kolejny punkt.');
  // Lista po zmianie z tego okna: miesiąc dodanego punktu zajęty.
  await history.click();
  await expect(dialog.locator('.vpt-ghp-history-row')).toHaveCount(7);
  expect((await historyRows(dialog)).find(r => r.text.startsWith('17.06.2024'))).toEqual({ text: '17.06.2024 · 11 l. 0 mies. · 143,0 cm · 36,0 kg',
    disabled: true, why: 'W wieku 11 l. 0 mies. pacjent ma już punkt leczenia GH.' });
  await dialog.locator('.vpt-ghp-foot-close').click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 30_000 }).toBe(5);
  expect((await visitRow(frame, id, visitId)).points[4]).toMatchObject({ type: 'continue', age: [11, 0], height: 143, weight: 36, doseAbs: 1 });
});

test('poprawka zapisana, a pokazana wizyta zaraz potem zajęta (jak przy synchronizacji): „Zapisz i dodaj kolejny” zamyka okno, w bloku „Zapisano poprawkę…” z ponowieniem — nie cisza; ponowienie przeładowuje widok', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Poprawka-Zajeta', kanalPoprawki: true });
  const [latest] = await visitRows(frame, id);
  await openTreatment(frame);
  const dialog = await openRetro(frame);
  await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
  // Zaraz po zapisie poprawki w sejfie stan wizyty zgłasza „zajęta” (do przywrócenia w teście).
  await frame.evaluate(() => {
    const V = window.VildaVault, update = V.updateSnapshotPayload, E = window.VildaHomeEncounter;
    window.__ghpZajeta = false;
    V.updateSnapshotPayload = function (...args) { return update.apply(V, args).then(r => { window.__ghpZajeta = true; return r; }); };
    window.VildaHomeEncounter = Object.freeze({ ...E, state: pid => { const s = E.state(pid); return { ...s, busy: s.busy || window.__ghpZajeta }; } });
    window.__ghpPrzywroc = () => { V.updateSnapshotPayload = update; window.VildaHomeEncounter = E; };
  });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  const rows = await visitRows(frame, id);
  expect(rows[0]).toMatchObject({ snapshotId: latest.snapshotId, rev: latest.rev + 1 });
  expect(rows[0].points[4]).toMatchObject({ type: 'continue', age: [8, 3], weight: 20.1, height: 117.5 });
  const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
  await expect(status).toHaveText('Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.', { timeout: 15_000 });
  expect(await encounter(frame, id)).toMatchObject({ mode: 'browse', revision: latest.rev });
  await frame.evaluate(() => { window.__ghpPrzywroc(); document.dispatchEvent(new CustomEvent('vilda:home-encounter-changed')); });
  const retry = frame.locator(BLOCK).getByRole('button', { name: 'Odśwież widok wizyty' });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect.poll(async () => (await encounter(frame, id)).revision, { timeout: 30_000 }).toBe(latest.rev + 1);
  await expect(status).toHaveText('Zapisano punkt „Kontynuacja leczenia” (8 l. 3 mies., 0,5 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
  expect(await working(frame)).toEqual([...POINTS.map(p => p.id), rows[0].points[4].id]);
});
