// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA) w powłoce app.html: okno punktu leczenia w bloku „Punkty leczenia” Karty
// pacjenta na Starcie, gdy lekarz w trakcie okna przechodzi gdzie indziej w powłoce:
// - „Tylko odczyt”: baza pacjentów z DocPro w trakcie zapisu poprawki (Start odtwarza wspólny stan i przebudowuje Kartę —
//   okno znika): po zakończeniu zapisu wynik ustalony z wiersza wizyty i pokazany w bloku;
// - inny panel powłoki (Jednostki lab.) w trakcie okna, zapisu albo przeładowania widoku, potem powrót przyciskiem karty
//   w menu (Karta bez ponownego wczytania wizyty, P-KARTA-Z-MENU): panel i historia powłoki, wynik poprawki w bloku;
// - zmiana pacjenta z wyszukiwarki w nagłówku powłoki w trakcie okna.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openMenuPatient, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { czekajNaKarte, przejdzDoJednostek } from '../support/karta-z-menu.mjs';
import {
  BLOCK, DIALOG, HEADER, point, setup, newVisit, openTreatment, visitRows, fill, openEdit, openRetro, encounter
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(Number(process.env.GHP_TIMEOUT || 300_000));

const POINTS_A = [point('fikc-pow-a1', 'start', 9, 3, 26, 130, 0.8), point('fikc-pow-a2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-pow-a3', 'continue', 11, 3, 33, 142, 1.0)];
const POINTS_B = [point('fikc-pow-b1', 'start', 8, 2, 25, 128, 0.7)];
const PO_PRZEJSCIU_MS = 2600; // panel docelowy odtwarza wspólny stan i sesję główną po przejściu
const SEARCH = 'Szukaj we wszystkich pacjentach i sprawach';
const STATUS = `${BLOCK} .vpt-ghp-status`;

async function panelReady(frame) {
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.__vildaPersistRestoring && !window.__vildaLustroWpis && !window.VildaDobAge?.restorePending());
}
async function go(page, pane) {
  const menu = await visibleChromeMenu(page);
  await menu.locator(pane === 'DocPro' ? 'a[href="docpro.html"]' : 'a[href="index.html"]').click();
  await expect(page.locator(`iframe.app-pane[title="${pane}"]`)).toBeVisible();
  const frame = await shellFrame(page, pane);
  await panelReady(frame);
  await page.waitForTimeout(PO_PRZEJSCIU_MS);
  return frame;
}
async function professionalModule(docpro) {
  await readyForPatient(docpro);
  await docpro.waitForFunction(() => window.VildaInit?.isInitialized('app:professional-module')
    && window.VildaDocproStatePersistence?.isReady());
  const confirm = docpro.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await expect(docpro.locator('#professionalOverlay')).toBeHidden();
}
// „Baza pacjentów” z menu przy otwartym DocPro: baza otwiera się na Starcie, który przy przejściu odtwarza wspólny stan.
async function directoryFromDocpro(page) {
  await professionalModule(await go(page, 'DocPro'));
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
}
async function directoryRow(page, target) {
  for (const candidate of page.frames()) {
    if (await candidate.locator(`.pt-row[data-patient-id="${target}"] .pt-row-open`).isVisible().catch(() => false)) return candidate;
  }
  return null;
}
// Karta → Leczenie po powrocie (bez otwartej wizyty Start może pokazać ekran startowy — przycisk karty w menu).
async function treatmentAgain(frame) {
  const overview = frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true });
  if (!await overview.isVisible()) await (await visibleChromeMenu(frame.page())).locator('[data-menu-patient-card]').click();
  await openTreatment(frame);
}
const currentPatient = frame => frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
// Wstrzymanie VildaVault.updateSnapshotPayload w ramce Startu do zwolnienia: 'przed' — przed sejfem (sejf sprawdza tożsamość
// okna po zwolnieniu), 'po' — zapis w sejfie od razu, pokwitowanie po zwolnieniu.
const wstrzymajZapis = (frame, kiedy) => frame.evaluate(kiedy => {
  const vault = window.VildaVault, update = vault.updateSnapshotPayload;
  let zwolnij; const brama = new Promise(resolve => { zwolnij = resolve; });
  window.__ghpWstrzymane = 0; window.__ghpWSejfie = false;
  window.__ghpZwolnij = () => { vault.updateSnapshotPayload = update; zwolnij(); };
  vault.updateSnapshotPayload = function (...args) {
    vault.updateSnapshotPayload = update;
    window.__ghpWstrzymane += 1;
    return kiedy === 'przed' ? brama.then(() => update.apply(vault, args))
      : update.apply(vault, args).then(r => { window.__ghpWSejfie = true; return brama.then(() => r); },
        e => brama.then(() => Promise.reject(e)));
  };
}, kiedy);

for (const wariant of ['odrzucony', 'zapisany']) {
  test(`powłoka, „Tylko odczyt”: baza pacjentów z DocPro w trakcie zapisu poprawki — okno znika; wynik ustalony z wiersza wizyty w bloku (${wariant})`, async ({ page }) => {
    const { frame: start, id } = await setup(page, { points: POINTS_A, firstName: 'Powloka-Przerwana-' + wariant, shell: true, kanalPoprawki: true });
    await openTreatment(start);
    const [latest] = await visitRows(start, id);
    const dialog = await openRetro(start);
    await expect(dialog).toHaveAttribute('data-gh-point-channel', 'poprawka');
    await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
    await wstrzymajZapis(start, wariant === 'odrzucony' ? 'przed' : 'po');
    await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
    await expect.poll(() => start.evaluate(() => window.__ghpWstrzymane)).toBe(1);
    if (wariant === 'zapisany') await expect.poll(() => start.evaluate(() => window.__ghpWSejfie)).toBe(true);
    // Baza pacjentów z DocPro: Start przy przejściu odtwarza wspólny stan i przebudowuje Kartę — okno znika bez komunikatu.
    await directoryFromDocpro(page);
    let now = await shellFrame(page, 'Start');
    await expect(now.locator(DIALOG)).toHaveCount(0, { timeout: 15_000 });
    await now.evaluate(() => window.__ghpZwolnij());
    await page.waitForTimeout(2_000);
    expect(await currentPatient(now)).toBe(id);
    const rows = await visitRows(now, id);
    if (wariant === 'odrzucony') expect(rows[0], 'poprawka nie trafiła do sejfu').toEqual(latest);
    else {
      expect(rows[0]).toMatchObject({ snapshotId: latest.snapshotId, rev: latest.rev + 1 });
      expect(rows[0].points[3]).toMatchObject({ type: 'continue', age: [8, 3], weight: 20.1, height: 117.5 });
    }
    // Powrót do Karty (wiersz w bazie pacjentów) — komunikat w bloku.
    const owner = await directoryRow(page, id);
    if (owner) await openPatientOverview(owner, id, { directoryAlreadyOpen: true });
    now = await shellFrame(page, 'Start');
    await expect.poll(() => currentPatient(now)).toBe(id);
    await treatmentAgain(now);
    const status = now.locator(STATUS);
    if (wariant === 'odrzucony') {
      await expect(status).toHaveText('Nie zapisano punktu leczenia: widok karty odświeżył się w trakcie zapisu. Sprawdź listę i wprowadź zmianę ponownie.', { timeout: 20_000 });
      await expect(status).toHaveClass(/is-error/);
      expect(await visitRows(now, id)).toEqual(rows);
    } else {
      // Karta wczytana od nowa pokazuje już wersję z poprawką — wynik jak po przeładowaniu; widok starszej wersji —
      // „Zapisano poprawkę. Otwórz wizytę ponownie…” z ponowieniem po kliknięciu.
      const shown = (await encounter(now, id)).revision;
      if (shown === latest.rev + 1) {
        await expect(status).toHaveText('Zapisano punkt „Kontynuacja leczenia” (8 l. 3 mies., 0,5 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
        await expect(now.locator(BLOCK).getByRole('button', { name: 'Odśwież widok wizyty' })).toHaveCount(0);
      } else {
        await expect(status).toHaveText('Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.', { timeout: 20_000 });
        await now.locator(BLOCK).getByRole('button', { name: 'Odśwież widok wizyty' }).click();
        await expect.poll(async () => (await encounter(now, id)).revision, { timeout: 30_000 }).toBe(latest.rev + 1);
        await expect(status).toHaveText('Zapisano punkt „Kontynuacja leczenia” (8 l. 3 mies., 0,5 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
      }
      expect(await visitRows(now, id)).toEqual(rows);
    }
  });
}

// Panele powłoki widoczne na ekranie (ramki app-pane bez hidden).
const visiblePanes = page => page.evaluate(() => [...document.querySelectorAll('iframe.app-pane')].filter(f => !f.hidden).map(f => f.title));
// Wstrzymanie pierwszego odczytu wizyt sejfu przez VildaHomeEncounter (przeładowanie widoku po poprawce, C1) do zwolnienia.
const wstrzymajWczytanie = frame => frame.evaluate(() => {
  const vault = window.VildaVault, orig = vault.getPatientVisits;
  let zwolnij; const brama = new Promise(resolve => { zwolnij = resolve; });
  window.__ghpWczytanieCzeka = false; window.__ghpZwolnijWczytanie = () => zwolnij();
  vault.getPatientVisits = function (...args) {
    if (!window.__ghpWczytanieCzeka && /vilda_home_encounter\.js/.test(new Error().stack || '')) {
      window.__ghpWczytanieCzeka = true; vault.getPatientVisits = orig;
      return brama.then(() => orig.apply(vault, args));
    }
    return orig.apply(vault, args);
  };
});
// Przycisk karty w menu powłoki na innym panelu: Start z otwartą Kartą tego pacjenta (bez ponownego wczytania wizyty).
async function backByMenuCard(page, start, id) {
  await openMenuPatient(page);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: 30_000 });
  await czekajNaKarte(start, id);
  await page.waitForTimeout(PO_PRZEJSCIU_MS);
}

// Okno edycji w „Tylko odczyt”; lekarz przechodzi do innego panelu powłoki (Jednostki lab.): (okno) przy otwartym oknie,
// (zapis) gdy zapis poprawki kończy się na tym panelu, (wczytanie) w trakcie przeładowania widoku po poprawce. Powrót
// przyciskiem karty w menu: Start zostaje na ekranie także po pierwszym działaniu w Karcie (wpis historii okna nie cofa
// nowszego wpisu powłoki); poprawka zapisana — w bloku „Zapisano poprawkę…” z ponowieniem po kliknięciu, potem kolejna
// poprawka; okno bez zapisu — nic nie zapisano, Wstecz wraca do poprzedniego panelu.
for (const wariant of ['okno', 'zapis', 'wczytanie']) {
  test(`powłoka, „Tylko odczyt”: inny panel powłoki w trakcie okna edycji, powrót przyciskiem karty w menu (${wariant})`, async ({ page }) => {
    page.on('dialog', d => d.accept());
    const { frame: start, id } = await setup(page, { points: POINTS_A, firstName: 'Powloka-Menu-' + wariant, shell: true, kanalPoprawki: true });
    await openTreatment(start);
    const [latest] = await visitRows(start, id);
    const dialog = await openEdit(start, 'fikc-pow-a2');
    await expect(dialog).toHaveAttribute('data-gh-point-channel', 'poprawka');
    await fill(dialog, { masa: '29,4' });
    if (wariant === 'zapis') {
      await wstrzymajZapis(start, 'po');
      await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
      await expect.poll(() => start.evaluate(() => window.__ghpWSejfie)).toBe(true);
      await przejdzDoJednostek(page);
      await start.evaluate(() => window.__ghpZwolnij());
      await expect(start.locator(DIALOG)).toHaveCount(0, { timeout: 15_000 });
    } else if (wariant === 'wczytanie') {
      await wstrzymajWczytanie(start);
      await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
      await expect.poll(() => start.evaluate(() => window.__ghpWczytanieCzeka), { timeout: 15_000 }).toBe(true);
      await expect(start.locator(STATUS)).toHaveText('Odświeżam widok wizyty…');
      await przejdzDoJednostek(page);
      await start.evaluate(() => window.__ghpZwolnijWczytanie());
    } else {
      await przejdzDoJednostek(page);
    }
    await page.waitForTimeout(3_000);
    expect(await visiblePanes(page), 'lekarz zostaje na wybranym panelu').toEqual(['Jednostki laboratoryjne']);
    await backByMenuCard(page, start, id);
    expect(await visiblePanes(page)).toEqual(['Start']);
    // Pierwsze działanie w Karcie po powrocie (zakładka „Przegląd”): Start zostaje na ekranie.
    await start.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
    await page.waitForTimeout(2_000);
    expect(await visiblePanes(page), 'pierwsze kliknięcie w Karcie nie zmienia panelu').toEqual(['Start']);
    await openTreatment(start);
    expect(await visiblePanes(page)).toEqual(['Start']);
    await expect(start.locator(DIALOG)).toHaveCount(0);
    expect(await currentPatient(start)).toBe(id);
    const editA2 = start.locator(`${BLOCK} tbody tr[data-gh-point-id="fikc-pow-a2"] [data-treatment-action="gh-edit"]`);
    if (wariant === 'okno') {
      // Okno bez zapisu (zamknięte przy powrocie — Start odtwarza wspólny stan): nic nie zapisano, blok bez komunikatu.
      expect(await visitRows(start, id)).toEqual([latest]);
      expect(await encounter(start, id)).toMatchObject({ mode: 'browse', revision: latest.rev });
      await expect(start.locator(STATUS)).toHaveText('');
      await expect(editA2).toBeEnabled();
      // Historia powłoki bez wpisu ponad powrotem: Wstecz wraca do Jednostek lab.
      await page.evaluate(() => history.back());
      await expect.poll(() => visiblePanes(page), { timeout: 15_000 }).toEqual(['Jednostki laboratoryjne']);
      return;
    }
    // Poprawka zapisana w sejfie (w miejscu), widok Karty przy rewizji sprzed poprawki: wynik czeka w bloku z ponowieniem.
    const rows = await visitRows(start, id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ snapshotId: latest.snapshotId, rev: latest.rev + 1 });
    expect(rows[0].points[1]).toMatchObject({ id: 'fikc-pow-a2', weight: 29.4 });
    expect(await encounter(start, id)).toMatchObject({ mode: 'browse', revision: latest.rev, busy: false });
    await expect(start.locator(STATUS)).toHaveText('Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.');
    await expect(start.locator(BLOCK)).not.toContainText('Ta wizyta zmieniła się w innym miejscu');
    await start.locator(BLOCK).getByRole('button', { name: 'Odśwież widok wizyty' }).click();
    await expect.poll(async () => (await encounter(start, id)).revision, { timeout: 30_000 }).toBe(latest.rev + 1);
    await expect(start.locator(STATUS)).toHaveText('Zapisano zmiany punktu „Kontynuacja leczenia” (10 l. 3 mies., 0,9 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
    expect(await start.evaluate(() => window.VildaGhPunkty.wczytaj().find(p => p.id === 'fikc-pow-a2').weight)).toBe(29.4);
    expect(await visiblePanes(page)).toEqual(['Start']);
    // Kolejna poprawka na odświeżonym widoku.
    await expect(editA2).toBeEnabled();
    const again = await openEdit(start, 'fikc-pow-a2');
    await fill(again, { masa: '29,8' });
    await again.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(start.locator(DIALOG)).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(async () => (await encounter(start, id)).revision, { timeout: 30_000 }).toBe(latest.rev + 2);
    const after = await visitRows(start, id);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ snapshotId: latest.snapshotId, rev: latest.rev + 2 });
    expect(after[0].points[1]).toMatchObject({ id: 'fikc-pow-a2', weight: 29.8 });
    expect(await visiblePanes(page)).toEqual(['Start']);
  });
}

// Wyszukiwarka w nagłówku powłoki: wynik „pacjent” → „Otwórz kartę pacjenta ↗” pokazuje kartę z wyników nad ramką Startu;
// pacjent Startu się nie zmienia.
async function cardFromSearch(page, name, target) {
  await page.locator('#vildaHeaderSearchBtn').click();
  await page.getByRole('searchbox', { name: SEARCH, exact: true }).fill(name);
  await page.locator(`[data-search-id="patient:${target}"]`).click();
  await page.getByRole('button', { name: 'Otwórz kartę pacjenta ↗', exact: true }).click();
  const card = page.locator('.vilda-auth-patient-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Fikcyjny ' + name);
  return card;
}
// Ramka Startu na wierzchu powłoki w środku swojej widocznej części (karta z wyszukiwarki ją zasłania).
const startOnTop = page => page.evaluate(() => {
  const f = document.querySelector('iframe.app-pane[title="Start"]'), r = f.getBoundingClientRect();
  return document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 1)) === f;
});

test('zmiana pacjenta z wyszukiwarki powłoki w trakcie okna: (a) nowa wizyta, okno punktu wstecznego po „Zapisz i dodaj kolejny”', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame: start, ids } = await setup(page, { points: POINTS_A, firstName: 'Szukaj-Pierwsza', shell: true,
    others: [{ firstName: 'Szukaj-Druga', sex: 'F', age: 11, height: 146, weight: 37, points: POINTS_B }] });
  const [idA, idB] = ids;
  const beforeA = await visitRows(start, idA), beforeB = await visitRows(start, idB);
  const visitId = await newVisit(start, idA);
  const dialog = await openRetro(start);
  await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(dialog.locator('.vpt-ghp-done')).toHaveText('Dodano: Kontynuacja leczenia, 8 l. 3 mies. Wpisz kolejny punkt.');
  await fill(dialog, { lata: '8', miesiace: '6', wzrost: '118,5', masa: '20,4', dawka: '0,5' });
  const card = await cardFromSearch(page, 'Szukaj-Druga', idB);
  expect(await startOnTop(page), 'karta z wyszukiwarki nad ramką Startu').toBe(false);
  // Dłużej niż limit gotowości aktora zapisu wizyty: karta z wyszukiwarki zostaje, nic się nie zapisuje.
  await page.waitForTimeout(9_000);
  await expect(card).toBeVisible();
  await expect(card).toContainText('Fikcyjny Szukaj-Druga');
  expect(await startOnTop(page)).toBe(false);
  expect(await currentPatient(start), 'Start zostaje przy swoim pacjencie').toBe(idA);
  expect((await encounter(start, idA)).visitId).toBe(visitId);
  expect(await visitRows(start, idA), 'kartoteka A bez zmian').toEqual(beforeA);
  expect(await visitRows(start, idB), 'kartoteka B bez zmian').toEqual(beforeB);
  // Okno Startu (pod kartą z wyszukiwarki) nadal ma wpisane wartości i swoją listę.
  expect(await start.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => String(p.id).startsWith('fikc-pow-a') ? p.id : 'nowy')))
    .toEqual(['fikc-pow-a1', 'fikc-pow-a2', 'fikc-pow-a3', 'nowy']);
  await expect(start.locator(DIALOG)).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
  // Powrót do Startu (karta z wyszukiwarki → wyszukiwarka → zamknięcie): zamknięcie okna zapisuje JEDNĄ wizytę kartoteki A
  // z punktem zapisanym przed wyszukiwaniem (niezapisany drugi punkt odrzucony); kartoteka B bez zmian.
  await card.getByRole('button', { name: '← Wróć do Szukaj', exact: true }).click();
  await page.locator('dialog.vb22-modal').getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
  await expect(page.locator('dialog.vb22-modal')).toHaveCount(0);
  await expect.poll(() => startOnTop(page)).toBe(true);
  expect(await currentPatient(start)).toBe(idA);
  await start.locator(DIALOG).getByRole('button', { name: 'Zamknij' }).first().click();
  await expect(start.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRows(start, idA)).find(row => row.visitId === visitId)?.points
    .map(p => String(p.id).startsWith('fikc-pow-a') ? p.id : [p.age, p.weight]) ?? null, { timeout: 20_000 })
    .toEqual(['fikc-pow-a1', 'fikc-pow-a2', 'fikc-pow-a3', [[8, 3], 20.1]]);
  expect(await visitRows(start, idB)).toEqual(beforeB);
  expect(await currentPatient(start)).toBe(idA);
});

test('zmiana pacjenta z wyszukiwarki powłoki w trakcie okna: (b) „Tylko odczyt”, okno edycji w trakcie zapisu poprawki', async ({ page }) => {
  const { frame: start, ids } = await setup(page, { points: POINTS_A, firstName: 'Szukaj-Odczyt', shell: true, kanalPoprawki: true,
    others: [{ firstName: 'Szukaj-Inna', sex: 'F', age: 11, height: 146, weight: 37, points: POINTS_B }] });
  const [idA, idB] = ids;
  await openTreatment(start);
  const [latestA] = await visitRows(start, idA), beforeB = await visitRows(start, idB);
  const dialog = await openEdit(start, 'fikc-pow-a2');
  await expect(dialog).toHaveAttribute('data-gh-point-channel', 'poprawka');
  await fill(dialog, { masa: '29,4' });
  await wstrzymajZapis(start, 'przed');
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect.poll(() => start.evaluate(() => window.__ghpWstrzymane)).toBe(1);
  const card = await cardFromSearch(page, 'Szukaj-Inna', idB);
  // Zapis poprawki kończy się, gdy na wierzchu jest karta z wyszukiwarki.
  await start.evaluate(() => window.__ghpZwolnij());
  await expect(start.locator(DIALOG)).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(5_000);
  // Karta z wyszukiwarki zostaje (przeładowanie widoku nie wyciąga Karty Startu na wierzch), pacjent Startu bez zmian.
  await expect(card).toBeVisible();
  await expect(card).toContainText('Fikcyjny Szukaj-Inna');
  expect(await startOnTop(page)).toBe(false);
  expect(await currentPatient(start)).toBe(idA);
  expect(await encounter(start, idA)).toMatchObject({ mode: 'browse', revision: latestA.rev });
  // Poprawka (kliknięta przed wyszukiwaniem) jest w wizycie kartoteki A; kartoteka B bez zmian.
  const rowsA = await visitRows(start, idA);
  expect(rowsA[0]).toMatchObject({ snapshotId: latestA.snapshotId, rev: latestA.rev + 1 });
  expect(rowsA[0].points.map(p => p.id)).toEqual(POINTS_A.map(p => p.id));
  expect(rowsA[0].points[1]).toMatchObject({ id: 'fikc-pow-a2', weight: 29.4 });
  expect(await visitRows(start, idB)).toEqual(beforeB);
  // Blok Startu (pod kartą z wyszukiwarki): poprawka zapisana, widok nieodświeżony — ponowienie wyłącznie po kliknięciu.
  await expect(start.locator(STATUS)).toHaveText('Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.');
  // Region statusu pod kartą z wyszukiwarki nie ogłasza tekstu; ogłosi go po powrocie ramki Startu na wierzch.
  await expect(start.locator(STATUS)).toHaveAttribute('aria-live', 'off');
  await expect(start.locator(STATUS)).toHaveAttribute('role', 'status');
  await expect(start.locator(BLOCK).getByRole('button', { name: 'Odśwież widok wizyty' })).toBeVisible();
  const rows = await start.locator(`${BLOCK} tbody tr`).evaluateAll(list => list.map(row => row.dataset.ghPointId));
  expect(rows.every(x => String(x).startsWith('fikc-pow-a'))).toBe(true);
  // Powrót z karty do wyszukiwarki i zamknięcie wyszukiwarki: Start na wierzchu; ponowienie po kliknięciu przeładowuje widok.
  await card.getByRole('button', { name: '← Wróć do Szukaj', exact: true }).click();
  await expect(card).toHaveCount(0);
  await page.locator('dialog.vb22-modal').getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
  await expect(page.locator('dialog.vb22-modal')).toHaveCount(0);
  await expect.poll(() => startOnTop(page)).toBe(true);
  expect(await currentPatient(start)).toBe(idA);
  await expect(start.locator(STATUS)).not.toHaveAttribute('aria-live', 'off');
  await expect(start.locator(STATUS)).toHaveText('Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.');
  await start.locator(BLOCK).getByRole('button', { name: 'Odśwież widok wizyty' }).click();
  await expect.poll(async () => (await encounter(start, idA)).revision, { timeout: 30_000 }).toBe(latestA.rev + 1);
  await expect(start.locator(STATUS)).toHaveText('Zapisano zmiany punktu „Kontynuacja leczenia” (10 l. 3 mies., 0,9 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
  expect(await currentPatient(start)).toBe(idA);
  expect(await visitRows(start, idB)).toEqual(beforeB);
});
