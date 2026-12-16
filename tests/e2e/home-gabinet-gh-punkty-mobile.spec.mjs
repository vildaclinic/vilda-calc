// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA) na telefonie, w powłoce app.html z dolnym menu.
// R7: lista „Punkty leczenia” z preparatem w trzeciej linii, skrócone etykiety z pełną nazwą dostępną, siatka przycisków na dwie kolumny.
// R8: okno punktu jako arkusz dolny — od dołu ramki, uchwyt, przewijana treść, stopka na dole arkusza; dolne menu powłoki
// ukryte na czas arkusza (P-MODALE) i wraca po zamknięciu; bez przewijania w bok; cele dotyku ≥ 44 px; Esc, ✕ i systemowe
// Wstecz zamykają arkusz bez zapisu. Arkusz sprawdza się też w WebKit (tag @gabinet-webkit, ten sam rozmiar iPhone'a).
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { modulZDecyzja, showGhBlock } from '../support/gh-punkty-karta-r3.mjs';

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

// usuwanieWczesniejszych — krok 3 (R-02, decyzje właściciela 2026-12-08): punkty fikstury są z wcześniejszej wizyty, więc
// w otwartej wizycie się je unieważnia. Układ „Usuń punkt” i paska usunięcia sprawdzamy na wariancie modułu bez
// unieważniania (DECYZJE.uniewaznianieWczesniejszych = false); pasek unieważnienia — home-gabinet-gh-punkty-uniewaznienie.
async function setup(page, { firstName = 'Punkty-Telefon', shell = true, usuwanieWczesniejszych = false } = {}) {
  const modul = usuwanieWczesniejszych ? modulZDecyzja('uniewaznianieWczesniejszych', 'false') : null;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!(url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol))) return route.abort();
    if (modul && url.pathname.endsWith('/vilda_gh_punkty_karta.js')) {
      return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: modul });
    }
    return route.continue();
  });
  const fixture = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName, age: 13, height: 158, weight: 46 });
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
  // Moduł bloku wczytuje się dopiero przy pokazaniu zakładki „Punkty leczenia” karty GH.
  await showGhBlock(frame);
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
  if (typeof frame.parentFrame !== 'function' || !frame.parentFrame()) return 0; // strona samodzielna (page)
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
  // Główny przycisk: skrót „Z tej wizyty”, pełna nazwa dla czytnika; siatka na dwie kolumny (R7:52, rata 3): „Punkt wsteczny”
  // (skrót „Dodaj punkt wsteczny”) w lewej kolumnie, „Z tej wizyty” w prawej, po połowie szerokości.
  const add = block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(add).toHaveText('Z tej wizyty', { useInnerText: true });
  await expect(add).toBeEnabled();
  await expect(block.getByRole('button', { name: 'Dodaj punkt wsteczny' })).toHaveText('Punkt wsteczny', { useInnerText: true });
  const actions = await block.locator('.vpt-ghp-actions').evaluate(node => {
    const style = getComputedStyle(node), rect = node.getBoundingClientRect();
    const buttons = [...node.children].map(child => child.getBoundingClientRect());
    return { display: style.display, columns: style.gridTemplateColumns.split(' ').length, widths: buttons.map(b => b.width),
      tops: buttons.map(b => Math.round(b.top)), lefts: buttons.map(b => b.left), width: rect.width, gap: parseFloat(style.columnGap) };
  });
  expect(actions.display).toBe('grid');
  expect(actions.columns).toBe(2);
  expect(actions.widths).toHaveLength(2);
  expect(actions.tops[0]).toBe(actions.tops[1]);
  expect(actions.lefts[1]).toBeGreaterThan(actions.lefts[0]);
  for (const width of actions.widths) expect(Math.abs(width - (actions.width - actions.gap) / 2)).toBeLessThanOrEqual(1);
  // Bez nagłówka tabeli i kolumny mg/kg, pomiar w drugiej linii, preparat w trzeciej.
  await expect(block.locator('thead')).toBeHidden();
  await expect(block.locator('tbody tr')).toHaveCount(3);
  const first = block.locator('tbody tr').first();
  await expect(first.locator('.vpt-ghp-c-wiek')).toHaveText('12 l. 3 mies.');
  await expect(first.locator('.vpt-ghp-c-rodzaj')).toHaveText('Kontynuacja');
  await expect(first.locator('.vpt-ghp-c-dawka')).toHaveText('1,1 mg/d');
  await expect(first.locator('.vpt-ghp-c-wiek')).toHaveCSS('font-weight', '600');
  await expect(first.locator('.vpt-ghp-c-dawka')).toHaveCSS('font-weight', '600');
  await expect(block.locator('tbody .vpt-ghp-c-preparat:visible')).toHaveText(['Omnitrope 10 mg', 'Omnitrope 10 mg', 'Omnitrope 10 mg']);
  await expect(first.locator('.vpt-ghp-c-pomiar')).toHaveText('149,0 cm · 38,0 kg');
  const [ageStyle, measurementStyle] = await first.locator('.vpt-ghp-c-wiek, .vpt-ghp-c-pomiar').evaluateAll(cells => cells.map(cell => {
    const { fontFamily, fontSize, fontWeight, color } = getComputedStyle(cell);
    return { fontFamily, fontSize, fontWeight, color };
  }));
  expect(measurementStyle).toEqual(ageStyle);
  // Separator „ · ” między wiekiem, rodzajem i dawką rysuje CSS (::before), nie tekst komórki.
  expect(await first.evaluate(row => ['.vpt-ghp-c-rodzaj', '.vpt-ghp-c-dawka']
    .map(selector => getComputedStyle(row.querySelector(selector), '::before').content))).toEqual(['"\u00a0· "', '"\u00a0· "']);
  await expect(first.locator('.vpt-ghp-c-nakg')).toBeHidden();
  const lines = await first.evaluate(row => {
    const box = key => row.querySelector('.vpt-ghp-c-' + key).getBoundingClientRect();
    return { age: box('wiek').top, kind: box('rodzaj').top, dose: box('dawka').top, measure: box('pomiar').top, drug: box('preparat').top,
      ordered: box('wiek').right <= box('rodzaj').left && box('rodzaj').right <= box('dawka').left };
  });
  expect(Math.abs(lines.kind - lines.age)).toBeLessThanOrEqual(2);
  expect(Math.abs(lines.dose - lines.age)).toBeLessThanOrEqual(2);
  expect(lines.ordered).toBe(true);
  expect(lines.measure).toBeGreaterThan(lines.age + 10);
  expect(lines.drug).toBeGreaterThan(lines.measure + 10);
  // „Edytuj” (rata 3, R7:53) wygląda jak link; jego pole dotyku 44×44 px daje pseudo-element (RW-15) — sprawdzane w teście raty 3.
  expect(await smallTargets(block, 'button:not(.vpt-ghp-edit)')).toEqual([]);
  expect(await block.locator('.vpt-ghp-edit').first().evaluate(node => [getComputedStyle(node, '::after').width, getComputedStyle(node, '::after').height])).toEqual(['44px', '44px']);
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
  // Etykiety tuż nad polami (R8: odstęp 6 px, bez marginesu globalnej reguły label — jak arkusze raty 3): program, preparat,
  // dawka, IGF-1 i dni od dawki.
  const labels = await dialog.locator('.vpt-ghp-field').evaluateAll(fields => fields.filter(f => f.getClientRects().length)
    .map(f => ({ margin: getComputedStyle(f.querySelector('label')).marginTop,
      gap: Math.round(f.querySelector('input, select').getBoundingClientRect().top - f.querySelector('label').getBoundingClientRect().bottom) })));
  expect(labels).toEqual(Array.from({ length: 5 }, () => ({ margin: '0px', gap: 6 })));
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
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (13 l. 5 mies., 1,2 mg/d). Wskaźniki przeliczone.');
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
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (13 l. 5 mies., 1,1 mg/d). Wskaźniki przeliczone.');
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

// ---- Rata 3: R7 „Edytuj”, arkusz R12 (punkt wsteczny), edycja i usuwanie w arkuszu (RW-14), 601–800 px (RW-16) ----
// Prostokąty pól arkusza (kolejność DOM = kolejność wizualna).
const sheetFields = dialog => dialog.evaluate(node => [...node.querySelectorAll('[data-gh-field]')].map(field => {
  const box = field.closest('.vpt-ghp-field').getBoundingClientRect();
  return { pole: field.dataset.ghField, top: Math.round(box.top), left: Math.round(box.left), width: Math.round(box.width),
    label: field.closest('.vpt-ghp-field').querySelector('label').textContent, placeholder: field.placeholder };
}).filter(x => x.width > 0));

test('telefon (rata 3): R7 „Edytuj” na końcu drugiej linii z polem dotyku 44 px; arkusz R12 od 60 px — kolejność pól, „Zapisz i kolejny” ze statusem; bez przewijania w bok przy 390 px i 700 px', async ({ page }) => {
  const { frame, id } = await setup(page);
  const block = frame.locator(BLOCK);
  // R7: „Punkt wsteczny” | „Z tej wizyty” — jedna linia, dwie kolumny.
  const actions = await block.locator('.vpt-ghp-actions > button').evaluateAll(list => list.map(b => ({ text: b.innerText, top: Math.round(b.getBoundingClientRect().top), height: Math.round(b.getBoundingClientRect().height) })));
  expect(actions.map(a => a.text)).toEqual(['Punkt wsteczny', 'Z tej wizyty']);
  expect(actions[0].top).toBe(actions[1].top);
  expect(actions.every(a => a.height === TOUCH), JSON.stringify(actions)).toBe(true);
  await expect(block.getByRole('button', { name: 'Dodaj punkt wsteczny' })).toHaveAccessibleName('Dodaj punkt wsteczny');
  // „Edytuj” — link na końcu drugiej linii (po pomiarze), pole dotyku 44×44 px bez zmiany wysokości wiersza.
  await block.locator('tbody tr').first().evaluate(tr => tr.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(200);
  const row = await block.locator('tbody tr').first().evaluate(tr => {
    const edit = tr.querySelector('.vpt-ghp-edit'), measure = tr.querySelector('.vpt-ghp-c-pomiar').getBoundingClientRect();
    const box = edit.getBoundingClientRect(), after = getComputedStyle(edit, '::after');
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    const hit = dy => { const node = document.elementFromPoint(cx, cy + dy); return !!node && (node === edit || edit.contains(node)); };
    return { underline: getComputedStyle(edit).textDecorationLine, top: Math.round(box.top), measureTop: Math.round(measure.top),
      left: Math.round(box.left), measureRight: Math.round(measure.right), afterW: after.width, afterH: after.height,
      hits: [hit(-20), hit(20)], rowHeight: Math.round(tr.getBoundingClientRect().height), sep: getComputedStyle(edit.parentElement, '::before').content,
      drugHeight: tr.querySelector('.vpt-ghp-c-preparat').getBoundingClientRect().height };
  });
  expect(row.underline).toBe('underline');
  expect(Math.abs(row.top - row.measureTop)).toBeLessThanOrEqual(4);
  expect(row.left).toBeGreaterThanOrEqual(row.measureRight);
  expect([row.afterW, row.afterH]).toEqual(['44px', '44px']);
  expect(row.hits, 'pole dotyku 44 px nad i pod tekstem').toEqual([true, true]);
  expect(row.sep).toBe('" · "');
  expect(row.drugHeight).toBeGreaterThan(0);
  expect(row.drugHeight).toBeLessThan(24);
  expect(row.rowHeight - row.drugHeight).toBeLessThan(70);

  await block.getByRole('button', { name: 'Dodaj punkt wsteczny' }).click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  // Arkusz R12: od 60 px od góry EKRANU (R12:55) do dołu ramki — w powłoce ramka zaczyna się pod paskiem aplikacji, więc
  // arkusz od góry ramki, gdy pasek jest wyższy niż 60 px; nagłówek krótki, bez nagłówków sekcji; fokus na tytule.
  const sheet = await dialog.evaluate(node => ({ top: Math.round(node.getBoundingClientRect().top), bottom: Math.round(node.getBoundingClientRect().bottom), height: innerHeight }));
  const ft = Math.round(await frameTop(frame));
  expect(sheet.top, `ramka od ${ft} px`).toBe(Math.max(0, 60 - ft));
  expect(sheet.top + ft, 'góra arkusza na ekranie').toBe(Math.max(60, ft));
  expect(Math.abs(sheet.bottom - sheet.height)).toBeLessThanOrEqual(1);
  // Mały tekst nagłówka z imieniem pacjenta (decyzja właściciela 2026-12-04, odstępstwo od R12).
  // Etykieta pacjenta Karty (nazwa z kartoteki fikcyjnej osoby: „Fikcyjny {imię}”).
  const pacjent = 'Fikcyjny Punkty-Telefon';
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText(`${pacjent} · uzupełnienie dokumentacji`, { useInnerText: true });
  await expect(dialog.locator('h3')).toHaveCount(2);
  for (const heading of await dialog.locator('h3').all()) await expect(heading).toBeHidden();
  await expect(dialog.getByRole('heading', { level: 3 })).toHaveCount(0);
  await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();
  const fields = await sheetFields(dialog);
  expect(fields.map(f => f.pole)).toEqual(['lata', 'miesiace', 'wzrost', 'masa', 'wiekKostny', 'typ', 'program', 'podawana', 'preparat']);
  const by = Object.fromEntries(fields.map(f => [f.pole, f]));
  expect(by.lata.top).toBe(by.miesiace.top); expect(by.wzrost.top).toBe(by.masa.top); expect(by.program.top).toBe(by.podawana.top);
  expect(by.miesiace.left).toBeGreaterThan(by.lata.left);
  for (const full of ['wiekKostny', 'typ', 'preparat']) expect(by[full].width, full).toBeGreaterThan(by.lata.width * 1.8);
  expect(by.podawana.label).toBe('Dawka mg/d');
  expect([by.lata.placeholder, by.miesiace.placeholder, by.wiekKostny.placeholder, by.podawana.placeholder]).toEqual(['', '', 'opcjonalnie', '']);
  // „Wybierz z historii pomiarów” — pierwszy element ciała, do lewej.
  const history = await dialog.getByRole('button', { name: 'Wybierz z historii pomiarów' }).evaluate(node => {
    const box = node.getBoundingClientRect(), body = node.closest('.vpt-ghp-dbody').getBoundingClientRect();
    return { top: box.top, left: Math.round(box.left - body.left) };
  });
  expect(history.top).toBeLessThan(by.lata.top);
  expect(history.left, 'do lewej, na wysokości pól').toBeLessThanOrEqual(16);
  // Stopka: „Zapisz i kolejny” | „Zapisz punkt”; bez notki i bez „Zamknij” w stopce.
  const foot = await dialog.locator('.vpt-ghp-dfoot > *').evaluateAll(list => list.filter(x => x.getClientRects().length).map(x => x.innerText));
  expect(foot).toEqual(['Zapisz i kolejny', 'Zapisz punkt']);
  expect(await smallTargets(dialog, 'button, input, select')).toEqual([]);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(0);
  expect(await dialog.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);

  await dialog.getByLabel('Wiek: lata', { exact: true }).fill('8');
  await dialog.getByLabel('miesiące', { exact: true }).fill('3');
  await dialog.getByLabel('Wzrost (cm)', { exact: true }).fill('117,5');
  await dialog.getByLabel('Masa (kg)', { exact: true }).fill('20,1');
  await dialog.getByLabel('Dawka mg/d', { exact: true }).fill('0,5');
  // Bez podpowiedzi mg/kg (R12, RW-17).
  await expect(dialog.locator('.vpt-ghp-hint')).toBeHidden();
  await dialog.getByRole('button', { name: 'Zapisz i kolejny' }).click();
  await expect(dialog.locator('.vpt-ghp-done')).toHaveText('Dodano: Kontynuacja leczenia, 8 l. 3 mies. Wpisz kolejny punkt.');
  await expect(dialog.locator('.vpt-ghp-done')).toBeVisible();
  await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();

  // 601–800 px (bez planszy): okno komputera w szerokości ekranu, pomiar w układzie R12, bez przewijania w bok (RW-16).
  await page.setViewportSize({ width: 700, height: 900 });
  await expect.poll(() => dialog.evaluate(node => Math.round(node.getBoundingClientRect().width))).toBeLessThanOrEqual(700 - 32);
  const wide = await sheetFields(dialog);
  const w = Object.fromEntries(wide.map(f => [f.pole, f]));
  expect(w.lata.top).toBe(w.miesiace.top);
  expect(w.wzrost.top).toBeGreaterThan(w.lata.top);
  expect(wide.map(f => f.pole)).toEqual(['lata', 'miesiace', 'wzrost', 'masa', 'wiekKostny', 'typ', 'program', 'preparat', 'podawana']);
  expect(await dialog.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(0);
  await expect(dialog.locator('.vpt-ghp-done')).toHaveText('Dodano: Kontynuacja leczenia, 8 l. 3 mies. Wpisz kolejny punkt.');
  await page.setViewportSize(iphone.viewport);
  await dialog.getByRole('button', { name: 'Zamknij' }).first().click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  const visitId = await frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId).visitId, id);
  await expect.poll(async () => (await visits(frame, id)).find(row => row.visitId === visitId)?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(0);
});

test('telefon (rata 3): edycja w arkuszu — „Usuń punkt” nad parą „Anuluj | Zapisz zmiany”; pasek potwierdzenia: tekst nad parą „Nie usuwaj | Usuń punkt”; Esc wraca; zapis zmiany', async ({ page }) => {
  const { frame, id } = await setup(page, { usuwanieWczesniejszych: true });
  const block = frame.locator(BLOCK);
  await block.locator('tbody tr[data-gh-point-id="fikc-tel-3"] .vpt-ghp-edit').click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'edycja');
  // Arkusz edycji jak R12 (RW-14): od 60 px od góry ekranu, w powłoce najwyżej od góry ramki.
  const ft = Math.round(await frameTop(frame));
  expect(await dialog.evaluate(node => Math.round(node.getBoundingClientRect().top))).toBe(Math.max(0, 60 - ft));
  const pacjent = 'Fikcyjny Punkty-Telefon';
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText(`${pacjent} · punkt z 11 l. 3 mies.`, { useInnerText: true });
  const foot = await dialog.locator('.vpt-ghp-dfoot > button').evaluateAll(list => list.map(b => ({ text: b.innerText,
    top: Math.round(b.getBoundingClientRect().top), left: Math.round(b.getBoundingClientRect().left) })));
  expect(foot.map(b => b.text)).toEqual(['Usuń punkt', 'Anuluj', 'Zapisz zmiany']);
  expect(foot[1].top).toBeGreaterThan(foot[0].top);
  expect(foot[1].top).toBe(foot[2].top);
  expect(foot[2].left).toBeGreaterThan(foot[1].left);
  await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź usunięcie' });
  await expect(bar).toBeVisible();
  const parts = await bar.evaluate(node => [...node.querySelectorAll('.vpt-ghp-confirm-text, button')].map(x => ({ text: x.innerText,
    top: Math.round(x.getBoundingClientRect().top), left: Math.round(x.getBoundingClientRect().left) })));
  // 10 A: kopia pomiaru punktu w danych otwartej wizyty (lustro w tabeli spożycia) zniknie z punktem — zdanie na końcu tekstu.
  expect(parts.map(p => p.text)).toEqual(['Usunąć punkt „Kontynuacja leczenia”, 11 l. 3 mies.? Wskaźniki zostaną przeliczone. '
    + 'Pomiar 142,0 cm, 33,0 kg z 11 l. 3 mies. zniknie też z historii pomiarów.', 'Nie usuwaj', 'Usuń punkt']);
  expect(parts[1].top).toBeGreaterThan(parts[0].top);
  expect(parts[1].top).toBe(parts[2].top);
  await expect(bar.getByRole('button', { name: 'Nie usuwaj' })).toBeFocused();
  expect(await smallTargets(bar, 'button')).toEqual([]);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Usuń punkt' })).toBeFocused();
  await dialog.getByLabel('Masa (kg)', { exact: true }).fill('33,2');
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  const visitId = await frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId).visitId, id);
  await expect.poll(async () => (await visits(frame, id)).find(row => row.visitId === visitId)?.points.length ?? 0, { timeout: 20_000 }).toBe(4);
  const saved = await frame.evaluate(async ({ patientId, visitId }) => (await window.VildaVault.getPatientVisits(patientId))
    .find(row => row.visitId === visitId).payload.ghTherapyPoints.find(p => p.id === 'fikc-tel-3').weight, { patientId: id, visitId });
  expect(saved).toBe(33.2);
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Zapisano zmiany punktu „Kontynuacja leczenia” (11 l. 3 mies., 1,0 mg/d). Wskaźniki przeliczone.');
});

// Decyzje właściciela z 2026-12-04 (telefon ≤ 600 px): pole „Program” w oknach raty 3 z samym kodem programu (opcje listy
// też kody; komputer — pełna nazwa, Q5), przebudowa okna przy przejściu przez 600 px z zachowaniem wartości; mały tekst
// nagłówka arkusza z imieniem pacjenta — przy braku miejsca wielokropek skraca imię, reszta tekstu zostaje cała.
for (const shell of [true, false]) test(`telefon (rata 3, ${shell ? 'powłoka' : 'strona samodzielna'}): „Program” z kodem programu, przy 700 px pełna nazwa i z powrotem kod — wybór zachowany; podtytuł arkusza z imieniem pacjenta, długie imię skrócone wielokropkiem`, async ({ page }) => {
  const { frame } = await setup(page, { firstName: 'Bardzo-Dlugie-Imie-Fikcyjne-Do-Skrocenia-Wielokropkiem', shell });
  // Arkusz od 60 px od góry ekranu (strona samodzielna) albo od góry ramki pod paskiem aplikacji (powłoka).
  const ft = Math.round(await frameTop(frame));
  expect(shell ? ft > 0 : ft === 0, `ramka od ${ft} px`).toBe(true);
  const pacjent = 'Fikcyjny Bardzo-Dlugie-Imie-Fikcyjne-Do-Skrocenia-Wielokropkiem';
  await frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' }).click();
  let dialog = frame.locator(DIALOG);
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
  expect(await dialog.evaluate(node => Math.round(node.getBoundingClientRect().top)) + ft, 'góra arkusza na ekranie').toBe(Math.max(60, ft));
  const naglowek = node => {
    const owner = node.querySelector('.vpt-ghp-owner'), name = owner.querySelector('.vpt-ghp-owner-name');
    const rest = owner.querySelector('.vpt-ghp-owner-rest'), box = owner.getBoundingClientRect(), r = rest.getBoundingClientRect();
    return { tekst: owner.textContent.replace(/\s+/g, ' ').includes(name.textContent + ' ' + rest.textContent.replace(/^\s+/, '')),
      jednaLinia: Math.round(box.height) <= Math.ceil(parseFloat(getComputedStyle(owner).lineHeight)) + 1,
      wielokropek: getComputedStyle(name).textOverflow, skrocone: name.scrollWidth > name.clientWidth,
      resztaCala: r.right <= box.right + 1 && rest.scrollWidth <= Math.ceil(r.width) + 1, resztaTekst: rest.textContent.trim() };
  };
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText(`${pacjent} · uzupełnienie dokumentacji`, { useInnerText: true });
  expect(await dialog.evaluate(naglowek)).toEqual({ tekst: true, jednaLinia: true, wielokropek: 'ellipsis', skrocone: true,
    resztaCala: true, resztaTekst: '· uzupełnienie dokumentacji' });
  // „Program”: wybrany kod, każda opcja = sam kod programu.
  const program = dialog.getByLabel('Program', { exact: true });
  const opcje = () => program.evaluate(s => ({ wybrana: s.selectedOptions[0].textContent, wartosc: s.value,
    kody: [...s.options].every(o => o.textContent === o.value), teksty: [...s.options].map(o => o.textContent) }));
  let p = await opcje();
  expect(p.wybrana).toBe('SNP');
  expect(p.kody, JSON.stringify(p.teksty)).toBe(true);
  expect(p.teksty).toContain('IGF-1');
  await program.selectOption('ZT');
  await dialog.getByLabel('Wiek: lata', { exact: true }).fill('8');
  await dialog.getByLabel('Wzrost (cm)', { exact: true }).fill('117,5');
  await dialog.getByLabel('Wzrost (cm)', { exact: true }).focus();
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(0);
  expect(await dialog.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
  // 700 px: okno przebudowane — pełna nazwa programu, wybór i wpisane pola zostają, fokus w tym samym polu.
  await page.setViewportSize({ width: 700, height: 900 });
  await expect.poll(async () => (await opcje()).wybrana).toBe('Zespół Turnera');
  p = await opcje();
  expect(p.wartosc).toBe('ZT');
  expect(p.kody).toBe(false);
  expect(p.teksty).toContain('SNP (Somatotropinowa niedoczynność przysadki)');
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toHaveValue('8');
  await expect(dialog.getByLabel('Wzrost (cm)', { exact: true })).toHaveValue('117,5');
  await expect(dialog.getByLabel('Wzrost (cm)', { exact: true })).toBeFocused();
  await page.setViewportSize(iphone.viewport);
  await expect.poll(async () => (await opcje()).wybrana).toBe('ZT');
  expect((await opcje()).kody).toBe(true);
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toHaveValue('8');
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText(`${pacjent} · uzupełnienie dokumentacji`, { useInnerText: true });
  page.once('dialog', prompt => prompt.accept());
  await dialog.getByRole('button', { name: 'Zamknij' }).first().click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  // Arkusz edycji: „{pacjent} · punkt z {wiek}” — wiek zawsze widoczny w całości.
  await frame.locator(BLOCK).locator('tbody tr[data-gh-point-id="fikc-tel-3"] .vpt-ghp-edit').click();
  dialog = frame.locator(DIALOG);
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'edycja');
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText(`${pacjent} · punkt z 11 l. 3 mies.`, { useInnerText: true });
  expect(await dialog.evaluate(naglowek)).toEqual({ tekst: true, jednaLinia: true, wielokropek: 'ellipsis', skrocone: true,
    resztaCala: true, resztaTekst: '· punkt z 11 l. 3 mies.' });
  expect((await opcje()).wybrana).toBe('SNP');
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(0);
});

// „Tylko odczyt” najnowszej wizyty na telefonie — bez otwartej wizyty. R-01 (decyzja właściciela 2026-12-07): domyślnie blok
// bez zmian listy; kanał „poprawka” raty 3 sprawdzamy na wariancie modułu z DECYZJE.zmianyPozaWizyta = true (kanalPoprawki).
async function setupOdczyt(page, { kanalPoprawki = false, firstName = 'Poprawka-Telefon' } = {}) {
  const modul = kanalPoprawki ? modulZDecyzja('zmianyPozaWizyta', 'true') : null;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!(url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol))) return route.abort();
    if (modul && url.pathname.endsWith('/vilda_gh_punkty_karta.js')) {
      return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: modul });
    }
    return route.continue();
  });
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName, age: 13, height: 158, weight: 46 });
  patient.ghTherapyPoints = POINTS;
  const id = await fixture.frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient);
  await openPatientOverview(fixture.frame, id);
  const frame = fixture.frame;
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
  await showGhBlock(frame);
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points', 'odczyt');
  return { ...fixture, frame, id };
}

test('telefon (R-01, „Tylko odczyt”): lista punktów bez przycisków i bez kolumny „Edytuj”, bez notki; zapis i wizyty bez zmian, bez przewijania w bok', async ({ page }) => {
  const { frame, id } = await setupOdczyt(page, { firstName: 'Odczyt-Telefon' });
  const before = await visits(frame, id);
  const block = frame.locator(BLOCK);
  await expect(block.locator('tbody tr')).toHaveCount(3);
  // Jedyny przycisk bloku: „wszystkie 4” (pokazanie listy, nie zmiana punktów); bez kontenera działań.
  await expect(block.locator('.vpt-ghp-actions')).toHaveCount(0);
  await expect(block.locator('button')).toHaveCount(1);
  await expect(block.locator('button[data-treatment-action="gh-show-all"]')).toHaveCount(1);
  await block.locator('button[data-treatment-action="gh-show-all"]').tap();
  await expect(block.locator('tbody tr')).toHaveCount(POINTS.length);
  await expect(block.locator('.vpt-ghp-edit')).toHaveCount(0);
  await expect(block.locator('.vpt-ghp-tip')).toHaveCount(0);
  await expect(block.getByText('Punkt z tej wizyty dodasz')).toHaveCount(0);
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(0);
  expect(await visits(frame, id)).toEqual(before);
});

test('telefon (rata 3, „Tylko odczyt”, wariant kanału „poprawka”): „Wybierz z historii pomiarów” w arkuszu (wiersze ≥ 44 px, bez przewijania w bok), wybór wpisuje pomiar; zapis poprawką — po przeładowaniu widoku blok z wynikiem w widoku ramki nad dolnym menu, fokus w bloku', async ({ page }) => {
  const { frame, id } = await setupOdczyt(page, { kanalPoprawki: true });
  const before = await visits(frame, id);
  const block = frame.locator(BLOCK);
  await block.getByRole('button', { name: 'Dodaj punkt wsteczny' }).tap();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('data-gh-point-channel', 'poprawka');
  // Telefon: podtytuł z imieniem pacjenta bez „, bez nowej wizyty” (decyzja właściciela 2026-12-04).
  await expect(dialog.locator('.vpt-ghp-owner')).toHaveText('Fikcyjny Poprawka-Telefon · uzupełnienie dokumentacji', { useInnerText: true });
  const history = dialog.getByRole('button', { name: 'Wybierz z historii pomiarów' });
  await history.tap();
  await expect(history).toHaveAttribute('aria-expanded', 'true');
  const rows = dialog.locator('.vpt-ghp-history-row');
  await expect(rows).toHaveCount(5);
  await expect(rows).toHaveText(['17.06.2026 · 13 l. 0 mies. · 158,0 cm · 46,0 kg', '12 l. 0 mies. · 153,0 cm · 40,0 kg',
    '10 l. 0 mies. · 141,0 cm · 33,0 kg', '9 l. 0 mies. · 135,0 cm · 29,9 kg', '7 l. 0 mies. · 123,6 cm · 23,9 kg']);
  // Lista w arkuszu pod przyciskiem, nad polami pomiaru; cele dotyku ≥ 44 px; bez przewijania w bok.
  const place = await dialog.evaluate(node => {
    const button = node.querySelector('[data-gh-point-action="history"]').getBoundingClientRect();
    const list = node.querySelector('.vpt-ghp-history').getBoundingClientRect(), age = node.querySelector('[data-gh-field="lata"]').getBoundingClientRect();
    return { below: list.top >= button.bottom - 1, above: list.bottom <= age.top };
  });
  expect(place).toEqual({ below: true, above: true });
  expect(await smallTargets(dialog, '.vpt-ghp-history-row')).toEqual([]);
  expect(await dialog.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(0);
  await rows.nth(2).tap();
  await expect(history).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toBeFocused();
  await expect(dialog.getByLabel('Wiek: lata', { exact: true })).toHaveValue('10');
  await expect(dialog.getByLabel('Wzrost (cm)', { exact: true })).toHaveValue('141,0');
  await expect(dialog.getByLabel('Masa (kg)', { exact: true })).toHaveValue('33,0');
  await dialog.getByLabel('Dawka mg/d', { exact: true }).fill('0,9');
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).tap();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId).revision, id)), { timeout: 30_000 })
    .toBe(before[0].rev + 1);
  const after = await visits(frame, id);
  expect(after.map(row => row.visitId)).toEqual(before.map(row => row.visitId));
  expect(after[0].points).toHaveLength(5);
  const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
  await expect(status).toHaveText('Zapisano punkt „Kontynuacja leczenia” (10 l. 0 mies., 0,9 mg/d). Wskaźniki przeliczone.', { timeout: 20_000 });
  const done = Date.now(), offset = await frameTop(frame);
  for (const after of [1500, 4000]) {
    await page.waitForTimeout(Math.max(0, done + after - Date.now()));
    const box = await status.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, center: (rect.left + rect.right) / 2, height: innerHeight };
    });
    expect(box.top, `${after} ms: góra statusu w ramce`).toBeGreaterThanOrEqual(0);
    expect(box.bottom, `${after} ms: dół statusu w ramce`).toBeLessThanOrEqual(box.height);
    expect(await onTop(page, box.center, offset + (box.top + box.bottom) / 2), `${after} ms: status nad dolnym menu`).toBe('iframe');
  }
  expect(await frame.evaluate(() => !!document.activeElement?.closest('.vhome-native-patient-card .vpt-ghp'))).toBe(true);
  expect(await noSideScroll(frame)).toBeLessThanOrEqual(1);
});

// Plansza R12 (390 × 844, powłoka z paskiem aplikacji): cały formularz punktu wstecznego razem z „+ Wynik IGF‑1” i stopką na
// jednym ekranie, etykiety tuż nad polami (odstęp 6 px, bez marginesu globalnej reguły label); arkusz edycji — „Preparat”
// i „+ Wynik IGF‑1” nad stopką; pasek potwierdzenia usunięcia z ikoną „i” (R11) w pierwszej linii, obok tekstu.
test.describe('plansza R12: telefon 390 × 844 w powłoce', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  const layout = dialog => dialog.evaluate(node => {
    const r = x => { const b = x.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
    const visible = x => x && x.getClientRects().length > 0;
    const body = node.querySelector('.vpt-ghp-dbody'), foot = [...node.querySelectorAll('.vpt-ghp-dfoot, .vpt-ghp-confirm')].find(visible);
    const fields = [...node.querySelectorAll('.vpt-ghp-field')].filter(visible).map(f => ({ pole: f.querySelector('[data-gh-field]').dataset.ghField,
      ...r(f), gap: Math.round(f.querySelector('[data-gh-field]').getBoundingClientRect().top - f.querySelector('label').getBoundingClientRect().bottom),
      labelMargin: getComputedStyle(f.querySelector('label')).marginTop }));
    return { sheet: r(node), body: { scroll: body.scrollHeight - body.clientHeight }, foot: r(foot), fields,
      more: r(node.querySelector('.vpt-ghp-more')), history: visible(node.querySelector('.vpt-ghp-history-btn')) ? r(node.querySelector('.vpt-ghp-history-btn')) : null };
  });
  test('arkusz R12 i arkusz edycji mieszczą cały formularz nad stopką bez przewijania; etykiety tuż nad polami; pasek usunięcia z ikoną', async ({ page }) => {
    const { frame } = await setup(page, { usuwanieWczesniejszych: true });
    const ft = Math.round(await frameTop(frame));
    expect(ft, 'warunek testu: ramka pod paskiem aplikacji').toBeGreaterThan(0);
    await frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' }).click();
    let dialog = frame.locator(DIALOG);
    await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
    // Wartości jak na planszy R12 (wpisany pomiar i dawka: bez podpowiedzi mg/kg na telefonie).
    for (const [label, value] of [['Wiek: lata', '8'], ['miesiące', '3'], ['Wzrost (cm)', '117,0'], ['Masa (kg)', '20,1'], ['Dawka mg/d', '0,5']]) {
      await dialog.getByLabel(label, { exact: true }).fill(value);
    }
    await expect(dialog.locator('.vpt-ghp-hint')).toBeHidden();
    let l = await layout(dialog);
    expect(l.sheet.top + ft, 'góra arkusza na ekranie').toBe(Math.max(60, ft));
    expect(l.body.scroll, 'treść arkusza bez przewijania').toBeLessThanOrEqual(0);
    for (const f of l.fields) {
      expect(f.bottom, f.pole).toBeLessThanOrEqual(l.foot.top);
      expect(f.labelMargin, f.pole).toBe('0px');
      expect(f.gap, `${f.pole}: etykieta 6 px nad polem`).toBe(6);
    }
    expect(l.fields.map(f => f.pole)).toEqual(['lata', 'miesiace', 'wzrost', 'masa', 'wiekKostny', 'typ', 'program', 'podawana', 'preparat']);
    expect(l.more.bottom, '„+ Wynik IGF‑1” nad stopką').toBeLessThanOrEqual(l.foot.top);
    expect(l.history.bottom).toBeLessThanOrEqual(l.fields[0].top);
    expect(l.foot.bottom).toBe(l.sheet.bottom);
    page.once('dialog', prompt => prompt.accept());
    await dialog.getByRole('button', { name: 'Zamknij' }).first().click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);

    await frame.locator(BLOCK).locator('tbody tr[data-gh-point-id="fikc-tel-3"] .vpt-ghp-edit').click();
    dialog = frame.locator(DIALOG);
    await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'edycja');
    l = await layout(dialog);
    expect(l.sheet.top + ft).toBe(Math.max(60, ft));
    expect(l.body.scroll, 'treść arkusza edycji bez przewijania').toBeLessThanOrEqual(0);
    const preparat = l.fields.find(f => f.pole === 'preparat');
    expect(preparat.bottom, '„Preparat” nad stopką z „Usuń punkt”').toBeLessThanOrEqual(l.foot.top);
    expect(l.more.bottom, '„+ Wynik IGF‑1” nad stopką').toBeLessThanOrEqual(l.foot.top);
    for (const f of l.fields) expect(f.gap, `${f.pole}: etykieta 6 px nad polem`).toBe(6);
    await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
    const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź usunięcie' });
    await expect(bar).toBeVisible();
    const parts = await bar.evaluate(node => {
      const box = x => x.getBoundingClientRect();
      const icon = node.querySelector('.vpt-ghp-confirm-icon'), text = node.querySelector('.vpt-ghp-confirm-text');
      const buttons = [...node.querySelectorAll('button')].map(box);
      const range = document.createRange(); range.selectNodeContents(text);
      const line = range.getClientRects()[0];
      return { icon: icon.getClientRects().length > 0, iconLeft: Math.round(box(icon).left), iconRight: Math.round(box(icon).right),
        iconTop: Math.round(box(icon).top), textLeft: Math.round(line.left), textTop: Math.round(line.top), textBottom: Math.round(box(text).bottom),
        buttonsTop: Math.round(Math.min(...buttons.map(b => b.top))), color: getComputedStyle(icon).color, danger: getComputedStyle(node).getPropertyValue('--danger') };
    });
    expect(parts.icon, 'ikona „i” w pasku (R11)').toBe(true);
    expect(parts.iconRight, 'ikona przed tekstem, bez nachodzenia').toBeLessThanOrEqual(parts.textLeft);
    expect(Math.abs(parts.iconTop - parts.textTop), 'ikona w pierwszej linii, przy tekście').toBeLessThanOrEqual(8);
    expect(parts.buttonsTop, 'para przycisków pod tekstem').toBeGreaterThan(parts.textBottom);
    expect(parts.color).toBe('rgb(198, 40, 40)');
  });
});
