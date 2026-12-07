import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '@playwright/test';
import { FICTIONAL_VAULT_PASSWORD, createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';

// P-KLIRENS-F5 (zlecenie właściciela 2026-12-01). Wczytanie pacjenta na stronie Klirensu zaczyna
// nowy pomiar: masa i wzrost są puste. Wspólny stan karty (korzeń sharedUserData) ma to samo od
// chwili wczytania, więc odświeżenie strony nie wpisuje do pól ostatniego pomiaru z rekordu.
// Wyłącznie fikcyjny sejf w efemerycznym profilu i prawdziwe przyciski strony samodzielnej.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(240_000);

const CHILD = fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 });
const ADULT = fictionalPatient({ firstName: 'Dorota', sex: 'F', age: 30, height: 168, weight: 62 });

async function settled(page) {
  await page.waitForFunction(() => window.VildaVault?.isUnlocked()
    && window.VildaAuthUI?.isBootReady?.()
    && typeof window.collectUserData === 'function'
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaOdtworzenieSesji(page);
  await page.waitForFunction(() => !window.__vildaPersistRestoring
    && !window.VildaDobAge?.restorePending?.()
    && !window.VildaDataImportExport?.isMainSessionRestorePending?.()
    && Number(window.__vildaPersistPauseUntil || 0) <= Date.now());
  // Późne zapisy pól Klirensu ze wspólnego stanu: setTimeout 0 i 50 ms po DOMContentLoaded.
  await page.waitForTimeout(300);
}

async function state(page) {
  return page.evaluate(() => {
    const root = window.VildaPersistence.readShared({ ensurePersist: false }) || {};
    const blank = value => value == null ? '' : String(value);
    return {
      patientId: sessionStorage.getItem('vildaCurrentPatientId'),
      root: { weight: blank(root.weight), height: blank(root.height) },
      form: { weight: document.getElementById('weight').value, height: document.getElementById('height').value },
    };
  });
}

// „Baza pacjentów” → karta → „Wczytaj tego pacjenta”. Korzeń odczytujemy w chwili publikacji
// wczytania (vilda:patient-loaded), zanim lustro pól zdąży go poprawić (ok. 3 s później).
async function loadOnKlirens(page, patientId) {
  await page.waitForFunction(() => window.VildaSaveStatusIndicator?.getCurrentDecision().ready);
  await page.evaluate(() => {
    window.__rootAtLoad = null;
    document.addEventListener('vilda:patient-loaded', () => {
      const root = window.VildaPersistence.readShared({ ensurePersist: false }) || {};
      const blank = value => value == null ? '' : String(value);
      window.__rootAtLoad = { weight: blank(root.weight), height: blank(root.height) };
    }, { once: true });
  });
  await page.evaluate(id => window.VildaAuthUI.showPatientCard(id, record => {
    if (record) window.applyLoadedData(record);
  }, null), patientId);
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await page.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id && window.__rootAtLoad, patientId);
  return page.evaluate(() => window.__rootAtLoad);
}

async function openKlirens(page, patients) {
  const fixture = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, patients);
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () =>
    page.goto('/kalkulator-klirens.html', { waitUntil: 'load' }));
  await settled(page);
  return fixture.ids;
}

test('dziecko: nowy pomiar bez masy i wzrostu w stanie wspólnym od wczytania; F5 ich nie wpisuje', async ({ page }) => {
  const ids = await openKlirens(page, { a: fictionalPatient(), b: CHILD });
  const atLoad = await loadOnKlirens(page, ids.b);
  expect(atLoad, 'stan wspólny w chwili wczytania').toEqual({ weight: '', height: '' });
  expect((await state(page)).form).toEqual({ weight: '', height: '' });
  for (let reload = 1; reload <= 3; reload += 1) {
    await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'load' }));
    await settled(page);
    expect(await state(page), `F5 nr ${reload}`).toEqual({
      patientId: ids.b, root: { weight: '', height: '' }, form: { weight: '', height: '' },
    });
  }
});

test('dorosły: wzrost z rekordu zostaje, masa nowego pomiaru pusta — także po F5', async ({ page }) => {
  const ids = await openKlirens(page, { a: fictionalPatient(), b: ADULT });
  const atLoad = await loadOnKlirens(page, ids.b);
  expect(atLoad, 'stan wspólny w chwili wczytania').toEqual({ weight: '', height: '168' });
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'load' }));
  await settled(page);
  expect(await state(page)).toEqual({
    patientId: ids.b, root: { weight: '', height: '168' }, form: { weight: '', height: '168' },
  });
});

test('„Odtwórz” po wczytaniu: zapisany pomiar w polach i w stanie wspólnym, także po F5', async ({ page }) => {
  const ids = await openKlirens(page, { a: fictionalPatient(), b: CHILD });
  await loadOnKlirens(page, ids.b);
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#restoreStateBtn').click();
  await expect(page.locator('#weight')).toHaveValue('41');
  await settled(page);
  expect(await state(page)).toEqual({
    patientId: ids.b, root: { weight: '41', height: '150' }, form: { weight: '41', height: '150' },
  });
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'load' }));
  await settled(page);
  expect((await state(page)).form).toEqual({ weight: '41', height: '150' });
});
