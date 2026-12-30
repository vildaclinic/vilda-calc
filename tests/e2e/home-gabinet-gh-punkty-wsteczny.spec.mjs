// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA): punkt wsteczny w bloku „Punkty leczenia” Karty pacjenta w Gabinecie,
// kanał „wizyta” (otwarta wizyta: lista robocza i jeden zapis wizyty po zamknięciu okna, decyzja 1). Makieta R1 (przyciski,
// ostatnia kolumna „Edytuj”), R5 („Tylko odczyt”: notka i przyciski), R6 (pacjent bez punktów), R9 (okno 760 px: POMIAR,
// LECZENIE, podpowiedź, status w oknie, stopka); teksty otwartej wizyty — decyzja właściciela P-4. Przecinek dziesiętny w każdym
// polu („20,1” kg, „117,5” cm). Walidacja przy kliknięciu: wszystkie złe pola naraz z aria-invalid. Wszystkie osoby i punkty
// leczenia są fikcyjne; sejf efemeryczny. Wiek pacjenta 13 lat, punkty poza miesiącami pomiarów fikstury.
import { expect, test } from '../support/test-czas.mjs';
import {
  BLOCK,
  DIALOG,
  point,
  setup,
  newVisit,
  encounter,
  visitRow,
  watchStates,
  seenStates,
  startDeliveryLog,
  deliveries,
  fill,
  fieldValues,
  invalidFields,
  openRetro,
  working,
  historyRows,
  copies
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

// ---- Kanał „poprawka”: „Tylko odczyt” najnowszej wizyty (stan 5a; projekt raty 3, 4.3–4.4; sonda K0, C1) ----
// Starsze wizyty tej samej osoby (porównanie w Analizie ma poprzednią wizytę); punkty listy jak POINTS.
const STARSZE = [['2024-06-17', 11, 143, 36, 2], ['2025-06-17', 12, 150, 41, 3]];

// Lista z punktem w 10 l. 0 mies. (miesiąc wiersza karty zaawansowanej — wiersz nieaktywny z dopiskiem).
const HISTORIA = [point('fikc-his-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-his-2', 'continue', 10, 0, 33, 141, 0.9),
  point('fikc-his-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-his-4', 'continue', 12, 3, 38, 149, 1.1)];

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

