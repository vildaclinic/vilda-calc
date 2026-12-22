import { expect, test } from '@playwright/test';
import { loadPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { prepareGabinet, showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { closePatientDocuments, copyPatientDescription, DOCUMENTS_BUTTON, DOCUMENTS_DIALOG } from '../support/patient-documents-ui.mjs';

test.use({ actionTimeout: 15_000, reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(180_000);

async function begin(page) {
  const { frame, ids } = await prepareGabinet(page);
  await loadPatient(frame, ids.a, 'restore');
  await expect(frame.locator('#weight')).toHaveValue('46');
  await frame.waitForFunction(id => {
    const draft = window.VildaPersistence.readMainSession();
    return draft?.visit?.patientId === id && draft.user.weight === 46 &&
      window.VildaSaveStatusIndicator.getCurrentDecision().ready &&
      !window.VildaDataImportExport.isMainSessionAutosavePaused();
  }, ids.a);
  const records = owner => owner.evaluate(async ids => ({
    a: await window.VildaVault.getPatientVisits(ids.a),
    b: await window.VildaVault.getPatientVisits(ids.b),
  }), ids);
  return { frame, ids, records, before: await records(frame), menu: await visibleChromeMenu(page) };
}

// Only the browser's main draft write fails. The shared fields, selected
// chart, real encrypted vault and all reads remain available.
async function refuseDraft(frame) {
  await frame.evaluate(() => {
    const set = Storage.prototype.setItem;
    window.__refusedDraftWrites = 0;
    window.__resumeDraftWrites = () => { Storage.prototype.setItem = set; };
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage && key === 'vildaMainSessionV1') {
        window.__refusedDraftWrites++;
        throw new DOMException('Fictional draft storage limit', 'QuotaExceededError');
      }
      return set.call(this, key, value);
    };
  });
}
const resumeDraft = frame => frame.evaluate(() => window.__resumeDraftWrites());
const draft = frame => frame.evaluate(() => window.VildaPersistence.readMainSession());

async function reloadAfterInterruptedSwitch(page) {
  const { frame, ids, before, records, menu } = await begin(page);
  await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  const target = frame.locator(`.pt-row[data-patient-id="${ids.b}"] .pt-row-open`);
  await expect(target).toBeVisible();
  await refuseDraft(frame);
  await target.click();
  await frame.getByRole('button', { name: 'Zakończ wizytę i przejdź', exact: true }).click();
  await frame.waitForFunction(id => window.__refusedDraftWrites > 0 &&
    sessionStorage.getItem('vildaCurrentPatientId') === id &&
    !window.VildaDataImportExport.getPatientLoadPresentation(), ids.b);
  const preserved = await draft(frame);
  expect(preserved).toMatchObject({ visit: { patientId: ids.a }, user: { firstName: 'Antoni', weight: 46 } });
  await resumeDraft(frame);
  await page.keyboard.press('Escape');
  page.once('dialog', async dialog => {
    expect(dialog.type()).toBe('beforeunload');
    await dialog.accept();
  });
  await page.reload({ waitUntil: 'load' });
  const start = await shellFrame(page);
  await start.waitForFunction(() => window.VildaVault.isUnlocked() && window.VildaAuthUI?.isBootReady());
  // F5 tworzy nowe dokumenty. Szkic konta PRO jest rozpatrywany dopiero po
  // potwierdzeniu planu w tym dokumencie (P-PRO-HISTORY, #1362).
  await useSavedFixturePlan(page, start);
  const restore = await start.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  expect(restore).toMatchObject({ ready: false, reason: 'main-session-owner-conflict' });
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.b);
  await expect(menu.locator('.chrome-menu-patient')).toContainText('Beata');
  await expect(start.locator('#firstName')).toHaveValue('Beata');
  await expect(start.locator('#height')).toHaveValue('');
  const weight = start.locator('#weight');
  await expect(weight).toHaveValue('');
  // Z potwierdzonym planem PRO Start po F5 pokazuje kartę B tylko do odczytu na ekranie
  // „Rozpocznij pracę”. W Analizie tej karty formularz B jest zablokowany do edycji.
  if (!await weight.isVisible()) {
    await start.getByRole('region', { name: /^Otwarta karta / })
      .getByRole('button', { name: 'Otwórz kartę', exact: true }).click();
    await showRestoredAnalysis(start);
  }
  await expect(weight).not.toBeEditable();
  return { start, ids, before, records, menu, preserved, weight };
}

// Lekarz nie wpisze pomiaru w zablokowany formularz. Spóźnioną edycję starego formularza
// symulujemy jak w teście korekty tej samej wizyty po F5 (wartość i zdarzenia pola).
const staleInput = (frame, values) => frame.evaluate(fields => {
  Object.entries(fields).forEach(([id, value]) => {
    const field = document.getElementById(id);
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  });
}, values);

test('po odmowie zapisu podczas zmiany A → B i F5 formularz B nie przejmuje szkicu A', async ({ page }) => {
  const { start, ids, before, records, menu, preserved, weight } = await reloadAfterInterruptedSwitch(page);
  await staleInput(start, { weight: '57' });
  // Karta B jest tu w trybie przeglądania, więc sama odmowa zapisu nie wskazuje przyczyny.
  // Wiążemy ją z niezgodnym szkicem A, jak w teście Dokumentów.
  expect(await start.evaluate(() => window.VildaDataImportExport.getSaveReadiness().reason)).toBe('main-session-owner-conflict');
  await expect(menu.locator('#saveDataBtnSidebar')).toBeDisabled();
  const receipt = await start.evaluate(() => window.VildaDataImportExport.saveUserDataWithReceipt());
  expect(receipt.saved).toBe(false);
  await expect(start.getByText('Który to pacjent?', { exact: true })).toBeHidden();
  expect(await draft(start)).toEqual(preserved);
  expect(await records(start)).toEqual(before);

  await readyForPatient(start);
  await loadPatient(start, ids.b, 'restore');
  await expect(weight).toHaveValue('41');
  await expect(start.locator('#firstName')).toHaveValue('Beata');
  await expect.poll(() => draft(start)).toMatchObject({ visit: { patientId: ids.b }, user: { weight: 41 } });
  expect(await start.evaluate(() => window.VildaDataImportExport.getSaveReadiness().ready)).toBe(true);
  expect(await records(start)).toEqual(before);
});

test('Dokumenty po F5 blokują niezgodny szkic A i po wczytaniu wizyty B kopiują pomiar B', async ({ page }) => {
  await page.addInitScript(() => {
    window.__documentCopies = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText(text) { window.__documentCopies.push(text); return Promise.resolve(); },
    } });
  });
  const { start, ids, before, records, menu, preserved, weight } = await reloadAfterInterruptedSwitch(page);
  await staleInput(start, { height: '151', weight: '57' });
  expect(await start.evaluate(() => window.VildaDataImportExport.getSaveReadiness().reason)).toBe('main-session-owner-conflict');
  await expect(menu.locator(DOCUMENTS_BUTTON)).toBeDisabled();
  expect(await start.evaluate(() => window.VildaPatientDocuments.open())).toBe(false);
  await expect(page.locator(DOCUMENTS_DIALOG)).toHaveCount(0);
  expect(await draft(start)).toEqual(preserved);
  expect(await records(start)).toEqual(before);

  await readyForPatient(start);
  await loadPatient(start, ids.b, 'restore');
  await expect(weight).toHaveValue('41');
  await expect(start.locator('#firstName')).toHaveValue('Beata');
  await copyPatientDescription(page);
  await expect.poll(() => start.evaluate(() => window.__documentCopies.at(-1))).toMatch(/\b41(?:[,.]0)?\s*kg\b/);
  await closePatientDocuments(page);
  expect(await draft(start)).toMatchObject({ visit: { patientId: ids.b, visitId: before.b[0].visitId }, user: { weight: 41 } });
  expect(await records(start)).toEqual(before);
});

test('po F5 z niezgodnym szkicem A nie można dopisać wyników do B w Lab i Klirensie', async ({page}) => {
  const {start, ids, records, before, preserved} = await reloadAfterInterruptedSwitch(page);
  const results = owner => owner.evaluate(async ids => Promise.all([ids.a, ids.b].map(async id =>
    (await window.VildaVault.listPatientNotesForPatient(id)).filter(note => note.labResult))), ids);
  const initial = await results(start);
  await page.evaluate(() => window.VildaShell.navigate('lab'));
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  // Każdy nowy dokument panelu potwierdza plan konta. Bez tego odmowa wynika
  // z nierozstrzygniętego planu, a nie z niezgodnego szkicu A.
  await useSavedFixturePlan(lab);
  expect(await lab.evaluate(id => window.VildaLabVisitBinding.capture(id).isReady(), ids.b)).toBe(false);
  await page.evaluate(() => window.VildaShell.navigate('klirens'));
  const renal = await shellFrame(page, 'Kalkulator klirensu');
  await renal.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await useSavedFixturePlan(renal);
  const attempt = await renal.evaluate(async id => {
    await window.VildaDataImportExport.whenInitialMainSessionRestoreSettled();
    const api = window.ClcrVisitSave;
    return api.saveActiveResultToCard({patientId:id, clinicalDateISO:'2026-10-26', datapoints:[api.mapDatapoint('egfr', 95)]});
  }, ids.b);
  expect(attempt).toMatchObject({ok:false, saved:0});
  expect(await draft(renal)).toEqual(preserved);
  expect(await results(renal)).toEqual(initial);
  expect(await records(renal)).toEqual(before);
});

test('odmowa zapisu zatrzymuje przejście do DocPro, po ponowieniu przechodzi bieżący pomiar', async ({ page }) => {
  const { frame, ids, before, records, menu } = await begin(page);
  await refuseDraft(frame);
  const weight = frame.locator('#weight');
  await weight.fill('54');
  await weight.blur();
  await frame.waitForFunction(() => window.__refusedDraftWrites > 0);
  const docpro = menu.locator('a[href="docpro.html"]');
  await docpro.click();
  await expect(page).toHaveURL(/#\/start$/);
  await expect(weight).toBeVisible();
  await expect(weight).toHaveValue('54');
  expect(await draft(frame)).toMatchObject({ visit: { patientId: ids.a }, user: { weight: 46 } });
  expect(await records(frame)).toEqual(before);
  await resumeDraft(frame);
  await docpro.click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const panel = await shellFrame(page, 'DocPro');
  // Nowy dokument DocPro przejmuje szkic PRO dopiero po potwierdzeniu planu (#1362).
  await useSavedFixturePlan(panel);
  await expect(panel.locator('#weight')).toHaveValue('54', { timeout: 15_000 });
  expect(await draft(panel)).toMatchObject({ visit: { patientId: ids.a }, user: { weight: 54 } });
  expect(await records(panel)).toEqual(before);
});

for (const interruption of ['odmowa zapisu', 'stara kopia', 'wznowiony zapis']) {
  test(`korekta tej samej wizyty po F5 — ${interruption}`, async ({ page }) => {
    const { frame, ids, before, records, menu } = await begin(page);
    const old = await draft(frame);
    const { visitId, snapshotId, rev } = before.a[0];
    const state = owner => owner.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
    const save = menu.locator('#saveDataBtnSidebar');
    if (interruption !== 'stara kopia') await refuseDraft(frame);
    await frame.locator('#weight').fill('54');
    await frame.locator('#weight').blur();
    if (interruption !== 'stara kopia') await frame.waitForFunction(() => window.__refusedDraftWrites > 0);
    await save.click();
    await expect.poll(() => state(frame), { timeout: 30_000 }).toMatchObject({ visitId, revision: rev + 1, busy: false });
    const updated = await records(frame);
    expect(updated.a).toMatchObject([{ visitId, snapshotId, rev: rev + 1, payload: { user: { weight: 54, height: 158 } } }]);
    expect(updated.a[0].payload).not.toHaveProperty('_vildaVisitDraft');
    expect(updated.b).toEqual(before.b);
    if (interruption === 'stara kopia') {
      // Only replace the form buffer. Its patient and visit identifiers agree
      // with the new encrypted encounter and the **current** vault revision.
      await frame.evaluate(previous => window.VildaPersistence.writeMainSession(previous), old);
      await refuseDraft(frame);
    }
    expect(await draft(frame)).toMatchObject({ visit: { visitId }, user: { weight: 46 } });
    if (interruption === 'wznowiony zapis') await resumeDraft(frame);
    page.once('dialog', dialog => dialog.accept());
    await page.reload({ waitUntil: 'load' });
    const start = await shellFrame(page);
    await start.waitForFunction(() => window.VildaVault.isUnlocked() && window.VildaAuthUI?.isBootReady());
    const recovered = interruption === 'wznowiony zapis';
    // Od #1362 szkic konta PRO jest odtwarzany dopiero po potwierdzeniu planu
    // w nowym dokumencie (P-PRO-HISTORY), więc plan potwierdzamy przed odczytem stanu.
    await useSavedFixturePlan(page, start);
    await start.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
    await expect.poll(() => state(start), { timeout: 30_000 }).toMatchObject({ busy: false });
    expect(await state(start)).toMatchObject(recovered
      ? { visitId, mode: 'edit', revision: rev + 1 } : { mode: 'browse', requiresLatest: true });
    expect(await start.evaluate(id => window.VildaHomeEncounter.canSave(id), ids.a)).toBe(recovered);
    await expect(start.locator('#weight')).toHaveValue(recovered ? '54' : '46');
    expect(await records(start)).toEqual(updated);
    if (!recovered) {
      // Stary szkic (waga 46) jest już w formularzu, w trybie przeglądania z wymogiem
      // najnowszej wersji. Stara edycja nie przejdzie ogólną ścieżką zapisu samodzielnego
      // kalkulatora ani, po zmianie pola, zapisem Gabinetu.
      expect((await start.evaluate(() => window.VildaDataImportExport.saveUserDataWithReceipt())).saved).toBe(false);
      expect(await records(start)).toEqual(updated);
      await start.evaluate(() => {
        const height = document.getElementById('height');
        height.value = '162';
        height.dispatchEvent(new Event('input',{bubbles:true}));
      });
      expect((await start.evaluate(() => window.VildaDataImportExport.saveUserDataWithReceipt())).saved).toBe(false);
      expect(await records(start)).toEqual(updated);
      await loadPatient(start, ids.a, 'restore');
      await expect(start.locator('#weight')).toHaveValue('54');
      await expect(start.locator('#height')).toHaveValue('158');
      expect(await state(start)).toMatchObject({ visitId, mode: 'edit', revision: rev + 1 });
      expect(await records(start)).toEqual(updated);
    }

    if (!await start.locator('#height').isVisible()) await showRestoredAnalysis(start);
    await start.locator('#height').fill('162');
    await start.locator('#height').blur();
    await (await visibleChromeMenu(page)).locator('#saveDataBtnSidebar').click();
    await expect.poll(() => state(start), { timeout: 30_000 }).toMatchObject({ visitId, revision: rev + 2, busy: false });
    const final = await records(start);
    expect(final.a).toMatchObject([{ visitId, snapshotId, rev: rev + 2, payload: { user: { weight: 54, height: 162 } } }]);
    expect(final.b).toEqual(before.b);
  });
}

async function checkForm(frame, stage, expected) {
  const snapshot = () => frame.evaluate(() => {
    const status = window.VildaSaveStatusIndicator;
    const {state, ready} = status.getCurrentDecision();
    return {state, ready, status:status.getState(),
      refHasMarker:!!JSON.parse(status._readPersistedRef()?.fp || 'null')?.core?._vildaVisitDraft,
      canonicalHasMarker:!!JSON.parse(status._computeCanonicalFingerprint())?.core?._vildaVisitDraft,
      draftHasMarker:!!window.VildaPersistence.readMainSession()?._vildaVisitDraft};
  });
  await expect.poll(snapshot, {timeout: 15_000, message: stage}).toEqual({state:expected,ready:true,status:expected,
    refHasMarker:false,canonicalHasMarker:false,draftHasMarker:true});
}

test('tylko znacznik szkicu, zapis, F5 i poprawka innego pola', async ({page}) => {
  const {frame,ids,menu,before,records}=await begin(page);
  const {visitId, snapshotId, rev}=before.a[0];
  const state = owner => owner.evaluate(id => window.VildaHomeEncounter.state(id),ids.a);
  await checkForm(frame, 'otwarta', 'saved');
  await frame.locator('#weight').fill('47');
  await frame.locator('#weight').blur();
  await checkForm(frame, 'zmiana masy', 'dirty');
  await menu.locator('#saveDataBtnSidebar').click();
  await expect.poll(()=>state(frame),{timeout:30000}).toMatchObject({visitId, snapshotId, revision:rev+1,busy:false});
  await checkForm(frame, 'zapis', 'saved');
  const stored = await records(frame);
  expect(stored.a).toMatchObject([{visitId,snapshotId,rev:rev+1,payload:{user:{weight:47,height:158}}}]);
  expect(stored.a[0].payload).not.toHaveProperty('_vildaVisitDraft');
  expect(stored.b).toEqual(before.b);
  await page.reload({waitUntil:'load'});
  const start = await shellFrame(page);
  await readyForPatient(start);
  await expect.poll(()=>state(start),{timeout:30000}).toMatchObject({visitId,snapshotId,mode:'edit',revision:rev+1,busy:false});
  if (!await start.locator('#height').isVisible()) await showRestoredAnalysis(start);
  await expect(start.locator('#weight')).toHaveValue('47');
  await checkForm(start,'po F5','saved');
  await start.locator('#height').fill('160');
  await start.locator('#height').blur();
  await checkForm(start,'zmiana wzrostu po F5','dirty');
  await start.locator('#height').fill('158');
  await start.locator('#height').blur();
  await checkForm(start,'cofnięcie zmiany po F5','saved');
  expect(await records(start)).toEqual(stored);
});
