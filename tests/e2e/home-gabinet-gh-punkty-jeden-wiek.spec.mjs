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
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { readyForPatient } from '../support/centile-live-fixture.mjs';
import { BLOCK, DIALOG, point, setup, newVisit, openTreatment, quiet, finishVisit, legendLayout } from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-12T10:00:00Z' });
test.setTimeout(240_000);

const GEN = { drug: 'Genotropin 12 mg' }, OMN = { drug: 'Omnitrope 10 mg' };
// Para (WK7): Kontynuacja z pierwszej wizyty u nas i Włączenie z innego ośrodka dopisane w DocPro w tym samym wieku.
const PARA = [point('fikc-wk4-k8', 'continue', 8, 6, 23.0, 121.0, 0.6, GEN), point('fikc-wk4-k', 'continue', 10, 0, 27.0, 130.0, 0.9, GEN),
  point('fikc-wk4-w', 'start', 10, 0, 26.8, 129.6, 0.6, OMN)];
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

test.describe('telefon (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
});
