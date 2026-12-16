import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, loadPatient } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';

// P-KLIRENS-WCZYTANIE (decyzja właściciela 2026-12-01). Wczytanie rekordu z wynikiem
// klirensu na stronie Klirensu przełącza całego pacjenta karty, jak każde inne wczytanie;
// podglądem zostaje wyłącznie ostatni wynik klirensu (karta „Ostatni pomiar” i „Odtwórz”).
// Wyłącznie fikcyjny sejf w efemerycznym profilu, prawdziwe przyciski stron samodzielnych.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(240_000);

const B_EGFR = 'eGFR (fikcyjny wynik): 95 ml/min/1,73 m²';

function patientB() {
  const b = fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 });
  b.clcr = { version: 2, currentVersion: 'spot', savedAtISO: '2026-06-17T10:00:00.000Z',
    summary: { clcr: [B_EGFR] } };
  return b;
}

async function settled(owner) {
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked()
    && window.VildaAuthUI?.isBootReady?.()
    && typeof window.collectUserData === 'function'
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaOdtworzenieSesji(owner);
  await owner.waitForFunction(() => !window.__vildaPersistRestoring
    && !window.VildaDobAge?.restorePending?.()
    && !window.VildaDataImportExport?.isMainSessionRestorePending?.()
    && Number(window.__vildaPersistPauseUntil || 0) <= Date.now());
  await owner.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function observed(page) {
  return page.evaluate(() => {
    const main = window.VildaPersistence?.readMainSession?.() || null;
    const byId = window.VildaPersistence?.readSharedPersist?.().byId || {};
    const value = id => document.getElementById(id)?.value ?? null;
    return {
      path: location.pathname,
      patientId: sessionStorage.getItem('vildaCurrentPatientId'),
      form: Object.fromEntries(['lastName', 'firstName', 'dobInput', 'age', 'sex', 'weight', 'height',
        'htnSbp', 'Scr'].map(id => [id, value(id)])),
      main: main && { name: main.name ?? null, lastName: main.user?.lastName ?? null,
        firstName: main.user?.firstName ?? null, dobISO: main.user?.dobISO ?? null,
        weight: main.user?.weight ?? null, height: main.user?.height ?? null, sex: main.user?.sex ?? null },
      workingCopy: { htnSbp: byId.htnSbp ?? null, weight: byId.weight ?? null, sex: byId.sex ?? null },
      clcrSessionScr: window.VildaPersistence?.readClcrSession?.()?.inputs?.Scr ?? null,
      lastLoaded: window.lastLoadedData?.name ?? null,
      panelStale: !!window.VildaPanelPacjent?.nieaktualny?.(),
    };
  });
}

async function check(page, label, assertion, context = null) {
  try {
    await assertion();
  } catch (error) {
    const body = JSON.stringify({ actual: await observed(page), context }, null, 2);
    console.log(`klirens-wczytanie-${label}: ${body}`);
    await test.info().attach(`klirens-wczytanie-${label}`, { body, contentType: 'application/json' });
    throw error;
  }
}

async function openDocPro(page) {
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await settled(page);
  // Okno „Moduł profesjonalny” zasłania przyciski — zamykamy je jak użytkownik.
  const confirm = page.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
}

// Ta sama droga co lekarz: menu → „Baza pacjentów” → wiersz pacjenta → „Wczytaj tego pacjenta”.
async function loadFromDirectory(page, patientId) {
  await page.waitForFunction(() => window.VildaSaveStatusIndicator?.getCurrentDecision().ready);
  const menu = await visibleChromeMenu(page);
  await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  await page.locator(`.vilda-patient-database .pt-row[data-patient-id="${patientId}"] .pt-row-open`).click();
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  const guard = page.getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem/ });
  await page.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id
    || !!document.querySelector('.vug-backdrop')?.getClientRects().length, patientId);
  if (await guard.isVisible()) {
    await guard.getByRole('button', { name: /^Odrzuć ((wpisane dane|dane|zmiany) i wczytaj|dane i obliczenie, wczytaj)/ }).click();
  }
  await page.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id, patientId);
  await settled(page);
}

test('Klirens: rekord z wynikiem klirensu wczytuje całego pacjenta; ostatni wynik zostaje podglądem', async ({ page }) => {
  const fixture = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: fictionalPatient(), b: patientB() });
  const { a: idA, b: idB } = fixture.ids;
  await loadPatient(fixture.frame, idA, 'restore');
  await settled(page);

  // Pacjent A: wartość wpisana w karcie „Leczenie nadciśnienia” trafia do kopii roboczej karty przeglądarki.
  await openDocPro(page);
  await page.locator('#toggleHypertensionTherapy').click();
  await page.locator('#htnSbp').fill('131');
  await page.locator('#htnSbp').blur();
  await expect.poll(async () => (await observed(page)).workingCopy.htnSbp).toBe('131');

  await page.goto('/kalkulator-klirens.html', { waitUntil: 'load' });
  await settled(page);
  await check(page, 'klirens-A', async () => {
    const state = await observed(page);
    expect(state.patientId).toBe(idA);
    expect(state.form).toMatchObject({ age: '13', weight: '46', height: '158' });
  });

  const history = id => page.evaluate(pid => window.VildaVault.getPatientVisits(pid), id);
  const visitsA = await history(idA), visitsB = await history(idB);
  const resumeState = () => page.evaluate(() => ({
    historical: sessionStorage.getItem('vildaHomeHistoricalEdit'),
    resume: !!window.VildaUiIntents.peek('open-encounter'),
    proof: !!window.VildaPersistence.readMainSession()?._vildaClcrSource,
    visit: window.VildaPersistence.readMainSession()?.visit,
  }));
  expect(await resumeState()).toMatchObject({ historical: '1', resume: true, visit: { patientId: idA } });
  await loadFromDirectory(page, idB);
  const fresh = await resumeState();
  expect(fresh).toMatchObject({ historical: null, resume: false, proof: true,
    visit: { patientId: idB, origin: 'explicit' } });
  expect(fresh.visit.visitId).toBeTruthy();
  expect(visitsB.map(row => row.visitId)).not.toContain(fresh.visit.visitId);
  await check(page, 'klirens-B', async () => {
    const state = await observed(page);
    expect(state.patientId, 'pacjent karty').toBe(idB);
    expect(state.panelStale, 'dokument należy do pacjenta karty').toBe(false);
    expect(state.lastLoaded).toBe('Fikcyjny Beata');
    expect(state.main, 'sesja główna należy do B').toMatchObject({
      name: 'Fikcyjny Beata', lastName: 'Fikcyjny', firstName: 'Beata', dobISO: '2014-06-17',
    });
    expect([state.main.weight, state.main.height], 'nowy pomiar: bez masy i wzrostu w sesji').toEqual([null, null]);
    // Klirens liczy na danych B: wiek i płeć B, nowy pomiar bez masy i wzrostu A.
    expect(state.form).toMatchObject({ age: '12', sex: 'F', weight: '', height: '', Scr: '' });
    expect(state.workingCopy.htnSbp ?? '', 'kopia robocza bez wartości karty A').toBe('');
    expect(state.clcrSessionScr ?? '', 'pomiar klirensu nie wraca jako bieżący').toBe('');
  });
  // Podgląd: ostatni wynik klirensu B jest widoczny, ale nie wchodzi do pól nowego pomiaru.
  await expect(page.locator('#prevClcrCard')).toBeVisible();
  await expect(page.locator('#prevClcrCard')).toContainText('95');

  // F5 nie przywraca danych A ani starego pomiaru klirensu B; nowy pomiar zostaje pusty (P-KLIRENS-F5).
  const beforeReload = await observed(page);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  await check(page, 'klirens-B-F5', async () => {
    const state = await observed(page);
    expect(state.patientId).toBe(idB);
    expect(state.form).toMatchObject({ age: '12', sex: 'F', weight: '', height: '', Scr: '' });
    expect(state.main).toMatchObject({ name: 'Fikcyjny Beata', dobISO: '2014-06-17' });
  }, { beforeReload });

  await openDocPro(page);
  expect(await resumeState()).toEqual(fresh);
  await check(page, 'docpro-B', async () => {
    const state = await observed(page);
    expect(state.patientId).toBe(idB);
    expect(state.form).toMatchObject({ lastName: 'Fikcyjny', firstName: 'Beata', dobInput: '17-06-2014',
      age: '12', weight: '', height: '' });
    expect(state.form.htnSbp ?? '', 'karta nadciśnienia bez wartości A').toBe('');
    expect(state.workingCopy.htnSbp ?? '').toBe('');
  });

  // Zapis w DocPro trafia do B, bez nowego (trzeciego) pacjenta.
  const before = await page.evaluate(async ids => {
    const count = async id => (await window.VildaVault.getPatient(id)).snapshots.length;
    return { patients: (await window.VildaVault.listPatients()).length, a: await count(ids.a), b: await count(ids.b) };
  }, { a: idA, b: idB });
  await page.locator('#weight').fill('42');
  await page.locator('#height').fill('151');
  await page.locator('#height').blur();
  await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await expect.poll(() => page.evaluate(() => window.VildaPersistence.readMainSession()?.user?.weight)).toBe(42);
  expect(await resumeState()).toEqual(fresh);
  expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await check(page, 'docpro-zapis', async () => {
    await expect.poll(() => page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots.length, idB))
      .toBe(before.b + 1);
    const after = await page.evaluate(async ids => {
      const patient = await window.VildaVault.getPatient(ids.b);
      const head = patient.snapshots[0].payload;
      return {
        patients: (await window.VildaVault.listPatients()).length,
        a: (await window.VildaVault.getPatient(ids.a)).snapshots.length,
        head: { name: head.name, firstName: head.user?.firstName, dobISO: head.user?.dobISO,
          weight: head.user?.weight, height: head.user?.height },
      };
    }, { a: idA, b: idB });
    expect(after.patients, 'bez nowego pacjenta').toBe(before.patients);
    expect(after.a, 'karta A bez nowej wizyty').toBe(before.a);
    expect(await history(idA)).toEqual(visitsA);
    const updated = await history(idB);
    expect(updated).toHaveLength(visitsB.length + 1);
    expect(updated.filter(row => row.visitId !== fresh.visit.visitId)).toEqual(visitsB);
    const saved = updated.find(row => row.visitId === fresh.visit.visitId);
    expect(saved.payload.visit.patientId).toBe(idB);
    expect(saved.payload).not.toHaveProperty('_vildaClcrSource');
    expect(after.head).toMatchObject({ name: 'Fikcyjny Beata', firstName: 'Beata', dobISO: '2014-06-17',
      weight: 42, height: 151 });
  });
  // Pierwsze potwierdzenie kończy kontrolę nowej wizyty. Po F5 nadal
  // zapisujemy w niej, nie w źródle i nie tworzymy trzeciej wizyty.
  await expect.poll(async () => (await resumeState()).proof).toBe(false);
  await openDocPro(page);
  await page.locator('#weight').fill('43');
  await page.locator('#weight').blur();
  await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  const updated = await history(idB);
  expect(updated).toHaveLength(visitsB.length + 1);
  expect(updated.find(row => row.visitId === fresh.visit.visitId).payload.user.weight).toBe(43);
  expect(updated.filter(row => row.visitId !== fresh.visit.visitId)).toEqual(visitsB);
  expect(await history(idA)).toEqual(visitsA);
});

test('Klirens → DocPro po F5 odrzuca pierwszy zapis po równoległej zmianie profilu', async ({ page }) => {
  const { frame, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: fictionalPatient(), b: patientB() });
  await loadPatient(frame, ids.a, 'restore');
  await settled(page);
  await page.goto('/kalkulator-klirens.html');
  await settled(page);
  await page.evaluate(async patientId => {
    const vault = window.VildaVault, { profile } = await vault.getPatient(patientId);
    const data = structuredClone(profile.data);
    data.user.firstName = 'FikcyjnaBeata';
    await vault.savePatientProfile({ patientId, expectedRevisionId:profile.revisionId, data });
  }, ids.b);
  await loadFromDirectory(page, ids.b);
  const history = () => page.evaluate(async ({ a, b }) => [
    await window.VildaVault.getPatientVisits(a), await window.VildaVault.getPatientVisits(b),
  ], ids);
  const before = await history();
  const proof = () => page.evaluate(async patientId => {
    const sealed = window.VildaPersistence.readMainSession()?._vildaClcrSource;
    const raw = sealed && await window.VildaVault.decryptPayloadForCurrentUser(sealed.iv, sealed.data);
    return {sealed: !!raw, same: raw?.source?.profileRevisionId === (await window.VildaVault.getPatient(patientId)).profile.revisionId};
  }, ids.b);
  expect(await proof()).toEqual({sealed:true, same:true});
  await page.evaluate(async patientId => {
    const vault = window.VildaVault, { profile } = await vault.getPatient(patientId);
    const data = structuredClone(profile.data);
    data.user.firstName = 'FikcyjnaKorekta';
    await vault.savePatientProfile({ patientId, expectedRevisionId:profile.revisionId, data });
  }, ids.b);
  await page.reload();
  await settled(page);
  expect(await proof()).toEqual({sealed:true, same:false});
  await openDocPro(page);
  await expect(page.locator('#firstName')).toHaveValue('FikcyjnaBeata');
  expect(await proof()).toEqual({sealed:true, same:false});
  await page.locator('#weight').fill('42');
  await page.locator('#height').fill('151');
  await page.locator('#height').blur();
  await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  expect(await proof()).toEqual({ sealed:true, same:false });
  expect(await page.evaluate(() => window.VildaDataImportExport.saveUserDataWithReceipt()))
    .toMatchObject({ saved:false, reason:'visit-revision-changed' });
  expect(await history()).toEqual(before);
  await expect(page.locator('#weight')).toHaveValue('42');
  await expect(page.locator('#height')).toHaveValue('151');
  expect(await page.evaluate(async id => (await window.VildaVault.getPatient(id)).profile.data.user.firstName, ids.b))
    .toBe('FikcyjnaKorekta');
});

test('Klirens: „Odtwórz” po wczytaniu przywraca ostatni pomiar klirensu tego samego pacjenta', async ({ page }) => {
  const b = patientB();
  b.clcr.selectedFormula = 'ckid_u25';
  b.clcr.inputs = { Scr: '0.6' };
  const fixture = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: fictionalPatient(), b });
  const { a: idA, b: idB } = fixture.ids;
  await loadPatient(fixture.frame, idA, 'restore');
  await settled(page);
  await page.goto('/kalkulator-klirens.html', { waitUntil: 'load' });
  await settled(page);
  await loadFromDirectory(page, idB);
  await expect(page.locator('#prevClcrCard')).toBeVisible();
  await expect(page.locator('#Scr')).toHaveValue('');

  page.on('dialog', dialog => dialog.accept());
  await page.locator('#restoreStateBtn').click();
  await expect(page.locator('#Scr')).toHaveValue('0.6');
  await settled(page);
  await check(page, 'odtworz-B', async () => {
    const state = await observed(page);
    expect(state.patientId).toBe(idB);
    expect(state.form).toMatchObject({ age: '12', sex: 'F', weight: '41', height: '150', Scr: '0.6' });
    expect(state.main).toMatchObject({ name: 'Fikcyjny Beata', dobISO: '2014-06-17', weight: 41, height: 150 });
    expect(state.clcrSessionScr).toBe('0.6');
  });
});
