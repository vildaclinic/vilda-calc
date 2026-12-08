import { expect, test } from '../support/test-czas.mjs';
import { CLEAR_ACCOUNT_PASSWORD, loadPatient, openFictionalClearAccount } from '../support/clear-current-state-fixture.mjs';
import { navigateAsFictionalAccount, unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';

// Ustawienia konta po zimnym dokumencie (#1217) — PRAWDZIWE strony, dane FIKCYJNE.
//
// Od #1217 klucz sejfu żyje tylko w pamięci bieżącego dokumentu. Każda pełna nawigacja zaczyna nowy
// dokument ZABLOKOWANY; po zalogowaniu lekarza aplikacja odtwarza pracę karty (vilda:tab-work-restored)
// i ogłasza vilda:session-changed{loggedIn:true}. Na audyt dokument był od początku zalogowany.
// Ten plik przypina dwa elementy konta (nie danych pacjenta), które po zimnym zalogowaniu wyglądały inaczej
// niż na audyt:
//
//   1. steroidy.html (desktop): panel skrótów sterydów konta („Dodaj skrót”) w podsumowaniu bocznym.
//      custom-fixes.js buduje go raz (U()) i przenosi do #miniSummary (F()). Zmiana sesji po zalogowaniu
//      przebudowuje #miniSummary (j(): L(), F()) i bez poprawki usuwała panel razem z nim.
//      Lista skrótów w tym panelu należy do konta zalogowanego w dokumencie: U() buduje panel przy starcie
//      strony, a w zimnym dokumencie konto jest znane dopiero po zalogowaniu, więc lista jest czytana ponownie.
//   2. ustawienia.html: stan kopii automatycznej .wiw. inline_ustawienia_04.js czytał go w nasłuchu
//      VildaVault.onUnlock, zanim odblokowanie się zakończyło (isUnlockSettled() === false), więc strona
//      pokazywała „Niedostępny dla tego zapisu” zamiast „Włączony”.
//
// Lekarz loguje się po chwili, nie natychmiast: natychmiastowe logowanie programowe ukrywa część błędów
// kolejności zdarzeń. Poprawki zmieniają tylko DOM i odczyt stanu: nie zapisują, nie oznaczają zmian,
// nie wczytują pacjenta i nie otwierają okien dialogowych.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.describe.configure({ timeout: 240_000 });

const ZABLOKOWANY_MS = 4000;

const PACJENTKA = {
  version: 1, name: 'Fikcyjna Sylwia Sterydowa',
  user: { lastName: 'Fikcyjna', firstName: 'Sylwia Sterydowa', sex: 'F', age: 9, ageMonths: 3, height: 131, weight: 27 },
};
const SKROT = { id: 'prednizon|prednizolon', src: 'prednizon', tgt: 'prednizolon' };

test('steroidy (desktop) po zimnym zalogowaniu: panel skrótów konta zostaje w podsumowaniu bocznym, jak na audyt', async ({ page, context }) => {
  const okna = [];
  page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await owner.evaluate(async rec => (await window.VildaVault.savePatient(rec, { dedup: false })).patientId, PACJENTKA);
  await loadPatient(owner, patientId, 'restore');
  // Skrót należy do konta (preferencja), nie do pacjenta.
  const klucz = await owner.evaluate(skrot => {
    const key = 'vilda-shortcuts:' + window.VildaVault.getCurrentUser().userId + ':steroidy.html';
    window.VildaPersistence.writePreferenceJSON(key, [skrot], { force: true });
    return key;
  }, SKROT);
  okna.length = 0;

  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
    await page.goto('/steroidy.html', { waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    // Zimny dokument: sejf zablokowany, karta jeszcze bez pacjenta.
    expect(await page.evaluate(() => [window.VildaVault.isUnlocked(), sessionStorage.getItem('vildaCurrentPatientId')]))
      .toEqual([false, null]);
    await expect(page.locator('#steroidSummary')).toHaveCount(1);
  });
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
  // Podsumowanie boczne przebudowane dla pacjenta karty po zalogowaniu.
  await expect(page.locator('#miniSummaryContent')).toContainText('27,0');

  // Jak na audyt: panel w #miniSummary, z listą skrótów konta i przyciskiem „Dodaj skrót”.
  const panel = page.locator('#miniSummary > #steroidSummary');
  await expect(panel).toBeVisible();
  await expect(panel.locator('#steroidShortcutList .shortcut-link')).toHaveText(['z Prednizon na Prednizolon']);
  await expect(panel.locator('#addSteroidShortcutBtn')).toBeVisible();
  await expect(panel.locator('#addSteroidShortcutBtn')).toHaveText('Dodaj skrót');
  // Miejsce panelu jest stałe: uzupełnienie formularza po zalogowaniu (resize) nie przenosi go już na zawsze.
  await page.waitForTimeout(1500);
  await expect(panel).toBeVisible();
  await expect(page.locator('#steroidSummary')).toHaveCount(1);

  // Panel działa: wybór pary otwiera się i zamyka bez zapisu.
  await panel.locator('#addSteroidShortcutBtn').click();
  await expect(page.locator('#steroidPairPanel')).toBeVisible();
  await page.locator('#steroidPairPanel .cancel-pair').click();
  await expect(page.locator('#steroidPairPanel')).toHaveCount(0);

  // Bez skutków ubocznych: preferencja konta i pacjent karty bez zmian, żadnego okna.
  expect(await page.evaluate(key => window.VildaPersistence.readPreferenceJSON(key, null), klucz)).toEqual([SKROT]);
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
  expect(okna).toEqual([]);
});

const HASLO_DRUGIEGO_KONTA = 'Fikcyjny#DrugieKonto2026!bB';
const SKROT_DRUGIEGO_KONTA = { id: 'deksametazon|betametazon', src: 'deksametazon', tgt: 'betametazon' };
const zapiszSkrot = (page, skrot) => page.evaluate(s => {
  const key = 'vilda-shortcuts:' + window.VildaVault.getCurrentUser().userId + ':steroidy.html';
  window.VildaPersistence.writePreferenceJSON(key, [s], { force: true });
}, skrot);

test('steroidy (desktop) po zimnym zalogowaniu: lista skrótów jest listą konta zalogowanego w dokumencie', async ({ page, context }) => {
  const okna = [];
  page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  await openFictionalClearAccount(page, context, { pro: true });
  const pierwsze = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
  // Przygotowanie: dwa fikcyjne konta w tej przeglądarce, każde z własnym skrótem.
  await page.evaluate(haslo => { window.VildaVault.createUser(haslo, { label: 'Fikcyjne drugie konto', iterations: 10000 }).catch(() => {}); },
    HASLO_DRUGIEGO_KONTA).catch(() => {});
  await expect.poll(() => page.evaluate(async () => (await window.VildaVault?.listUsers?.())?.length ?? 0).catch(() => 0)).toBe(2);
  await page.goto('/index.html', { waitUntil: 'load' });
  const drugie = await page.evaluate(async id => (await window.VildaVault.listUsers()).map(u => u.userId).find(u => u !== id), pierwsze);
  await unlockFictionalAccount(page, HASLO_DRUGIEGO_KONTA, drugie);
  await zapiszSkrot(page, SKROT_DRUGIEGO_KONTA);
  await page.goto('/index.html', { waitUntil: 'load' });
  await unlockFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, pierwsze);
  await zapiszSkrot(page, SKROT);
  okna.length = 0;

  await page.goto('/steroidy.html', { waitUntil: 'load' });
  await page.waitForTimeout(ZABLOKOWANY_MS);
  expect(await page.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
  await unlockFictionalAccount(page, HASLO_DRUGIEGO_KONTA, drugie);
  // Podsumowanie boczne pokazuje się po wpisaniu pomiarów; panel skrótów ma listę zalogowanego konta.
  await page.locator('#weight').fill('30');
  await page.locator('#height').fill('130');
  const panel = page.locator('.decor-sidebar #steroidSummary');
  await expect(panel).toBeVisible();
  await expect(panel.locator('#steroidShortcutList .shortcut-link')).toHaveText(['z Deksametazon na Betametazon']);
  await page.waitForTimeout(1500);
  await expect(panel.locator('#steroidShortcutList .shortcut-link')).toHaveText(['z Deksametazon na Betametazon']);
  // Tylko odczyt: preferencje obu kont bez zmian.
  expect(await page.evaluate(id => window.VildaPersistence.readPreferenceJSON('vilda-shortcuts:' + id + ':steroidy.html', null), drugie))
    .toEqual([SKROT_DRUGIEGO_KONTA]);
  expect(okna).toEqual([]);
});

const stanKopii = page => page.evaluate(() => {
  const el = id => document.getElementById(id);
  const tekst = id => (el(id)?.textContent || '').replace(/\s+/g, ' ').trim();
  return {
    tag: tekst('autoBackupTag'),
    przelacznik: { zaznaczony: el('autoBackupEnabledToggle').checked, wylaczony: el('autoBackupEnabledToggle').disabled },
    odstep: el('autoBackupIntervalSelect').disabled,
    teraz: el('autoBackupRunNowBtn').disabled,
    folder: tekst('backupFolderTag'),
    pelnaKopia: el('downloadVaultBackupBtn').disabled,
    odnosnik: el('clinicalWorkspaceBackupLink')?.hidden ?? null,
  };
});

test('ustawienia po zimnym zalogowaniu: kopia automatyczna „Włączony”, jak na audyt', async ({ page, context }) => {
  const okna = [];
  page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  await openFictionalClearAccount(page, context, { pro: true });
  okna.length = 0;

  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
    await page.goto('/ustawienia.html', { waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    expect(await page.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
    await expect(page.locator('#autoBackupTag')).toHaveText('wymaga logowania');
  });

  // Moduł kopii po zakończonym odblokowaniu: kopia .wiw dostępna i włączona dla tego konta.
  const zModulu = await page.evaluate(async () => {
    const s = await window.VildaFileExport.getAutoBackupStatus();
    return { niedostepna: s.supported === false, wlaczona: s.enabled };
  });
  expect(zModulu).toEqual({ niedostepna: false, wlaczona: true });

  const jakNaAudyt = {
    tag: 'Włączony', przelacznik: { zaznaczony: true, wylaczony: false }, odstep: false, teraz: false,
    pelnaKopia: false, odnosnik: true,
  };
  await expect(page.locator('#autoBackupTag')).toHaveText('Włączony');
  await expect.poll(() => stanKopii(page)).toMatchObject(jakNaAudyt);
  expect((await stanKopii(page)).folder).not.toBe('Kopie .wiw niedostępne');
  await expect(page.locator('#autoBackupStatus')).toContainText('Ostatni backup:');

  // Stan zostaje: późniejsze odczyty (zegary strony, kolejne nasłuchy) dają ten sam wynik.
  await page.waitForTimeout(2000);
  expect(await stanKopii(page)).toMatchObject(jakNaAudyt);
  expect(okna).toEqual([]);
});
