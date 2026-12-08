// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA): odmowy i stany przejściowe okien punktu w bloku „Punkty leczenia”
// Karty pacjenta w Gabinecie (komputer 1440):
// - każda odmowa usunięcia zaczyna się od „Nie usunięto:” (decyzja właściciela P-7, ustalenia A6) — także odmowy warstwy
//   kanału: tożsamość okna i lista robocza (kanał „wizyta”), wizyta zmieniona gdzie indziej, blokada i błąd zapisu (kanał
//   „poprawka”, „Tylko odczyt”);
// - „Wybierz z historii pomiarów”: błąd odczytu wizyt ma własny tekst (nie „Brak zapisanych pomiarów do wyboru.”);
// - kanał „poprawka”: blokada pacjenta zajęta — tekst aplikacji „Czekam — …” w statusie okna do końca zapisu;
// - okno poprawki zamknięte przez gospodarza w trakcie zapisu (odtworzenie wspólnego stanu): wynik zapisu w bloku tego
//   pacjenta — zapisana: przeładowanie widoku i wynik; odrzucona: tekst „Nie zapisano punktu leczenia: …”.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import {
  BLOCK, DIALOG, point, setup, newVisit, openTreatment, visitRow, visitRows, working, fill, openEdit, openRetro, encounter,
  correctInVault, historyRows
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-odm-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-odm-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-odm-3', 'continue', 11, 3, 33, 142, 1.0)];
const IDS = POINTS.map(p => p.id);
const ALERT = `${DIALOG} .vpt-ghp-alert`;

// Jednorazowa odmowa metody sejfu wywołanej z modułu bloku (vilda_gh_punkty_karta.js) — błąd o podanych polach.
const odmowSejfu = (frame, metoda, pola) => frame.evaluate(({ metoda, pola }) => {
  const vault = window.VildaVault, original = vault[metoda];
  window.__ghpOdmowy = 0;
  vault[metoda] = function (...args) {
    if (!/vilda_gh_punkty_karta\.js/.test(new Error().stack || '')) return original.apply(vault, args);
    vault[metoda] = original;
    window.__ghpOdmowy += 1;
    return Promise.reject(Object.assign(new Error('fikcyjna odmowa sejfu'), pola));
  };
}, { metoda, pola });

test('kanał „wizyta”: odmowy usunięcia z tożsamości okna — lista okna niezgodna z dokumentem i lista bez wspólnego punktu — zaczynają się od „Nie usunięto:”; nic nie zapisano', async ({ page }) => {
  page.on('dialog', d => d.accept());
  // Krok 3 (R-02): punkty fikstury są z wcześniejszej wizyty — odmowy usuwania na wariancie bez unieważniania.
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Odmowy-Wizyta', usuwanieWczesniejszych: true });
  const visitId = await newVisit(frame, id);
  const dialog = await openEdit(frame, 'fikc-odm-3');
  await expect(dialog).toHaveAttribute('data-gh-point-channel', 'wizyta');
  // 1. Po pasku potwierdzenia: kopia listy w oknie strony różni się od listy roboczej (jak zapis w drugiej ramce) — przy
  //    zapisie ta sama odmowa „Nie można teraz potwierdzić otwartej wizyty…”, przy usuwaniu z przedrostkiem „Nie usunięto:”.
  await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź usunięcie' });
  await expect(bar).toBeVisible();
  await frame.evaluate(() => { window.__ghpKopia = window.ghTherapyPoints; window.ghTherapyPoints = window.ghTherapyPoints.slice(0, 2); });
  await bar.getByRole('button', { name: 'Usuń punkt' }).click();
  await expect(frame.locator(ALERT)).toHaveText('Nie usunięto: nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.');
  await expect(bar).toHaveCount(0);
  await expect(dialog.locator('.vpt-ghp-dfoot').getByRole('button', { name: 'Usuń punkt' })).toBeFocused();
  // Ta sama warstwa przy zapisie zmiany — bez zmiany tekstu (tylko usuwanie dostaje „Nie usunięto:”).
  await fill(dialog, { masa: '33,4' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(ALERT)).toHaveText('Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.');
  await frame.evaluate(() => { window.ghTherapyPoints = window.__ghpKopia; });
  // 2. Lista robocza bez żadnego punktu pokazanej wersji (jak usunięcie wszystkich w DocPro i nowy punkt) — wariant tekstu
  //    bez „Punkt dodasz…” (tekst raty 2 mówi o dodawaniu).
  await frame.evaluate(() => {
    const A = window.VildaGhPunkty, obcy = { ...A.wczytaj()[2], id: 'fikc-odm-inny', ageYears: 12, ageMonths: 6 };
    A.zapisz([obcy]);
  });
  await dialog.locator('.vpt-ghp-dfoot').getByRole('button', { name: 'Usuń punkt' }).click();
  await expect(frame.locator(ALERT)).toHaveText('Nie usunięto: lista punktów tej wizyty zmieniła się w innym miejscu. Zamknij okno i sprawdź listę.');
  await expect(dialog.getByRole('alertdialog')).toHaveCount(0);
  expect(await working(frame)).toEqual(['fikc-odm-inny']);
  expect(await visitRow(frame, id, visitId)).toBeNull();
});

test('„Tylko odczyt” (kanał „poprawka”): odmowy usunięcia z warstwy zapisu — wizyta zmieniona w innej karcie (T13), blokada (T14) i błąd sejfu (T15) — zaczynają się od „Nie usunięto:”; nic nie usunięto', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Odmowy-Poprawka', kanalPoprawki: true });
  await openTreatment(frame);
  const [latest] = await visitRows(frame, id);
  const dialog = await openEdit(frame, 'fikc-odm-3');
  await expect(dialog).toHaveAttribute('data-gh-point-channel', 'poprawka');
  const confirm = async () => {
    await dialog.locator('.vpt-ghp-dfoot').getByRole('button', { name: 'Usuń punkt' }).click();
    const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź usunięcie' });
    await expect(bar).toBeVisible();
    await bar.getByRole('button', { name: 'Usuń punkt' }).click();
    await expect(bar).toHaveCount(0);
  };
  // T15 i T14 — sejf odrzuca zapis (błąd ogólny; blokada pacjenta po limicie).
  await odmowSejfu(frame, 'updateSnapshotPayload', {});
  await confirm();
  await expect(frame.locator(ALERT)).toHaveText('Nie usunięto: nie udało się zapisać zmiany. Spróbuj ponownie.');
  await odmowSejfu(frame, 'updateSnapshotPayload', { vildaSaveBusy: true });
  await confirm();
  await expect(frame.locator(ALERT)).toHaveText('Nie usunięto: trwa inny zapis danych tego pacjenta. Spróbuj za chwilę.');
  expect(await frame.evaluate(() => window.__ghpOdmowy)).toBe(1);
  expect((await visitRows(frame, id))[0]).toEqual(latest);
  // T13 — wizyta zmieniła się w innej karcie między otwarciem okna a potwierdzeniem.
  await correctInVault(frame, id, { weight: 46.2 });
  const before = await visitRows(frame, id);
  await confirm();
  await expect(frame.locator(ALERT)).toHaveText('Nie usunięto: wizyta zmieniła się w innym miejscu (inna karta albo urządzenie). Zamknij okno i otwórz wizytę ponownie z historii.');
  await expect(dialog.locator('.vpt-ghp-dfoot').getByRole('button', { name: 'Usuń punkt' })).toBeFocused();
  expect(await visitRows(frame, id)).toEqual(before);
  expect(before[0].points.map(p => p.id)).toEqual(IDS);
  // Zapis zmiany (nie usunięcia) przy tej samej odmowie — tekst T13 bez zmian.
  await fill(dialog, { masa: '33,4' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(ALERT)).toHaveText('Nie zapisano: wizyta zmieniła się w innym miejscu (inna karta albo urządzenie). Zamknij okno i otwórz wizytę ponownie z historii.');
  expect(await visitRows(frame, id)).toEqual(before);
});

test('„Wybierz z historii pomiarów”: błąd odczytu wizyt — „Nie udało się odczytać historii pomiarów. Spróbuj ponownie.” (nie „Brak zapisanych pomiarów…”); ponowne rozwinięcie czyta historię od nowa', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Historia-Odczyt', kanalPoprawki: true });
  await openTreatment(frame);
  const dialog = await openRetro(frame);
  const toggle = dialog.getByRole('button', { name: 'Wybierz z historii pomiarów' });
  const list = dialog.locator('.vpt-ghp-history');
  await odmowSejfu(frame, 'getPatientVisits', {});
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(list.locator('.vpt-ghp-history-empty')).toHaveText('Nie udało się odczytać historii pomiarów. Spróbuj ponownie.');
  await expect(list).not.toHaveAttribute('aria-busy', 'true');
  await expect(dialog.locator('.vpt-ghp-history-row')).toHaveCount(0);
  expect(await frame.evaluate(() => window.__ghpOdmowy)).toBe(1);
  // Zwinięcie i ponowne rozwinięcie: odczyt od nowa — pomiar zapisanej wizyty tej osoby.
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect.poll(async () => (await historyRows(dialog))[0]?.text ?? null).toBe('17.06.2026 · 13 l. 0 mies. · 158,0 cm · 46,0 kg');
  await expect(list.locator('.vpt-ghp-history-empty')).toHaveCount(0);
  expect((await visitRows(frame, id))).toHaveLength(1);
});

test('„Tylko odczyt” (kanał „poprawka”): blokada pacjenta zajęta (zapis tej osoby w innej karcie) — „Czekam — ten pacjent jest zapisywany w innej karcie” w statusie okna; po zwolnieniu zapis i wynik w bloku', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Poprawka-Blokada', kanalPoprawki: true });
  await openTreatment(frame);
  const [latest] = await visitRows(frame, id);
  const dialog = await openEdit(frame, 'fikc-odm-3');
  await fill(dialog, { masa: '33,4' });
  // Blokada zapisu tej osoby trzymana w stronie (jak zapis w drugiej karcie) do zwolnienia w teście.
  await frame.evaluate(patientId => new Promise(held => {
    navigator.locks.request(`vilda-save-pat:${patientId}`, () => new Promise(release => { window.__ghpZwolnij = release; held(); }));
  }), id);
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  const done = dialog.locator('.vpt-ghp-done');
  await expect(done).toHaveText('Czekam — ten pacjent jest zapisywany w innej karcie');
  await expect(done).toHaveAttribute('role', 'status');
  await expect(dialog.getByRole('button', { name: 'Zapisz zmiany' })).toHaveAttribute('aria-busy', 'true');
  await expect(frame.locator(ALERT)).toHaveText('');
  expect((await visitRows(frame, id))[0]).toEqual(latest);
  await frame.evaluate(() => window.__ghpZwolnij());
  await expect(frame.locator(DIALOG)).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(async () => (await encounter(frame, id)).revision, { timeout: 30_000 }).toBe(latest.rev + 1);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano zmiany punktu „Kontynuacja leczenia” (11 l. 3 mies., 1,0 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
  expect((await visitRows(frame, id))[0].points[2]).toMatchObject({ id: 'fikc-odm-3', weight: 33.4 });
});

// Okno poprawki zamknięte przez gospodarza w trakcie zapisu (odtworzenie wspólnego stanu Startu — jak przy przejściu
// z DocPro — albo zamknięcie z API modułu): zapis wstrzymany w teście przed sejfem (sejf odrzuca — tożsamość okna
// nieaktualna) albo po zapisie w sejfie (pokwitowanie wstrzymane). Karta tej osoby zostaje na ekranie.
for (const wariant of ['odrzucony', 'zapisany']) {
  test(`„Tylko odczyt”: okno zamknięte przez gospodarza w trakcie zapisu poprawki (${wariant}) — wynik ustalony z wiersza wizyty, komunikat w bloku tej osoby`, async ({ page }) => {
    const { frame, id } = await setup(page, { points: POINTS, firstName: 'Poprawka-Przerwana-' + wariant, kanalPoprawki: true });
    await openTreatment(frame);
    const [latest] = await visitRows(frame, id);
    const dialog = await openRetro(frame);
    await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
    await frame.evaluate(wariant => {
      const vault = window.VildaVault, update = vault.updateSnapshotPayload;
      let zwolnij; const brama = new Promise(resolve => { zwolnij = resolve; });
      window.__ghpWstrzymane = 0;
      window.__ghpZwolnij = () => { vault.updateSnapshotPayload = update; zwolnij(); };
      vault.updateSnapshotPayload = function (...args) {
        window.__ghpWstrzymane += 1;
        vault.updateSnapshotPayload = update;
        // odrzucony: sejf woła isCurrent po zwolnieniu (okno już zamknięte); zapisany: zapis w sejfie od razu, wynik po zwolnieniu.
        return wariant === 'odrzucony' ? brama.then(() => update.apply(vault, args))
          : update.apply(vault, args).then(r => { window.__ghpWSejfie = true; return brama.then(() => r); },
            e => brama.then(() => Promise.reject(e)));
      };
    }, wariant);
    await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
    await expect.poll(() => frame.evaluate(() => window.__ghpWstrzymane)).toBe(1);
    // zapisany: poprawka już w sejfie (pokwitowanie jeszcze nie dotarło do okna).
    if (wariant === 'zapisany') await expect.poll(() => frame.evaluate(() => window.__ghpWSejfie === true)).toBe(true);
    // Gospodarz zamyka okno w trakcie zapisu, bez komunikatu w oknie: odrzucony — odtworzenie wspólnego stanu Startu; zapisany —
    // zamknięcie okna z API modułu (Karta tej osoby zostaje na ekranie, warunek 0 przeładowania spełniony).
    if (wariant === 'odrzucony') await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:state-restored')));
    else await frame.evaluate(patientId => window.VildaGhPunktyKarta.zamknijOkno(patientId), id);
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    await frame.evaluate(() => window.__ghpZwolnij());
    const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
    if (wariant === 'odrzucony') {
      await expect(status).toHaveText('Nie zapisano punktu leczenia: widok karty odświeżył się w trakcie zapisu. Sprawdź listę i wprowadź zmianę ponownie.', { timeout: 20_000 });
      await expect(status).toHaveClass(/is-error/);
      expect((await visitRows(frame, id))[0]).toEqual(latest);
      expect(await encounter(frame, id)).toMatchObject({ mode: 'browse', revision: latest.rev });
      // Nowe okno zaczyna od czystego bloku (komunikat znika przy otwarciu okna).
      await openRetro(frame);
      await expect(status).toHaveText('');
    } else {
      // Zapisana: przeładowanie widoku (warunek 0 spełniony — Karta tej osoby na ekranie) i wynik jak po zwykłym zapisie.
      await expect.poll(async () => (await encounter(frame, id)).revision, { timeout: 30_000 }).toBe(latest.rev + 1);
      await expect(status).toHaveText('Zapisano punkt „Kontynuacja leczenia” (8 l. 3 mies., 0,5 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
      const rows = await visitRows(frame, id);
      expect(rows[0]).toMatchObject({ snapshotId: latest.snapshotId, rev: latest.rev + 1 });
      expect(rows[0].points.map(p => p.id).slice(0, 3)).toEqual(IDS);
      expect(rows[0].points[3]).toMatchObject({ type: 'continue', age: [8, 3], weight: 20.1, height: 117.5 });
      expect(await working(frame)).toEqual(rows[0].points.map(p => p.id));
    }
  });
}
