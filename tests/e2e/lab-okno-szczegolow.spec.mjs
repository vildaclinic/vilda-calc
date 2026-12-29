import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { otworzBadaniaGabinetu } from '../support/oczekujacy-wynik-karta.mjs';

// P-BADANIA-OKNO (zlecenie właściciela 2026-12-29): zmiana innego wpisu pacjenta w tle nie zamyka okna
// „Szczegóły wyniku”. Gabinet w powłoce i strona samodzielna; wyłącznie fikcyjny sejf.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120_000);
test.beforeEach(async ({ page, baseURL }) => {
  await page.route(url => url.origin !== new URL(baseURL).origin && !/^(data|blob):$/.test(url.protocol), route => route.abort());
});

for (const shell of [true, false]) {
  test(`${shell ? 'powłoka' : 'samodzielnie'}: zapis w tle zostawia okno, zmiana wyniku je aktualizuje, usunięcie zamyka`, async ({ page }) => {
    const { frame: start, ids } = await createFictionalVault(page, { shell });
    const zapisz = (note) => start.evaluate(n => window.VildaVault.savePatientNote(n).then(z => z.id), { patientId: ids.b, ...note });
    const wynik = (value, valueNum) => ({ title: 'Fikcyjne TSH', body: '', category: 'wynik-badania', clinicalDateISO: '2026-06-02',
      labResult: { test: 'TSH (tyreotropina)', testKey: 'tsh', value, valueNum, unit: 'mIU/L' } });
    const id = await zapisz(wynik('2,1', 2.1));
    await otworzBadaniaGabinetu(start, ids.b);
    const badania = start.locator('.vilda-patient-lab-section');
    const wiersz = badania.locator(`.vilda-lab-hist-result-row[data-note-id="${id}"]`);
    await wiersz.click();
    const okno = start.locator('#labResultDetailsDialog');
    await expect(okno).toBeVisible();
    // Znacznik na elemencie okna: po odświeżeniu ma to być to samo okno, a nie otwarte drugi raz.
    await okno.evaluate(el => { el.dataset.testOkno = '1'; });
    const toSamo = start.locator('#labResultDetailsDialog[data-test-okno="1"]');

    // Drugi wynik zapisany w tle pojawia się na liście pod oknem: odświeżenie na pewno się odbyło.
    const drugi = await zapisz({ ...wynik('1,8', 1.8), clinicalDateISO: '2026-03-02', labResult: { test: 'fT4 (wolna tyroksyna)', testKey: 'ft4', value: '15', valueNum: 15, unit: 'pmol/L' } });
    await expect(badania.locator(`.vilda-lab-hist-result-row[data-note-id="${drugi}"]`)).toBeAttached({ timeout: 20_000 });
    await expect(toSamo).toBeVisible();

    await zapisz({ id, ...wynik('3,4', 3.4) });
    await expect(toSamo.locator('.vilda-lab-hist-detail-value')).toHaveText('3,4', { timeout: 20_000 });

    // „Edytuj wpis” z odświeżonego okna otwiera właściwy wpis.
    await toSamo.getByRole('button', { name: 'Edytuj wpis', exact: true }).click();
    const edytor = start.getByRole('dialog', { name: /Edytuj notatkę/ });
    await expect(edytor.locator('.b3-lab-value-row input').first()).toHaveValue(/3,4/);
    await edytor.getByRole('button', { name: 'Anuluj', exact: true }).click();
    await expect(edytor).toHaveCount(0);

    await wiersz.click();
    await expect(okno).toBeVisible();
    await start.evaluate(noteId => window.VildaVault.removePatientNote(noteId), id);
    await expect(okno).toHaveCount(0, { timeout: 20_000 });
    await expect(wiersz).toHaveCount(0);
  });
}
