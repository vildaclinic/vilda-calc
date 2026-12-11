// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA): fokus i komunikaty okien punktu wstecznego i edycji punktu w bloku
// „Punkty leczenia” Karty pacjenta w Gabinecie (WCAG 2.4.3, 4.1.3) — przypadki regresyjne z recenzji raty 3:
// fokus po usunięciu punktu (nigdy na „Edytuj” usuniętego punktu), odmowa po potwierdzeniu usunięcia (fokus w oknie), pułapka
// Tab z nagłówka okna (powłoka app.html, wąskie okno), przebudowa okna przy zmianie szerokości (komunikat odmowy raz, złe pola
// i fokus zachowane), „Edytuj” z aria-busy w stanie oczekiwania, przyciski okna w trakcie zapisu poprawki („Tylko odczyt”).
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import {
  BLOCK, DIALOG, NATIVE, point, setup, newVisit, openTreatment, visitRow, visitRows, startDeliveryLog, deliveries, fill,
  invalidFields, openEdit, openRetro, showGhBlock
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-fok-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-fok-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-fok-3', 'continue', 11, 3, 33, 142, 1.0)];
const WARTOSCI = 'Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.';
// Dziennik fokusu ramki od tej chwili: element, nazwa dostępna (aria-label albo tekst), klucz punktu „Edytuj”.
const logFocus = frame => frame.evaluate(() => {
  const log = window.__ghpFokus = [], t0 = performance.now();
  document.addEventListener('focusin', event => {
    const a = event.target;
    log.push({ t: Math.round(performance.now() - t0), tag: a.tagName, name: a.getAttribute('aria-label') || (a.textContent || '').trim().slice(0, 80),
      key: a.dataset ? a.dataset.ghPointKey || null : null, inDialog: !!a.closest('#vhomeGhPointDialog'), inBlock: !!a.closest('.vpt-ghp') });
  }, true);
});
const focusLog = frame => frame.evaluate(() => window.__ghpFokus.slice());
const active = frame => frame.evaluate(() => {
  const a = document.activeElement;
  return { tag: a.tagName, action: a.dataset ? a.dataset.ghPointAction || a.dataset.ghField || null : null,
    inDialog: !!a.closest('#vhomeGhPointDialog'), text: (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 60) };
});

for (const kanal of ['wizyta', 'poprawka']) {
  test(`usunięcie punktu (kanał „${kanal}”): po potwierdzeniu fokus ani na chwilę nie trafia na „Edytuj” usuniętego punktu — od razu fokus zapasowy bloku, potem wynik`, async ({ page }) => {
    // Krok 3 (R-02): punkty fikstury są z wcześniejszej wizyty — usuwanie w otwartej wizycie na wariancie bez unieważniania.
    const { frame, id } = await setup(page, { points: POINTS, firstName: 'Fokus-Usuniecie-' + kanal, kanalPoprawki: kanal === 'poprawka',
      usuwanieWczesniejszych: kanal === 'wizyta' });
    const visitId = kanal === 'wizyta' ? await newVisit(frame, id) : null;
    if (kanal === 'poprawka') await openTreatment(frame);
    const dialog = await openEdit(frame, 'fikc-fok-3');
    await expect(dialog).toHaveAttribute('data-gh-point-channel', kanal);
    await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
    await logFocus(frame);
    await dialog.getByRole('alertdialog').getByRole('button', { name: 'Usuń punkt' }).click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    const message = 'Usunięto punkt „Kontynuacja leczenia” (11 l. 3 mies.). Wskaźniki przeliczone.';
    await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText(message, { timeout: 30_000 });
    if (kanal === 'wizyta') {
      await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.map(p => p.id) ?? null, { timeout: 20_000 })
        .toEqual(['fikc-fok-1', 'fikc-fok-2']);
    } else expect((await visitRows(frame, id))[0].points.map(p => p.id)).toEqual(['fikc-fok-1', 'fikc-fok-2']);
    // Po zapisie wizyty Karta przebudowuje się jeszcze (ponowne wczytanie leczenia, nowa karta GH): fokus wraca z pamięci bloku
    // — test czeka, aż się ustali na statusie albo fokusie zapasowym bloku.
    await expect.poll(() => frame.evaluate(() => document.activeElement.matches('.vpt-ghp .vpt-ghp-status, .vpt-ghp [data-gh-points-focus]')),
      { timeout: 15_000 }).toBe(true);
    const log = await focusLog(frame);
    // Po kliknięciu w pasku: żadnego fokusu na „Edytuj” (ani usuniętego, ani innego punktu); pierwszy fokus poza oknem —
    // nagłówek albo status bloku; każdy fokus poza oknem — w bloku punktów (nigdy inna kontrolka strony).
    expect(log.filter(x => x.key || /^Edytuj/.test(x.name)), JSON.stringify(log)).toEqual([]);
    const first = log.find(x => !x.inDialog);
    expect(first, JSON.stringify(log)).toBeTruthy();
    expect(['H5', 'P']).toContain(first.tag);
    expect(log.filter(x => !x.inDialog && (!x.inBlock || !['H5', 'P'].includes(x.tag))), JSON.stringify(log)).toEqual([]);
  });
}

test('kanał „wizyta”: odmowa po „Usuń punkt” w pasku potwierdzenia (punkt zmienił się na liście roboczej) — pasek znika, komunikat w oknie, fokus na „Usuń punkt” w stopce okna (nie na <body>)', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Fokus-Odmowa-Pasek', usuwanieWczesniejszych: true });
  const visitId = await newVisit(frame, id);
  const dialog = await openEdit(frame, 'fikc-fok-3');
  await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź usunięcie' });
  await expect(bar).toBeVisible();
  // Ten sam punkt zmienia się na liście roboczej poza oknem (jak DocPro w drugiej ramce).
  await frame.evaluate(() => {
    const A = window.VildaGhPunkty;
    A.zapisz(A.wczytaj().map(p => p.id === 'fikc-fok-3' ? { ...p, doseAbs: 1.05, dose: 1.05 / p.weight } : p));
  });
  await bar.getByRole('button', { name: 'Usuń punkt' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie usunięto: ten punkt zmienił się od otwarcia okna. Zamknij okno i otwórz edycję ponownie.');
  await expect(bar).toHaveCount(0);
  const remove = dialog.locator('.vpt-ghp-dfoot').getByRole('button', { name: 'Usuń punkt' });
  await expect(remove).toBeFocused();
  expect(await active(frame)).toMatchObject({ tag: 'BUTTON', action: 'delete', inDialog: true });
  // Kolejny Tab zostaje w oknie.
  await page.keyboard.press('Tab');
  expect((await active(frame)).inDialog).toBe(true);
  expect(await frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => p.id))).toEqual(['fikc-fok-1', 'fikc-fok-2', 'fikc-fok-3']);
  expect(await visitRow(frame, id, visitId)).toBeNull();
});

test.describe('wąskie okno komputera (560 px) w powłoce app.html', () => {
  test.use({ viewport: { width: 560, height: 900 } });
  test('pułapka Tab: fokus na nagłówku okna (po otwarciu) — Shift+Tab idzie na ostatni element okna, nie do powłoki; Tab z ostatniego — na pierwszy', async ({ page }) => {
    page.on('dialog', d => d.accept());
    const { frame } = await setup(page, { points: POINTS, firstName: 'Fokus-Pulapka', shell: true, kanalPoprawki: true });
    await expect(frame.locator(NATIVE)).toBeVisible();
    const select = frame.locator(`${NATIVE} .vhome-b1-mobile-select`);
    if (await select.isVisible()) await select.selectOption('treatment');
    else await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
    await showGhBlock(frame);
    await frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' }).click();
    const dialog = frame.locator(DIALOG);
    await expect(dialog).toBeVisible();
    // Okno ≤ 600 px: fokus na nagłówku (bez klawiatury ekranowej).
    await expect(dialog.locator('h2')).toBeFocused();
    const topActive = () => page.evaluate(() => document.activeElement && document.activeElement.tagName);
    await page.keyboard.press('Shift+Tab');
    expect(await active(frame)).toMatchObject({ inDialog: true });
    expect(await topActive()).toBe('IFRAME');
    const last = await frame.evaluate(() => {
      const list = [...document.querySelectorAll('#vhomeGhPointDialog :is(button, input, select)')]
        .filter(x => !x.disabled && x.getClientRects().length && !x.closest('[inert]'));
      return document.activeElement === list[list.length - 1];
    });
    expect(last, 'Shift+Tab z nagłówka — ostatni element okna').toBe(true);
    await page.keyboard.press('Tab');
    const first = await frame.evaluate(() => {
      const list = [...document.querySelectorAll('#vhomeGhPointDialog :is(button, input, select)')]
        .filter(x => !x.disabled && x.getClientRects().length && !x.closest('[inert]'));
      return document.activeElement === list[0];
    });
    expect(first, 'Tab z ostatniego — pierwszy element okna').toBe(true);
    // Fokus z powrotem na nagłówku: kilka Shift+Tab nie wychodzi z okna.
    await dialog.locator('h2').focus();
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Shift+Tab');
      expect(await active(frame), `Shift+Tab ${i + 1}`).toMatchObject({ inDialog: true });
      expect(await topActive()).toBe('IFRAME');
    }
  });
});

test('przebudowa okna przy zmianie szerokości (komputer ↔ ≤ 600 px) po odmowie: komunikat widoczny, ale dostarczony raz; aria-invalid wszystkich złych pól i fokus na „Zapisz punkt” zachowane; kolejna odmowa dociera znowu', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Fokus-Przebudowa' });
  await newVisit(frame, id);
  const dialog = await openRetro(frame);
  await startDeliveryLog(frame);
  const save = () => dialog.locator('[data-gh-point-action="save"]');
  await save().focus();
  await page.keyboard.press('Enter');
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(WARTOSCI);
  const invalid = await invalidFields(dialog);
  expect(invalid).toEqual(['lata', 'wzrost', 'masa', 'podawana']);
  await expect(save()).toBeFocused();
  for (const width of [560, 1440, 560]) {
    await page.setViewportSize({ width, height: width === 560 ? 900 : 1000 });
    await expect.poll(() => dialog.evaluate(node => node.querySelector('.vpt-ghp-leczenie > .vpt-ghp-field:nth-child(3) [data-gh-field]')?.dataset.ghField))
      .toBe(width === 560 ? 'podawana' : 'preparat');
    await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(WARTOSCI);
    await expect(dialog.locator('.vpt-ghp-alert')).toBeVisible();
    expect(await invalidFields(dialog), `${width} px: złe pola`).toEqual(invalid);
    await expect(save(), `${width} px: fokus na „Zapisz punkt”`).toBeFocused();
  }
  await page.waitForTimeout(1_000);
  expect(await deliveries(frame, WARTOSCI), 'komunikat odmowy dostarczony raz mimo trzech przebudów').toHaveLength(1);
  // Wpis w pole czyści komunikat; kolejna odmowa — region alert znowu słyszalny (drugie dostarczenie).
  await fill(dialog, { lata: '8' });
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('');
  await save().click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(WARTOSCI);
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveAttribute('role', 'alert');
  await expect.poll(async () => (await deliveries(frame, WARTOSCI)).length).toBe(2);
  expect(await invalidFields(dialog)).toEqual(['wzrost', 'masa', 'podawana']);
});

test('stan oczekiwania (pomiar wizyty niegotowy: data urodzenia w trakcie odtwarzania, wiersz 9 — C5): wsteczny i KAŻDE „Edytuj” nieaktywne z aria-busy; po gotowości aktywne bez aria-busy', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Fokus-Oczekiwanie' });
  await newVisit(frame, id);
  const block = frame.locator(BLOCK);
  const edits = block.locator('tbody [data-treatment-action="gh-edit"]');
  const retro = block.getByRole('button', { name: 'Dodaj punkt wsteczny' });
  await expect(retro).toBeEnabled();
  // Pomiar wizyty chwilowo niegotowy (data urodzenia w trakcie odtwarzania — VildaDobAge.restorePending) — blok przelicza
  // stan po zdarzeniu gotowości.
  const pending = value => frame.evaluate(value => {
    const D = window.VildaDobAge;
    if (!window.__ghpRestorePending) window.__ghpRestorePending = D.restorePending;
    D.restorePending = value ? () => true : window.__ghpRestorePending;
    document.dispatchEvent(new CustomEvent('vilda:dob-restored'));
    return D.restorePending() === value;
  }, value);
  expect(await pending(true), 'podmiana restorePending w teście').toBe(true);
  await expect(retro).toBeDisabled();
  await expect(retro).toHaveAttribute('aria-busy', 'true');
  await expect(edits).toHaveCount(3);
  for (const edit of await edits.all()) {
    await expect(edit).toBeDisabled();
    await expect(edit).toHaveAttribute('aria-busy', 'true');
  }
  expect(await pending(false)).toBe(true);
  await expect(retro).toBeEnabled();
  await expect(retro).not.toHaveAttribute('aria-busy', 'true');
  for (const edit of await edits.all()) {
    await expect(edit).toBeEnabled();
    await expect(edit).not.toHaveAttribute('aria-busy', 'true');
  }
});

test('„Tylko odczyt”, zapis poprawki w toku (odczyt sejfu spowolniony): fokus zostaje na „Zapisz zmiany” w oknie; „Zapisz zmiany” z aria-busy, „Anuluj”, X i „Usuń punkt” nieaktywne (aria-disabled) — Escape i klik nic nie robią; po zapisie okno się zamyka', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Fokus-Zapis-Poprawki', kanalPoprawki: true });
  await openTreatment(frame);
  const dialog = await openEdit(frame, 'fikc-fok-3');
  await fill(dialog, { masa: '33,4' });
  // Odczyt wizyt przez moduł Karty spowolniony o 2 s (tylko wywołania z modułu).
  await frame.evaluate(() => {
    const vault = window.VildaVault, read = vault.getPatientVisits;
    vault.getPatientVisits = function (...args) {
      if (!/vilda_gh_punkty_karta\.js/.test(new Error().stack || '')) return read.apply(vault, args);
      return new Promise(resolve => { setTimeout(resolve, 2_000); }).then(() => read.apply(vault, args));
    };
  });
  const save = dialog.getByRole('button', { name: 'Zapisz zmiany' });
  await save.focus();
  await page.keyboard.press('Enter');
  await expect(save).toHaveAttribute('aria-busy', 'true');
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  await expect(save).toBeFocused();
  expect(await active(frame)).toMatchObject({ tag: 'BUTTON', action: 'save', inDialog: true });
  for (const name of ['Anuluj', 'Zamknij', 'Usuń punkt']) await expect(dialog.getByRole('button', { name, exact: true })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).dispatchEvent('click');
  await expect(frame.locator(DIALOG)).toHaveCount(1);
  await expect(save).toBeFocused();
  // Po zapisie: okno zamknięte, poprawka w sejfie.
  await expect(frame.locator(DIALOG)).toHaveCount(0, { timeout: 20_000 });
  await expect.poll(async () => (await visitRows(frame, id))[0].points.find(p => p.id === 'fikc-fok-3').weight, { timeout: 20_000 }).toBe(33.4);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText(/^Zapisano zmiany punktu „Kontynuacja leczenia” \(11 l\. 3 mies\./, { timeout: 30_000 });
});

// Odczyt danych okna (zapisane wizyty pacjenta — reguły 10 A i 12 A) wstrzymany do zwolnienia: wywołania getPatientVisits
// z modułu Karty czekają na bramę (pozostałe — bez zmian).
const bramaOdczytu = frame => frame.evaluate(() => {
  const vault = window.VildaVault, read = vault.getPatientVisits;
  let otworz;
  const brama = new Promise(resolve => { otworz = resolve; });
  window.__ghpBrama = { czeka: 0, zwolnij: () => { vault.getPatientVisits = read; otworz(); } };
  vault.getPatientVisits = function (...args) {
    if (!/vilda_gh_punkty_karta\.js/.test(new Error().stack || '')) return read.apply(vault, args);
    window.__ghpBrama.czeka += 1;
    return brama.then(() => read.apply(vault, args));
  };
});
const zwolnijBrame = frame => frame.evaluate(() => window.__ghpBrama.zwolnij());

test('„Tylko odczyt”, odczyt danych okna w toku („Usuń punkt” czeka): „Usuń punkt” z aria-busy, a „Anuluj” i X aktywne — Escape zamyka okno, nic nie usunięto; zmiana szerokości w czasie odczytu — przebudowa okna po odczycie', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Fokus-Odczyt-Danych', kanalPoprawki: true });
  await openTreatment(frame);
  const edytuj = frame.locator(`${BLOCK} tbody tr[data-gh-point-id="fikc-fok-3"] [data-treatment-action="gh-edit"]`);
  await expect(edytuj).toBeEnabled({ timeout: 20_000 });
  const przed = (await visitRows(frame, id))[0].points.map(p => p.id);
  // 1. Escape w czasie odczytu zamyka okno.
  await bramaOdczytu(frame);
  await edytuj.click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'edycja');
  await expect.poll(() => frame.evaluate(() => window.__ghpBrama.czeka)).toBeGreaterThan(0);
  const usun = dialog.getByRole('button', { name: 'Usuń punkt', exact: true });
  await usun.click();
  await expect(usun).toHaveAttribute('aria-busy', 'true');
  await expect(dialog.getByRole('alertdialog')).toHaveCount(0);
  for (const name of ['Anuluj', 'Zamknij']) await expect(dialog.getByRole('button', { name, exact: true })).not.toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await zwolnijBrame(frame);
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  expect((await visitRows(frame, id))[0].points.map(p => p.id)).toEqual(przed);
  // 2. „Anuluj” w czasie odczytu też zamyka.
  await bramaOdczytu(frame);
  await edytuj.click();
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'edycja');
  await dialog.getByRole('button', { name: 'Usuń punkt', exact: true }).click();
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await zwolnijBrame(frame);
  // 3. Telefon w czasie odczytu: okno przebudowane dopiero po odczycie (pole „Program” z samym kodem), potem pasek
  // potwierdzenia usunięcia.
  await bramaOdczytu(frame);
  await edytuj.click();
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'edycja');
  const program = dialog.getByLabel('Program', { exact: true });
  const kody = () => program.evaluate(s => [...s.options].every(o => o.textContent === o.value));
  expect(await kody()).toBe(false);
  await dialog.getByRole('button', { name: 'Usuń punkt', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  expect(await kody(), 'w czasie odczytu bez przebudowy').toBe(false);
  await zwolnijBrame(frame);
  await expect(dialog.getByRole('alertdialog')).toBeVisible({ timeout: 10_000 });
  expect(await kody(), 'po odczycie — układ telefonu').toBe(true);
  await expect(dialog.getByRole('alertdialog').getByRole('button', { name: 'Nie usuwaj' })).toBeFocused();
  await dialog.getByRole('alertdialog').getByRole('button', { name: 'Nie usuwaj' }).click();
  await page.keyboard.press('Escape');
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  expect((await visitRows(frame, id))[0].points.map(p => p.id)).toEqual(przed);
});
