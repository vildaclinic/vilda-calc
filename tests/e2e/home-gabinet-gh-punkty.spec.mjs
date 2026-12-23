// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA): blok „Punkty leczenia” w sekcji GH Karty pacjenta w Gabinecie.
// Szczęśliwa ścieżka: nowa wizyta → pomiar → Karta → Leczenie → „Dodaj punkt z tej wizyty” → Kontynuacja → zapis →
// punkt w sejfie → komunikat (przetrwa przebudowę Karty, znika po „Zakończ wizytę”) → kafle AuthUI przeliczone dopiero
// po zakończeniu wizyty. Dalej: lista (3 najnowsze, porządek przy równym wieku, „pokaż wszystkie”), „Tylko odczyt” (R-01,
// decyzja właściciela 2026-12-07: lista bez przycisków zmian, bez kolumny „Edytuj” i bez notki; wizytę rozpoczyna i edytuje
// nagłówek Gabinetu), pomiar niekompletny,
// edycja najnowszej i starszej wizyty, Zakończenie, odmowa reguły kursów, zajęty miesiąc, pomiar zmieniony po zapisie punktu,
// Ngenla, Increlex, pacjent bez punktów (Włączenie), wznowienie i szybkie przejście do Analizy po zapisie punktu. Wszystkie
// osoby i punkty leczenia są fikcyjne; sejf efemeryczny. Wiek pacjenta 13 lat i punkty poza miesiącami pomiarów fikstury
// (bez arkusza „Ktoś inny zmienił…”).
import { expect, test } from '../support/test-czas.mjs';
import { naPelnymChromium } from '../support/pelny-chromium.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { treatmentAdd } from '../support/leczenie-dzialania.mjs';
import { chooseGhTab, editVisitFromHeader, fill, modulZDecyzja, openEdit, openRetro, showGhBlock } from '../support/gh-punkty-karta-r3.mjs';

const HEADER = '#vhomeGabinetHeader';
const NATIVE = '.vhome-native-patient-card';
const TREATMENT = `${NATIVE} [data-treatment-root]`;
const GH = `${TREATMENT} [data-treatment-module="gh-igf"]`;
const BLOCK = `${GH} .vpt-ghp`;
const DIALOG = '#vhomeGhPointDialog';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const POINTS = [point('fikc-karta-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-karta-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-karta-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-karta-4', 'continue', 12, 3, 38, 149, 1.1)];

async function setup(page) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const fixture = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName: 'Punkty-Karta', age: 13, height: 158, weight: 46 });
  patient.ghTherapyPoints = POINTS;
  const id = await fixture.frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient);
  await openPatientOverview(fixture.frame, id);
  return { ...fixture, id };
}
async function measure(frame, height, weight) {
  await frame.locator('#weight').fill(weight); await frame.locator('#weight').dispatchEvent('change');
  await frame.locator('#height').fill(height); await frame.locator('#height').dispatchEvent('change');
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
}
async function openTreatment(frame) {
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  // The block module loads on demand when the „Punkty leczenia” tab of the GH card is shown.
  await showGhBlock(frame);
}
const visits = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId))
  .map(row => ({ visitId: row.visitId, rev: row.rev, points: (row.payload.ghTherapyPoints || []).map(p => [p.id, p.type, p.ageYears, p.ageMonths]) })), id);
const focusInBlock = frame => frame.evaluate(() => !!document.activeElement?.closest('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vpt-ghp'));
// Dziennik dostarczeń komunikatów do czytnika: fokus na elemencie z tekstem, zmiana treści widocznego regionu live, który
// był już w dokumencie (region wstawiony od razu z tekstem czytnik pomija; ukrytego nie czyta), albo wstawienie alertu
// z treścią (czytnik ogłasza alert przy utworzeniu). Region pod oknem modalnym (bezwładny, poza drzewem dostępności) i region
// w oknie przeglądarki bez fokusu (inne okno na wierzchu — czytnik nie ogłasza regionów okna w tle) się nie liczą. Fokus
// ustawiony w tle przeglądarka zgłasza (focusin) dopiero po powrocie do okna. Jedno zdarzenie na region w jednej partii mutacji.
const startDeliveryLog = frame => frame.evaluate(() => {
  const LIVE = '[role="status"],[role="alert"],[aria-live]:not([aria-live="off"])', t0 = performance.now(), log = [];
  const known = new WeakSet(document.querySelectorAll(LIVE));
  const heard = region => {
    const modal = document.querySelector('dialog:modal');
    return region.isConnected && region.getClientRects().length > 0 && !(modal && !modal.contains(region))
      && window.top.document.hasFocus();
  };
  window.__ghpDeliveries = log;
  document.addEventListener('focusin', event => log.push({ t: Math.round(performance.now() - t0), via: 'focus',
    text: (event.target.textContent || '').trim() }), true);
  new MutationObserver(records => {
    const changed = new Set(), alerts = new Set();
    for (const record of records) {
      record.addedNodes.forEach(added => {
        if (added.nodeType !== 1) return;
        [added, ...added.querySelectorAll('[role="alert"]')].forEach(node => { if (node.matches('[role="alert"]') && !known.has(node)) alerts.add(node); });
      });
      const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      const region = node && node.closest(LIVE);
      if (region && known.has(region) && heard(region)) changed.add(region);
    }
    const t = Math.round(performance.now() - t0);
    changed.forEach(region => log.push({ t, via: 'live', role: region.getAttribute('role'), text: region.textContent.trim() }));
    alerts.forEach(region => { if (heard(region) && region.textContent.trim()) log.push({ t, via: 'alert', text: region.textContent.trim() }); });
    document.querySelectorAll(LIVE).forEach(region => known.add(region));
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
});
const deliveries = async (frame, text) => (await frame.evaluate(() => window.__ghpDeliveries)).filter(entry => entry.text.includes(text));
// Ile ms po (jedynym) dostarczeniu tekstu fokus przeszedł gdzie indziej — czytnik przerywa wtedy mowę (null: nie przeszedł).
const cutAfter = async (frame, text) => {
  const log = await frame.evaluate(() => window.__ghpDeliveries), first = log.find(entry => entry.text.includes(text));
  const next = first && log.find(entry => entry.t > first.t && entry.via === 'focus');
  return next ? next.t - first.t : null;
};
// Zwykły tekst Karty poza blokiem (bez przodka z fokusem), oznaczony data-ghp-plain-text. Zwraca jego treść albo null.
function markPlainTextOutsideBlock(frame) {
  return frame.evaluate(() => {
    document.querySelectorAll('[data-ghp-plain-text]').forEach(node => delete node.dataset.ghpPlainText);
    // Sekcja GH (z blokiem „Dawka i wydanie leku”) bywa wyższa niż widok: bez tekstu poza nią w widoku — przewinięcie do
    // pierwszego takiego tekstu Karty.
    const candidates = [...document.querySelectorAll('.vhome-native-patient-card :is(p, h2, h3, h4, span)')].filter(node => {
      const rect = node.getBoundingClientRect();
      return rect.width >= 20 && rect.height >= 10
        && !node.closest('[tabindex], button, a, input, select, textarea, label, dialog, [data-treatment-module="gh-igf"]');
    });
    const inView = node => {
      const rect = node.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > innerHeight) return false;
      const hit = document.elementFromPoint(rect.left + 3, rect.top + 3);
      return hit && node.contains(hit) && !hit.closest('[tabindex], button, a, input, select, textarea, label');
    };
    let found = candidates.find(inView);
    for (const node of found ? [] : candidates) {
      node.scrollIntoView({ block: 'center', behavior: 'instant' });
      if (inView(node)) { found = node; break; }
    }
    if (found) found.dataset.ghpPlainText = '';
    return found ? found.textContent.trim() : null;
  });
}
// Mouse click on plain text of the card outside the block (no focusable ancestor): the focus falls to <body> without focusin.
// Odświeżenie zlecone, gdy Karta jeszcze czyta stan po zapisie, rysuje ją jeszcze raz zaraz po pierwszym rysowaniu:
// drugie rysowanie po odczycie przerwanym przez refresh() (sameVisit/readInterrupted w vilda_home_patient.js), zależne
// od czasu, więc bywa już po oznaczeniu tekstu. Nowa Karta nie ma znacznika: tekst jest wtedy oznaczany i klikany ponownie.
async function clickPlainTextOutsideBlock(frame) {
  await expect(async () => {
    expect(await markPlainTextOutsideBlock(frame), 'zwykły tekst Karty poza blokiem').not.toBeNull();
    await frame.locator('[data-ghp-plain-text]').click({ position: { x: 3, y: 3 }, timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

// Widoczne pola okna: margines etykiety (globalna reguła label z style.css) i odstęp etykieta → pole.
const labelGaps = dialog => dialog.locator('.vpt-ghp-field').evaluateAll(fields => fields.filter(f => f.getClientRects().length)
  .map(f => ({ margin: getComputedStyle(f.querySelector('label')).marginTop,
    gap: Math.round(f.querySelector('input, select').getBoundingClientRect().top - f.querySelector('label').getBoundingClientRect().bottom) })));

test('nowa wizyta: „Dodaj punkt z tej wizyty” → Kontynuacja → zapis wizyty z punktem; „Zakończ wizytę” zachowuje punkt', async ({ page }) => {
  const { frame, id } = await setup(page);
  const before = await visits(frame, id);
  await openVisitAnalysis(frame, 'new');
  await measure(frame, '160.4', '47.6');
  const visitId = await frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId).visitId, id);
  await openTreatment(frame);

  const block = frame.locator(BLOCK), section = frame.locator(GH);
  await expect(block).toHaveAttribute('data-gh-points', 'wizyta');
  await expect(section.locator('.vpt-heading .vpt-meta')).toHaveText('Program lekowy SNP · od 9 l. 3 mies. · 4 punkty leczenia');
  await expect(block.locator('.vpt-ghp-title')).toHaveText('Punkty leczenia');
  await expect(block.locator('.vpt-ghp-meta')).toContainText('4 punkty leczenia · najnowsze na górze');
  await expect(block.locator('tbody tr')).toHaveCount(3);
  await expect(block.locator('tbody tr').first()).toContainText('12 l. 3 mies.');
  await expect(block.locator('tbody tr').first()).toContainText('1,1 mg/d');
  await expect(block.locator('tbody tr').first()).toContainText('149,0 cm · 38,0 kg');
  await block.getByRole('button', { name: 'Pokaż wszystkie 4 punkty leczenia' }).click();
  await expect(block.locator('tbody tr')).toHaveCount(4);
  // Etap 3: blok „Dawka i wydanie leku” zamiast stopki „Dawkę oblicza się w DocPro.” — w zakładce „Wydanie leku”.
  await chooseGhTab(frame, 'Wydanie leku');
  await expect(section.locator('[data-treatment-gh-wydanie] .vpt-gw')).toContainText('Dawka i wydanie leku');
  await expect(section).not.toContainText('Dawkę oblicza się w DocPro.');
  await chooseGhTab(frame, 'Punkty leczenia');
  // AuthUI tiles of the shown version until the working list changes; 4c-3 (decision 1, 2026-12-10): then the card is
  // rebuilt from the working list at once. The tiles are in the „Przegląd” tab, hidden while „Punkty leczenia” is selected
  // (text read the same way before and after).
  await expect(section.locator('.vilda-kl-gh')).toBeVisible();
  await expect(section.locator('.vilda-kl-gh')).toContainText('4 punkty kontrolne');
  const tiles = section.locator('.vilda-kl-gh .vilda-kg-widok--przeglad');
  const tilesBefore = await tiles.innerText();
  await expect(section.locator('[data-treatment-gh-stale]')).toHaveCount(0);

  const add = block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(add).toBeEnabled();
  await add.click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('data-step', '1');
  await expect(dialog.locator('.vpt-ghp-owner')).toContainText('krok 1 z 2');
  await expect(dialog.getByRole('heading', { name: 'Dodaj punkt leczenia' })).toBeVisible();
  await expect(dialog.locator('.vpt-ghp-measure')).toHaveText('Pomiar z tej wizyty: 13 l. 5 mies. · 160,4 cm · 47,6 kg', { useInnerText: true });
  const kinds = dialog.getByRole('radiogroup', { name: 'Rodzaj punktu' });
  await expect(kinds.getByRole('radio', { name: 'Kontynuacja leczenia' })).toBeChecked();
  await expect(kinds.getByRole('radio', { name: 'Kontynuacja leczenia' })).toBeFocused();
  await expect(kinds.getByRole('radio', { name: 'Włączenie leczenia' })).toBeDisabled();
  await expect(kinds.getByRole('radio', { name: 'Włączenie leczenia' })).toHaveAccessibleDescription('Niedostępne — kurs trwa od 9 l. 3 mies.');
  // The name is the kind alone; its description is read once, as the description (not again inside the name).
  await expect(kinds.getByRole('radio', { name: 'Kontynuacja leczenia' })).toHaveAccessibleName('Kontynuacja leczenia');
  await expect(kinds.getByRole('radio', { name: 'Kontynuacja leczenia' })).toHaveAccessibleDescription('Ta sama terapia, nowy pomiar i dawka.');
  await expect(kinds.getByRole('radio', { name: 'Włączenie leczenia' })).toHaveAccessibleName('Włączenie leczenia');
  // A click on the description still selects the kind (the label wraps the radio).
  await dialog.locator('.vpt-ghp-kind-desc').filter({ hasText: 'Zamyka kurs.' }).click();
  await expect(kinds.getByRole('radio', { name: 'Zakończenie leczenia' })).toBeChecked();
  await dialog.locator('.vpt-ghp-kind-name').filter({ hasText: 'Kontynuacja leczenia' }).click();
  await expect(kinds.getByRole('radio', { name: 'Kontynuacja leczenia' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();

  await expect(dialog).toHaveAttribute('data-step', '2');
  await expect(dialog.getByRole('heading', { name: 'Kontynuacja leczenia' })).toBeVisible();
  await expect(dialog.getByLabel('Program')).toHaveValue('SNP');
  await expect(dialog.getByLabel('Preparat')).toHaveValue('Omnitrope 10 mg');
  const dose = dialog.getByLabel('Dawka podawana (mg/dobę)');
  await expect(dose).toBeFocused();
  await expect(dose).toHaveValue('1,1');
  await expect(dose).toHaveAttribute('placeholder', 'np. 0,6');
  // Etykiety tuż nad polami (R3: odstęp 6 px, bez marginesu globalnej reguły label — jak w oknach raty 3).
  expect(await labelGaps(dialog)).toEqual([{ margin: '0px', gap: 6 }, { margin: '0px', gap: 6 }, { margin: '0px', gap: 6 }]);
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Ostatnio podawana: 1,1 mg/d od 12 l. 3 mies. · dla 47,6 kg to 0,023 mg/kg/d.', { useInnerText: true });
  // Typed with the keyboard: the module's own capture listener recalculates the window.
  await dose.press('ControlOrMeta+a');
  await dose.pressSequentially('1,2');
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Ostatnio podawana: 1,1 mg/d od 12 l. 3 mies. · dla 47,6 kg to 0,025 mg/kg/d.', { useInnerText: true });
  await expect(dialog.locator('.vpt-ghp-summary')).toHaveText('Zapiszesz od razu: Kontynuacja leczenia, 13 l. 5 mies., Omnitrope 10 mg 1,2 mg/d. Punkt trafi do karty i do tej wizyty.', { useInnerText: true });
  // The window's fields are not patient form fields.
  expect(await frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');
  await startDeliveryLog(frame);
  const clicked = Date.now();
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);

  // The visit (not only the working list) is saved with the point.
  await expect.poll(async () => (await visits(frame, id)).find(row => row.visitId === visitId)?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
  const saved = (await visits(frame, id)).find(row => row.visitId === visitId);
  expect(saved.rev).toBe(0);
  expect(saved.points.slice(0, 4)).toEqual(POINTS.map(p => [p.id, p.type, p.ageYears, p.ageMonths]));
  expect(saved.points[4].slice(1)).toEqual(['continue', 13, 5]);
  const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
  await expect(status).toHaveText('Zapisano punkt „Kontynuacja leczenia” (13 l. 5 mies., 1,2 mg/d). Wskaźniki przeliczone.');
  await expect(status).toHaveAttribute('role', 'status');
  await expect(frame.locator('#vildaSaveFeedback')).toHaveAttribute('data-state', 'saved');
  // Focus stays in the block through the card rebuilds after the visit save (WCAG 2.4.3), not on <body>: on the receipt
  // once, then — after a rebuild — on the block heading, so the receipt is not read again.
  await expect.poll(() => focusInBlock(frame)).toBe(true);
  await page.waitForTimeout(3000);
  expect(await focusInBlock(frame)).toBe(true);
  // Each message reaches the screen reader once within 8 s of „Zapisz punkt” (focus on it OR a live-region change, never
  // both, never again on a rebuild); „Zapisywanie wizyty…” at most once. The receipt waits for the card rebuilds after the
  // visit save to end: no focus change for 3 s after it (a focus change cuts the screen reader off after 1–2 words).
  await page.waitForTimeout(Math.max(0, clicked + 8000 - Date.now()));
  const receipt = await deliveries(frame, 'Zapisano punkt „Kontynuacja leczenia”');
  expect(receipt, 'komunikat po zapisie dociera do czytnika raz').toHaveLength(1);
  expect(receipt[0].t, 'dostarczenie najpóźniej 5 s po zapisie (zapas na 3 s ciszy)').toBeLessThanOrEqual(5000);
  const cut = await cutAfter(frame, 'Zapisano punkt „Kontynuacja leczenia”');
  expect(cut === null || cut >= 3000, `fokus nie zmienia się przez 3 s po komunikacie (zmiana po ${cut} ms)`).toBe(true);
  expect((await deliveries(frame, 'Zapisywanie wizyty…')).length).toBeLessThanOrEqual(1);
  expect(await focusInBlock(frame)).toBe(true);
  const savedPoint = await frame.evaluate(() => window.VildaGhPunkty.wczytaj().at(-1));
  expect(savedPoint).toMatchObject({ type: 'continue', ageYears: 13, ageMonths: 5, height: 160.4, weight: 47.6, drug: 'Omnitrope 10 mg',
    program: 'SNP', doseUnit: 'mg/kg/d', doseAbs: 1.2 });
  expect(savedPoint.dose).toBeCloseTo(1.2 / 47.6, 12);

  // One point per age month: the button stays disabled with its reason; the effective list is the working one.
  const blockAfter = frame.locator(BLOCK);
  await expect(section.locator('.vpt-heading .vpt-meta')).toHaveText('Program lekowy SNP · od 9 l. 3 mies. · 5 punktów leczenia');
  await expect(blockAfter.getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toBeDisabled();
  await expect(blockAfter.getByRole('button', { name: 'Dodaj punkt z tej wizyty' }))
    .toHaveAccessibleDescription('Ta wizyta ma już punkt leczenia — popraw go przez „Edytuj”.');
  await expect(blockAfter.locator('tbody tr').first()).toContainText('13 l. 5 mies.ta wizyta');
  await expect(blockAfter.locator('tbody tr.is-this-visit')).toHaveCount(1);
  // 4c-3 (decision 1): the card counts this visit's point at once — no „przeliczą się po zakończeniu wizyty” sentence.
  await expect(section.locator('[data-treatment-gh-stale]')).toHaveCount(0);
  await expect(section.locator('.vilda-kl-gh')).toContainText('5 punktów kontrolnych');
  await expect(section.locator('.vilda-kl-gh .vilda-kg-widok--przeglad')).not.toHaveText(tilesBefore, { useInnerText: true });
  await expect(section.locator('.vilda-kl-gh')).toHaveCount(1);
  // The receipt survives card rebuilds and visit notifications (it is shown until the visit ends).
  await frame.evaluate(() => { window.VildaHomePatient.refresh(); document.dispatchEvent(new CustomEvent('vilda:home-encounter-changed')); });
  await expect(frame.locator(BLOCK)).toBeVisible();
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toContainText('Zapisano punkt „Kontynuacja leczenia”');

  await frame.locator(HEADER).getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await frame.waitForFunction(patientId => {
    const state = window.VildaHomeEncounter.state(patientId);
    return state.mode === 'browse' && !state.busy;
  }, id);
  const after = await visits(frame, id);
  expect(after).toHaveLength(before.length + 1);
  expect(after.find(row => row.visitId === visitId).points).toHaveLength(5);
  await openTreatment(frame);
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points', 'odczyt');
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toBeEmpty();
  await expect(frame.locator(`${BLOCK} .vpt-ghp-meta`)).toContainText('5 punktów leczenia · najnowsze na górze');
  // After the visit ends the tiles count the saved point and the sentence is gone.
  await expect(frame.locator(`${GH} .vilda-kl-gh`)).toContainText('5 punktów kontrolnych');
  await expect(frame.locator(`${GH} [data-treatment-gh-stale]`)).toHaveCount(0);
  // R-01 (2026-12-07): po zakończeniu wizyty lista bez działań zmiany — bez przycisków, kolumny „Edytuj” i powodów (dymków).
  await expect(frame.locator(`${BLOCK} .vpt-ghp-tip`)).toHaveCount(0);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-actions`)).toHaveCount(0);
  await expect(frame.locator(`${BLOCK} [data-treatment-action="gh-edit"]`)).toHaveCount(0);
  await expect(frame.locator(`${BLOCK} [data-treatment-action^="gh-visit-"]`)).toHaveCount(0);
  expect(await frame.evaluate(() => [typeof window.refreshGHTherapyMonitor, typeof window.ghAddTherapyPoint, typeof window.ghAddRetroPoint]))
    .toEqual(['undefined', 'undefined', 'undefined']);
});

test('lista robocza niezgodna z dokumentem: blok nie dodaje punktu, okno odmawia zapisu', async ({ page }) => {
  const { frame, id } = await setup(page);
  await openVisitAnalysis(frame, 'new');
  await measure(frame, '160.4', '47.6');
  await openTreatment(frame);
  const block = frame.locator(BLOCK);
  await block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = frame.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
  const other = [point('fikc-niezgodna-1', 'start', 8, 1, 24, 125, 0.6)];
  await frame.evaluate(list => { window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', list, { force: true }); }, other);
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.');
  expect(await frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => p.id))).toEqual(['fikc-niezgodna-1']);
  await dialog.getByRole('button', { name: 'Zamknij' }).click();
  if (await frame.locator(DIALOG).count()) await frame.locator(DIALOG).getByRole('button', { name: 'Zamknij' }).click();
  await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:therapy-points-changed', { detail: { source: 'gh' } })));
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points-state', '6');
  // Powód nieaktywnego przycisku — w dymku (decyzja właściciela 2026-12-08, bez notki w bloku).
  await expect(frame.locator(`${BLOCK} .vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip`)).toHaveText('Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.');
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toBeDisabled();
  // The list and header keep the shown version.
  await expect(frame.locator(`${GH} .vpt-heading .vpt-meta`)).toHaveText('Program lekowy SNP · od 9 l. 3 mies. · 4 punkty leczenia');
  await expect(frame.locator(`${BLOCK} tbody`)).not.toContainText('8 l. 1 mies.');
  const saved = await frame.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId))
    .map(row => (row.payload.ghTherapyPoints || []).map(p => p.id)), id);
  expect(saved.flat()).not.toContain('fikc-niezgodna-1');
});

test('lista robocza niezgodna z dokumentem: kopie dokumentu zgodne między sobą, bez wspólnego punktu z wersją pokazaną — blok nie dodaje punktu, okno odmawia zapisu', async ({ page }) => {
  const { frame, id } = await setup(page);
  await openVisitAnalysis(frame, 'new');
  await measure(frame, '160.4', '47.6');
  await openTreatment(frame);
  await frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = frame.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
  const other = [point('fikc-niezgodna-2', 'start', 8, 1, 24, 125, 0.6), point('fikc-niezgodna-3', 'continue', 9, 1, 27, 130, 0.7)];
  await frame.evaluate(list => {
    window.ghTherapyPoints = JSON.parse(JSON.stringify(list));
    window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', list, { force: true });
  }, other);
  expect(await frame.evaluate(() => [window.VildaGhPunkty.wczytaj().map(p => p.id), window.ghTherapyPoints.map(p => p.id)]))
    .toEqual([['fikc-niezgodna-2', 'fikc-niezgodna-3'], ['fikc-niezgodna-2', 'fikc-niezgodna-3']]);
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  // Reopening the form does not help here (the working list has none of the shown version's points): a reason of its own.
  // 5a (E5 10, tabela E5-8): bez „w DocPro albo” — punkty dodaje się tylko w Karcie pacjenta.
  const otherList = 'Lista punktów leczenia różni się od zapisanej w tej wizycie. Punkt dodasz po „Zakończ wizytę”.';
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(otherList);
  await dialog.getByRole('button', { name: 'Zamknij' }).click();
  if (await frame.locator(DIALOG).count()) await frame.locator(DIALOG).getByRole('button', { name: 'Zamknij' }).click();
  await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:therapy-points-changed', { detail: { source: 'gh' } })));
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points-state', '6');
  await expect(frame.locator(`${BLOCK} .vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip`)).toHaveText(otherList);
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toBeDisabled();
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toHaveAccessibleDescription(otherList);
  await expect(frame.locator(`${GH} .vpt-heading .vpt-meta`)).toHaveText('Program lekowy SNP · od 9 l. 3 mies. · 4 punkty leczenia');
  expect(await rowIds(frame)).toEqual(['fikc-karta-4', 'fikc-karta-3', 'fikc-karta-2']);
  const saved = await frame.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId))
    .map(row => (row.payload.ghTherapyPoints || []).map(p => p.id)), id);
  expect(saved.flat().filter(pointId => pointId.startsWith('fikc-niezgodna'))).toEqual([]);
});

// ---------- rata 2: lista, okno, zapis (dalsze przypadki z planu testów) ----------

const records = (frame, id) => frame.evaluate(async patientId => {
  const patient = await window.VildaVault.getPatient(patientId);
  return { snapshots: patient.snapshots.map(row => ({ snapshotId: row.snapshotId, rev: row.rev, payload: row.payload })) };
}, id);
// Measurement rows of the growth table: GH point id (bridge rows) and age/height/weight.
const measureRows = frame => frame.locator('#advMeasurements .measure-row').evaluateAll(rows => rows.map(row => {
  const values = [...row.querySelectorAll('input')].map(input => input.value).filter(value => value !== '' && value !== 'on');
  return `${row.dataset.ghId || ''}|${values.join('/')}`;
}));
const working = frame => frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => p.id));
const rowIds = frame => frame.locator(`${BLOCK} tbody tr`).evaluateAll(rows => rows.map(row => row.dataset.ghPointId));
async function analysis(frame) {
  const tab = frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}
async function openDialog(frame, name = 'Dodaj punkt z tej wizyty') {
  await frame.locator(BLOCK).getByRole('button', { name }).click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  return dialog;
}
async function typeDose(dialog, text) {
  const dose = dialog.locator('input.vpt-ghp-dose');
  await dose.click();
  await dose.press('ControlOrMeta+a');
  await dose.press('Backspace');
  await dose.pressSequentially(text);
}
const visitRow = (frame, id, visitId) => frame.evaluate(async ({ patientId, visitId }) => {
  const row = (await window.VildaVault.getPatientVisits(patientId)).find(item => item.visitId === visitId);
  return row ? { rev: row.rev, snapshotId: row.snapshotId, weight: row.payload.user?.weight, height: row.payload.user?.height,
    points: (row.payload.ghTherapyPoints || []).map(p => ({ id: p.id, type: p.type, age: [p.ageYears, p.ageMonths], weight: p.weight,
      height: p.height, drug: p.drug, program: p.program, doseUnit: p.doseUnit, doseAbs: p.doseAbs })) } : null;
}, { patientId: id, visitId });
const encounter = (frame, id) => frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
async function finishVisit(frame, id) {
  await frame.locator(HEADER).getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await frame.waitForFunction(patientId => {
    const state = window.VildaHomeEncounter.state(patientId);
    return state.mode === 'browse' && !state.busy && window.VildaSaveStatusIndicator.getCurrentDecision().ready;
  }, id);
}
// Lists built by the production rules (VildaGhPunkty.polaZPodawanej + punkt), e.g. Ngenla or Increlex points.
const apiPoint = (id, typ, lata, miesiace, masa, wzrost, podawana, preparat, program) =>
  ({ id, typ, lata, miesiace, masa, wzrost, podawana, preparat, program });

// kanalPoprawki — R-01 (2026-12-07): kanał „poprawka” raty 3 sprawdzamy na wariancie modułu z DECYZJE.zmianyPozaWizyta = true.
// usuwanieWczesniejszych — krok 3 (R-02): punkty fikstury są z wcześniejszej wizyty; ich usuwanie w otwartej wizycie
// sprawdzamy na wariancie z DECYZJE.uniewaznianieWczesniejszych = false.
async function setupWith(page, { points = [], apiPoints = null, age = 13, firstName = 'Punkty-Karta', height = 158, weight = 46,
  kanalPoprawki = false, usuwanieWczesniejszych = false } = {}) {
  let modul = kanalPoprawki ? modulZDecyzja('zmianyPozaWizyta', 'true') : null;
  if (usuwanieWczesniejszych) modul = modulZDecyzja('uniewaznianieWczesniejszych', 'false', modul || undefined);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!(url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol))) return route.abort();
    if (modul && url.pathname.endsWith('/vilda_gh_punkty_karta.js')) {
      return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: modul });
    }
    return route.continue();
  });
  const fixture = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName, age, height, weight });
  patient.ghTherapyPoints = apiPoints ? await fixture.frame.evaluate(specs => specs.map(spec => {
    const A = window.VildaGhPunkty, r = A.polaZPodawanej(spec, 'wsteczny');
    if (!r.ok) throw new Error(r.komunikat);
    return A.punkt(spec.id, r.pola);
  }), apiPoints) : points;
  const id = await fixture.frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient);
  await openPatientOverview(fixture.frame, id);
  return { ...fixture, id, patient };
}
// Layout of the „ta wizyta” row: lines per cell (text rects, the badge aside), top of each cell, table overflow past the block.
const tableLayout = block => block.evaluate(node => {
  const lines = cell => {
    if (getComputedStyle(cell).display === 'none') return 0;
    const tops = [], walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (text.parentElement.closest('.vpt-ghp-badge') || !text.textContent.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(text);
      for (const rect of range.getClientRects()) if (rect.width > 0 && !tops.some(top => Math.abs(top - rect.top) < 4)) tops.push(rect.top);
    }
    return tops.length;
  };
  const row = node.querySelector('tbody tr.is-this-visit'), cells = {};
  for (const key of ['wiek', 'preparat', 'dawka', 'nakg', 'pomiar', 'rodzaj']) cells[key] = row.querySelector(`.vpt-ghp-c-${key}`);
  const map = fn => Object.fromEntries(Object.entries(cells).map(([key, cell]) => [key, fn(cell)]));
  return { head: getComputedStyle(node.querySelector('thead')).display,
    overflow: Math.max(0, Math.round(node.querySelector('table').getBoundingClientRect().right - node.getBoundingClientRect().right)),
    lines: map(lines), top: map(cell => Math.round(cell.getBoundingClientRect().top)),
    left: map(cell => Math.round(cell.getBoundingClientRect().left)), right: map(cell => Math.round(cell.getBoundingClientRect().right)),
    style: map(cell => {
      const { fontFamily, fontSize, fontWeight, color } = getComputedStyle(cell);
      return { fontFamily, fontSize, fontWeight, color };
    }), text: map(cell => cell.textContent) };
});
async function newVisitWithMeasurement(frame, id, height = '160.4', weight = '47.6') {
  await openVisitAnalysis(frame, 'new');
  await measure(frame, height, weight);
  return (await encounter(frame, id)).visitId;
}

test('lista: trzy najnowsze, przy równym wieku Włączenie przed Zakończeniem, punkt bez wieku na końcu; „pokaż wszystkie” i „pokaż mniej”; „Tylko odczyt” bez zmian w sejfie', async ({ page }) => {
  const noAge = { ...point('fikc-lista-bez-wieku', 'continue', 0, 0, 30, 135, 0.9), ageYears: null, ageMonths: null };
  const list = [point('fikc-lista-w1', 'start', 9, 3, 26, 130, 0.8), point('fikc-lista-k1', 'continue', 10, 3, 29, 136, 0.9),
    noAge, point('fikc-lista-z1', 'end', 11, 3, 33, 142, 1.0), point('fikc-lista-w2', 'start', 11, 3, 33, 142, 1.0),
    point('fikc-lista-k2', 'continue', 12, 3, 38, 149, 1.1)];
  const { frame, id } = await setupWith(page, { points: list });
  const before = await records(frame, id);
  await openTreatment(frame);
  const block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points', 'odczyt');
  await expect(block.locator('.vpt-ghp-meta')).toContainText('6 punktów leczenia · najnowsze na górze');
  expect(await rowIds(frame)).toEqual(['fikc-lista-k2', 'fikc-lista-w2', 'fikc-lista-z1']);
  // WK 4 p. 1, 4, 6 (2026-12-12): Zakończenie i Włączenie w jednym wieku — dopisek „ten sam wiek”, ostrzeżenie o dwóch
  // kursach bez przycisku łączenia; bez otwartej wizyty z informacją, gdzie poprawić.
  const ageAndKind = row => row.locator('.vpt-ghp-c-wiek, .vpt-ghp-c-rodzaj');
  await expect(ageAndKind(block.locator('tbody tr').nth(1))).toHaveText(['11 l. 3 mies.ten sam wiek', 'Włączenie']);
  await expect(ageAndKind(block.locator('tbody tr').nth(2))).toHaveText(['11 l. 3 mies.ten sam wiek', 'Zakończenie']);
  await expect(block.locator('[data-gh-points-same-age]')).toHaveText('W wieku 11 l. 3 mies. pacjent ma dwa punkty leczenia GH: '
    + 'Włączenie leczenia i Zakończenie leczenia. To dwa kursy w jednym wieku — zmień wiek jednego z punktów przez „Edytuj”. '
    + 'Poprawisz go w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
  await expect(block.locator('[data-treatment-action="gh-merge"]')).toHaveCount(0);
  const all = block.getByRole('button', { name: 'Pokaż wszystkie 6 punktów leczenia' });
  await expect(all).toHaveAttribute('aria-expanded', 'false');
  await all.click();
  expect(await rowIds(frame)).toEqual(['fikc-lista-k2', 'fikc-lista-w2', 'fikc-lista-z1', 'fikc-lista-k1', 'fikc-lista-w1', 'fikc-lista-bez-wieku']);
  await expect(ageAndKind(block.locator('tbody tr').last())).toHaveText(['—', 'Kontynuacja']);
  await expect(block.locator('tbody .vpt-ghp-c-preparat:visible')).toHaveText(Array(6).fill('Omnitrope 10 mg'));
  const less = block.getByRole('button', { name: 'Pokaż mniej punktów leczenia' });
  await expect(less).toBeFocused();
  await expect(less).toHaveAttribute('aria-expanded', 'true');
  // The expanded state is kept across a card rebuild.
  await frame.evaluate(() => window.VildaHomePatient.refresh());
  await expect(frame.locator(`${BLOCK} tbody tr`)).toHaveCount(6);
  await frame.locator(BLOCK).getByRole('button', { name: 'Pokaż mniej punktów leczenia' }).click();
  await expect(frame.locator(`${BLOCK} tbody tr`)).toHaveCount(3);
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Pokaż wszystkie 6 punktów leczenia' })).toBeFocused();

  // „Tylko odczyt” — R-01 (zasady dokumentacji medycznej, decyzja właściciela 2026-12-07, plansza E4): punkty zmienia tylko
  // otwarta wizyta. Bez „Dodaj punkt z tej wizyty”, „Dodaj punkt wsteczny” i kolumny „Edytuj”, bez notki; jedyny przycisk
  // bloku pokazuje listę. Wizytę rozpoczyna i edytuje nagłówek Gabinetu.
  const block2 = frame.locator(BLOCK);
  await expect(block2.getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toHaveCount(0);
  await expect(block2.getByRole('button', { name: 'Dodaj punkt wsteczny' })).toHaveCount(0);
  await expect(block2.locator('.vpt-ghp-actions')).toHaveCount(0);
  await expect(block2.locator('.vpt-ghp-tip')).toHaveCount(0);
  await expect(block2.locator('[data-treatment-action="gh-edit"]')).toHaveCount(0);
  await expect(block2.locator('thead th')).toHaveText(['Wiek', 'Preparat', 'Dawka', 'Dawka na kilogram', 'Pomiar', 'Rodzaj']);
  await expect(block2.getByRole('button')).toHaveCount(1);
  await expect(block2.getByRole('button', { name: 'Pokaż wszystkie 6 punktów leczenia' })).toBeVisible();
  await expect(block2.locator('[data-treatment-action^="gh-visit-"]')).toHaveCount(0);
  // Bez przycisków „Edytuj” i „Usuń” (jedyny przycisk bloku — wyżej); „Edytuj” pada tylko w treści ostrzeżenia o dwóch
  // kursach w jednym wieku (WK 4 p. 4), jako wskazówka, gdzie poprawić.
  await expect(block2.locator('table')).not.toContainText(/Usuń|Edytuj/);
  await expect(block2.locator('.vpt-ghp-head')).not.toContainText(/Usuń|Edytuj/);
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  // Przełącznik produkcyjny w działającej aplikacji (kanał „poprawka” w kodzie, nieosiągalny z interfejsu).
  expect(await frame.evaluate(() => window.VildaGhPunktyKarta.model.DECYZJE.zmianyPozaWizyta)).toBe(false);
  expect(await records(frame, id)).toEqual(before);
});

test('„Tylko odczyt” → „Nowa wizyta” z nagłówka Gabinetu (notka bez linków wizyty): wizyta bez pomiaru blokuje dodawanie, wpis w Analizie odblokowuje (Przegląd → Analiza → Leczenie); starsza wizyta w edycji — nieaktywny (Q2)', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  const oldVisit = (await frame.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId)).map(row => row.visitId), id));
  expect(oldVisit).toHaveLength(1);
  await openTreatment(frame);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-tip`).getByRole('button', { name: 'Nowa wizyta', exact: true })).toHaveCount(0);
  await frame.locator(HEADER).getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await expect.poll(async () => (await encounter(frame, id)).mode).toBe('new');
  // „Leczenie” shows the working list of the new visit.
  await openTreatment(frame);
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points', 'wizyta');
  const add = () => frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(add()).toBeDisabled();
  await expect(add()).toHaveAccessibleDescription('Uzupełnij wzrost i masę w pomiarze tej wizyty (Analiza).');

  // Only the mass: still incomplete.
  await analysis(frame);
  await frame.locator('#weight').fill('47.6'); await frame.locator('#weight').dispatchEvent('change'); await frame.locator('#weight').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await openTreatment(frame);
  await expect(add()).toBeDisabled();
  await expect(add()).toHaveAccessibleDescription('Uzupełnij wzrost i masę w pomiarze tej wizyty (Analiza).');
  // The height completes the measurement; the block follows without any visit event.
  await analysis(frame);
  await frame.locator('#height').fill('160.4'); await frame.locator('#height').dispatchEvent('change'); await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await openTreatment(frame);
  await expect(add()).toBeEnabled();
  await expect(frame.locator(`${BLOCK} .vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip`)).toHaveCount(0);

  // Two visits; editing the older one keeps the button disabled with its own reason (Q2).
  // A visit save from outside the block (as „Zapisz zmiany”) is a wait (row 7), never row 6; the focus returns to the button.
  const visitId = (await encounter(frame, id)).visitId;
  await add().focus();
  const during = await frame.evaluate(async patientId => {
    const seen = [];
    const record = () => {
      const block = document.querySelector('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vpt-ghp');
      if (block && seen.at(-1) !== block.dataset.ghPointsState) seen.push(block.dataset.ghPointsState);
    };
    const observer = new MutationObserver(record);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-gh-points-state'] });
    const ok = await window.VildaHomeEncounter.save(patientId);
    await new Promise(resolve => { setTimeout(resolve, 1500); });
    observer.disconnect();
    return { ok, seen };
  }, id);
  expect(during.ok).toBe(true);
  expect(during.seen).not.toContain('6');
  await expect(add()).toBeEnabled();
  await expect(add()).toBeFocused();
  await finishVisit(frame, id);
  expect((await visitRow(frame, id, visitId)).points).toHaveLength(4);
  await openVisitAnalysis(frame, 'restore', oldVisit[0]);
  expect(await encounter(frame, id)).toMatchObject({ mode: 'edit', visitId: oldVisit[0] });
  await openTreatment(frame);
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points-state', '8');
  await expect(add()).toBeDisabled();
  await expect(add()).toHaveAccessibleDescription('Punkty dodasz i poprawisz w najnowszej albo nowej wizycie.');
});

test('„Edytuj wizytę z 17.06.2026” z nagłówka Gabinetu (notka bez linków wizyty): zmiana masy w Analizie i punkt z tej wizyty → jedna nowa rewizja ma oba; „Wskaźniki przeliczone.” i przeliczone kafle', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  await openTreatment(frame);
  const tiles = frame.locator(`${GH} .vilda-kl-gh .vilda-kg-widok--przeglad`); // kafle „Przeglądu” (ukryte w „Punktach leczenia”)
  await expect(tiles).toBeAttached();
  const tilesBefore = await tiles.innerText();
  await expect(frame.locator(`${BLOCK} .vpt-ghp-tip`).getByRole('button', { name: 'Edytuj wizytę z 17.06.2026', exact: true })).toHaveCount(0);
  await editVisitFromHeader(frame, 'Edytuj wizytę z 17.06.2026');
  // Opening the edit restores the visit — under CI load it takes more than the default 5 s (the shared navigation helper
  // gives the restore 90 s).
  await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 30_000 }).toBe('edit');
  const { visitId, snapshotId, revision } = await encounter(frame, id);
  expect(revision).toBe(0);
  await openTreatment(frame);
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points', 'wizyta');
  await analysis(frame);
  await frame.waitForFunction(patientId => window.VildaPanelPacjent.wlasciciel() === patientId && !window.VildaDobAge.restorePending()
    && !window.__vildaPersistRestoring, id);
  await measure(frame, '158', '46.5');
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  await expect(dialog.locator('.vpt-ghp-measure')).toHaveText('Pomiar z tej wizyty: 13 l. 0 mies. · 158,0 cm · 46,5 kg', { useInnerText: true });
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.rev, { timeout: 20_000 }).toBe(1);
  const saved = await visitRow(frame, id, visitId);
  expect(saved).toMatchObject({ snapshotId, weight: 46.5, height: 158 });
  expect(saved.points).toHaveLength(5);
  expect(saved.points[4]).toMatchObject({ type: 'continue', age: [13, 0], weight: 46.5, height: 158, drug: 'Omnitrope 10 mg' });
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (13 l. 0 mies., 1,1 mg/d). Wskaźniki przeliczone.');
  // Edit: the tiles are recomputed from the saved version, no stale-tiles sentence.
  await expect(frame.locator(`${GH} .vilda-kl-gh .vilda-kg-widok--przeglad`)).not.toHaveText(tilesBefore);
  await expect(frame.locator(`${GH} [data-treatment-gh-stale]`)).toHaveCount(0);
  expect(await encounter(frame, id)).toMatchObject({ mode: 'edit', visitId, revision: 1, busy: false });
});

test('krok 1 i 2: strzałki wybierają Zakończenie (Włączenie pominięte), dawka = ostatnio podawana; podwójne „Zapisz punkt” zapisuje jeden punkt; po Zakończeniu tylko Włączenie', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  const visitId = await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  const kinds = dialog.getByRole('radiogroup', { name: 'Rodzaj punktu' });
  await expect(kinds.getByRole('radio')).toHaveCount(3);
  await expect(kinds.getByRole('radio', { name: 'Zakończenie leczenia' })).toHaveAccessibleDescription('Zamyka kurs. Dalej tylko nowe Włączenie (wznowienie).');
  await page.keyboard.press('ArrowDown');
  await expect(kinds.getByRole('radio', { name: 'Zakończenie leczenia' })).toBeChecked();
  await page.keyboard.press('ArrowDown');
  await expect(kinds.getByRole('radio', { name: 'Kontynuacja leczenia' })).toBeChecked();
  await page.keyboard.press('ArrowUp');
  await expect(kinds.getByRole('radio', { name: 'Zakończenie leczenia' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'end');
  await expect(dialog.getByRole('heading', { name: 'Zakończenie leczenia' })).toBeVisible();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
  await expect(dialog.locator('.vpt-ghp-summary-note')).toHaveText('Zamyka kurs. Dalej tylko nowe Włączenie (wznowienie).');
  await expect(dialog.locator('.vpt-ghp-summary')).toHaveText('Zapiszesz od razu: Zakończenie leczenia, 13 l. 5 mies., Omnitrope 10 mg 1,1 mg/d. Punkt trafi do karty i do tej wizyty.', { useInnerText: true });
  // „zmień rodzaj” returns to step 1 with the choice kept.
  await dialog.getByRole('button', { name: 'zmień rodzaj' }).click();
  await expect(dialog).toHaveAttribute('data-step', '1');
  await expect(kinds.getByRole('radio', { name: 'Zakończenie leczenia' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  const save = dialog.getByRole('button', { name: 'Zapisz punkt', exact: true });
  await expect(save).toBeEnabled();
  // Two clicks in one task (double click): one point.
  await save.evaluate(button => { button.click(); button.click(); });
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
  await page.waitForTimeout(1000);
  expect(await working(frame)).toHaveLength(5);
  const row = await visitRow(frame, id, visitId);
  expect(row.points.filter(p => p.type === 'end')).toHaveLength(1);
  expect(row.points[4]).toMatchObject({ type: 'end', age: [13, 5], doseAbs: 1.1 });
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Zakończenie leczenia” (13 l. 5 mies., 1,1 mg/d). Wskaźniki przeliczone.');
  await expect(frame.locator(`${BLOCK} tbody tr`).first()).toContainText('Zakończenie');
  // The header and the list entry follow the working list: the course is closed.
  await expect(frame.locator(`${GH} .vpt-heading .vpt-meta`)).toContainText('5 punktów leczenia');
});

test('odmowa reguły kursów w oknie: Kontynuacja po Zakończeniu dodanym w międzyczasie → tekst API dosłownie, nic nie zapisano', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  const visitId = await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
  // Another writer (as DocPro) closes the course at 12;9 while the window is open.
  const end = point('fikc-karta-zakonczenie', 'end', 12, 9, 40, 152, 1.1);
  await frame.evaluate(p => { const A = window.VildaGhPunkty; A.zapisz(A.wczytaj().concat([p])); }, end);
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Po „Zakończeniu leczenia” dodaj najpierw „Włączenie leczenia” (wznowienie leczenia).');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Zapisz punkt', exact: true })).toBeEnabled();
  expect(await working(frame)).toEqual([...POINTS.map(p => p.id), 'fikc-karta-zakonczenie']);
  expect(await visitRow(frame, id, visitId)).toBeNull();
  await dialog.getByRole('button', { name: 'Zamknij' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
});

test('zajęty miesiąc z innego źródła (jak DocPro): punkt w miesiącu wizyty z inną masą → przycisk nieaktywny z powodem, plakietka „ta wizyta” i ostrzeżenie o innym pomiarze (Q8)', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toBeEnabled();
  const other = point('fikc-karta-docpro', 'continue', 13, 5, 47.1, 160.4, 1.2);
  await frame.evaluate(p => { const A = window.VildaGhPunkty; A.zapisz(A.wczytaj().concat([p])); }, other);
  const block = frame.locator(BLOCK);
  await expect(block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toBeDisabled();
  await expect(block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toHaveAccessibleDescription('Ta wizyta ma już punkt leczenia — popraw go przez „Edytuj”.');
  await expect(block.locator('tbody tr.is-this-visit')).toHaveAttribute('data-gh-point-id', 'fikc-karta-docpro');
  await expect(block.locator('tbody tr.is-this-visit')).toContainText('160,4 cm · 47,1 kg');
  await expect(block.locator('[data-gh-points-measure-differs]')).toHaveText('Pomiar wizyty różni się od punktu leczenia z tej wizyty. Popraw punkt przez „Edytuj”.');
  await expect(frame.locator(`${GH} .vpt-heading .vpt-meta`)).toHaveText('Program lekowy SNP · od 9 l. 3 mies. · 5 punktów leczenia');

  // The table layout follows the block's width (container, 800 px), not the window's. 1440 px: columns as R1/R4, every
  // cell on one line, also with the „ta wizyta” badge. 1280, 1024 and 820 px (narrow block next to the workspace panel):
  // the three-line list — the table stays inside the block and a number never leaves its unit — with the dose per
  // kilogram kept at the end of the second line (owner's decision 2026-12-03, variant A; the phone hides it as R7).
  const wide = await tableLayout(block);
  const oneLine = { wiek: 1, preparat: 1, dawka: 1, nakg: 1, pomiar: 1, rodzaj: 1 };
  expect(wide).toMatchObject({ head: 'table-header-group', overflow: 0, lines: oneLine });
  expect(wide.style.wiek.fontWeight).toBe('600');
  expect(wide.style.dawka.fontWeight).toBe('600');
  expect(wide.style.pomiar).toEqual(wide.style.wiek);
  expect(Object.keys(wide.left).sort((a, b) => wide.left[a] - wide.left[b])).toEqual(['wiek', 'preparat', 'dawka', 'nakg', 'pomiar', 'rodzaj']);
  expect(wide.text.preparat).toBe(other.drug);
  expect(wide.text.nakg).toBe('0,025\u00a0mg/kg/d');
  for (const width of [1280, 1024, 820]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(async () => (await tableLayout(block)).head, { message: `${width} px` }).toBe('none');
    const narrow = await tableLayout(block);
    expect(narrow.overflow, `${width} px: tabela w bloku`).toBeLessThanOrEqual(0);
    expect(narrow.lines, `${width} px`).toEqual(oneLine);
    expect(narrow.top.preparat, `${width} px: preparat w trzeciej linii`).toBeGreaterThan(narrow.top.pomiar + 10);
    expect(Math.abs(narrow.top.rodzaj - narrow.top.wiek), `${width} px: wiek, rodzaj i dawka w pierwszej linii`).toBeLessThanOrEqual(4);
    expect(Math.abs(narrow.top.dawka - narrow.top.wiek)).toBeLessThanOrEqual(4);
    expect(narrow.top.pomiar, `${width} px: pomiar w drugiej linii`).toBeGreaterThan(narrow.top.wiek + 10);
    expect(Math.abs(narrow.top.nakg - narrow.top.pomiar), `${width} px: mg/kg/d w linii pomiaru`).toBeLessThanOrEqual(4);
    expect(narrow.left.nakg, `${width} px: mg/kg/d po pomiarze`).toBeGreaterThanOrEqual(narrow.right.pomiar);
    expect(narrow.text.nakg).toBe(wide.text.nakg);
    expect(await block.locator('tbody tr.is-this-visit .vpt-ghp-c-nakg').evaluate(cell => getComputedStyle(cell, '::before').content)).toBe('"\u00a0· "');
    expect(narrow.style.wiek.fontWeight).toBe('600');
    expect(narrow.style.pomiar, `${width} px: pomiar jak wiek`).toEqual(narrow.style.wiek);
    expect(narrow.style.nakg.color).not.toBe(narrow.style.pomiar.color);
    const separator = await block.locator('tbody tr.is-this-visit .vpt-ghp-c-nakg').evaluate(cell => getComputedStyle(cell, '::before').color);
    expect(separator, `${width} px: separator w kolorze dawki na kilogram`).toBe(narrow.style.nakg.color);
    // Neither the GH section nor the card's workspace gets wider than its box (before: up to 52 px at 1024 px).
    const overflow = await frame.locator(GH).evaluate(node => [node, node.closest('.vhome-b1-workspace') || node]
      .map(box => box.scrollWidth - box.clientWidth));
    expect(Math.max(...overflow), `${width} px: sekcja GH i Karta bez przewijania w bok (${overflow})`).toBeLessThanOrEqual(1);
  }
  // Around the threshold (block about 760–830 px: window 1344–1408 px next to the panel): whenever the columns are shown,
  // the „ta wizyta” row keeps every cell on one line (before: blocks of 763–779 px broke „Pomiar” onto two lines).
  const modes = new Set();
  for (let width = 1344; width <= 1408; width += 16) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(100);
    const box = Math.round((await block.boundingBox()).width), layout = await tableLayout(block);
    modes.add(layout.head);
    if (layout.head !== 'none') {
      expect(layout.lines, `${width} px (blok ${box} px): tabela, każda komórka w jednej linii`).toEqual(oneLine);
      expect(box, `${width} px: tabela dopiero w bloku szerszym niż 800 px`).toBeGreaterThan(800);
    }
  }
  expect([...modes].sort(), 'okna 1344–1408 px obejmują oba układy').toEqual(['none', 'table-header-group']);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(block.locator('tbody tr.is-this-visit .vpt-ghp-c-dawka')).toHaveText('1,2 mg/d');
  expect(await block.locator('tbody tr.is-this-visit .vpt-ghp-c-pomiar').textContent()).toBe('160,4\u00a0cm · 47,1\u00a0kg');
});

test('odmowa odczytu najnowszej wizyty (stan 6) obowiązuje do zmiany wizyty: ponowne otwarcie edycji czyta ją od nowa (stan 13)', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  await openTreatment(frame);
  // Reads of the visit list made by the block are refused (as after a vault session change) until the block shows state 6;
  // later reads work. Step 3 (R-02): the block also reads the same list for invalidation traces, so a single refusal could
  // land on that read instead of the latest-visit read.
  await frame.evaluate(() => {
    const vault = window.VildaVault, read = vault.getPatientVisits;
    window.__ghpVisitReads = { refuse: true, fromBlock: 0 };
    vault.getPatientVisits = function (...args) {
      const fromBlock = /vilda_gh_punkty_karta\.js/.test(new Error().stack || '');
      if (fromBlock) window.__ghpVisitReads.fromBlock += 1;
      if (fromBlock && window.__ghpVisitReads.refuse) return Promise.reject(new Error('fikcyjna odmowa odczytu'));
      return read.apply(vault, args);
    };
  });
  const editFromHeader = async () => {
    await expect(frame.locator(`${BLOCK} [data-treatment-action^="gh-visit-"]`)).toHaveCount(0);
    await editVisitFromHeader(frame, 'Edytuj wizytę z 17.06.2026');
    await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 30_000 }).toBe('edit');
    await analysis(frame);
    await frame.waitForFunction(patientId => window.VildaPanelPacjent.wlasciciel() === patientId && !window.VildaDobAge.restorePending()
      && !window.__vildaPersistRestoring, id);
    await openTreatment(frame);
  };
  await editFromHeader();
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points-state', '6');
  await expect(frame.locator(`${BLOCK} .vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip`)).toHaveText('Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.');
  await frame.evaluate(() => { window.__ghpVisitReads.refuse = false; });
  await finishVisit(frame, id);
  await openTreatment(frame);
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points-state', '5');
  // The same visit, snapshot and revision again: the refusal is not remembered for good.
  await editFromHeader();
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points-state', '13');
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toBeEnabled();
  // No read loop: the block reads again only on a visit change.
  const reads = await frame.evaluate(() => window.__ghpVisitReads.fromBlock);
  await page.waitForTimeout(1500);
  expect(await frame.evaluate(() => window.__ghpVisitReads.fromBlock)).toBe(reads);
});

test('pamięć fokusu bloku kończy się po kliknięciu poza blokiem: przebudowa Karty nie wciąga fokusu z <body> z powrotem', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const add = () => frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(add()).toBeEnabled();
  await add().focus();
  // The host rebuilds the card and restores the focus itself (focusHint).
  await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:home-encounter-changed')));
  await expect(add()).toBeFocused();
  // A mouse click on plain text of the card outside the block (no focusable ancestor): the focus falls to <body> without
  // focusin.
  const text = await frame.evaluate(() => {
    // Sekcja GH (z blokiem „Dawka i wydanie leku”) bywa wyższa niż widok: bez tekstu poza nią w widoku — przewinięcie do
    // pierwszego takiego tekstu Karty.
    const candidates = [...document.querySelectorAll('.vhome-native-patient-card :is(p, h2, h3, h4, span)')].filter(node => {
      const rect = node.getBoundingClientRect();
      return rect.width >= 20 && rect.height >= 10
        && !node.closest('[tabindex], button, a, input, select, textarea, label, dialog, [data-treatment-module="gh-igf"]');
    });
    const inView = node => {
      const rect = node.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > innerHeight) return false;
      const hit = document.elementFromPoint(rect.left + 3, rect.top + 3);
      return hit && node.contains(hit) && !hit.closest('[tabindex], button, a, input, select, textarea, label');
    };
    let found = candidates.find(inView);
    for (const node of found ? [] : candidates) {
      node.scrollIntoView({ block: 'center', behavior: 'instant' });
      if (inView(node)) { found = node; break; }
    }
    if (found) found.dataset.ghpPlainText = '';
    return found ? found.textContent.trim() : null;
  });
  expect(text, 'zwykły tekst Karty poza blokiem').not.toBeNull();
  await frame.locator('[data-ghp-plain-text]').click({ position: { x: 3, y: 3 } });
  expect(await frame.evaluate(() => document.activeElement === document.body)).toBe(true);
  await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:therapy-points-changed', { detail: { source: 'gh' } })));
  await page.waitForTimeout(400);
  expect(await focusInBlock(frame), 'fokus nie wraca do bloku po działaniu poza nim').toBe(false);
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  await expect(frame.locator(DIALOG)).toHaveCount(0);
});

test('błąd zapisu wizyty: komunikat dociera do czytnika raz — także przy przerysowaniach i przebudowie Karty z fokusem poza blokiem', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  // The visit save fails (fictional failure): the point stays in the visit draft.
  await frame.evaluate(() => {
    const E = window.VildaHomeEncounter;
    window.VildaHomeEncounter = Object.freeze({ ...E, save: () => Promise.resolve(false) });
  });
  await startDeliveryLog(frame);
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  const text = 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.';
  const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
  await expect(status).toHaveText(text, { timeout: 15_000 });
  await expect(status).toHaveClass(/is-error/);
  // Delivered once: by focus (then a plain status — a focused alert is read twice) or by an alert filled in place.
  await expect.poll(async () => (await deliveries(frame, 'wizyty nie zapisano')).length, { timeout: 8_000 }).toBe(1);
  await page.waitForTimeout(1000);
  // Focus outside the block, then redraws and a card rebuild: the delivered error is shown, never announced again.
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).focus();
  for (const name of ['vilda:dob-restored', 'vilda:intake-restore-readiness']) {
    await frame.evaluate(event => document.dispatchEvent(new CustomEvent(event)), name);
    await page.waitForTimeout(400);
  }
  await frame.evaluate(() => window.VildaHomePatient.refresh());
  await page.waitForTimeout(1200);
  await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:therapy-points-changed', { detail: { source: 'gh' } })));
  await page.waitForTimeout(1200);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText(text);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveAttribute('role', 'status');
  expect(await deliveries(frame, 'wizyty nie zapisano'), 'błąd zapisu wizyty do czytnika raz').toHaveLength(1);
});

test('komunikat pod oknem modalnym Karty (wybór leczenia): czytnik go nie słyszy, błąd zapisu wizyty dociera raz po zamknięciu okna, jako alert i bez przerwania', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  // The visit save fails a moment later (fictional failure), while the treatment chooser is already open over the card.
  await frame.evaluate(() => {
    const E = window.VildaHomeEncounter;
    window.VildaHomeEncounter = Object.freeze({ ...E, save: () => new Promise(resolve => { setTimeout(() => resolve(false), 1500); }) });
  });
  await startDeliveryLog(frame);
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await treatmentAdd(frame, TREATMENT, 'new-therapy');
  const chooser = frame.locator('dialog[open]');
  await expect(chooser).toHaveCount(1);
  const text = 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.';
  const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
  await expect(status).toHaveText(text, { timeout: 15_000 });
  await page.waitForTimeout(1500);
  expect(await deliveries(frame, 'wizyty nie zapisano'), 'pod oknem modalnym blok jest poza drzewem dostępności').toHaveLength(0);
  await page.keyboard.press('Escape');
  await expect(chooser).toHaveCount(0);
  await expect.poll(async () => (await deliveries(frame, 'wizyty nie zapisano')).length, { timeout: 5_000 }).toBe(1);
  // Focus went back to the host's „Dodaj leczenie”: the error fills the region with the alert role, once.
  expect(await deliveries(frame, 'wizyty nie zapisano')).toEqual([expect.objectContaining({ via: 'live', role: 'alert' })]);
  await page.waitForTimeout(3000);
  expect(await deliveries(frame, 'wizyty nie zapisano')).toHaveLength(1);
  expect(await cutAfter(frame, 'wizyty nie zapisano'), 'fokus nie zmienia się po dostarczeniu').toBeNull();
});

test('ostrzeżenie pola dawki przy szybkim zapisie z klawiatury: region dostaje tekst przy wyjściu z pola, zanim okno się zamknie', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  const visitId = await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  const announced = dialog.locator('.vpt-ghp-field [role="status"]');
  await announced.evaluate(node => {
    window.__ghpWarnings = [];
    new MutationObserver(() => window.__ghpWarnings.push(node.textContent)).observe(node, { childList: true, characterData: true, subtree: true });
  });
  const dose = dialog.getByLabel('Dawka podawana (mg/dobę)');
  await expect(dose).toBeFocused();
  await dose.press('ControlOrMeta+a');
  // 0,955 mg does not fit the 0,1 mg step of Omnitrope 10 mg. Then at once: Tab past „+ Wynik IGF‑1” and „Wstecz” to
  // „Zapisz punkt” and Enter — sooner than the 700 ms pause after the last key.
  await page.keyboard.type('0,955');
  const warning = (await dialog.locator('.vpt-ghp-field .vpt-ghp-warn').textContent()).trim();
  expect(warning.replace(/\s/g, ' ')).toBe('0,955 mg nie pasuje do kroku 0,1 mg (Omnitrope 10 mg). Zapiszemy tak, jak wpisano — sprawdź wpis.');
  for (let step = 0; step < 3; step += 1) await page.keyboard.press('Tab');
  expect(await frame.evaluate(() => document.activeElement.textContent.trim())).toBe('Zapisz punkt');
  await page.keyboard.press('Enter');
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  expect(await frame.evaluate(() => window.__ghpWarnings), 'ostrzeżenie w regionie raz, przed zamknięciem okna').toEqual([warning]);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
  expect((await visitRow(frame, id, visitId)).points[4]).toMatchObject({ type: 'continue', doseAbs: 0.955 });
});

// Wolniejsze urządzenie (Chromium: procesor spowolniony 4×): przerwy w serii przebudów Karty po zapisie wizyty bywają
// dłuższe niż okres spokoju. Komunikat urwany zmianą fokusu dociera jeszcze raz — w całości słychać go raz.
for (const run of [1, 2]) {
  test(`wolniejsze urządzenie (procesor 4×, przebieg ${run}): wynik zapisu dociera w całości raz, bez przerwania zmianą fokusu`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'spowolnienie procesora przez CDP jest tylko w Chromium');
    const { frame, id } = await setupWith(page, { points: POINTS });
    const visitId = await newVisitWithMeasurement(frame, id);
    await openTreatment(frame);
    const dialog = await openDialog(frame);
    await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
    await startDeliveryLog(frame);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    try {
      await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
      await expect(frame.locator(DIALOG)).toHaveCount(0, { timeout: 30_000 });
      await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 40_000 }).toBe(5);
      await page.waitForTimeout(12_000);
    } finally {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
    const log = await frame.evaluate(() => window.__ghpDeliveries);
    const receipt = log.filter(entry => entry.text.includes('Zapisano punkt „Kontynuacja leczenia”'));
    // For each delivery: ms until the next focus change (null — none); a change within 3 s cuts the screen reader off.
    const cuts = receipt.map(entry => { const next = log.find(x => x.t > entry.t && x.via === 'focus'); return next ? next.t - entry.t : null; });
    const seen = `dostarczenia: ${receipt.map(entry => entry.t).join(', ')} ms; do zmiany fokusu: ${cuts.join(', ')} ms`;
    expect(receipt.length, `raz albo urwane i jeszcze raz (${seen})`).toBeGreaterThanOrEqual(1);
    expect(receipt.length, `najwyżej jedno urwane przed całym (${seen})`).toBeLessThanOrEqual(2);
    expect(cuts.at(-1) === null || cuts.at(-1) >= 3000, `ostatnie dostarczenie w całości, bez zmiany fokusu przez 3 s (${seen})`).toBe(true);
    // A second delivery only after the first one was really cut off: focus moved (card rebuild) before it.
    if (receipt.length === 2) expect(cuts[0] !== null && receipt[0].t + cuts[0] <= receipt[1].t, `powtórzenie tylko po przerwaniu (${seen})`).toBe(true);
    expect((await deliveries(frame, 'Zapisywanie wizyty…')).length).toBeLessThanOrEqual(1);
  });
}

test('wynik zapisu przy ukrytej zakładce Karty: dociera do czytnika raz, gdy blok się pokaże — nie przy późniejszym przerysowaniu', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  const visitId = await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await startDeliveryLog(frame);
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  // Another tab of the card at once: the block stays in the document, hidden, while the visit is saved.
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab]:not([data-tab="treatment"])`).first().click();
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
  const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
  await expect(status).toContainText('Zapisano punkt „Kontynuacja leczenia”');
  await page.waitForTimeout(2000);
  expect(await deliveries(frame, 'Zapisano punkt'), 'ukryty status nie jest ogłoszeniem').toHaveLength(0);
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await expect(status).toBeVisible();
  await expect.poll(async () => (await deliveries(frame, 'Zapisano punkt')).length, { timeout: 3_000 }).toBe(1);
  await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:dob-restored')));
  await page.waitForTimeout(1000);
  expect(await deliveries(frame, 'Zapisano punkt'), 'po pokazaniu — raz, nie przy kolejnym przerysowaniu').toHaveLength(1);
});

// The doctor switches to another browser window right after „Zapisz punkt” (the page stays visible, the window loses focus)
// and comes back later. Real window focus: Playwright's focus emulation off (CDP, Chromium only), another page in front.
test('okno przeglądarki w tle zaraz po „Zapisz punkt”: po powrocie fokus w bloku, wynik zapisu dociera do czytnika raz', async ({ playwright, browserName, launchOptions, baseURL, chwila }) => {
  test.skip(browserName !== 'chromium', 'prawdziwy fokus okna (emulacja fokusu wyłączona przez CDP) jest tylko w Chromium');
  // Prawdziwy fokus okna — pełny Chromium także w CI (tests/support/pelny-chromium.mjs).
  await naPelnymChromium({ playwright, launchOptions, baseURL, chwila }, async page => {
    const { frame, id } = await setupWith(page, { points: POINTS });
    const visitId = await newVisitWithMeasurement(frame, id);
    await openTreatment(frame);
    const dialog = await openDialog(frame);
    await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await page.bringToFront();
    await expect.poll(() => frame.evaluate(() => document.hasFocus())).toBe(true);
    await startDeliveryLog(frame);
    await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    const other = await page.context().newPage();
    try {
      await other.bringToFront();
      await expect.poll(() => frame.evaluate(() => document.hasFocus())).toBe(false);
      // In the background: the visit is saved, the card rebuilds and the receipt stands in the block — the screen reader hears
      // nothing from a window without focus.
      await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
      await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toContainText('Zapisano punkt „Kontynuacja leczenia”');
      await page.waitForTimeout(4000);
      expect(await frame.evaluate(() => document.hasFocus()), 'okno przez cały czas w tle').toBe(false);
      expect(await deliveries(frame, 'Zapisano punkt'), 'w tle czytnik nic nie słyszy').toHaveLength(0);
    } finally {
      await page.bringToFront();
      await other.close();
    }
    // Back in the window: the focus is in the block and the receipt reaches the screen reader once — by the focus the
    // browser gives back, or by the region filled after the return.
    await expect.poll(() => frame.evaluate(() => document.hasFocus())).toBe(true);
    await expect.poll(async () => (await deliveries(frame, 'Zapisano punkt')).length, { timeout: 5_000 }).toBe(1);
    expect(await focusInBlock(frame), 'po powrocie fokus w bloku, nie na <body>').toBe(true);
    await page.waitForTimeout(2000);
    expect(await deliveries(frame, 'Zapisano punkt'), 'wynik zapisu raz').toHaveLength(1);
    expect(await focusInBlock(frame)).toBe(true);
  });
});

// A card rebuild right after the receipt's delivery (F, owner decisions 2026-12-10, F3): the block moves to the new card as the
// same element, the focus stays on its status line and the screen reader is not cut off — the receipt is not repeated, also
// not after the doctor acted (here: a click on plain text outside the block).
test('przebudowa Karty tuż po komunikacie zapisu: fokus zostaje na linii stanu, komunikat raz — też po kliknięciu poza blokiem', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  const visitId = await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await startDeliveryLog(frame);
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
  await frame.waitForFunction(() => window.__ghpDeliveries.some(entry => entry.text.includes('Zapisano punkt')), null, { timeout: 8_000 });
  expect(await focusInBlock(frame), 'wynik dostarczony fokusem w bloku').toBe(true);
  // Within 3 s of the delivery the host rebuilds the card with the focus in the block.
  const status = await frame.locator(`${BLOCK} .vpt-ghp-status`).elementHandle();
  const card = await frame.locator(NATIVE).elementHandle();
  await frame.evaluate(() => window.VildaHomePatient.refresh());
  await frame.waitForFunction(old => {
    const next = document.querySelector('.vhome-native-patient-card');
    return !!next && next !== old && !old.isConnected;
  }, card);
  expect(await status.evaluate(node => node.isConnected && document.activeElement === node), 'fokus na tej samej linii stanu').toBe(true);
  expect(await cutAfter(frame, 'Zapisano punkt'), 'przebudowa nie przeniosła fokusu po dostarczeniu').toBeNull();
  await clickPlainTextOutsideBlock(frame);
  expect(await frame.evaluate(() => document.activeElement === document.body)).toBe(true);
  await page.waitForTimeout(3000);
  expect(await deliveries(frame, 'Zapisano punkt'), 'bez powtórzenia').toHaveLength(1);
  expect(await focusInBlock(frame), 'fokus nie wraca do bloku').toBe(false);
  await card.dispose(); await status.dispose();
});

test('przewinięcie kółkiem zaraz po „Zapisz punkt”: przebudowa Karty i komunikat nie cofają strony', async ({ page }) => {
  // Bloki w zakładkach (decyzje 2026-12-09) stoją wyżej niż pod kaflami, a od P-LECZENIE-WARIANT-A kafel GH stoi zaraz pod
  // linią rozpoznań — niższe okno, żeby blok był poniżej pierwszego ekranu.
  await page.setViewportSize({ width: 1440, height: 400 });
  const { frame, id } = await setupWith(page, { points: POINTS });
  const visitId = await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  await frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).scrollIntoViewIfNeeded();
  const scrollTop = () => frame.evaluate(() => Math.round(document.scrollingElement.scrollTop));
  const blockTop = await scrollTop();
  expect(blockTop, 'blok poniżej pierwszego ekranu').toBeGreaterThan(100);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await startDeliveryLog(frame);
  // Every call of the block that can scroll the page (scrollIntoView, focus without preventScroll) after the wheel. The
  // card rebuilds after the visit save briefly shorten the document, so the browser itself clamps and restores scrollTop
  // (the host's layout, not the block) — hence the spy on the block's own calls instead of a scrollTop read mid-series.
  await frame.evaluate(() => {
    const calls = window.__ghpScrollCalls = [], inBlock = node => !!(node && node.closest && node.closest('.vpt-ghp'));
    const top = () => Math.round(document.scrollingElement.scrollTop);
    const into = Element.prototype.scrollIntoView, focus = HTMLElement.prototype.focus;
    Element.prototype.scrollIntoView = function (...args) {
      const before = top(); const out = into.apply(this, args);
      if (window.__ghpWheeled && inBlock(this)) calls.push({ how: 'scrollIntoView', moved: top() !== before });
      return out;
    };
    HTMLElement.prototype.focus = function (options) {
      if (window.__ghpWheeled && inBlock(this) && !(options && options.preventScroll)) calls.push({ how: 'focus', moved: true });
      return focus.call(this, options);
    };
  });
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await page.mouse.move(700, 350);
  await page.mouse.wheel(0, -4000);
  await frame.evaluate(() => { window.__ghpWheeled = true; });
  await expect.poll(scrollTop).toBeLessThan(blockTop);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
  await expect.poll(async () => (await deliveries(frame, 'Zapisano punkt')).length, { timeout: 8_000 }).toBe(1);
  // The wheel counts as the doctor's own action: the block does not scroll to the receipt, and once the card has settled
  // the page stays where it is.
  expect(await frame.evaluate(() => window.__ghpScrollCalls), 'blok nie przewija strony po kółku').toEqual([]);
  const own = await scrollTop();
  expect(own, 'strona nie wróciła do bloku').toBeLessThan(blockTop);
  await page.waitForTimeout(1500);
  expect(await scrollTop(), 'strona tam, dokąd przewinął lekarz').toBe(own);
  expect(await frame.evaluate(() => window.__ghpScrollCalls)).toEqual([]);
  expect(await deliveries(frame, 'Zapisano punkt')).toHaveLength(1);
});

test('pomiar zmieniony po zapisie punktu (K7): ostrzeżenie w bloku, „Zakończ wizytę”, F5 — wiersze pomiarów i punkty bez strat', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  const visitId = await newVisitWithMeasurement(frame, id);
  const rowsAtStart = await measureRows(frame);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(5);
  await expect(frame.locator(`${BLOCK} [data-gh-points-measure-differs]`)).toHaveCount(0);
  await analysis(frame);
  expect(await measureRows(frame)).toEqual(rowsAtStart);
  await measure(frame, '160.4', '48.1');
  await openTreatment(frame);
  await expect(frame.locator(`${BLOCK} [data-gh-points-measure-differs]`)).toHaveText('Pomiar wizyty różni się od punktu leczenia z tej wizyty. Popraw punkt przez „Edytuj”.');
  // The header offers „Zapisz zmiany” for the changed mass, then „Zakończ wizytę”.
  for (let step = 0; step < 4; step += 1) {
    const state = await encounter(frame, id);
    if (state.mode === 'browse' && !state.busy) break;
    await frame.locator(HEADER).getByRole('button', { name: /^(Zapisz zmiany|Zakończ wizytę)$/ }).click();
    await frame.waitForFunction(patientId => !window.VildaHomeEncounter.state(patientId).busy
      && window.VildaSaveStatusIndicator.getCurrentDecision().ready, id, { timeout: 30_000 });
  }
  expect(await encounter(frame, id)).toMatchObject({ mode: 'browse', busy: false });
  const saved = await visitRow(frame, id, visitId);
  expect(saved.points.map(p => p.id).slice(0, 4)).toEqual(POINTS.map(p => p.id));
  expect(saved.points[4]).toMatchObject({ type: 'continue', age: [13, 5], weight: 47.6 });
  const savedWeight = saved.weight;
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(page, id);
  await openVisitAnalysis(page, 'restore');
  // No measurement row is lost. The point keeps the earlier mass, so after F5 the bridge shows it as its own GH row in
  // the visit's age month (as any point that differs from the measurement); the block warns about it (Q8).
  const rowsAfterReload = await measureRows(page);
  expect(savedWeight).toBe(48.1);
  expect(rowsAfterReload.filter(row => !rowsAtStart.includes(row))).toEqual([`${saved.points[4].id}|13/5/160.4/47.6`]);
  expect(rowsAtStart.filter(row => !rowsAfterReload.includes(row))).toEqual([]);
  await openTreatment(page);
  await expect(page.locator(`${BLOCK} [data-gh-points-measure-differs]`)).toHaveText('Pomiar wizyty różni się od punktu leczenia z tej wizyty. Popraw punkt przez „Edytuj”.');
  expect(await working(page)).toEqual([...POINTS.map(p => p.id), saved.points[4].id]);
  await finishVisit(page, id);
  const record = await records(page, id);
  expect(record.snapshots).toHaveLength(2);
  expect(record.snapshots.find(s => s.payload.visit?.visitId === visitId).payload.ghTherapyPoints.map(p => p.id))
    .toEqual([...POINTS.map(p => p.id), saved.points[4].id]);
});

test('Ngenla: etykieta i dawka tygodniowa ostatniego punktu; zapis w jednostce tygodniowej', async ({ page }) => {
  const { frame, id } = await setupWith(page, { apiPoints: [
    apiPoint('fikc-ngenla-1', 'start', 11, 3, 33, 142, 21, 'Ngenla 24 mg', 'SNP'),
    apiPoint('fikc-ngenla-2', 'continue', 12, 3, 38, 149, 24, 'Ngenla 24 mg', 'SNP')] });
  const visitId = await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  await expect(frame.locator(`${BLOCK} tbody tr`).first()).toContainText(/24\smg\/tydz/);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  const dose = dialog.getByLabel('Dawka podawana (mg/tydzień)');
  await expect(dose).toHaveValue('24');
  await expect(dose).toHaveAttribute('placeholder', 'np. 4,9');
  await expect(dialog.getByLabel('Preparat')).toHaveValue('Ngenla 24 mg');
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Ostatnio podawana: 24 mg/tydz · 2 wstrzyknięcia od 12 l. 3 mies. · dla 47,6 kg to 0,504 mg/kg/tydz.', { useInnerText: true });
  await typeDose(dialog, '26');
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(3);
  const saved = (await visitRow(frame, id, visitId)).points[2];
  expect(saved).toMatchObject({ type: 'continue', age: [13, 5], drug: 'Ngenla 24 mg', doseUnit: 'mg/kg/tydz' });
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (13 l. 5 mies., 26 mg/tydz · 3 wstrzyknięcia). Wskaźniki przeliczone.');
});

test('Increlex: pełna etykieta programu, dawka na podanie, ostrzeżenie o największej dawce (Q6); punkt bez preparatu → pole puste z powodem, zmiana schematu czyści pole', async ({ page }) => {
  const { frame, id } = await setupWith(page, { apiPoints: [
    apiPoint('fikc-increlex-1', 'start', 11, 3, 33, 142, 2, 'Increlex 40 mg', 'IGF-1'),
    apiPoint('fikc-increlex-2', 'continue', 12, 3, 38, 149, 2.5, 'Increlex 40 mg', 'IGF-1')] });
  await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  let dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Program')).toHaveValue('IGF-1');
  await expect(dialog.getByLabel('Program').locator('option:checked')).toHaveText('IGF‑1 (niedobór IGF‑1 – mekasermina)');
  const dose = dialog.getByLabel('Dawka na podanie, 2× na dobę (mg)');
  await expect(dose).toHaveValue('2,5');
  await expect(dose).toHaveAttribute('placeholder', 'np. 0,8');
  await expect(dialog.locator('.vpt-ghp-dose ~ .vpt-ghp-warn')).toBeHidden();
  // The warning is announced by a permanent (visually hidden) status region next to the field: empty without a warning.
  const announced = dialog.locator('.vpt-ghp-field [role="status"]');
  await expect(announced).toHaveCount(1);
  await expect(announced).toHaveText('');
  await typeDose(dialog, '9');
  const warning = dialog.locator('.vpt-ghp-field .vpt-ghp-warn');
  await expect(warning).toBeVisible();
  await expect(warning).toContainText('więcej niż największa dawka');
  await expect(warning).toContainText('Zapiszemy tak, jak wpisano — sprawdź wpis.');
  await expect(announced).toHaveText(await warning.textContent());
  // Typed character by character, the warning (it carries the typed value) is announced once, after the last change —
  // not „9 mg…” and then „9,5 mg…”.
  await announced.evaluate(node => {
    window.__ghpWarnings = [];
    new MutationObserver(() => window.__ghpWarnings.push(node.textContent)).observe(node, { childList: true, characterData: true, subtree: true });
  });
  const doseField = dialog.locator('input.vpt-ghp-dose');
  await doseField.press('ControlOrMeta+a');
  await doseField.press('Backspace');
  await doseField.pressSequentially('9,5', { delay: 150 });
  await expect(warning).toContainText('9,5');
  await expect(announced).toHaveText(await warning.textContent());
  await page.waitForTimeout(900);
  expect((await frame.evaluate(() => window.__ghpWarnings)).filter(Boolean), 'jedno ogłoszenie ostrzeżenia').toEqual([await warning.textContent()]);
  // A changed field asks before the window closes.
  const asked = new Promise(resolve => { page.once('dialog', confirm => { resolve(confirm.message()); confirm.accept(); }); });
  await dialog.getByRole('button', { name: 'Zamknij' }).click();
  expect(await asked).toBe('Masz niezapisane zmiany. Odrzucić je i zamknąć formularz?');
  await expect(frame.locator(DIALOG)).toHaveCount(0);

  // A point without a preparation: the dose is not carried over.
  await frame.evaluate(() => {
    const A = window.VildaGhPunkty, L = A.wczytaj();
    const last = { ...L[L.length - 1], drug: null };
    A.zapisz(L.slice(0, -1).concat([last]));
  });
  await expect(frame.locator(`${BLOCK} tbody .vpt-ghp-c-preparat`)).toHaveText(['—', 'Increlex 40 mg']);
  dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Program')).toHaveValue('IGF-1');
  await expect(dialog.getByLabel('Preparat')).toHaveValue('Increlex 40 mg');
  await expect(dialog.locator('input.vpt-ghp-dose')).toHaveValue('');
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Wpisz dawkę podawaną. Ostatni punkt ma inny albo nieznany schemat dawki, więc jej nie przenosimy.');
  await expect(dialog.getByRole('button', { name: 'Zapisz punkt', exact: true })).toBeDisabled();
  // Another program with a daily preparation: the typed dose does not carry over to the other scheme.
  await typeDose(dialog, '1,5');
  await expect(dialog.getByRole('button', { name: 'Zapisz punkt', exact: true })).toBeEnabled();
  await dialog.getByLabel('Program').selectOption('SNP');
  await expect(dialog.getByLabel('Preparat')).toHaveValue('Omnitrope 10 mg');
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('');
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText(/^Zmieniono preparat .+ na .+\. Wpisz dawkę podawaną w .+ — poprzednia \(1,5.+\) się nie przenosi\.$/);
  await expect(dialog.getByRole('button', { name: 'Zapisz punkt', exact: true })).toBeDisabled();
});

test('pacjent bez punktów (R6): Włączenie z tej wizyty — zakres programu, „Zapisz Włączenie” nieaktywny do dawki, zapis; „Anuluj” tylko przy pustej liście (Q4)', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: [] });
  const visitId = await newVisitWithMeasurement(frame, id, '160.4', '47');
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await frame.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`).click();
  await frame.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  const section = frame.locator(GH);
  await expect(section).toContainText('Nie zapisano jeszcze punktów leczenia.');
  const block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points', 'nieleczony');
  // L 3 (2026-12-11): opis startu z drugim przyciskiem „Kontynuuj leczenie z tej wizyty”.
  await expect(block.locator('.vpt-ghp-start p')).toHaveText('Pierwszy punkt kursu z pomiarem tej wizyty: „Włączenie leczenia” albo — gdy pacjent był już leczony wcześniej — „Kontynuacja leczenia”.');
  await expect(section.getByRole('button', { name: 'Anuluj', exact: true })).toBeVisible();
  const dialog = await openDialog(frame, 'Włącz leczenie z tej wizyty');
  await expect(dialog).toHaveAttribute('data-step', '2');
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'start');
  await expect(dialog.locator('.vpt-ghp-step')).toHaveText('pierwszy punkt kursu');
  await expect(dialog.getByRole('heading', { name: 'Włączenie leczenia' })).toBeVisible();
  await expect(dialog.getByLabel('Program')).toHaveValue('SNP');
  await expect(dialog.getByLabel('Program').locator('option:checked')).toHaveText('SNP (Somatotropinowa niedoczynność przysadki)');
  await expect(dialog.getByLabel('Preparat')).toHaveValue('Omnitrope 10 mg');
  const dose = dialog.getByLabel('Dawka podawana (mg/dobę)');
  await expect(dose).toHaveValue('');
  await expect(dose).toBeFocused();
  await expect(dose).toHaveAttribute('placeholder', 'np. 0,6');
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Wpisz dawkę podawaną. Zakres programu SNP: 0,014–0,047 mg/kg/d.');
  const save = dialog.getByRole('button', { name: 'Zapisz Włączenie', exact: true });
  await expect(save).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Anuluj', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Wynik IGF‑1 (opcjonalnie)' })).toHaveAttribute('aria-expanded', 'false');
  await dose.pressSequentially('0,7');
  await expect(save).toBeEnabled();
  // The mass keeps the measurement's format (at least one decimal place), as in the measurement line.
  await expect(dialog.locator('.vpt-ghp-measure')).toContainText('160,4 cm · 47,0 kg');
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Wpisz dawkę podawaną. Zakres programu SNP: 0,014–0,047 mg/kg/d · dla 47,0 kg to 0,015 mg/kg/d.', { useInnerText: true });
  await save.click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(1);
  expect((await visitRow(frame, id, visitId)).points[0]).toMatchObject({ type: 'start', age: [13, 5], program: 'SNP',
    drug: 'Omnitrope 10 mg', doseAbs: 0.7, weight: 47, height: 160.4 });
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Włączenie leczenia” (13 l. 5 mies., 0,7 mg/d). Wskaźniki przeliczone.');
  await expect(frame.locator(`${GH} .vpt-heading .vpt-meta`)).toHaveText('Program lekowy SNP · od 13 l. 5 mies. · 1 punkt leczenia');
  await expect(frame.locator(BLOCK)).toHaveAttribute('data-gh-points', 'wizyta');
  await expect(frame.locator(`${GH} .vpt-gh-footer`).getByRole('button', { name: 'Anuluj', exact: true })).toHaveCount(0);
  // P-LECZENIE-WARIANT-A: jedno leczenie — bez kafla na liście; stan stoi w nagłówku sekcji GH.
  await expect(frame.locator(`${GH} .vpt-title-row .vpt-badge`)).toHaveText('Aktywne');
});

test('pacjent leczony wcześniej (L 1–12): pierwszy punkt jako Kontynuacja, linia „Kurs bez Włączenia”, Włączenie dopisane wstecz', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: [] });
  const visitId = await newVisitWithMeasurement(frame, id, '160.4', '47');
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await frame.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`).click();
  await frame.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  const block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points', 'nieleczony');
  // L 1–3: dwa przyciski, opis w pełnym wierszu nad nimi.
  await expect(block.locator('.vpt-ghp-start p')).toHaveText('Pierwszy punkt kursu z pomiarem tej wizyty: „Włączenie leczenia” albo — gdy pacjent był już leczony wcześniej — „Kontynuacja leczenia”.');
  const wlacz = block.getByRole('button', { name: 'Włącz leczenie z tej wizyty', exact: true });
  const kontynuuj = block.getByRole('button', { name: 'Kontynuuj leczenie z tej wizyty', exact: true });
  await expect(wlacz).toBeEnabled();
  await expect(kontynuuj).toBeEnabled();
  await expect(kontynuuj).toHaveAttribute('aria-haspopup', 'dialog');
  const [opis, przyciskW, przyciskK] = await Promise.all([block.locator('.vpt-ghp-start p').boundingBox(), wlacz.boundingBox(), kontynuuj.boundingBox()]);
  expect(przyciskW.y).toBeGreaterThan(opis.y + opis.height - 1);
  expect(Math.abs(przyciskK.y - przyciskW.y)).toBeLessThan(2);
  // „Anuluj” okna Kontynuacji: fokus wraca na „Kontynuuj leczenie z tej wizyty”, nic nie zapisano.
  let dialog = await openDialog(frame, 'Kontynuuj leczenie z tej wizyty');
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(kontynuuj).toBeFocused();
  dialog = await openDialog(frame, 'Kontynuuj leczenie z tej wizyty');
  await expect(dialog).toHaveAttribute('data-step', '2');
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'continue');
  await expect(dialog.locator('.vpt-ghp-step')).toHaveText('pierwszy punkt kursu');
  await expect(dialog.getByRole('heading', { name: 'Kontynuacja leczenia' })).toBeVisible();
  // ZM 1 i WK6 w. 1 (2026-12-11): dopisek z wiekiem pomiaru tej wizyty — gdy leczenie włączono w tym samym wieku.
  const PODPOWIEDZ_K = 'Pacjent był leczony wcześniej (np. w innym ośrodku). Włączenie leczenia i wcześniejsze punkty dopiszesz potem przez „Dodaj punkt wsteczny”. '
    + 'Jeśli leczenie włączono, gdy pacjent miał 13 l. 5 mies., czyli tyle samo co w tej wizycie, zamknij okno i wybierz „Włącz leczenie z tej wizyty”, a dawkę z innego ośrodka zapisz w notatce.';
  await expect(dialog.locator('.vpt-ghp-first-hint')).toHaveText(PODPOWIEDZ_K);
  await expect(dialog).toHaveAccessibleDescription(PODPOWIEDZ_K);
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText('Wpisz dawkę podawaną. Zakres programu SNP: 0,014–0,047 mg/kg/d.');
  const save = dialog.getByRole('button', { name: 'Zapisz Kontynuację', exact: true });
  await expect(save).toBeDisabled();
  await typeDose(dialog, '0,7');
  await expect(save).toBeEnabled();
  await expect(dialog.locator('.vpt-ghp-summary')).toHaveText('Zapiszesz od razu: Kontynuacja leczenia, 13 l. 5 mies., Omnitrope 10 mg 0,7 mg/d. Punkt trafi do karty i do tej wizyty.', { useInnerText: true });
  await save.click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(1);
  expect((await visitRow(frame, id, visitId)).points[0]).toMatchObject({ type: 'continue', age: [13, 5], program: 'SNP',
    drug: 'Omnitrope 10 mg', doseAbs: 0.7, weight: 47, height: 160.4 });
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisano punkt „Kontynuacja leczenia” (13 l. 5 mies., 0,7 mg/d). Wskaźniki przeliczone.');
  await expect(block).toHaveAttribute('data-gh-points', 'wizyta');
  // L 4: linia nad tabelą, dopóki kurs nie ma Włączenia; „Dodaj punkt wsteczny” aktywny.
  const bezWlaczenia = block.locator('[data-gh-points-no-start]');
  await expect(bezWlaczenia).toHaveText('Kurs bez „Włączenia leczenia”. Gdy znasz początek leczenia, dopisz go przez „Dodaj punkt wsteczny”.');
  await expect(block.getByRole('button', { name: 'Dodaj punkt wsteczny' })).not.toHaveAttribute('aria-disabled', 'true');
  // L 5: okno punktu wstecznego bez zmian — przy kursie bez Włączenia domyślnie „Włączenie leczenia”.
  const retro = await openRetro(frame);
  await expect(retro.getByLabel('Rodzaj punktu')).toHaveValue('start');
  // ZM 2 i WK6 w. 2 (2026-12-11): Włączenie w wieku Kontynuacji z tej wizyty — odmowa z podpowiedzią „Edytuj › Rodzaj punktu”.
  await fill(retro, { lata: '13', miesiace: '5', wzrost: '160,4', masa: '47,0', dawka: '0,5' });
  await retro.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(retro.locator('.vpt-ghp-alert')).toHaveText('W wieku 13 l. 5 mies. pacjent ma już Kontynuację z tej wizyty. '
    + 'Jeśli leczenie włączono w tym wieku, zmień ją na Włączenie: Edytuj › Rodzaj punktu.');
  expect((await visitRow(frame, id, visitId)).points).toHaveLength(1);
  await fill(retro, { lata: '10', miesiace: '5', wzrost: '138,0', masa: '31,0', dawka: '0,5' });
  await retro.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.map(p => `${p.type} ${p.age.join(';')}`).sort() ?? [],
    { timeout: 20_000 }).toEqual(['continue 13;5', 'start 10;5']);
  // L 6: punkt z tej wizyty zostaje Kontynuacją; linii już nie ma.
  await expect(bezWlaczenia).toHaveCount(0);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText(/^Zapisano punkt „Włączenie leczenia” \(10 l\. 5 mies\., 0,5 mg\/d\)\./);
});

test('wznowienie (K6): kurs zakończony w programie ZT → domyślnie Włączenie, program i preparat poprzedniego kursu, dawka pusta', async ({ page }) => {
  const zt = (id, type, y, m, weight, height, mgd) => ({ ...point(id, type, y, m, weight, height, mgd), drug: 'Genotropin 5,3 mg', program: 'ZT' });
  const { frame, id } = await setupWith(page, { points: [zt('fikc-zt-1', 'start', 9, 3, 26, 130, 1.4),
    zt('fikc-zt-2', 'continue', 11, 3, 33, 142, 1.8), zt('fikc-zt-3', 'end', 12, 3, 38, 149, 2.0)] });
  const visitId = await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  const kinds = dialog.getByRole('radiogroup', { name: 'Rodzaj punktu' });
  await expect(kinds.getByRole('radio', { name: 'Włączenie leczenia' })).toBeChecked();
  await expect(kinds.getByRole('radio', { name: 'Kontynuacja leczenia' })).toBeDisabled();
  await expect(kinds.getByRole('radio', { name: 'Kontynuacja leczenia' })).toHaveAccessibleDescription('Niedostępne — kurs zakończono w 12 l. 3 mies.');
  await expect(kinds.getByRole('radio', { name: 'Zakończenie leczenia' })).toBeDisabled();
  await expect(kinds.getByRole('radio', { name: 'Zakończenie leczenia' })).toHaveAccessibleDescription('Niedostępne — kurs zakończono w 12 l. 3 mies.');
  await expect(kinds.getByRole('radio', { name: 'Włączenie leczenia' })).toHaveAccessibleDescription('Początek kursu leczenia (także wznowienie po Zakończeniu).');
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.locator('.vpt-ghp-owner')).toContainText('krok 2 z 2 · zmień rodzaj');
  await expect(dialog.getByLabel('Program')).toHaveValue('ZT');
  await expect(dialog.getByLabel('Preparat')).toHaveValue('Genotropin 5,3 mg');
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('');
  await expect(dialog.locator('.vpt-ghp-hint')).toHaveText(/^Wpisz dawkę podawaną\. Zakres programu ZT: /);
  await expect(dialog.getByRole('button', { name: 'Wstecz', exact: true })).toBeVisible();
  const save = dialog.getByRole('button', { name: 'Zapisz Włączenie', exact: true });
  await expect(save).toBeDisabled();
  await typeDose(dialog, '2,2');
  await save.click();
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 20_000 }).toBe(4);
  expect((await visitRow(frame, id, visitId)).points[3]).toMatchObject({ type: 'start', age: [13, 5], program: 'ZT',
    drug: 'Genotropin 5,3 mg', doseAbs: 2.2 });
});

test('szybkie przejście do Analizy zaraz po „Zapisz punkt” (K10e): wizyta zapisana albo jawny komunikat, nigdy cisza', async ({ page }) => {
  const { frame, id } = await setupWith(page, { points: POINTS });
  const visitId = await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  const dialog = await openDialog(frame);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
  // One task: the save closes the window and the Analysis tab is chosen before the visit save starts.
  await startDeliveryLog(frame);
  await frame.evaluate(() => {
    document.querySelector('#vhomeGhPointDialog [data-gh-point-action="save"]').click();
    document.querySelector('#vhomeGabinetHeader [role="tab"]#vhomeGabinetAnalysisTab').click();
  });
  await expect(frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
  let saved = false;
  try {
    await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.length ?? 0, { timeout: 12_000 }).toBe(5);
    saved = true;
  } catch (_) { /* not saved: the block must say so */ }
  await openTreatment(frame);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText(saved
    ? 'Zapisano punkt „Kontynuacja leczenia” (13 l. 5 mies., 1,1 mg/d). Wskaźniki przeliczone.'
    : 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.');
  // The message reaches the screen reader once, after the return — not later, with a redraw unrelated to the user.
  const said = saved ? 'Zapisano punkt' : 'wizyty nie zapisano';
  await expect.poll(async () => (await deliveries(frame, said)).length, { timeout: 3_000 }).toBe(1);
  await frame.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:dob-restored')));
  await page.waitForTimeout(1000);
  expect(await deliveries(frame, said)).toHaveLength(1);
  expect(saved, 'zapis wizyty po szybkim przejściu do Analizy').toBe(true);
});

// ---- Rata 3 (P-GH-PUNKTY-KARTA, rata 3): dziennik dostarczeń nowych komunikatów — poprawka w „Tylko odczyt” (T9 po
// przeładowaniu widoku), kilka punktów wstecznych w nowej wizycie (status w oknie, T11) i usunięcie punktu (T10). Każdy
// komunikat bloku dociera do czytnika raz w ciągu 8 s, a przez 3 s po dostarczeniu fokus się nie zmienia (czytnik nie urywa).
test('rata 3: nowe komunikaty bloku (poprawka T9 — wariant kanału „poprawka”, nowa wizyta T11 i T10) i status w oknie docierają do czytnika raz w 8 s, bez zmiany fokusu przez 3 s po dostarczeniu', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame, id } = await setupWith(page, { points: POINTS, firstName: 'Punkty-Dziennik', kanalPoprawki: true,
    usuwanieWczesniejszych: true });
  await openTreatment(frame);
  await startDeliveryLog(frame);
  const status = frame.locator(`${BLOCK} .vpt-ghp-status`);
  async function raz(text) {
    await expect(status).toHaveText(text, { timeout: 30_000 });
    await page.waitForTimeout(8_000);
    expect(await deliveries(frame, text), `raz: ${text}`).toHaveLength(1);
    const cut = await cutAfter(frame, text);
    expect(cut === null || cut >= 3000, `fokus bez zmiany przez 3 s po dostarczeniu (${cut} ms): ${text}`).toBe(true);
  }
  // „Tylko odczyt” najnowszej wizyty: edycja punktu poprawką w miejscu, wynik po przeładowaniu widoku.
  let dialog = await openEdit(frame, 'fikc-karta-3');
  await fill(dialog, { masa: '33,4' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await raz('Zapisano zmiany punktu „Kontynuacja leczenia” (11 l. 3 mies., 1,0 mg/d). Wskaźniki przeliczone.');
  // Nowa wizyta: dwa punkty wsteczne („Zapisz i dodaj kolejny”) — status w oknie raz każdy, po zamknięciu okna T11 raz.
  await newVisitWithMeasurement(frame, id);
  await openTreatment(frame);
  dialog = await openRetro(frame);
  const done = dialog.locator('.vpt-ghp-done');
  await fill(dialog, { lata: '8', miesiace: '3', wzrost: '117,5', masa: '20,1', dawka: '0,5' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  const first = 'Dodano: Kontynuacja leczenia, 8 l. 3 mies. Wpisz kolejny punkt.';
  await expect(done).toHaveText(first);
  await fill(dialog, { lata: '8', miesiace: '6', wzrost: '119,0', masa: '20,6', dawka: '0,5' });
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  const second = 'Dodano: Kontynuacja leczenia, 8 l. 6 mies. Wpisz kolejny punkt.';
  await expect(done).toHaveText(second);
  await dialog.locator('.vpt-ghp-foot-close').click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await raz('Zapisano 2 punkty leczenia (ostatni: „Kontynuacja leczenia”, 8 l. 6 mies.). Wskaźniki przeliczone.');
  expect(await deliveries(frame, first), 'status w oknie raz').toHaveLength(1);
  expect(await deliveries(frame, second), 'drugi status w oknie raz').toHaveLength(1);
  // Ta sama wizyta: usunięcie punktu z potwierdzeniem — T10 raz.
  dialog = await openEdit(frame, 'fikc-karta-4');
  await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
  await dialog.getByRole('alertdialog', { name: 'Potwierdź usunięcie' }).getByRole('button', { name: 'Usuń punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await raz('Usunięto punkt „Kontynuacja leczenia” (12 l. 3 mies.). Wskaźniki przeliczone.');
});
