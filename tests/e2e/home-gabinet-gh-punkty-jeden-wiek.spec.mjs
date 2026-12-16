// Decyzje właściciela WK 4 i L 8 (2026-12-12, makieta etapu 4c, plansze WK7–WK13) w Karcie pacjenta, otwarta wizyta w Gabinecie.
// - WK 4 p. 1–3, 5: dwa punkty leczenia w jednym wieku (para zapisana w DocPro przed #1261) — ostrzeżenie nad listą, dopisek
//   „ten sam wiek”, „Połącz punkty z 10 l. 0 mies.” → okno bez wyboru domyślnego; zostaje Włączenie z danymi wybranej
//   Kontynuacji, drugi punkt (z wcześniejszej wizyty) unieważniony jako „Punkt zdublowany” z notatką; zapis wizyty i ponowne
//   otwarcie strony zachowują jeden punkt z rodzajem i danymi.
// - WK 4 p. 6: Karta poza otwartą wizytą — samo ostrzeżenie z informacją, gdzie połączyć, bez przycisku.
// - L 8 (p. 9–10): „Edytuj” Włączenia na Kontynuację — linia pod polem „Rodzaj punktu”, zapis, linia stanu, linia „Kurs bez
//   „Włączenia leczenia”…”, potem Włączenie dopisane wstecz.
// - WK 4 p. 12: telefon — przycisk na całą szerokość, karty wyboru jedna pod drugą, bez przewijania w bok.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { readyForPatient } from '../support/centile-live-fixture.mjs';
import {
  BLOCK, DIALOG, HEADER, NATIVE, point, setup, newVisit, openTreatment, quiet, measure, showGhBlock, openEdit, openRetro, fill,
  finishVisit, legendLayout
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-12T10:00:00Z' });
test.setTimeout(240_000);

const GEN = { drug: 'Genotropin 12 mg' }, OMN = { drug: 'Omnitrope 10 mg' };
// Para (WK7): Kontynuacja z pierwszej wizyty u nas i Włączenie z innego ośrodka dopisane w DocPro w tym samym wieku.
const PARA = [point('fikc-wk4-k8', 'continue', 8, 6, 23.0, 121.0, 0.6, GEN), point('fikc-wk4-k', 'continue', 10, 0, 27.0, 130.0, 0.9, GEN),
  point('fikc-wk4-w', 'start', 10, 0, 26.8, 129.6, 0.6, OMN)];
// L 8 (WK10): Karta zapisała Włączenie zamiast Kontynuacji; potem dwie Kontynuacje wsteczne.
const L8 = [point('fikc-l8-1', 'continue', 8, 5, 22.0, 120.5, 0.65, GEN), point('fikc-l8-2', 'continue', 9, 5, 24.5, 126.0, 0.75, GEN),
  point('fikc-l8-w', 'start', 10, 0, 27.0, 130.0, 0.9, GEN)];
const OSTRZEZENIE = 'W wieku 10 l. 0 mies. pacjent ma dwa punkty leczenia GH: Włączenie leczenia i Kontynuację leczenia. Karta '
  + 'pokazuje dawkę i preparat tylko z jednego z nich — połącz je w jeden punkt.';
const SKUTEK = 'Zostanie: Włączenie leczenia, 10 l. 0 mies. — Genotropin 12 mg, 0,90 mg/d, 130,0 cm, 27,0 kg. Drugi punkt '
  + '(Omnitrope 10 mg, 0,6 mg/d) zostanie unieważniony jako zdublowany: przekreślony na liście, jego dane w Notatkach, a pomiar '
  + '129,6 cm, 26,8 kg zniknie z historii pomiarów.';
const POLACZONO = 'Połączono punkty z 10 l. 0 mies.: zostało Włączenie leczenia (Genotropin 12 mg, 0,90 mg/d). Drugi punkt '
  + 'unieważniony — przyczyna w Notatkach. Wskaźniki przeliczone.';
const ZOSTAJE = { ...PARA[1], type: 'start' };

const modul = frame => frame.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null));
const notes = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
  .filter(note => String(note.id).startsWith('gh-uniewaznienie-')).map(note => ({ title: note.title, body: note.body })), id);
const zapisana = (target, id, visitId) => target.evaluate(async ({ patientId, visitId }) => {
  const row = (await window.VildaVault.getPatientVisits(patientId)).find(r => r.visitId === visitId);
  return row ? row.payload.ghTherapyPoints || [] : null;
}, { patientId: id, visitId });
const invalidated = frame => frame.locator(`${BLOCK} tbody tr.is-invalidated`).evaluateAll(rows => rows.map(row => ({
  id: row.dataset.ghInvalidatedId, chip: row.querySelector('.vpt-ghp-chip')?.textContent || null,
  line: row.nextElementSibling?.matches('tr.vpt-ghp-uw2') ? row.nextElementSibling.innerText.replace(/\s+/g, ' ').trim() : null })));
const activeIds = frame => frame.locator(`${BLOCK} tbody tr[data-gh-point-id]`).evaluateAll(rows => rows.map(row => row.dataset.ghPointId));

test('WK 4: ostrzeżenie, „ten sam wiek”, okno bez wyboru domyślnego; połączenie zostawia Włączenie z danymi Kontynuacji, drugi punkt unieważniony z notatką; po zapisie wizyty i ponownym otwarciu strony — jeden punkt', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points: PARA, firstName: 'Jeden-Wiek', age: 10, height: 133.0, weight: 28.5 });
  const visitId = await newVisit(frame, id, '133.0', '28.5');
  const block = frame.locator(BLOCK);
  const warn = block.locator('[data-gh-points-same-age="120"]');
  await expect(warn).toHaveText(OSTRZEZENIE);
  await expect(block.locator('tbody tr[data-gh-point-same-age]')).toHaveCount(2);
  for (const row of await block.locator('tbody tr[data-gh-point-same-age]').all()) await expect(row).toContainText('ten sam wiek');
  // Ostrzeżenie i przycisk nad tabelą.
  const merge = block.getByRole('button', { name: 'Połącz punkty z 10 l. 0 mies.' });
  await expect(merge).toBeEnabled();
  expect(await block.evaluate(node => node.querySelector('[data-treatment-action="gh-merge"]')
    .compareDocumentPosition(node.querySelector('table')) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();

  await merge.click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'laczenie');
  await expect(dialog.getByRole('heading', { name: 'Połącz punkty leczenia' })).toBeFocused();
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('W wieku 10 l. 0 mies. są dwa punkty leczenia GH. Zostanie jeden — '
    + '„Włączenie leczenia” z danymi punktu, który wybierzesz.');
  const group = dialog.getByRole('group', { name: 'Którego punktu dane zostają? (wymagane)' });
  const radios = group.getByRole('radio');
  await expect(radios).toHaveCount(2);
  // K5-7: legenda grupy nad pierwszą kartą wyboru, nie na niej.
  expect(await legendLayout(group)).toEqual({ position: 'static', overlap: false });
  await expect(group.locator('.vpt-ghp-merge-card')).toHaveText([
    /^Włączenie leczenia\s*Omnitrope 10 mg · 0,6 mg\/d \(0,022 mg\/kg\/d\) · 129,6 cm · 26,8 kg$/,
    /^Kontynuacja leczenia\s*Genotropin 12 mg · 0,90 mg\/d \(0,033 mg\/kg\/d\) · 130,0 cm · 27,0 kg$/]);
  for (const r of await radios.all()) await expect(r).not.toBeChecked();
  await expect(dialog.locator('.vpt-ghp-merge-effect')).toBeHidden();
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Anuluj', 'Połącz punkty']);

  // Bez wyboru — odmowa w oknie, nic się nie zmienia.
  await dialog.getByRole('button', { name: 'Połącz punkty' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Nie połączono: wybierz punkt, którego dane zostają.');
  await expect(radios.first()).toHaveAttribute('aria-invalid', 'true');
  expect((await modul(frame)).map(p => p.id)).toEqual(PARA.map(p => p.id));

  await group.getByRole('radio', { name: /^Kontynuacja leczenia/ }).check();
  await expect(dialog.locator('.vpt-ghp-merge-effect')).toHaveText(SKUTEK);
  await expect(radios.first()).not.toHaveAttribute('aria-invalid', 'true');
  await dialog.getByRole('button', { name: 'Połącz punkty' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(block.locator('.vpt-ghp-status')).toHaveText(POLACZONO, { timeout: 20_000 });
  expect(await modul(frame)).toEqual([PARA[0], ZOSTAJE]);
  await expect(block.locator('[data-gh-points-same-age], tbody tr[data-gh-point-same-age]')).toHaveCount(0);
  await expect.poll(() => invalidated(frame), { timeout: 15_000 }).toEqual([{ id: 'fikc-wk4-w', chip: 'Unieważniony',
    line: 'Unieważniono 12.12.2026 · Przyczyna: Punkt zdublowany · zobacz w Notatkach' }]);
  await expect.poll(() => activeIds(frame)).toEqual(['fikc-wk4-k', 'fikc-wk4-k8']);
  const invalidDrug = block.locator('tr.is-invalidated .vpt-ghp-c-preparat');
  await expect(invalidDrug).toHaveText(OMN.drug);
  await expect(invalidDrug).toHaveCSS('text-decoration-line', 'line-through');
  await expect(block.locator('tr[data-gh-point-id] .vpt-ghp-c-preparat')).toHaveText([GEN.drug, GEN.drug]);
  const saved = await notes(frame, id);
  expect(saved).toHaveLength(1);
  expect(saved[0].title).toBe('Unieważniono punkt leczenia GH — 10 l. 0 mies.');
  expect(saved[0].body.split('\n').slice(0, 2)).toEqual([
    'Włączenie leczenia, 10 l. 0 mies.: Omnitrope 10 mg, 0,6 mg/d (0,022 mg/kg/d), program SNP; pomiar 129,6 cm · 26,8 kg.',
    'Przyczyna: Punkt zdublowany.']);

  await quiet(frame, id);
  await expect.poll(() => zapisana(frame, id, visitId), { timeout: 30_000 }).toEqual([PARA[0], ZOSTAJE]);
  await finishVisit(frame, id);
  expect(await zapisana(frame, id, visitId)).toEqual([PARA[0], ZOSTAJE]);

  // Ponowne otwarcie strony: jeden punkt 10 l. 0 mies. (Włączenie, Genotropin 0,90 mg/d), bez ostrzeżenia.
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(page, id);
  await quiet(page, id);
  expect(await zapisana(page, id, visitId)).toEqual([PARA[0], ZOSTAJE]);
  await openTreatment(page);
  const blokPo = page.locator(BLOCK);
  await expect(blokPo.locator('tbody tr[data-gh-point-id]')).toHaveCount(2, { timeout: 20_000 });
  await expect(blokPo.locator('[data-gh-points-same-age]')).toHaveCount(0);
  const wiersz = blokPo.locator('tbody tr[data-gh-point-id="fikc-wk4-k"]');
  await expect(wiersz.getByRole('cell').nth(1)).toHaveText(GEN.drug);
  await expect(wiersz.getByRole('cell').nth(5)).toHaveText('Włączenie');
  await expect(wiersz).toContainText('0,90 mg/d');
  expect(await modul(page)).toEqual([PARA[0], ZOSTAJE]);
  expect(await notes(page, id)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('WK 4 p. 5: punkt dodany w tej wizycie znika bez unieważnienia i bez notatki', async ({ page }) => {
  const { frame, id } = await setup(page, { points: [PARA[0], PARA[1]], firstName: 'Jeden-Wiek-Ta' });
  await newVisit(frame, id, '133.0', '28.5');
  // Para powstaje w tej wizycie: lista robocza dostaje Włączenie w tym samym wieku (jak dawny zapis DocPro).
  await frame.evaluate(p => { const A = window.VildaGhPunkty; A.zapisz([...A.wczytaj(), p]); }, PARA[2]);
  const block = frame.locator(BLOCK);
  await block.getByRole('button', { name: 'Połącz punkty z 10 l. 0 mies.' }).click();
  const dialog = frame.locator(DIALOG);
  await dialog.getByRole('radio', { name: /^Kontynuacja leczenia/ }).check();
  await expect(dialog.locator('.vpt-ghp-merge-effect')).toHaveText('Zostanie: Włączenie leczenia, 10 l. 0 mies. — Genotropin 12 mg, '
    + '0,90 mg/d, 130,0 cm, 27,0 kg. Drugi punkt (Omnitrope 10 mg, 0,6 mg/d) zostanie usunięty — dodano go w tej wizycie, a jego '
    + 'pomiar 129,6 cm, 26,8 kg zniknie z historii pomiarów.');
  await dialog.getByRole('button', { name: 'Połącz punkty' }).click();
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Połączono punkty z 10 l. 0 mies.: zostało Włączenie leczenia '
    + '(Genotropin 12 mg, 0,90 mg/d). Drugi punkt usunięty. Wskaźniki przeliczone.', { timeout: 20_000 });
  expect(await modul(frame)).toEqual([PARA[0], ZOSTAJE]);
  await expect(block.locator('tbody tr.is-invalidated')).toHaveCount(0);
  expect(await notes(frame, id)).toEqual([]);
});

test('WK 4 p. 6: bez otwartej wizyty — samo ostrzeżenie z informacją, gdzie połączyć, bez przycisku', async ({ page }) => {
  const { frame, id } = await setup(page, { points: PARA, firstName: 'Jeden-Wiek-Odczyt' });
  await openPatientOverview(frame, id);
  await quiet(frame, id);
  await openTreatment(frame);
  const block = frame.locator(BLOCK);
  await expect(block.locator('[data-gh-points-same-age="120"]')).toHaveText(OSTRZEZENIE
    + ' Połączysz je w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
  await expect(block.locator('[data-treatment-action="gh-merge"]')).toHaveCount(0);
  await expect(block.locator('tbody tr[data-gh-point-same-age]')).toHaveCount(2);
});

test('L 8: „Edytuj” Włączenia na Kontynuację — linia w oknie, zapis, linia stanu i „Kurs bez Włączenia”; potem Włączenie wstecz', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points: L8, firstName: 'Przeniesiony-L8', age: 10, height: 133.0, weight: 28.5 });
  const visitId = await newVisit(frame, id, '133.0', '28.5');
  const block = frame.locator(BLOCK);
  let dialog = await openEdit(frame, 'fikc-l8-w');
  const linia = dialog.locator('.vpt-ghp-typ-warn');
  await expect(linia).toBeHidden();
  await fill(dialog, { typ: 'continue' });
  await expect(linia).toHaveText('To Włączenie stanie się Kontynuacją, a kurs zostanie bez „Włączenia leczenia”. Prawdziwy początek '
    + 'leczenia dopisz potem przez „Dodaj punkt wsteczny”.');
  await expect(dialog.getByLabel('Rodzaj punktu')).toHaveAccessibleDescription(/To Włączenie stanie się Kontynuacją/);
  await fill(dialog, { typ: 'start' });
  await expect(linia).toBeHidden();
  await fill(dialog, { typ: 'continue' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Zapisano zmianę punktu z 10 l. 0 mies.: to teraz Kontynuacja leczenia. '
    + 'Dopisz Włączenie przez „Dodaj punkt wsteczny”. Wskaźniki przeliczone.', { timeout: 20_000 });
  expect((await modul(frame)).map(p => [p.id, p.type])).toEqual([['fikc-l8-1', 'continue'], ['fikc-l8-2', 'continue'], ['fikc-l8-w', 'continue']]);
  await expect(block).toContainText('Kurs bez „Włączenia leczenia”');

  // Włączenie wstecz w 7 l. 5 mies. (WK11 krok 4).
  dialog = await openRetro(frame);
  await expect(dialog.getByLabel('Rodzaj punktu')).toHaveValue('start');
  await fill(dialog, { lata: '7', miesiace: '5', wzrost: '112,0', masa: '19,0', dawka: '0,45' });
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await modul(frame)).map(p => [p.id, p.type]).find(([, t]) => t === 'start') || null, { timeout: 20_000 })
    .not.toBeNull();
  await expect(block).not.toContainText('Kurs bez „Włączenia leczenia”');
  // Karta zapisuje wizytę z nowym punktem w tle („Zapisywanie wizyty…”), potem pokazuje linię stanu. „Zakończ wizytę” jest
  // w tym czasie aktywne i kliknięcie czeka na ten zapis (P-ZAKONCZ-AKTYWNY, P-ZAKONCZ-W-TRAKCIE-ZAPISU); test sprawdza
  // najpierw tekst linii stanu, więc kończy wizytę po nim.
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Zapisano punkt „Włączenie leczenia” (7 l. 5 mies., 0,45 mg/d). '
    + 'Wskaźniki przeliczone.', { timeout: 20_000 });
  await quiet(frame, id);
  await finishVisit(frame, id);
  const typy = (await zapisana(frame, id, visitId)).map(p => [p.ageYears, p.ageMonths, p.type]).sort((a, b) => a[0] * 12 + a[1] - b[0] * 12 - b[1]);
  expect(typy).toEqual([[7, 5, 'start'], [8, 5, 'continue'], [9, 5, 'continue'], [10, 0, 'continue']]);
  expect(await notes(frame, id)).toEqual([]);
  expect(errors).toEqual([]);
});

test.describe('telefon (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('WK 4 p. 12: przycisk „Połącz punkty” na całą szerokość, karty wyboru jedna pod drugą, bez przewijania w bok', async ({ page }) => {
    const { frame, id } = await setup(page, { points: PARA, firstName: 'Jeden-Wiek-Telefon', age: 10, height: 133.0, weight: 28.5 });
    await openVisitAnalysis(frame, 'new');
    await measure(frame, '133.0', '28.5');
    await quiet(frame, id);
    await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
    await expect(frame.locator(NATIVE)).toBeVisible();
    await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
    await showGhBlock(frame);
    const block = frame.locator(BLOCK);
    const merge = block.getByRole('button', { name: 'Połącz punkty z 10 l. 0 mies.' });
    await expect(merge).toBeVisible();
    const uklad = await block.evaluate(node => {
      const b = node.querySelector('[data-treatment-action="gh-merge"]').getBoundingClientRect();
      const box = node.querySelector('[data-treatment-action="gh-merge"]').closest('.vpt-ghp-fix').getBoundingClientRect();
      return { szer: Math.round(b.width), pudlo: Math.round(box.width), wys: b.height, prawo: b.right, okno: window.innerWidth,
        przewijanie: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(uklad.szer).toBe(uklad.pudlo);
    expect(uklad.wys).toBeGreaterThanOrEqual(44);
    expect(uklad.prawo).toBeLessThanOrEqual(uklad.okno);
    expect(uklad.przewijanie).toBeLessThanOrEqual(0);
    await merge.tap();
    const dialog = frame.locator(DIALOG);
    await expect(dialog).toBeVisible();
    expect(await legendLayout(dialog.getByRole('group', { name: 'Którego punktu dane zostają? (wymagane)' })))
      .toEqual({ position: 'static', overlap: false });
    const karty = await dialog.locator('.vpt-ghp-merge-card').evaluateAll(cards => cards.map(c => {
      const r = c.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), right: r.right, h: r.height };
    }));
    expect(karty).toHaveLength(2);
    expect(karty[0].left).toBe(karty[1].left);
    expect(karty[1].top).toBeGreaterThan(karty[0].top);
    for (const k of karty) { expect(k.right).toBeLessThanOrEqual(390); expect(k.h).toBeGreaterThanOrEqual(44); }
    await dialog.getByRole('radio', { name: /^Kontynuacja leczenia/ }).tap();
    await expect(dialog.locator('.vpt-ghp-merge-effect')).toHaveText(SKUTEK);
  });
});
