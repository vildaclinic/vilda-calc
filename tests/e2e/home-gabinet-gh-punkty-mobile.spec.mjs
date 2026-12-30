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
});
