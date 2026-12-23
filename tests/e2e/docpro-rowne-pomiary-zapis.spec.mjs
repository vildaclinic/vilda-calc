import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { finishDocProVisit, openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { closeChromeMenu, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';
import { encounter } from '../support/gh-punkty-karta-r3.mjs';
import { CHWILA, drugaWizyta, oknoPomiarow, pomiaryW, wiersz, zastosuj } from '../support/gabinet-poprawka-historii.mjs';

// K13, „Zapis wizyty z DocPro (K13-5 4)” przy P-PRO-HISTORY (docs/clinical/ALGORITHMS.md).
// Fikcyjny pacjent fikstury: wizyta z 17.06.2026, 13 lat 0 mies., 158 cm, 46 kg. Tydzień później ma te same
// liczby i ten sam wiek w miesiącach. Drugi test ma osobę z gabinet-poprawka-historii.mjs.
// Testy jednostkowe: tests/unit/docpro-tozsamosc-historii.test.mjs.
test.use({ serviceWorkers: 'block', chwila: '2026-06-24T13:00:00.000Z' });

async function otworzDocPro(page) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const confirmation = docpro.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  return docpro;
}

test('DocPro: równy wcześniejszy pomiar z poprawionym dniem nie blokuje zapisu i zachowuje swój identyfikator', async ({ page }) => {
  test.setTimeout(240_000);
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await useSavedFixturePlan(page, start);
  const visits = () => start.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
  const state = () => start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  const previous = await visits();
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await start.locator('#weight').fill('46');
  await start.locator('#height').fill('158');
  await start.locator('#height').blur();

  // Dzień wcześniejszego pomiaru poprawiony w Gabinecie. Wiek w miesiącach zostaje ten sam.
  const dialog = await otworzPomiaryWzrostu(start);
  const row = dialog.locator('[data-growth-row]').filter({ hasText: '17.06.2026' });
  await row.locator('[data-growth-calendar]').click();
  await dialog.locator('[data-growth-day="2026-06-18"]').click();
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
  const sameAge = rows => rows.filter(item => item.ageMonths === 156);
  const [earlier] = sameAge(await start.evaluate(() =>
    window.VildaDataImportExport.captureCurrentUserDataReadOnly().advanced.data.measurements));
  expect(earlier).toMatchObject({ uid: expect.stringMatching(/^m-/), dateISO: '2026-06-18', height: 158, weight: 46 });
  const { visitId } = await state();

  const docpro = await otworzDocPro(page);
  await expect(docpro.locator('#weight')).toHaveValue('46');
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  const saved = async () => (await visits()).find(item => item.visitId === visitId);
  await expect.poll(saved, { timeout: 60_000 }).toMatchObject({ payload: { user: { height: 158, weight: 46 } } });
  const first = await saved();
  // Dwa pomiary. Identyfikator i dzień ma tylko wcześniejszy, w obu historiach ten sam.
  const intake = sameAge(first.payload.intake.history);
  expect(intake).toHaveLength(2);
  expect(intake.filter(item => item.uid || item.dateISO))
    .toEqual([expect.objectContaining({ uid: earlier.uid, dateISO: '2026-06-18', height: 158, weight: 46 })]);
  expect(sameAge(first.payload.advanced.data.measurements))
    .toEqual([expect.objectContaining({ uid: earlier.uid, dateISO: '2026-06-18' })]);
  await expect.poll(async () => (await state()).busy, { timeout: 30_000 }).toBe(false);

  await closeChromeMenu(page);
  await finishDocProVisit(docpro);
  await expect.poll(async () => (await state()).mode, { timeout: 60_000 }).toBe('browse');
  expect(sameAge((await saved()).payload.intake.history)).toEqual(intake);
  expect((await visits()).filter(item => item.visitId !== visitId)).toEqual(previous);
});

test.describe('dzień pomiaru z poprzedniego zapisu', () => {
  test.use({ chwila: CHWILA, contextOptions: { reducedMotion: 'reduce' } });

  test('DocPro: dzień pomiaru usunięty w Gabinecie nie wraca do historii i nie zatrzymuje zapisu wizyty', async ({ page }) => {
    test.setTimeout(240_000);
    // Poprzednia wizyta ma ten pomiar we „Wzrastaniu” i w „Spożyciu”, z jednym identyfikatorem i dniem.
    const uid = 'm-fikc-dzien', pomiar = { ageYears: 11, ageMonths: 132, height: 146, weight: 36, uid, dateISO: '2024-06-20' };
    const { frame, id, pierwsza, druga } = await drugaWizyta(page, { shell: true, obie: [pomiar] });
    const formularz = dzien => {
      const wiersze = [{ h: 146, w: 36, uid, dzien, gh: '' }];
      return { wzrastanie: wiersze, spozycie: wiersze, kalkulator: wiersze };
    };
    await expect.poll(() => pomiaryW(frame, 132)).toEqual(formularz('2024-06-20'));
    const dialog = await oknoPomiarow(frame), { indeks } = await wiersz(dialog, 11, 0);
    await dialog.locator(`[data-growth-source-index="${indeks}"] [data-growth-calendar]`).click();
    await dialog.getByRole('dialog', { name: 'Data pomiaru' }).getByRole('button', { name: 'Usuń datę', exact: true }).click();
    await zastosuj(frame, dialog);
    await expect.poll(() => pomiaryW(frame, 132)).toEqual(formularz(''));

    await finishDocProVisit(await otworzDocPro(page));
    await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 60_000 }).toBe('browse');
    const zapisane = visitId => frame.evaluate(async ({ id, visitId, uid }) => {
      const { payload } = (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId);
      return [payload.advanced.data.measurements, payload.intake.history].map(rows => rows.filter(row => row.uid === uid)
        .map(({ height, weight, dateISO = null }) => ({ height, weight, dateISO })));
    }, { id, visitId, uid });
    const wObu = dateISO => Array.from({ length: 2 }, () => [{ height: 146, weight: 36, dateISO }]);
    expect(await zapisane(druga)).toEqual(wObu(null));
    expect(await zapisane(pierwsza)).toEqual(wObu('2024-06-20'));
  });
});
