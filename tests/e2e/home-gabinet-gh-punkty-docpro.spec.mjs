// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA) w powłoce app.html: blok „Punkty leczenia” Karty pacjenta na Starcie
// i monitor punktów leczenia GH w DocPro pracują na tej samej liście punktów. Sprawdza oba kierunki w otwartej wizycie,
// „Tylko odczyt” (Karta pokazuje wersję z sejfu) oraz zmianę pacjenta w DocPro, gdy na Starcie jest otwarte okno punktu.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny. Wiek 13 lat i punkty poza miesiącami pomiarów fikstury.
import { expect, test } from '../support/test-czas.mjs';
import { naPelnymChromium } from '../support/pelny-chromium.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { ODRZUC_I_WCZYTAJ, PYTANIE_O_WIZYTE, modulZDecyzja, poWyborzeOsoby, showGhBlock } from '../support/gh-punkty-karta-r3.mjs';

const HEADER = '#vhomeGabinetHeader';
const NATIVE = '.vhome-native-patient-card';
const TREATMENT = `${NATIVE} [data-treatment-root]`;
const GH = `${TREATMENT} [data-treatment-module="gh-igf"]`;
const BLOCK = `${GH} .vpt-ghp`;
const DIALOG = '#vhomeGhPointDialog';
const PO_PRZEJSCIU_MS = 2600; // the target pane restores the shared state and the main session after a switch

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(Number(process.env.GHP_TIMEOUT || 300_000));

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const POINTS_A = [point('fikc-a-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-a-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-a-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-a-4', 'continue', 12, 3, 38, 149, 1.1)];
const POINTS_B = [point('fikc-b-1', 'start', 10, 2, 30, 138, 0.9), point('fikc-b-2', 'continue', 11, 2, 34, 144, 1.0)];
const IDS_A = POINTS_A.map(p => p.id), IDS_B = POINTS_B.map(p => p.id);

// GH point ids in every copy of one pane: the window list, the module store and the main session.
const kopie = frame => frame.evaluate(() => {
  const ids = list => (Array.isArray(list) ? list.map(p => p && p.id) : null);
  const P = window.VildaPersistence, session = P.readMainSession();
  return { okno: ids(window.ghTherapyPoints), modul: ids(P.readModuleJSON('GH_THERAPY_POINTS', null)), sesja: session ? ids(session.ghTherapyPoints) : null };
});
const snapshots = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.getPatient(patientId)).snapshots
  .map(row => ({ snapshotId: row.snapshotId, rev: row.rev, gh: (row.payload.ghTherapyPoints || []).map(p => p.id) })), id);
const visitRow = (frame, id, visitId) => frame.evaluate(async ({ patientId, visitId }) => {
  const row = (await window.VildaVault.getPatientVisits(patientId)).find(item => item.visitId === visitId);
  return row ? { rev: row.rev, gh: (row.payload.ghTherapyPoints || []).map(p => p.id) } : null;
}, { patientId: id, visitId });

// kanalPoprawki — R-01 (decyzja właściciela 2026-12-07): bez otwartej wizyty Karta nie zmienia punktów; kanał „poprawka” raty 3
// sprawdzamy na wariancie modułu z DECYZJE.zmianyPozaWizyta = true.
async function setup(page, { kanalPoprawki = false } = {}) {
  const modul = kanalPoprawki ? modulZDecyzja('zmianyPozaWizyta', 'true') : null;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!(url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol))) return route.abort();
    if (modul && url.pathname.endsWith('/vilda_gh_punkty_karta.js')) {
      return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: modul });
    }
    // 5a: fallback (nie continue) — trasa kontekstu ghDocProTrybEdycji oddaje pliki GH DocPro w trybie edycji; bez
    // przełącznika żądanie idzie do serwera jak dotąd.
    return route.fallback();
  });
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const a = fictionalPatient({ firstName: 'Punkty-Powloka', age: 13, height: 158, weight: 46 });
  a.ghTherapyPoints = POINTS_A;
  const b = fictionalPatient({ firstName: 'Druga-Powloka', sex: 'F', age: 11, height: 146, weight: 37 });
  b.ghTherapyPoints = POINTS_B;
  const ids = await fixture.frame.evaluate(async records => {
    const out = [];
    for (const record of records) out.push((await window.VildaVault.savePatient(record, { dedup: false })).patientId);
    return out;
  }, [a, b]);
  await openPatientOverview(fixture.frame, ids[0]);
  return { start: fixture.frame, idA: ids[0], idB: ids[1] };
}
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
async function measure(frame, height, weight) {
  await frame.locator('#weight').fill(weight); await frame.locator('#weight').dispatchEvent('change');
  await frame.locator('#height').fill(height); await frame.locator('#height').dispatchEvent('change');
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
}
async function openTreatment(frame) {
  const overview = frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true });
  // Back from DocPro without an open visit Start shows its launcher; the patient card button in the menu reopens the card.
  if (!await overview.isVisible()) await (await visibleChromeMenu(frame.page())).locator('[data-menu-patient-card]').click();
  await overview.click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await showGhBlock(frame); // zakładka „Punkty leczenia” karty GH (decyzje 2026-12-09)
}
async function professionalModule(docpro) {
  await readyForPatient(docpro);
  await docpro.waitForFunction(() => window.VildaInit?.isInitialized('app:professional-module')
    && window.VildaDocproStatePersistence?.isReady());
  const confirm = docpro.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await expect(docpro.locator('#professionalOverlay')).toBeHidden();
  await docpro.waitForFunction(() => typeof window.ghAddTherapyPoint === 'function' && Boolean(window.vildaGhIgfPersistApi), null, { timeout: 60_000 });
  await docpro.evaluate(() => { window.vildaGhIgfPersistApi.ensureMounted(); window.ghActivateTab?.('mon'); });
}
const monitorRows = docpro => docpro.locator('#ghTherapyTbody .edit-gh-pt-btn').evaluateAll(nodes => nodes.map(node => node.dataset.id));
// A continuation point added with the real DocPro monitor (its form: age, measurement, program, preparation).
async function addWithMonitor(docpro) {
  await docpro.evaluate(() => {
    for (const [id, value] of [['therProg', 'SNP'], ['therDrug', 'Omnitrope 10 mg']]) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  const before = await docpro.evaluate(() => (window.ghTherapyPoints || []).length);
  await docpro.evaluate(() => window.ghAddTherapyPoint('continue'));
  await expect.poll(() => docpro.evaluate(() => (window.ghTherapyPoints || []).length)).toBe(before + 1);
  return docpro.evaluate(() => String(window.ghTherapyPoints[window.ghTherapyPoints.length - 1].id));
}

test('Karta → DocPro w otwartej wizycie: punkt z okna Karty jest w trzech kopiach DocPro i w tabeli monitora', async ({ page }) => {
  const { start, idA } = await setup(page);
  await openVisitAnalysis(start, 'new');
  await measure(start, '160.4', '47.6');
  const visitId = await start.evaluate(id => window.VildaHomeEncounter.state(id).visitId, idA);
  await openTreatment(start);
  await start.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = start.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect.poll(async () => (await visitRow(start, idA, visitId))?.gh.length ?? 0, { timeout: 20_000 }).toBe(5);
  const newId = (await visitRow(start, idA, visitId)).gh[4];
  await expect(start.locator(`${BLOCK} .vpt-ghp-status`)).toContainText('Zapisano punkt „Kontynuacja leczenia”');
  await expect.poll(() => kopie(start)).toEqual({ okno: [...IDS_A, newId], modul: [...IDS_A, newId], sesja: [...IDS_A, newId] });

  const docpro = await go(page, 'DocPro');
  await professionalModule(docpro);
  await expect.poll(() => kopie(docpro), { timeout: 10_000 }).toEqual({ okno: [...IDS_A, newId], modul: [...IDS_A, newId], sesja: [...IDS_A, newId] });
  await expect.poll(() => monitorRows(docpro)).toEqual(expect.arrayContaining([...IDS_A, newId]));
  expect(await monitorRows(docpro)).toHaveLength(5);
  // Back on Start nothing is lost and the visit stays saved.
  const back = await go(page, 'Start');
  await expect.poll(() => kopie(back)).toEqual({ okno: [...IDS_A, newId], modul: [...IDS_A, newId], sesja: [...IDS_A, newId] });
  expect(await back.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).not.toBe('dirty');
});

// 5a (E5 3–4): GH w DocPro tylko do odczytu — monitor nie dodaje punktu (ghAddTherapyPoint nic nie zmienia). Ten test dodaje punkt
// monitorem DocPro (droga cofnięcia 5a do etapu 5b), a sprawdza listę roboczą i blok Karty, więc biegnie w trybie edycji
// DocPro (tests/support/gh-docpro-tryb.mjs); tryb tylko do odczytu sprawdza gh-docpro-tylko-odczyt.spec.mjs.
test.describe('punkt dodany monitorem DocPro w trybie edycji (droga cofnięcia 5a)', () => {
  test.use({ ghDocProTrybEdycji: true });

  test('DocPro → Karta: punkt dodany monitorem w otwartej wizycie jest na liście roboczej Karty (zajęty miesiąc); w „Tylko odczyt” Karta pokazuje wersję z sejfu', async ({ page }) => {
    const { idA } = await setup(page);
    // „Tylko odczyt” first: the Karta shows the saved version; the store differs on purpose.
    let docpro = await go(page, 'DocPro');
    await professionalModule(docpro);
    const readOnlyId = await addWithMonitor(docpro);
    let back = await go(page, 'Start');
    await expect.poll(() => kopie(back), { timeout: 10_000 }).toEqual({ okno: [...IDS_A, readOnlyId], modul: [...IDS_A, readOnlyId], sesja: [...IDS_A, readOnlyId] });
    expect(await back.evaluate(id => window.VildaHomeEncounter.state(id).mode, idA)).toBe('browse');
    await openTreatment(back);
    await expect(back.locator(BLOCK)).toHaveAttribute('data-gh-points', 'odczyt');
    await expect(back.locator(`${BLOCK} .vpt-ghp-meta`)).toContainText('4 punkty leczenia · najnowsze na górze');
    await expect(back.locator(`${GH} .vpt-heading .vpt-meta`)).toHaveText('Program lekowy SNP · od 9 l. 3 mies. · 4 punkty leczenia');
    await back.locator(BLOCK).getByRole('button', { name: 'Pokaż wszystkie 4 punkty leczenia' }).click();
    expect(await back.locator(`${BLOCK} tbody tr`).evaluateAll(rows => rows.map(row => row.dataset.ghPointId))).not.toContain(readOnlyId);
    expect((await snapshots(back, idA)).flatMap(row => row.gh)).not.toContain(readOnlyId);

    // Open visit: the working list is the one the visit will save.
    await openVisitAnalysis(back, 'new');
    await measure(back, '160.4', '47.6');
    docpro = await go(page, 'DocPro');
    await professionalModule(docpro);
    const working = await docpro.evaluate(() => window.ghTherapyPoints.map(p => p.id));
    const docproId = await addWithMonitor(docpro);
    const expected = [...working, docproId];
    back = await go(page, 'Start');
    await expect.poll(() => kopie(back), { timeout: 10_000 }).toEqual({ okno: expected, modul: expected, sesja: expected });
    await openTreatment(back);
    const block = back.locator(BLOCK);
    await expect(block).toHaveAttribute('data-gh-points', 'wizyta');
    // Zakładka „Punkty leczenia”: „N punktów leczenia · najnowsze na górze” (odmiana z modelu bloku).
    const ile = await back.evaluate(n => window.VildaGhPunktyKarta.model.punktyLeczenia(n), expected.length);
    await expect(block.locator('.vpt-ghp-meta')).toContainText(`${ile} · najnowsze na górze`);
    await expect(block.locator('tbody tr').first()).toHaveAttribute('data-gh-point-id', docproId);
    await expect(block.locator('tbody tr.is-this-visit')).toHaveAttribute('data-gh-point-id', docproId);
    await expect(block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toBeDisabled();
    await expect(block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toHaveAccessibleDescription('Ta wizyta ma już punkt leczenia — popraw go przez „Edytuj”.');
  });
});

test('powłoka: lekarz zaraz po „Zapisz punkt” pisze w wyszukiwarce nagłówka — blok nie zabiera fokusu do ramki Startu, żaden znak nie ginie', async ({ page }) => {
  const { start, idA } = await setup(page);
  await openVisitAnalysis(start, 'new');
  await measure(start, '160.4', '47.6');
  const visitId = await start.evaluate(id => window.VildaHomeEncounter.state(id).visitId, idA);
  await openTreatment(start);
  await start.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = start.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(start.locator(DIALOG)).toHaveCount(0);
  // Focus leaves the Start frame for the shell while the visit is saved and the card rebuilds.
  await page.locator('#vildaHeaderSearchBtn').click();
  const search = page.locator('input.vgs-query');
  await expect(search).toBeFocused();
  const shellFocus = () => page.evaluate(() => document.activeElement?.matches('input.vgs-query') === true);
  const typed = 'kontrola-fikcyjna';
  const since = Date.now();
  for (const character of typed) {
    await page.keyboard.type(character);
    await page.waitForTimeout(200);
    expect(await shellFocus(), `fokus w powłoce po „${character}”`).toBe(true);
  }
  while (Date.now() - since < 8000) {
    await page.waitForTimeout(250);
    expect(await shellFocus(), 'fokus zostaje w powłoce przez 8 s').toBe(true);
    expect(await start.evaluate(() => document.hasFocus()), 'ramka Startu bez fokusu').toBe(false);
  }
  await expect(search).toHaveValue(typed);
  // The visit is saved and the receipt stands in the block (announced through its region, not by focus).
  expect((await visitRow(start, idA, visitId))?.gh).toHaveLength(5);
  await expect(start.locator(`${BLOCK} .vpt-ghp-status`)).toContainText('Zapisano punkt „Kontynuacja leczenia”');
});

// The whole browser window loses focus (another window in front) — not the same as focus in the shell: the block keeps the
// focus in the Start frame and the receipt reaches the screen reader once, after the return. Real window focus: Playwright's
// focus emulation off (CDP, Chromium only). Delivery = focusin with the text in the frame, or a change of a visible live
// region of the frame while the browser window has focus.
test('powłoka: okno przeglądarki w tle zaraz po „Zapisz punkt” — po powrocie fokus w bloku ramki Startu, wynik zapisu dociera raz', async ({ playwright, browserName, launchOptions, baseURL, chwila }) => {
  test.skip(browserName !== 'chromium', 'prawdziwy fokus okna (emulacja fokusu wyłączona przez CDP) jest tylko w Chromium');
  // Prawdziwy fokus okna — pełny Chromium także w CI (tests/support/pelny-chromium.mjs).
  await naPelnymChromium({ playwright, launchOptions, baseURL, chwila }, async page => {
    const { start, idA } = await setup(page);
    await openVisitAnalysis(start, 'new');
    await measure(start, '160.4', '47.6');
    const visitId = await start.evaluate(id => window.VildaHomeEncounter.state(id).visitId, idA);
    await openTreatment(start);
    await start.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
    const dialog = start.locator(DIALOG);
    await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await page.bringToFront();
    await expect.poll(() => start.evaluate(() => document.hasFocus())).toBe(true);
    await start.evaluate(() => {
      const LIVE = '[role="status"],[role="alert"]', log = window.__ghpDeliveries = [], known = new WeakSet(document.querySelectorAll(LIVE));
      document.addEventListener('focusin', event => log.push({ via: 'focus', text: (event.target.textContent || '').trim() }), true);
      new MutationObserver(records => {
        const changed = new Set();
        for (const record of records) {
          const node = record.target.nodeType === 1 ? record.target : record.target.parentElement, region = node && node.closest(LIVE);
          if (region && known.has(region) && region.getClientRects().length && window.top.document.hasFocus()) changed.add(region);
        }
        changed.forEach(region => log.push({ via: 'live', text: region.textContent.trim() }));
        document.querySelectorAll(LIVE).forEach(region => known.add(region));
      }).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
    });
    const receipts = async () => (await start.evaluate(() => window.__ghpDeliveries)).filter(entry => entry.text.includes('Zapisano punkt'));
    const focusInBlock = () => start.evaluate(() => !!document.activeElement?.closest('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vpt-ghp'));
    await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
    await expect(start.locator(DIALOG)).toHaveCount(0);
    const other = await page.context().newPage();
    try {
      await other.bringToFront();
      await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(false);
      await expect.poll(async () => (await visitRow(start, idA, visitId))?.gh.length ?? 0, { timeout: 20_000 }).toBe(5);
      await expect(start.locator(`${BLOCK} .vpt-ghp-status`)).toContainText('Zapisano punkt „Kontynuacja leczenia”');
      await page.waitForTimeout(4000);
      expect(await page.evaluate(() => document.hasFocus()), 'okno przez cały czas w tle').toBe(false);
      expect(await receipts(), 'w tle czytnik nic nie słyszy').toHaveLength(0);
    } finally {
      await page.bringToFront();
      await other.close();
    }
    await expect.poll(() => start.evaluate(() => document.hasFocus())).toBe(true);
    await expect.poll(async () => (await receipts()).length, { timeout: 5_000 }).toBe(1);
    expect(await focusInBlock(), 'po powrocie fokus w bloku ramki Startu').toBe(true);
    await page.waitForTimeout(2000);
    expect(await receipts(), 'wynik zapisu raz').toHaveLength(1);
  });
});

test('zmiana pacjenta w DocPro przy otwartym oknie Karty (K10a): blok A nigdy nie pokazuje punktów B, okno zamknięte bez zapisu, sejf A i B bez zmian', async ({ page }) => {
  const { start, idA, idB } = await setup(page);
  const beforeA = await snapshots(start, idA), beforeB = await snapshots(start, idB);
  await openVisitAnalysis(start, 'new');
  await measure(start, '160.4', '47.6');
  await openTreatment(start);
  await start.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = start.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
  // Record every point id shown in patient A's treatment view for as long as it stays in the document.
  await start.evaluate(() => {
    const root = document.querySelector('.vhome-native-patient-card [data-treatment-root]');
    const seen = window.__ghpSeenA = new Set();
    const sample = () => { if (root.isConnected) root.querySelectorAll('[data-gh-point-id]').forEach(row => seen.add(row.dataset.ghPointId)); };
    sample();
    new MutationObserver(sample).observe(root, { childList: true, subtree: true, attributes: true });
  });
  expect(await start.evaluate(() => [...window.__ghpSeenA])).toEqual(expect.arrayContaining(IDS_A.slice(1)));

  const docpro = await go(page, 'DocPro');
  await professionalModule(docpro);
  // The clinician opens patient B from DocPro. A's visit is open and unsaved, so DocPro asks once to end it
  // (P-WIZYTA-ZMIANA-PACJENTA: „Zakończ wizytę, zanim otworzysz innego pacjenta”, naming both patients) and the clinician
  // discards A's changes there.
  {
    await (await visibleChromeMenu(page)).getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
    const directory = docpro.locator('.vilda-patient-database');
    await expect(directory).toBeVisible();
    await directory.locator(`.pt-row[data-patient-id="${idB}"] .pt-row-open`).click();
    const guard = docpro.getByRole('dialog', { name: PYTANIE_O_WIZYTE });
    await expect(guard).toBeVisible({ timeout: 15_000 });
    await expect(guard).toContainText('Punkty-Powloka');
    await expect(guard).toContainText('Druga-Powloka');
    await guard.getByRole('button', { name: 'Odrzuć zmiany i przejdź', exact: true }).click();
    await expect(guard).toBeHidden();
  }
  const now = await shellFrame(page, 'Start');
  // Start takes the load over and stays on screen: the window closes without saving anything (its history entry is retired
  // in place, the shell does not go back to DocPro).
  await expect(now.locator(DIALOG)).toHaveCount(0);
  expect(await snapshots(now, idA)).toEqual(beforeA);
  // Start honours DocPro's answer and does not ask a second time (decyzja właściciela 2026-12-08, P-WIZYTA-ZMIANA-PACJENTA in
  // docs/clinical/ALGORITHMS.md): the discard answered in DocPro discards A's unsaved changes in Start too.
  // Waits for the real state: a question (answered, then reported) or B loaded on Start — no second selection in the directory.
  expect(await poWyborzeOsoby(page, idB, ODRZUC_I_WCZYTAJ)).toEqual([]);
  await expect.poll(() => now.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(idB);
  await expect(now.locator(DIALOG)).toHaveCount(0);
  const seen = await now.evaluate(() => [...window.__ghpSeenA]);
  expect(seen.filter(id => IDS_B.includes(id))).toEqual([]);
  // B's working list holds only B's points; nothing of A was written anywhere.
  await expect.poll(() => kopie(now)).toEqual({ okno: IDS_B, modul: IDS_B, sesja: IDS_B });
  expect(await snapshots(now, idA)).toEqual(beforeA);
  expect(await snapshots(now, idB)).toEqual(beforeB);
  // B's own card lists B's points only.
  await openTreatment(now);
  const rows = await now.locator(`${BLOCK} tbody tr`).evaluateAll(list => list.map(row => row.dataset.ghPointId));
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every(id => IDS_B.includes(id))).toBe(true);
});

// Lista robocza niezgodna z dokumentem (powłoka): okno odmawia zapisu, blok nie dodaje punktu, sejf bez zmian.
test('lista robocza niezgodna z dokumentem (druga ramka powłoki): okno odmawia zapisu, blok nie dodaje punktu, sejf A i B bez zmian', async ({ page }) => {
  const { start, idA, idB } = await setup(page);
  const beforeB = await snapshots(start, idB);
  await openVisitAnalysis(start, 'new');
  await measure(start, '160.4', '47.6');
  const visitId = await start.evaluate(id => window.VildaHomeEncounter.state(id).visitId, idA);
  await professionalModule(await go(page, 'DocPro'));
  const back = await go(page, 'Start');
  await openTreatment(back);
  await back.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = back.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.evaluate(list => sessionStorage.setItem('ghTherapyPoints', JSON.stringify(list)), POINTS_B);
  expect(await back.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(idA);
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.');
  expect(await kopie(back)).toEqual({ okno: IDS_A, modul: IDS_B, sesja: IDS_A });
  await dialog.getByRole('button', { name: 'Zamknij' }).click();
  if (await back.locator(DIALOG).count()) await back.locator(DIALOG).getByRole('button', { name: 'Zamknij' }).click();
  await expect(back.locator(DIALOG)).toHaveCount(0);
  await back.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:therapy-points-changed', { detail: { source: 'gh' } })));
  const block = back.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points-state', '6');
  await expect(block.locator('.vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip')).toHaveText('Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.');
  await expect(block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' })).toBeDisabled();
  await expect(back.locator(`${GH} .vpt-heading .vpt-meta`)).toHaveText('Program lekowy SNP · od 9 l. 3 mies. · 4 punkty leczenia');
  const rows = await block.locator('tbody tr').evaluateAll(list => list.map(row => row.dataset.ghPointId));
  expect(rows.filter(id => IDS_B.includes(id))).toEqual([]);
  // Nothing was saved.
  expect(await visitRow(back, idA, visitId)).toBeNull();
  const savedA = await back.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId))
    .flatMap(row => (row.payload.ghTherapyPoints || []).map(p => p.id)), idA);
  expect(savedA.filter(id => IDS_B.includes(id))).toEqual([]);
  expect(await snapshots(back, idB)).toEqual(beforeB);
});

// ---- Rata 3, kanał „poprawka” („Tylko odczyt” najnowszej wizyty): zmiana pacjenta w trakcie łańcucha poprawek i w trakcie
// przeładowania widoku (projekt raty 3, 8.1 G1–G8). Dwie fikcyjne osoby; wybór drugiej w bazie pacjentów z DocPro.

// Wstrzymanie wywołania metody sejfu w ramce Startu (tylko wywołania z pliku `plik`), do zwolnienia.
const wstrzymaj = (frame, metoda, plik) => frame.evaluate(({ metoda, plik }) => {
  const vault = window.VildaVault, original = vault[metoda];
  let zwolnij; const brama = new Promise(resolve => { zwolnij = resolve; });
  window.__ghpWstrzymanie = { zatrzymane: 0, zwolnij: () => { vault[metoda] = original; zwolnij(); } };
  vault[metoda] = function (...args) {
    if (!new RegExp(plik.replace('.', '\\.')).test(new Error().stack || '')) return original.apply(vault, args);
    window.__ghpWstrzymanie.zatrzymane += 1;
    vault[metoda] = original;
    return brama.then(() => original.apply(vault, args));
  };
}, { metoda, plik });
const zatrzymane = frame => frame.evaluate(() => window.__ghpWstrzymanie.zatrzymane);
const zwolnij = frame => frame.evaluate(() => window.__ghpWstrzymanie.zwolnij());
async function retroFill(start, values) {
  const dialog = start.locator(DIALOG);
  await dialog.getByLabel('Wiek: lata', { exact: true }).fill(values[0]);
  await dialog.getByLabel('miesiące', { exact: true }).fill(values[1]);
  await dialog.getByLabel('Wzrost (cm)', { exact: true }).fill(values[2]);
  await dialog.getByLabel('Masa (kg)', { exact: true }).fill(values[3]);
  await dialog.locator('[data-gh-field="podawana"]').fill(values[4]);
}
// „Baza pacjentów” z menu przy otwartym DocPro (bez zmian w DocPro: baza otwiera się na Starcie, jeśli Start odda widok).
async function directoryFromDocpro(page) {
  const docpro = await go(page, 'DocPro');
  await professionalModule(docpro);
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  return docpro;
}
// Ramka z widocznym wierszem osoby w bazie pacjentów (DocPro albo Start) albo null.
async function directoryRow(page, target) {
  for (const candidate of page.frames()) {
    if (await candidate.locator(`.pt-row[data-patient-id="${target}"] .pt-row-open`).isVisible().catch(() => false)) return candidate;
  }
  return null;
}
// Wybór drugiej osoby w bazie pacjentów z DocPro (pytanie o niezapisane dane — odrzucenie, gdy się pojawi).
async function chooseInDocpro(page, target) {
  const docpro = await directoryFromDocpro(page);
  // Baza pacjentów otwiera się w ramce, która ją obsługuje (DocPro albo Start) — wiersz osoby szukany we wszystkich ramkach.
  let owner = null;
  await expect.poll(async () => !!(owner = await directoryRow(page, target)), { timeout: 15_000 }).toBe(true);
  await owner.locator(`.pt-row[data-patient-id="${target}"] .pt-row-open`).click();
  for (const candidate of page.frames()) {
    const guard = candidate.getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem/ });
    if (await guard.isVisible().catch(() => false)) await guard.getByRole('button', { name: /^Odrzuć/ }).click();
  }
  return docpro;
}
const currentPatient = frame => frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
const latestRow = (frame, id) => frame.evaluate(async patientId => {
  const rows = await window.VildaVault.getPatientVisits(patientId), row = window.VildaHomeVisitComparisonModel.latest(patientId, rows);
  return { count: rows.length, snapshotId: row.snapshotId, rev: row.rev, gh: (row.payload.ghTherapyPoints || []).map(p => [p.id.startsWith('fikc-') ? p.id : 'nowy', p.ageYears, p.ageMonths]) };
}, id);

test('zmiana pacjenta w trakcie łańcucha poprawek („Tylko odczyt”): baza pacjentów z DocPro w czasie zapisu poprawki', async ({ page }) => {
  const { start, idA, idB } = await setup(page, { kanalPoprawki: true });
  const beforeA = await latestRow(start, idA), beforeB = await snapshots(start, idB);
  await openTreatment(start);
  await start.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' }).click();
  const dialog = start.locator(DIALOG), done = dialog.locator('.vpt-ghp-done');
  await expect(dialog).toHaveAttribute('data-gh-point-channel', 'poprawka');
  await retroFill(start, ['8', '3', '117,5', '20,1', '0,5']);
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(done).toHaveText('Zapisano: Kontynuacja leczenia, 8 l. 3 mies. Wpisz kolejny punkt.');
  const afterFirst = await latestRow(start, idA);
  expect(afterFirst).toMatchObject({ count: beforeA.count, snapshotId: beforeA.snapshotId, rev: beforeA.rev + 1 });
  expect(afterFirst.gh).toEqual([...beforeA.gh, ['nowy', 8, 3]]);
  // Druga poprawka wstrzymana w drodze do sejfu. Lekarz otwiera bazę pacjentów z DocPro: Start przy przejściu odtwarza
  // wspólny stan i Karta przebudowuje się od nowa — okno znika, a wstrzymany zapis po zwolnieniu odrzuca sejf (tożsamość okna
  // nieaktualna). Bez przeładowania widoku poza Kartą; wynik (niezapisana poprawka) czeka w bloku
  // (home-gabinet-gh-punkty-powloka.spec.mjs), po zmianie pacjenta — bez wyniku.
  await wstrzymaj(start, 'updateSnapshotPayload', 'vilda_gh_punkty_karta.js');
  await retroFill(start, ['8', '6', '119,0', '20,6', '0,5']);
  await dialog.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect.poll(() => zatrzymane(start)).toBe(1);
  await directoryFromDocpro(page);
  await expect(start.locator(DIALOG)).toHaveCount(0, { timeout: 15_000 });
  await zwolnij(start);
  await page.waitForTimeout(2_000);
  expect(await latestRow(start, idA), 'wstrzymana poprawka nie trafiła do sejfu').toEqual(afterFirst);
  expect(await snapshots(start, idB)).toEqual(beforeB);
  expect(await currentPatient(start)).toBe(idA);
  // Wybór drugiej osoby w bazie pacjentów.
  let owner = await directoryRow(page, idB);
  if (owner) await openPatientOverview(owner, idB, { directoryAlreadyOpen: true });
  else await openPatientOverview(await shellFrame(page, 'Start'), idB);
  let now = await shellFrame(page, 'Start');
  await expect.poll(() => currentPatient(now)).toBe(idB);
  await page.waitForTimeout(3_000);
  now = await shellFrame(page, 'Start');
  expect(await currentPatient(now), 'Karta nie wraca do pierwszej osoby').toBe(idB);
  expect(await now.evaluate(id => window.VildaHomeEncounter.state(id).visitId, idA)).toBeNull();
  await openTreatment(now);
  const rows = await now.locator(`${BLOCK} tbody tr`).evaluateAll(list => list.map(row => row.dataset.ghPointId));
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every(id => IDS_B.includes(id))).toBe(true);
  await expect(now.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('');
  await expect.poll(() => kopie(now)).toEqual({ okno: IDS_B, modul: IDS_B, sesja: IDS_B });
  expect(await latestRow(now, idA)).toEqual(afterFirst);
  expect(await snapshots(now, idB)).toEqual(beforeB);
});

test('zmiana pacjenta w trakcie przeładowania widoku po poprawce', async ({ page }) => {
  const { start, idA, idB } = await setup(page, { kanalPoprawki: true });
  const beforeA = await latestRow(start, idA), beforeB = await snapshots(start, idB);
  await openTreatment(start);
  await start.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' }).click();
  const dialog = start.locator(DIALOG);
  await retroFill(start, ['8', '3', '117,5', '20,1', '0,5']);
  // Wczytanie wizyty przez VildaHomeEncounter (przeładowanie po zamknięciu okna) wstrzymane.
  await wstrzymaj(start, 'getPatientVisits', 'vilda_home_encounter.js');
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(start.locator(DIALOG)).toHaveCount(0);
  await expect.poll(() => zatrzymane(start), { timeout: 15_000 }).toBe(1);
  const afterA = await latestRow(start, idA);
  expect(afterA).toMatchObject({ snapshotId: beforeA.snapshotId, rev: beforeA.rev + 1 });
  expect(afterA.gh).toEqual([...beforeA.gh, ['nowy', 8, 3]]);
  expect(await start.evaluate(id => window.VildaHomeEncounter.state(id).busy, idA)).toBe(true);
  // Baza pacjentów z DocPro otwiera się na Starcie; wybór drugiej osoby w czasie wczytywania wizyty przepada (C1 p. 7).
  await chooseInDocpro(page, idB);
  let now = await shellFrame(page, 'Start');
  await zwolnij(now);
  await page.waitForTimeout(2_000);
  // Przeładowanie porzucone (lekarz opuścił Kartę pierwszej osoby): baza pacjentów zostaje, Karta pierwszej osoby nie wraca.
  const owner = await directoryRow(page, idB);
  expect(owner, 'baza pacjentów nadal otwarta po porzuconym przeładowaniu').not.toBeNull();
  await expect(now.locator('.vhome-gabinet-message')).toHaveText('');
  if (await currentPatient(now) !== idB) await openPatientOverview(owner, idB, { directoryAlreadyOpen: true });
  await expect.poll(() => currentPatient(now)).toBe(idB);
  await page.waitForTimeout(2_000);
  expect(await now.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId')), 'Karta nie wraca do pierwszej osoby').toBe(idB);
  expect(await now.evaluate(id => window.VildaHomeEncounter.state(id).visitId, idA)).toBeNull();
  await openTreatment(now);
  await expect(now.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('');
  const rows = await now.locator(`${BLOCK} tbody tr`).evaluateAll(list => list.map(row => row.dataset.ghPointId));
  expect(rows.every(id => IDS_B.includes(id))).toBe(true);
  await expect.poll(() => kopie(now)).toEqual({ okno: IDS_B, modul: IDS_B, sesja: IDS_B });
  expect(await latestRow(now, idA)).toEqual(afterA);
  expect(await snapshots(now, idB)).toEqual(beforeB);
});
