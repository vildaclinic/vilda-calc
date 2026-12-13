// Decyzje właściciela M 1–12 (2026-12-11, makieta etapu 4c, plansze M1–M5): naprawa listy punktów leczenia GH w Karcie
// pacjenta zamiast odsyłania do DocPro.
// - M 1–3: uszkodzony wpis bez danych — „Usuń uszkodzony wpis” pod ostrzeżeniem, jednym kliknięciem, bez paska potwierdzenia;
//   linia „Usunięto 1 uszkodzony wpis bez danych. Pozostałe punkty się nie zmieniły.”, przyciski od razu aktywne, wizyta
//   zapisana z listą bez wpisu (M 4–5 „Napraw identyfikatory” — home-gabinet-gh-punkty-edycja.spec.mjs, test T8).
// - M 8: naprawa tylko w otwartej wizycie w Gabinecie; bez wizyty ostrzeżenie mówi, gdzie naprawić, bez przycisku.
// - M 11: telefon — przycisk na całą szerokość, bez przewijania w bok.
// - M 10: DocPro — „Usuń” punktu z powtórzonym identyfikatorem nieaktywny z dymkiem (klik pokazuje dymek).
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { readyForPatient } from '../support/centile-live-fixture.mjs';
import {
  BLOCK, DIALOG, HEADER, NATIVE, point, setup, newVisit, openTreatment, encounter, visitRow, quiet, measure, showGhBlock, openEdit, fill,
  finishVisit
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-nap-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-nap-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-nap-3', 'continue', 11, 3, 33, 142, 1.0)];
const IDS = POINTS.map(p => p.id);
const OSTRZEZENIE_W = 'Lista punktów zawiera 1 uszkodzony wpis bez danych. Nie jest pokazywany w tabeli. Zapisywanie i usuwanie '
  + 'punktów jest wstrzymane, dopóki go nie usuniesz.';
const OSTRZEZENIE_POZA = 'Lista punktów zawiera 1 uszkodzony wpis bez danych. Nie jest pokazywany w tabeli. Usuniesz go w Karcie '
  + 'pacjenta w Gabinecie, w otwartej wizycie.';
const POWOD_W = 'Nie zapisano: lista punktów leczenia tego pacjenta zawiera 1 uszkodzony wpis bez danych. Usuń go, aby zapisywać '
  + 'punkty. Pozostałe punkty się nie zmienią. Usuń go przyciskiem „Usuń uszkodzony wpis” pod ostrzeżeniem.';
const USUNIETO = 'Usunięto 1 uszkodzony wpis bez danych. Pozostałe punkty się nie zmieniły.';
const POWTORZONE_POZA = 'Dwa punkty na liście (11 l. 3 mies. i 10 l. 3 mies.) mają ten sam identyfikator, więc nie da się ich '
  + 'bezpiecznie edytować ani usuwać. Naprawisz je w Karcie pacjenta w Gabinecie, w otwartej wizycie.';

const zUszkodzonym = frame => frame.evaluate(() => {
  const A = window.VildaGhPunkty, L = A.wczytaj();
  A.zapisz([L[0], null, ...L.slice(1)]);
});
const modul = frame => frame.evaluate(() => JSON.stringify(window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null)));
const notes = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId)).length, id);

test('M 1–3: nowa wizyta — „Usuń uszkodzony wpis” jednym kliknięciem; linia po naprawie, fokus na linii stanu, przyciski aktywne, wizyta zapisana bez wpisu, bez notatki', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Naprawa-Wpis' });
  const visitId = await newVisit(frame, id);
  await zUszkodzonym(frame);
  const block = frame.locator(BLOCK);
  await expect(block.locator('[data-gh-points-damaged]')).toHaveText(OSTRZEZENIE_W);
  const retro = block.getByRole('button', { name: 'Dodaj punkt wsteczny' });
  await expect(retro).toBeDisabled();
  await expect(retro).toHaveAccessibleDescription(POWOD_W);
  for (const edit of await block.locator('tbody [data-treatment-action="gh-edit"]').all()) {
    await expect(edit).toBeDisabled();
    await expect(edit).toHaveAccessibleDescription(POWOD_W);
  }
  // Ostrzeżenie i przycisk stoją nad tabelą.
  const fix = block.getByRole('button', { name: 'Usuń uszkodzony wpis' });
  await expect(fix).toBeEnabled();
  expect(await block.evaluate(node => node.querySelector('[data-treatment-action="gh-fix-damaged"]')
    .compareDocumentPosition(node.querySelector('table')) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();

  await fix.click();
  // Bez paska potwierdzenia (M 2).
  await expect(frame.locator(`${BLOCK} [role="alertdialog"], ${DIALOG}`)).toHaveCount(0);
  await expect(block.locator('.vpt-ghp-status')).toHaveText(USUNIETO, { timeout: 20_000 });
  await expect(block.locator('.vpt-ghp-status')).toBeFocused();
  await expect(block.locator('[data-gh-points-damaged]')).toHaveCount(0);
  await expect(block.getByRole('button', { name: 'Usuń uszkodzony wpis' })).toHaveCount(0);
  await expect(retro).toBeEnabled();
  for (const edit of await block.locator('tbody [data-treatment-action="gh-edit"]').all()) await expect(edit).toBeEnabled();
  expect(JSON.parse(await modul(frame)).map(p => p.id)).toEqual(IDS);
  await quiet(frame, id);
  await expect.poll(async () => {
    const row = await visitRow(frame, id, visitId);
    return row && !(await encounter(frame, id)).busy ? row.points.map(p => p.id) : null;
  }, { timeout: 30_000 }).toEqual(IDS);
  expect(await notes(frame, id), 'M 7: bez notatki').toBe(0);
});

// „Tylko odczyt” (Karta w Gabinecie bez otwartej wizyty) pokazuje listę zapisanej wizyty — uszkodzona lista w zapisie pacjenta.
for (const [opis, lista, selektor, tekst] of [
  ['uszkodzony wpis', [POINTS[0], null, POINTS[1], POINTS[2]], '[data-gh-points-damaged]', OSTRZEZENIE_POZA],
  ['powtórzony identyfikator', [POINTS[0], POINTS[1], { ...POINTS[2], id: POINTS[1].id }], '[data-gh-points-duplicate-id]', POWTORZONE_POZA]]) {
  test(`M 8: bez otwartej wizyty (${opis}) — ostrzeżenie mówi, gdzie naprawić, bez przycisku naprawy`, async ({ page }) => {
    const { frame } = await setup(page, { points: lista, firstName: 'Naprawa-Odczyt' });
    await openTreatment(frame);
    const block = frame.locator(BLOCK);
    await expect(block.locator(selektor)).toHaveText(tekst);
    await expect(block.locator('[data-treatment-action="gh-fix-damaged"], [data-treatment-action="gh-fix-ids"]')).toHaveCount(0);
    if (selektor === '[data-gh-points-duplicate-id]') {
      await expect(block.locator('tbody tr[data-gh-point-duplicate] .vpt-ghp-dup')).toHaveText(['ten sam identyfikator', 'ten sam identyfikator']);
    }
  });
}

// M 6 po poprawce danych (uwaga przeglądu do PR #1260): punkt, który przy naprawie identyfikatorów dostał identyfikator
// pochodny (fikc-nap-2~n1), dalej jest punktem z wcześniejszej wizyty także po zmianie jego dawki — „Unieważnij punkt”, nie
// „Usuń punkt”. Do tej poprawki rozpoznawanie szło po danych punktu, więc po poprawce dawki punkt dawał się usunąć bez śladu.
test('M 6: punkt z nowym identyfikatorem po naprawie zostaje punktem z wcześniejszej wizyty także po poprawce dawki — „Unieważnij punkt”', async ({ page }) => {
  const lista = [POINTS[0], POINTS[1], { ...POINTS[2], id: POINTS[1].id }];
  const { frame, id } = await setup(page, { points: lista, firstName: 'Naprawa-Tozsamosc' });
  const visitId = await newVisit(frame, id);
  const block = frame.locator(BLOCK);
  await block.getByRole('button', { name: 'Napraw identyfikatory' }).click();
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Naprawiono identyfikatory: punkt 11 l. 3 mies. ma nowy identyfikator. Dane punktów się nie zmieniły.', { timeout: 20_000 });
  const NOWY = POINTS[1].id + '~n1';
  expect(JSON.parse(await modul(frame)).map(p => p.id)).toEqual([POINTS[0].id, POINTS[1].id, NOWY]);

  let dialog = await openEdit(frame, NOWY);
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Unieważnij punkt', 'Anuluj', 'Zapisz zmiany']);
  await fill(dialog, { dawka: '1,1' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => JSON.parse(await modul(frame)).find(p => p.id === NOWY)?.doseAbs, { timeout: 20_000 }).toBe(1.1);

  dialog = await openEdit(frame, NOWY);
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Unieważnij punkt', 'Anuluj', 'Zapisz zmiany']);
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await quiet(frame, id);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.map(p => p.id) ?? null, { timeout: 30_000 })
    .toEqual([POINTS[0].id, POINTS[1].id, NOWY]);
});

// Uwaga z przeglądu do PR #1260 (2026-12-11): „dokładna kopia” to punkt o tych samych danych we WSZYSTKICH zapisanych polach
// poza identyfikatorem, także zagnieżdżonych. Punkt różny tylko w polu zagnieżdżonym zostaje i dostaje nowy identyfikator
// (do poprawki odcisk danych gubił klucze zagnieżdżone i taki punkt znikał jako „kopia”). Zapis wizyty i ponowne otwarcie
// strony zachowują oba punkty z ich rodzajem i danymi, a usunięta dokładna kopia nie wraca.
test('M 5 (uwaga z przeglądu 11.12): dokładna kopia znika, punkt różny tylko w polu zagnieżdżonym zostaje z nowym identyfikatorem; tak samo po zakończeniu wizyty i ponownym otwarciu strony', async ({ page }) => {
  const A = { ...POINTS[1], zrodlo: { osrodek: 'Fikcyjny ośrodek A', karta: { strona: 1 } } };
  // Dokładna kopia A: te same dane, inna kolejność pól (także w polu zagnieżdżonym).
  const kopiaA = Object.fromEntries(Object.entries({ ...A, zrodlo: { karta: { strona: 1 }, osrodek: 'Fikcyjny ośrodek A' } }).reverse());
  const B = { ...POINTS[1], zrodlo: { osrodek: 'Fikcyjny ośrodek B', karta: { strona: 1 } } };
  const NOWY = POINTS[1].id + '~n1';
  const OCZEKIWANA = [POINTS[0], A, { ...B, id: NOWY }, POINTS[2]];
  const { frame, id } = await setup(page, { points: [POINTS[0], A, kopiaA, B, POINTS[2]], firstName: 'Naprawa-Zagniezdzone' });
  const visitId = await newVisit(frame, id);
  const block = frame.locator(BLOCK);
  await expect(block.locator('[data-gh-points-duplicate-id]')).toBeVisible();
  await block.getByRole('button', { name: 'Napraw identyfikatory' }).click();
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Usunięto powtórzoną kopię punktu 10 l. 3 mies. Naprawiono identyfikatory: '
    + 'punkt 10 l. 3 mies. ma nowy identyfikator. Dane punktów się nie zmieniły.', { timeout: 20_000 });
  await expect(block.locator('[data-gh-points-duplicate-id]')).toHaveCount(0);
  expect(JSON.parse(await modul(frame))).toEqual(OCZEKIWANA);

  const zapisana = target => target.evaluate(async ({ patientId, visitId }) => {
    const row = (await window.VildaVault.getPatientVisits(patientId)).find(r => r.visitId === visitId);
    return row ? row.payload.ghTherapyPoints || [] : null;
  }, { patientId: id, visitId });
  await quiet(frame, id);
  await expect.poll(() => zapisana(frame), { timeout: 30_000 }).toEqual(OCZEKIWANA);
  await finishVisit(frame, id);
  expect(await zapisana(frame)).toEqual(OCZEKIWANA);

  // Ponowne otwarcie strony: lista pacjenta i zapisana wizyta bez zmian, oba punkty 10 l. 3 mies. w tabeli z rodzajem
  // Kontynuacji, bez ostrzeżenia o identyfikatorach.
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(page, id);
  await quiet(page, id);
  expect(await zapisana(page)).toEqual(OCZEKIWANA);
  await openTreatment(page);
  const blokPo = page.locator(BLOCK);
  await expect(blokPo.locator('[data-gh-points-duplicate-id], [data-gh-points-damaged]')).toHaveCount(0);
  // Lista pokazuje trzy najnowsze punkty; „pokaż wszystkie” odsłania starsze.
  await blokPo.getByRole('button', { name: 'Pokaż wszystkie 4 punkty leczenia' }).click();
  await expect(blokPo.locator('tbody tr')).toHaveCount(4, { timeout: 20_000 });
  await expect(blokPo.locator('tbody tr').filter({ hasText: '10 l. 3 mies.' })).toHaveCount(2);
  for (const row of await blokPo.locator('tbody tr').filter({ hasText: '10 l. 3 mies.' }).all()) {
    await expect(row.getByRole('cell').nth(1)).toHaveText('Kontynuacja');
  }
  await expect(blokPo.locator('[data-gh-points-duplicate-id], [data-gh-points-damaged]')).toHaveCount(0);
  expect((await blokPo.locator('tbody tr').evaluateAll(rows => rows.map(r => r.dataset.ghPointId))).sort())
    .toEqual(OCZEKIWANA.map(p => p.id).sort());
  expect(JSON.parse(await modul(page))).toEqual(OCZEKIWANA);
  expect(await notes(page, id), 'M 7: bez notatki').toBe(0);
});

test.describe('telefon (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('M 11: przycisk naprawy na całą szerokość bloku, cel dotyku ≥ 44 px, bez przewijania w bok; stuknięcie naprawia', async ({ page }) => {
    const { frame, id } = await setup(page, { points: POINTS, firstName: 'Naprawa-Telefon' });
    await openVisitAnalysis(frame, 'new');
    await measure(frame, '160.4', '47.6');
    await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
    await expect(frame.locator(NATIVE)).toBeVisible();
    await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
    await showGhBlock(frame);
    await zUszkodzonym(frame);
    const block = frame.locator(BLOCK);
    const fix = block.getByRole('button', { name: 'Usuń uszkodzony wpis' });
    await expect(fix).toBeVisible();
    const uklad = await block.evaluate(node => {
      const b = node.querySelector('[data-treatment-action="gh-fix-damaged"]').getBoundingClientRect();
      const box = node.querySelector('.vpt-ghp-fix').getBoundingClientRect();
      const warn = node.querySelector('[data-gh-points-damaged]').getBoundingClientRect();
      return { szer: Math.round(b.width), pudlo: Math.round(box.width), wys: b.height, prawo: Math.max(b.right, warn.right),
        okno: window.innerWidth, przewijanie: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(uklad.szer).toBe(uklad.pudlo);
    expect(uklad.wys).toBeGreaterThanOrEqual(44);
    expect(uklad.prawo).toBeLessThanOrEqual(uklad.okno);
    expect(uklad.przewijanie).toBeLessThanOrEqual(0);
    await fix.tap();
    await expect(block.locator('.vpt-ghp-status')).toHaveText(USUNIETO, { timeout: 20_000 });
    expect(JSON.parse(await modul(frame)).map(p => p.id)).toEqual(IDS);
  });
});

// DocPro samodzielny (docpro.html), lista z powtórzonym identyfikatorem.
const HASLO = 'E2e#GhNaprawa!26';
const POWTORZONE_DOCPRO = 'Dwa punkty mają ten sam identyfikator — napraw je w Karcie pacjenta.';
async function zaloguj(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async pw => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
}
async function docproGotowy(page) {
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function'
    && Boolean(window.vildaGhIgfPersistApi) && Boolean(window.VildaGhPunkty), null, { timeout: 60000 });
  await page.waitForTimeout(2500); // odtworzenie stanu DocPro biegnie do ~1,5 s po starcie strony
  await page.evaluate(() => {
    window.vildaGhIgfPersistApi.ensureMounted();
    const k = document.getElementById('ghIgfTherapyCard');
    if (k.parentNode && k.parentNode.id !== 'e2e-pudlo') {
      const pudlo = document.createElement('div');
      pudlo.id = 'e2e-pudlo';
      pudlo.style.cssText = 'position:relative;z-index:9999;background:#fff;padding:8px';
      document.body.prepend(pudlo);
      pudlo.appendChild(k);
    }
    k.style.display = 'block';
    window.ghActivateTab('mon');
  });
}

// 5a (E5 3, 5A 7): GH w DocPro jest tylko do odczytu — „Usuń” każdego punktu nieaktywny z dymkiem „Punkty dodasz i poprawisz
// w Karcie pacjenta w Gabinecie.”. M 10 sprawdza logikę „Usuń” monitora (droga cofnięcia 5a do etapu 5b), więc biegnie
// w trybie edycji DocPro (tests/support/gh-docpro-tryb.mjs); tryb tylko do odczytu sprawdza gh-docpro-tylko-odczyt.spec.mjs.
test.describe('monitor GH DocPro w trybie edycji (droga cofnięcia 5a)', () => {
  test.use({ ghDocProTrybEdycji: true });

  test('M 10: DocPro — „Usuń” obu punktów z powtórzonym identyfikatorem nieaktywny z własnym dymkiem; klik pokazuje dymek, lista bez zmian; inny punkt usuwa się jak dotąd', async ({ page }) => {
    await page.route(/^https:\/\/(?:vilda-sync\.|sync\.vildasync\.com\/)/, route => route.abort());
    await zaloguj(page);
    await page.goto('/docpro.html', { waitUntil: 'load' });
    await docproGotowy(page);
    const lista = [POINTS[0], POINTS[1], { ...POINTS[2], id: POINTS[1].id }];
    const zapisana = JSON.stringify(lista);
    await page.evaluate(l => window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', JSON.parse(l), { force: true }), zapisana);
    await page.reload({ waitUntil: 'load' });
    await docproGotowy(page);

    const dup = page.locator(`#ghTherapyTbody .delete-gh-pt-btn[data-id="${POINTS[1].id}"]`);
    await expect(dup).toHaveCount(2);
    for (const btn of await dup.all()) {
      await expect(btn).toHaveAttribute('aria-disabled', 'true');
      await expect(btn).toHaveAttribute('data-gh-powtorzone', '');
      await expect(btn).toHaveAccessibleDescription(POWTORZONE_DOCPRO);
    }
    const tipIds = await dup.evaluateAll(list => list.map(b => b.getAttribute('aria-describedby')));
    expect(new Set(tipIds).size, 'każdy przycisk ma własny dymek').toBe(2);
    await dup.first().click({ force: true });
    await expect(page.locator('#ghDeleteOverlay')).toHaveCount(0);
    await expect(page.locator(`#${tipIds[0]}`)).toBeVisible();
    expect(await modul(page)).toBe(zapisana);

    // Punkt bez powtórzenia: „Usuń” jak dotąd (pytanie o usunięcie), lista bez niego; powtórzone punkty zostają.
    const inny = page.locator(`#ghTherapyTbody .delete-gh-pt-btn[data-id="${POINTS[0].id}"]`);
    await expect(inny).not.toHaveAttribute('aria-disabled', 'true');
    await expect(inny).not.toHaveAttribute('data-gh-wczesniejszy');
    await inny.click();
    await page.locator('#ghDeleteOverlay').getByRole('button', { name: 'Usuń', exact: true }).click();
    await expect.poll(async () => JSON.parse(await modul(page)).map(p => p.id)).toEqual([POINTS[1].id, POINTS[1].id]);
  });
});
