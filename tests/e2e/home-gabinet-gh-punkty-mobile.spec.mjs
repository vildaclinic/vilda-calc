// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA) na telefonie, w powłoce app.html z dolnym menu.
// R7: lista „Punkty leczenia” w dwóch liniach, skrócone etykiety z pełną nazwą dostępną, siatka przycisków na dwie kolumny.
// R8: okno punktu jako arkusz dolny — od dołu ramki, uchwyt, przewijana treść, stopka na dole arkusza; dolne menu powłoki
// ukryte na czas arkusza (P-MODALE) i wraca po zamknięciu; bez przewijania w bok; cele dotyku ≥ 44 px; Esc, ✕ i systemowe
// Wstecz zamykają arkusz bez zapisu. Arkusz sprawdza się też w WebKit (tag @gabinet-webkit, ten sam rozmiar iPhone'a).
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

const HEADER = '#vhomeGabinetHeader';
const NATIVE = '.vhome-native-patient-card';
const TREATMENT = `${NATIVE} [data-treatment-root]`;
const GH = `${TREATMENT} [data-treatment-module="gh-igf"]`;
const BLOCK = `${GH} .vpt-ghp`;
const DIALOG = '#vhomeGhPointDialog';
const TOUCH = 44;

// Projekt WebKit z CI ma widok komputera — ten plik zawsze ustawia rozmiar i dotyk iPhone'a (bez zmiany przeglądarki).
const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.use({ ...iphone, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const POINTS = [point('fikc-tel-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-tel-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-tel-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-tel-4', 'continue', 12, 3, 38, 149, 1.1)];

async function setup(page) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName: 'Punkty-Telefon', age: 13, height: 158, weight: 46 });
  patient.ghTherapyPoints = POINTS;
  const id = await fixture.frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient);
  await openPatientOverview(fixture.frame, id);
  const frame = fixture.frame;
  await openVisitAnalysis(frame, 'new');
  for (const [field, value] of [['#weight', '47.6'], ['#height', '160.4']]) {
    await frame.locator(field).fill(value); await frame.locator(field).dispatchEvent('change');
  }
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
  // Moduł bloku wczytuje się dopiero przy pokazaniu sekcji GH.
  await expect(frame.locator(BLOCK)).toBeVisible();
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points', 'wizyta');
  return { ...fixture, frame, id };
}
// Systemowe Wstecz: krok wstecz we wspólnej historii karty. page.goBack() czeka na nawigację ramki głównej, a wpis
// arkusza należy do ramki Startu (zmiana w obrębie dokumentu) — dlatego history.back() w oknie powłoki.
const systemBack = page => page.evaluate(() => history.back());
const visits = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId))
  .map(row => ({ visitId: row.visitId, rev: row.rev, points: (row.payload.ghTherapyPoints || []).map(p => p.id) })), id);
// Stan dolnego menu powłoki (wzór modale-powloka-mobile.spec.mjs).
const dock = page => page.evaluate(() => {
  const node = document.getElementById('mobileBottomDock'), rect = node.getBoundingClientRect();
  return { top: rect.top, height: rect.height, visibility: getComputedStyle(node).visibility,
    modal: document.documentElement.classList.contains('vilda-pane-modal-open') };
});
const onTop = (page, x, y) => page.evaluate(([px, py]) => {
  const node = document.elementFromPoint(px, py);
  return node ? node.tagName.toLowerCase() + (node.closest('#mobileBottomDock') ? ' [dock]' : '') : null;
}, [x, y]);
async function frameTop(frame) {
  const element = await frame.frameElement();
  return element.evaluate(node => node.getBoundingClientRect().top);
}
const noSideScroll = owner => owner.evaluate(() => document.documentElement.scrollWidth - innerWidth);
// Cele dotyku: widoczne elementy o wysokości i szerokości poniżej 44 px.
const smallTargets = (locator, selector) => locator.evaluate((root, sel) => [...root.querySelectorAll(sel)]
  .filter(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden')
  .map(node => ({ node, rect: node.getBoundingClientRect() }))
  .filter(({ rect }) => rect.height < 44 - 0.5 || rect.width < 44 - 0.5)
  .map(({ node, rect }) => `${node.tagName.toLowerCase()}.${node.className} „${(node.getAttribute('aria-label') || node.textContent).trim()}” ${Math.round(rect.width)}×${Math.round(rect.height)}`), selector);

// Geometria arkusza w ramce Startu: od dołu, na całą szerokość, stopka na dole arkusza i w widoku.
async function sheetGeometry(dialog) {
  return dialog.evaluate(node => {
    const rect = node.getBoundingClientRect(), foot = node.querySelector('.vpt-ghp-dfoot').getBoundingClientRect();
    const body = node.querySelector('.vpt-ghp-dbody'), grip = node.querySelector('.vpt-ghp-grip').getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: innerWidth, height: innerHeight,
      footTop: foot.top, footBottom: foot.bottom, footCenter: (foot.left + foot.right) / 2,
      gripWidth: grip.width, gripHeight: grip.height, gripTop: grip.top - rect.top,
      bodyOverflow: getComputedStyle(body).overflowY, inner: node.scrollWidth - node.clientWidth,
      modal: node.matches(':modal') };
  });
}

test('telefon: lista R7 i arkusz R8 — od dołu, nad ukrytym dolnym menu, bez przewijania w bok; Esc, ✕ i Wstecz zamykają, zapis z arkusza', { tag: '@gabinet-webkit' }, async ({ page }) => {
  const { frame, id } = await setup(page);
  const before = await visits(frame, id);
  const block = frame.locator(BLOCK), section = frame.locator(GH);

  // R7: nagłówek bez opisu „najnowsze na górze”, link „wszystkie 4” z pełną nazwą i celem 44 px.
  await expect(block.locator('.vpt-ghp-title')).toHaveText('Punkty leczenia');
  await expect(block.locator('.vpt-ghp-meta > .vpt-ghp-long')).toBeHidden();
  const all = block.getByRole('button', { name: 'Pokaż wszystkie 4 punkty leczenia' });
  await expect(all).toHaveText('wszystkie 4', { useInnerText: true });
  // Główny przycisk: skrót „Z tej wizyty”, pełna nazwa dla czytnika; siatka na dwie kolumny, jedyny przycisk na całą szerokość.
  const add = block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(add).toHaveText('Z tej wizyty', { useInnerText: true });
  await expect(add).toBeEnabled();
  const actions = await block.locator('.vpt-ghp-actions').evaluate(node => {
    const style = getComputedStyle(node), button = node.firstElementChild.getBoundingClientRect(), rect = node.getBoundingClientRect();
    return { display: style.display, columns: style.gridTemplateColumns.split(' ').length, buttonWidth: button.width, width: rect.width };
  });
  expect(actions.display).toBe('grid');
  expect(actions.columns).toBe(2);
  expect(Math.abs(actions.buttonWidth - actions.width)).toBeLessThanOrEqual(1);
  // Wiersze dwuliniowe: bez nagłówka tabeli i kolumny mg/kg, pomiar w drugiej linii.
  await expect(block.locator('thead')).toBeHidden();
  await expect(block.locator('tbody tr')).toHaveCount(3);
  const first = block.locator('tbody tr').first();
  await expect(first.locator('.vpt-ghp-c-wiek')).toHaveText('12 l. 3 mies.');
  await expect(first.locator('.vpt-ghp-c-rodzaj')).toHaveText('Kontynuacja');
  await expect(first.locator('.vpt-ghp-c-dawka')).toHaveText('1,1 mg/d');
  await expect(first.locator('.vpt-ghp-c-pomiar')).toHaveText('149,0 cm · 38,0 kg');
  // Separator „ · ” między wiekiem, rodzajem i dawką rysuje CSS (::before), nie tekst komórki.
  expect(await first.evaluate(row => ['.vpt-ghp-c-rodzaj', '.vpt-ghp-c-dawka']
    .map(selector => getComputedStyle(row.querySelector(selector), '::before').content))).toEqual(['"\u00a0· "', '"\u00a0· "']);
  await expect(first.locator('.vpt-ghp-c-nakg')).toBeHidden();
  const lines = await first.evaluate(row => {
    const top = selector => row.querySelector(selector).getBoundingClientRect().top;
    return { age: top('.vpt-ghp-c-wiek'), kind: top('.vpt-ghp-c-rodzaj'), dose: top('.vpt-ghp-c-dawka'), measure: top('.vpt-ghp-c-pomiar') };
  });
  expect(Math.abs(lines.kind - lines.age)).toBeLessThanOrEqual(2);
  expect(Math.abs(lines.dose - lines.age)).toBeLessThanOrEqual(2);
  expect(lines.measure).toBeGreaterThan(lines.age + 10);
  expect(await smallTargets(block, 'button')).toEqual([]);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(1);
  expect(await noSideScroll(page)).toBeLessThanOrEqual(1);
  expect(await section.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await all.tap();
  await expect(block.locator('tbody tr')).toHaveCount(4);
  await expect(block.getByRole('button', { name: 'Pokaż mniej punktów leczenia' })).toHaveText('pokaż mniej', { useInnerText: true });

  // R8: arkusz od dołu. Dolne menu powłoki znika na czas arkusza (P-MODALE).
  const dockBefore = await dock(page);
  expect(dockBefore.visibility, 'kontrola dodatnia: dolne menu widać przed otwarciem arkusza').toBe('visible');
  expect(dockBefore.modal).toBe(false);
  await add.tap();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('data-step', '1');
  await page.waitForFunction(() => document.documentElement.classList.contains('vilda-pane-modal-open'));
  const dockOpen = await dock(page);
  expect(dockOpen.visibility).toBe('hidden');
  // Krok 1: fokus na zaznaczonym rodzaju (radio nie wysuwa klawiatury).
  await expect(dialog.getByRole('radio', { name: 'Kontynuacja leczenia' })).toBeFocused();
  let sheet = await sheetGeometry(dialog);
  expect(sheet.modal).toBe(true);
  expect(sheet.left).toBeLessThanOrEqual(0.5);
  expect(sheet.right).toBeGreaterThanOrEqual(sheet.width - 0.5);
  expect(Math.abs(sheet.bottom - sheet.height), `dół arkusza (${sheet.bottom}) przy dole ramki (${sheet.height})`).toBeLessThanOrEqual(1);
  expect(sheet.top).toBeGreaterThanOrEqual(56 - 1);
  expect(Math.abs(sheet.footBottom - sheet.bottom)).toBeLessThanOrEqual(1);
  expect(sheet.gripWidth).toBe(40); expect(sheet.gripHeight).toBe(4);
  expect(sheet.gripTop).toBeLessThan(16);
  expect(sheet.bodyOverflow).toMatch(/auto|scroll/);
  expect(sheet.inner).toBeLessThanOrEqual(1);
  // W strefie schowanego menu pod palcem jest ramka z arkuszem, nie menu.
  const offset = await frameTop(frame);
  expect(await onTop(page, sheet.footCenter, offset + (sheet.footTop + sheet.footBottom) / 2)).toBe('iframe');
  expect(await onTop(page, sheet.footCenter, dockBefore.top + dockBefore.height / 2)).toBe('iframe');
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(1);
  expect(await noSideScroll(page)).toBeLessThanOrEqual(1);
  expect(await smallTargets(dialog, 'button, label.vpt-ghp-kind')).toEqual([]);
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText('Krok 1 z 2', { useInnerText: true });
  await expect(dialog.locator('.vpt-ghp-measure')).toHaveText('Pomiar: 13 l. 5 mies. · 160,4 cm · 47,6 kg', { useInnerText: true });

  // Esc zamyka arkusz bez pytania (nic nie zmieniono), menu wraca, fokus wraca na przycisk.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-pane-modal-open'));
  expect((await dock(page)).visibility).toBe('visible');
  await expect(add).toBeFocused();

  // ✕ zamyka arkusz.
  await add.tap();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Zamknij' }).tap();
  await expect(dialog).toHaveCount(0);
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-pane-modal-open'));

  // Systemowe Wstecz przy otwartym arkuszu zamyka arkusz i zostawia Kartę na „Leczeniu” (K10c).
  await add.tap();
  await expect(dialog).toBeVisible();
  const route = await page.evaluate(() => location.hash);
  await systemBack(page);
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => location.hash)).toBe(route);
  await expect(frame.locator(BLOCK)).toBeVisible();
  await expect(frame.locator(`${NATIVE} .vhome-b1-mobile-select`)).toHaveValue('treatment');
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-pane-modal-open'));
  expect(await visits(frame, id)).toEqual(before);

  // Krok 2 w arkuszu: skrócone teksty R8, przewijana treść, stopka zostaje na dole przy przewijaniu.
  await add.tap();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).tap();
  await expect(dialog).toHaveAttribute('data-step', '2');
  // Krok 2 na telefonie: fokus na tytule, nie w polu dawki (bez wysuwania klawiatury nad arkusz).
  await expect(dialog.getByRole('heading', { name: 'Kontynuacja leczenia' })).toBeFocused();
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText('Krok 2 z 2 · zmień rodzaj', { useInnerText: true });
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Ostatnio podawana: 1,1 mg/d · 0,023 mg/kg/d', { useInnerText: true });
  await expect(dialog.locator('.vpt-ghp-summary')).toHaveText('Zapiszesz od razu: Kontynuacja, 13 l. 5 mies., 1,1 mg/d', { useInnerText: true });
  const more = dialog.locator('.vpt-ghp-more');
  await expect(more).toHaveText('+ Wynik IGF‑1 (opcjonalnie)');
  await more.tap();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(more).toHaveText('− Wynik IGF‑1');
  expect(await smallTargets(dialog, 'button:not(.vpt-ghp-link), input, select')).toEqual([]);
  sheet = await sheetGeometry(dialog);
  expect(Math.abs(sheet.bottom - sheet.height)).toBeLessThanOrEqual(1);
  expect(sheet.top).toBeGreaterThanOrEqual(56 - 1);
  expect(sheet.inner).toBeLessThanOrEqual(1);
  const scrolled = await dialog.locator('.vpt-ghp-dbody').evaluate(body => {
    const foot = () => body.parentElement.querySelector('.vpt-ghp-dfoot').getBoundingClientRect().top;
    const before = foot();
    body.scrollTop = body.scrollHeight;
    return { before, after: foot(), scrollable: body.scrollHeight > body.clientHeight };
  });
  expect(scrolled.scrollable, 'kontrola dodatnia: treść kroku 2 z IGF-1 jest dłuższa niż arkusz').toBe(true);
  expect(scrolled.after).toBe(scrolled.before);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(1);
  expect(await noSideScroll(page)).toBeLessThanOrEqual(1);

  // Zapis z arkusza (dotyk): wizyta zapisuje się z punktem, arkusz znika, menu wraca.
  const dose = dialog.getByLabel('Dawka podawana (mg/dobę)');
  await dose.fill('1,2');
  await expect(dialog.locator('.vpt-ghp-summary')).toHaveText('Zapiszesz od razu: Kontynuacja, 13 l. 5 mies., 1,2 mg/d', { useInnerText: true });
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).tap();
  await expect(dialog).toHaveCount(0);
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-pane-modal-open'));
  const visitId = await frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId).visitId, id);
  await expect.poll(async () => (await visits(frame, id)).find(row => row.visitId === visitId)?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (13 l. 5 mies., 1,2 mg/d). Wskaźniki przeliczą się po zakończeniu wizyty.');
  await expect(frame.locator(`${BLOCK} tbody tr`).first()).toContainText('13 l. 5 mies.');
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(1);
});

test('telefon: po zapisie punktu komunikat R4 w widoku ramki, nad dolnym menu i dymkiem zapisu — 2 s i 5 s po „Zapisz punkt” (przebudowa Karty przewija stronę)', async ({ page }) => {
  const { frame, id } = await setup(page);
  const add = frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  // The block is below the first screen of „Leczenie”: the tap scrolls the card to it.
  await add.tap();
  const dialog = frame.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).tap();
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).tap();
  const saved = Date.now();
  await expect(dialog).toHaveCount(0);
  const offset = await frameTop(frame);
  const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
  for (const after of [2000, 5000]) {
    await page.waitForTimeout(Math.max(0, saved + after - Date.now()));
    // A message announced through the status region is written one frame after the region is emptied (so the screen
    // reader hears a change); a sample may land on that frame.
    await expect(status, `${after} ms: status z tekstem`).not.toHaveText('', { timeout: 1000 });
    const box = await status.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, center: (rect.left + rect.right) / 2, height: innerHeight, text: node.textContent.trim() };
    });
    expect(box.text, `${after} ms: status z tekstem`).not.toBe('');
    expect(box.top, `${after} ms: góra statusu w oknie`).toBeGreaterThanOrEqual(0);
    expect(box.bottom, `${after} ms: dół statusu (${box.bottom}) w oknie (${box.height})`).toBeLessThanOrEqual(box.height);
    // Under the finger in the middle of the status is the frame, not the shell's bottom menu; its last line is not under
    // the shell's „Zapisano · godzina” capsule either (shown 10 px above the bottom menu for a few seconds after the save).
    expect(await onTop(page, box.center, offset + (box.top + box.bottom) / 2), `${after} ms: status nad dolnym menu`).toBe('iframe');
    expect(await onTop(page, box.center, offset + box.bottom - 4), `${after} ms: dół statusu nad dymkiem zapisu`).toBe('iframe');
  }
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (13 l. 5 mies., 1,1 mg/d). Wskaźniki przeliczą się po zakończeniu wizyty.');
  const visitId = await frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId).visitId, id);
  expect((await visits(frame, id)).find(row => row.visitId === visitId)?.points).toHaveLength(5);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(1);
});

test('telefon: zmienione pole — Wstecz pyta, „Anuluj” w pytaniu zostawia arkusz, potwierdzenie zamyka bez zapisu', async ({ page }) => {
  const { frame, id } = await setup(page);
  const before = await visits(frame, id);
  const add = frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await add.tap();
  const dialog = frame.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).tap();
  await dialog.getByLabel('Dawka podawana (mg/dobę)').fill('1,3');
  const asked = [];
  page.once('dialog', async prompt => { asked.push(prompt.message()); await prompt.dismiss(); });
  await systemBack(page);
  await expect.poll(() => asked).toEqual(['Masz niezapisane zmiany. Odrzucić je i zamknąć formularz?']);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,3');
  // Po odmowie Wstecz działa nadal: kolejne Wstecz znów pyta, a zgoda zamyka arkusz bez zapisu.
  page.once('dialog', async prompt => { asked.push(prompt.message()); await prompt.accept(); });
  await systemBack(page);
  await expect(dialog).toHaveCount(0);
  expect(asked).toHaveLength(2);
  await expect(frame.locator(BLOCK)).toBeVisible();
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-pane-modal-open'));
  expect(await visits(frame, id)).toEqual(before);
  expect(await frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => p.id))).toEqual(POINTS.map(p => p.id));
});
