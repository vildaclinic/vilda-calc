// P-TEMPO-GH-KOPIA: punkt leczenia GH i równy mu wiersz historii liczą się jako jeden pomiar, ale tabele i zapis działają
// jak bez tej reguły. Poprawka wiersza („Dane i pomiary”) albo jego kopii („Spożycie”) dotyczy tylko tego pomiaru: wizyta
// zapisuje się bez odmowy „… różnią się …”, nowa wartość jest w obu historiach i w liście, z której liczą się kalorie,
// a pomiar punktu zostaje. Dane wyłącznie fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { newVisit, openRetro, openTreatment, point, quiet } from '../support/gh-punkty-karta-r3.mjs';
import { CHWILA, LINIA, PUNKTY, analiza, drugaWizyta, oknoPomiarow, pomiaryW, wiersz, zakoncz, zapisW, zastosuj } from '../support/gabinet-poprawka-historii.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(240_000);

// Wiersz równy dawnemu punktowi GH „fikc-k13-1” (8 l. 0 mies., 130 cm, 26 kg), który nie ma ani dnia, ani identyfikatora.
const WIERSZ = { ageYears: 8, ageMonths: 96, height: 130, weight: 26, uid: 'fikc-obs-8-0' };
const pomiar = (w, uid = '', gh = '') => ({ h: 130, w, uid, gh });
const PUNKTU = pomiar(26, '', 'fikc-k13-1'), wierszem = w => pomiar(w, WIERSZ.uid);

// Kolejność wierszy nie ma znaczenia, a wiersze punktów GH we „Wzrastaniu” pomijamy.
const uporzadkuj = ({ wzrastanie, spozycie }) => Object.fromEntries(Object.entries({ wzrastanie: wzrastanie.filter(r => !r.gh), spozycie })
  .map(([k, rows]) => [k, rows.map(({ h, w, uid, gh }) => ({ h, w, uid, gh })).sort((a, b) => a.uid.localeCompare(b.uid) || a.w - b.w)]));
const wTabelach = (frame, miesiac) => expect.poll(async () => uporzadkuj(await pomiaryW(frame, miesiac)), { timeout: 30_000 });
const wZapisie = async (frame, id, visitId, miesiac) => uporzadkuj(await zapisW(frame, id, visitId, miesiac));
const punkty = frame => frame.evaluate(() => window.ghTherapyPoints.map(p => [p.id, p.height, p.weight, p.measurementUid ?? null]));

async function popraw(frame, lata, miesiace, masa) {
  const dialog = await oknoPomiarow(frame), row = await wiersz(dialog, lata, miesiace);
  await row.pole(3).fill(String(masa));
  await zastosuj(frame, dialog);
}

for (const { opis, bezSpozycia } of [
  { opis: 'obie historie zapisane', bezSpozycia: false },
  { opis: 'zapisane tylko „Wzrastanie”', bezSpozycia: true },
]) test(`poprawka wiersza równego dawnemu punktowi GH — zapis bez odmowy, nowa masa w obu historiach (${opis})`, async ({ page }) => {
  const { frame, id, druga } = await drugaWizyta(page, { obie: [WIERSZ], bezSpozycia });
  const przed = { wzrastanie: [wierszem(26)], spozycie: [PUNKTU, wierszem(26)] };
  // Samo otwarcie wizyty niczego nie zmienia: pomiar punktu i kopia wiersza stoją w „Spożyciu” obok siebie.
  await wTabelach(frame, 96).toEqual(przed);
  const lista = await punkty(frame);
  let wizyta = druga;
  if (bezSpozycia) {
    await zakoncz(frame, id);
    expect(await wZapisie(frame, id, druga, 96)).toEqual(przed);
    wizyta = await newVisit(frame, id, '160.8', '48');
    await wTabelach(frame, 96).toEqual(przed);
  }
  // Poprawka jest ostatnią czynnością przed zapisem.
  await popraw(frame, 8, 0, 27);
  const po = { wzrastanie: [wierszem(27)], spozycie: [PUNKTU, wierszem(27)] };
  await wTabelach(frame, 96).toEqual(po);
  // Z tej listy liczą się kalorie.
  await expect.poll(async () => (await pomiaryW(frame, 96)).kalkulator.map(({ w, gh }) => [w, gh]).sort((a, b) => a[0] - b[0])).toEqual([[26, PUNKTU.gh], [27, '']]);
  await zakoncz(frame, id);
  expect(await wZapisie(frame, id, wizyta, 96)).toEqual(po);
  expect(await punkty(frame)).toEqual(lista);
  await newVisit(frame, id, '161', '48.2');
  await wTabelach(frame, 96).toEqual(po);
});

// Oba wpisy bez identyfikatora i dnia: tabela chowa wtedy punkt za równym wierszem, także bez tej reguły. Po poprawce punkt
// wraca do „Wzrastania” przy następnym otwarciu wizyty. Kalorie biorą ostatni wiersz miesiąca, więc kopia punktu dopisana
// za poprawionym wierszem przywróciłaby dawną masę.
test('poprawka ostatniego pomiaru przed wizytą, równego dawnemu punktowi GH — kalorie liczą się z nowej masy', async ({ page }) => {
  const { frame, id, druga } = await drugaWizyta(page, { bezSpozycia: true, bezPierwszej: true, firstName: 'Poprawka-Kalorii',
    punkty: [PUNKTY[0], point('fikc-k13-3', 'continue', 13, 0, 46, 158, 0.9)], wzrastanie: [{ ageYears: 13, ageMonths: 156, height: 158, weight: 46 }] });
  // Kalkulator liczy z opóźnieniem: do pierwszego przeliczenia nowej wizyty listy jeszcze nie ma.
  const kalorie = () => frame.evaluate(() => [Math.round(window.intakeEstimatedKcalPerDay), (window.intakeHistory || []).filter(r => Math.round(r.ageMonths) === 156).map(r => r.weight)]);
  await expect.poll(kalorie, { timeout: 30_000 }).toEqual([2441, [46]]);
  await popraw(frame, 13, 0, 48);
  await expect.poll(kalorie, { timeout: 30_000 }).toEqual([2365, [48]]);
  const wzrastanie = async () => (await pomiaryW(frame, 156)).wzrastanie.map(({ w, gh }) => [w, gh]).sort((a, b) => a[0] - b[0]);
  expect(await wzrastanie()).toEqual([[48, '']]);
  await zakoncz(frame, id);
  expect((await zapisW(frame, id, druga, 156)).spozycie.map(({ w, gh }) => [w, gh])).toEqual([[48, '']]);
  await newVisit(frame, id, '160.8', '48');
  await expect.poll(kalorie, { timeout: 30_000 }).toEqual([2378, [48]]);
  expect(await wzrastanie()).toEqual([[46, 'fikc-k13-3'], [48, '']]);
});

// Punkt wsteczny z „Wybierz z historii pomiarów” niesie identyfikator wiersza, a wiersz zostaje w tabeli do poprawiania.
// Poprawka takiego wiersza blokowała zapis także przed zmianą P-TEMPO-GH-KOPIA.
test('poprawka wiersza, z którego w Karcie powstał punkt GH — ta sama wartość w obu historiach, punkt bez zmian', async ({ page }) => {
  const { frame, id } = await drugaWizyta(page, { obie: [{ ageYears: 11, ageMonths: 132, height: 146.5, weight: 37, uid: 'fikc-obs-11-0' }] });
  await openTreatment(frame);
  const okno = await openRetro(frame);
  await okno.getByRole('button', { name: 'Wybierz z historii pomiarów' }).click();
  await okno.locator('.vpt-ghp-history-row').filter({ hasText: '146,5' }).click();
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno).toHaveCount(0, { timeout: 30_000 });
  await quiet(frame, id);
  const lista = await punkty(frame);
  expect(lista).toContainEqual([expect.any(String), 146.5, 37, 'fikc-obs-11-0']);
  await zakoncz(frame, id);
  const trzecia = await newVisit(frame, id, '160.8', '48');
  // K13, decyzja 3 z 22.12.2026: punkt powstał z tego wiersza (ma jego identyfikator), więc poprawka obejmuje też kopię.
  const dialog = await oknoPomiarow(frame), row = await wiersz(dialog, 11, 0);
  await row.pole(3).fill('38');
  await expect(row.linia).toHaveText(LINIA);
  await zastosuj(frame, dialog);
  const wiersz38 = [{ h: 146.5, w: 38, uid: 'fikc-obs-11-0', gh: '' }];
  await wTabelach(frame, 132).toEqual({ wzrastanie: wiersz38, spozycie: wiersz38 });
  await expect.poll(async () => (await pomiaryW(frame, 132)).kalkulator.map(({ w, uid }) => [w, uid])).toEqual([[38, 'fikc-obs-11-0']]);
  await zakoncz(frame, id);
  expect(await wZapisie(frame, id, trzecia, 132)).toEqual({ wzrastanie: wiersz38, spozycie: wiersz38 });
  expect(await punkty(frame)).toEqual(lista);
  await newVisit(frame, id, '161', '48.2');
  await wTabelach(frame, 132).toEqual({ wzrastanie: wiersz38, spozycie: wiersz38 });
});

// Ostatni pomiar przed wizytą decyduje o kaloriach. Punkt zapisany z niego nie zatrzymuje dawnej masy w „Spożyciu”.
test('poprawka ostatniego pomiaru przed wizytą, z którego w Karcie powstał punkt GH — kalorie liczą się z nowej masy', async ({ page }) => {
  const { frame, id } = await drugaWizyta(page, { bezSpozycia: true, bezPierwszej: true, firstName: 'Poprawka-Punktu' });
  await openTreatment(frame);
  const okno = await openRetro(frame);
  await okno.getByRole('button', { name: 'Wybierz z historii pomiarów' }).click();
  await okno.locator('.vpt-ghp-history-row').filter({ hasText: '158' }).click();
  await okno.locator('[data-gh-field="podawana"]').fill('0.9');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno).toHaveCount(0, { timeout: 30_000 });
  await quiet(frame, id);
  const lista = await punkty(frame);
  expect(lista).toContainEqual([expect.any(String), 158, 46, expect.stringMatching(/^m-visit-/)]);
  await zakoncz(frame, id);
  const trzecia = await newVisit(frame, id, '160.8', '48');
  const kalorie = () => frame.evaluate(() => [Math.round(window.intakeEstimatedKcalPerDay), (window.intakeHistory || []).filter(r => Math.round(r.ageMonths) === 156).map(r => r.weight)]);
  await expect.poll(kalorie, { timeout: 30_000 }).toEqual([2454, [46]]);
  await popraw(frame, 13, 0, 48);
  await expect.poll(kalorie, { timeout: 30_000 }).toEqual([2378, [48]]);
  await zakoncz(frame, id);
  const zapis = await zapisW(frame, id, trzecia, 156);
  expect([zapis.wzrastanie, zapis.spozycie].map(rows => rows.map(({ w }) => w))).toEqual([[48], [48]]);
  expect(await punkty(frame)).toEqual(lista);
  await newVisit(frame, id, '161', '48.2');
  await expect.poll(kalorie, { timeout: 30_000 }).toEqual([2392, [48]]);
});

test('poprawka i usunięcie kopii wiersza w „Szacowanym spożyciu energii” — pomiar punktu GH zostaje', async ({ page }) => {
  const { frame, id, druga } = await drugaWizyta(page, { obie: [WIERSZ] });
  const spozycie = async dzialanie => {
    await analiza(frame);
    const tools = frame.locator('#vhomeOtherToolsToggle');
    if (await tools.getAttribute('aria-expanded') === 'false') await tools.click();
    await frame.locator('[data-home-tool="intake"]').click();
    const dialog = frame.locator('#vhomeToolDialog'), body = dialog.frameLocator('iframe[data-home-tool-draft]');
    const rows = body.locator('.vhome-tool-intake-row').filter({ has: body.locator('input.intake-ht') });
    await expect(rows.first()).toBeVisible();
    // Wiersz punktu GH jest tylko do odczytu, kopię wiersza ręcznego można zmienić.
    const indeksy = await rows.evaluateAll(list => list.flatMap((r, i) => r.querySelector('.intake-ageY').value === '8' &&
      Number(r.querySelector('.intake-ageM').value || 0) === 0 && !r.querySelector('.intake-wt').disabled && !r.querySelector('.intake-wt').readOnly ? [i] : []));
    expect(indeksy).toHaveLength(1);
    await dzialanie(rows.nth(indeksy[0]));
    await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  await spozycie(async row => { await row.locator('input.intake-wt').fill('27'); await row.locator('input.intake-wt').blur(); });
  await wTabelach(frame, 96).toEqual({ wzrastanie: [wierszem(27)], spozycie: [PUNKTU, wierszem(27)] });
  await spozycie(row => row.getByRole('button', { name: 'Usuń pomiar', exact: true }).click());
  await wTabelach(frame, 96).toEqual({ wzrastanie: [], spozycie: [PUNKTU] });
  await zakoncz(frame, id);
  expect(await wZapisie(frame, id, druga, 96)).toEqual({ wzrastanie: [], spozycie: [PUNKTU] });
  // Punkt ma swój wiersz w obu tabelach.
  await newVisit(frame, id, '160.8', '48');
  await expect.poll(() => pomiaryW(frame, 96), { timeout: 30_000 }).toMatchObject({ wzrastanie: [{ h: 130, w: 26, gh: 'fikc-k13-1' }], spozycie: [{ h: 130, w: 26, gh: 'fikc-k13-1' }] });
});
