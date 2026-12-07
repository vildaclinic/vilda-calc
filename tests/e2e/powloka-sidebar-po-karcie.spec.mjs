import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { openReminders } from '../support/reminders-header-fixture.mjs';
import { expect, test } from '../support/test-czas.mjs';

// Zgłoszenie właściciela 2026-09-04: na stronie głównej serwisu (powłoka app.html) po ścieżce
// „Pokaż wszystkie" → klik w pozycję → karta pacjenta → „Wróć do listy" → „Wróć do strony głównej"
// znikało menu sidebar i wracało dopiero po przeładowaniu strony.
//
// MECHANIZM (zmierzony): powłoka trzyma widoczny sidebar w oknie NADRZĘDNYM (app.html), a każdą
// podstronę renderuje w iframe z klasą `vilda-embedded`. Kiedy w ramce otwiera się pełnoekranowa
// karta „Przypomnienia", vilda_auth_ui.js dokłada `vilda-reminders-open` do <body> RAMKI, a
// vilda_shell.js — przez MutationObserver w vt() — przestawia wtedy `vilda-pane-auth-open` na
// <html> okna nadrzędnego i chowa sidebar, żeby nakładka była naprawdę pełnoekranowa.
//
// Klasę zdejmowała TYLKO funkcja domykająca w() (przyciski „Zamknij" i „×"). Cztery pozostałe
// wyjścia z modalu — klik w wiersz, „Otwórz kartę" z menu kontekstowego, „Otwórz terminarz" oraz
// automatyczne domknięcie po opróżnieniu listy — wołały samo `s.remove()`. Nakładka znikała,
// klasa zostawała, obserwator powłoki trzymał `vilda-pane-auth-open` i sidebar nie wracał do
// przeładowania strony (przeładowanie budowało <body> od nowa, bez klasy).
//
// B2.2 otwiera natywny dialog w POWŁOCE, a wiersz wybiera szczegóły z linkiem do pacjenta.
// Test zachowuje całą ścieżkę zgłoszenia. Pod nakładką sidebar ma być niedostępny dla kliknięć;
// po wyjściu ma wrócić bez przeładowania. Kontrolujemy obie klasy, oba dokumenty i trafienie
// kursora — widoczność prostokąta za natywnym backdropem nie oznacza dostępności przycisku.

const HASLO = 'E2e#Powloka!2026';

const ramkaStart = (page) => page.frames().find((f) => f.url().includes('index.html?embedded=1'));

const widokPowloki = async (page) => {
  const gora = await page.evaluate(() => {
    const s = document.querySelector('aside.sidebar, aside[data-vilda-chrome-sidebar]');
    const r = s && s.getBoundingClientRect();
    const hit = r && document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(60, r.height / 2));
    return {
      sidebarWidoczny: !!(s && s.getClientRects().length),
      sidebarZablokowany: !s || !s.getClientRects().length || !(hit === s || s.contains(hit)),
      paneAuthOpen: document.documentElement.classList.contains('vilda-pane-auth-open'),
      remindersOpen: document.body.classList.contains('vilda-reminders-open'),
      nakladki: document.querySelectorAll('.vilda-reminders-modal-overlay').length,
      natywnyModal: !!document.querySelector('dialog.vb22:modal'),
    };
  });
  const ramka = await ramkaStart(page).evaluate(() => ({
    frameRemindersOpen: document.body.classList.contains('vilda-reminders-open'),
    frameNakladki: document.querySelectorAll('.vilda-reminders-modal-overlay').length,
  }));
  return { ...gora, ...ramka };
};

const previousHome = test.extend({ baseURL: withPreviousHomeRelease });

previousHome('PR 1: powłoka: sidebar wraca po wejściu w kartę pacjenta z pełnoekranowych Przypomnień', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('analyticsConsent', 'denied');
  });
  await page.route('**/*', (route) => {
    const u = route.request().url();
    return (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:'))
      ? route.continue() : route.abort();
  });

  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await page.waitForFunction(() => window.VildaVault.isUnlocked());
  await page.evaluate(async () => {
    const V = window.VildaVault;
    const p = (n) => String(n).padStart(2, '0');
    const d = new Date();
    const dzis = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const pac = await V.savePatient({ name: 'Fikcyjny Jan Powłokowy' });
    await V.savePatientNote({
      patientId: pac.id || pac.patientId, title: 'Kontrola', body: '',
      category: 'followup', dueDateISO: dzis,
    });
  });

  // Powłoka: sidebar mieszka w oknie nadrzędnym, strona główna jedzie w iframe.
  await navigateAsFictionalAccount(page, HASLO, () => page.goto('/app.html#/start', { waitUntil: 'load' }));
  await page.waitForFunction(() => Array.from(document.querySelectorAll('iframe'))
    .some((f) => (f.getAttribute('src') || '').includes('index.html?embedded=1')), null, { timeout: 20000 });
  await ramkaStart(page).waitForFunction(() => Boolean(window.VildaProAccess), null, { timeout: 20000 });
  await ramkaStart(page).evaluate(() => {
    // Karta jest za bramką PRO — podmieniamy wyłącznie bramkę, reszta ścieżki jest prawdziwa.
    window.VildaProAccess.hasAccess = () => true;
    window.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
  });
  await ramkaStart(page).waitForFunction(() => {
    const el = document.getElementById('remindersInline');
    return !!el && el.style.display !== 'none' && el.textContent.includes('Przypomnienia');
  }, null, { timeout: 20000 });

  expect(await widokPowloki(page), 'punkt wyjścia: sidebar widoczny').toMatchObject({
    sidebarWidoczny: true, paneAuthOpen: false, remindersOpen: false, frameRemindersOpen: false,
  });

  // „Pokaż wszystkie" → natywny dialog powłoki, bez drugiego okna wewnątrz ramki.
  await ramkaStart(page).evaluate(() => document.querySelector('#remindersInline .vild-rem-all').click());
  const dialog = page.locator('dialog.vb22-modal');
  await expect(dialog.locator('.vilda-reminders-row')).toHaveCount(1);
  expect(await widokPowloki(page), 'modal blokuje tło — tak ma być').toMatchObject({
    sidebarZablokowany: true, remindersOpen: true, nakladki: 1, natywnyModal: true,
    frameRemindersOpen: false, frameNakladki: 0,
  });

  // W B2.2 klik wybiera szczegóły, a link otwiera natywną Kartę Pacjenta w powłoce.
  await dialog.locator('.vilda-reminders-row').click();
  await dialog.getByRole('button', { name: /[Oo]twórz Kartę pacjenta/ }).click();
  await expect(dialog).toHaveCount(0);
  const poKliku = await widokPowloki(page);
  expect(poKliku.nakladki, 'nakładka zdjęta').toBe(0);
  expect(poKliku.remindersOpen, 'klasa vilda-reminders-open nie może zostać po zdjęciu nakładki')
    .toBe(false);

  await expect(page.locator('.vilda-auth-patient-card')).toBeVisible();
  await expect(page.locator('.vilda-auth-patient-card')).toContainText('Fikcyjny Jan Powłokowy');
  expect(await widokPowloki(page), 'karta pacjenta chowa sidebar — tak ma być').toMatchObject({
    remindersOpen: false, nakladki: 0, sidebarZablokowany: true,
    frameRemindersOpen: false, frameNakladki: 0,
  });

  // „Wróć do listy" → lista pacjentów (nadal pełnoekranowa).
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('#vilda-auth-ui-root button'))
      .find((x) => /Wróć do listy/.test(x.textContent));
    if (!b) throw new Error('brak przycisku „Wróć do listy"');
    b.click();
  });
  const database = page.locator('#vilda-auth-ui-root .vilda-patient-database');
  await expect(database).toBeVisible();
  await page.evaluate(() => { window.__fictionalDatabaseHomeDocument = 'shell-document-before-home'; });

  // „Wróć do strony głównej” kończy widok Bazy. Sidebar wraca bez przeładowania.
  await database.getByRole('button', { name: 'Wróć do strony głównej', exact: true }).click();
  await expect(page).toHaveURL(/\/app\.html#\/start$/);
  expect(await page.evaluate(() => window.__fictionalDatabaseHomeDocument)).toBe('shell-document-before-home');
  await page.waitForFunction(() => {
    const s = document.querySelector('aside.sidebar, aside[data-vilda-chrome-sidebar]');
    return !!(s && s.getClientRects().length);
  }, null, { timeout: 20000 });

  expect(await widokPowloki(page), 'sidebar wrócił bez przeładowania strony').toMatchObject({
    sidebarWidoczny: true, sidebarZablokowany: false, paneAuthOpen: false, remindersOpen: false,
    frameRemindersOpen: false, frameNakladki: 0, nakladki: 0, natywnyModal: false,
  });
});


test('Gabinet: menu powłoki działa po przejściu z dzwonka na kartę pacjenta i stronę główną', async ({ page }) => {
  test.setTimeout(180_000);
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await frame.evaluate(async id => {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    await window.VildaVault.savePatientNote({ patientId: id, title: 'Kontrola po wypisie', category: 'followup', dueDateISO: local });
  }, ids.a);
  await frame.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  await frame.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready);
  const records = () => frame.evaluate(async ids => Promise.all(ids.map(id => window.VildaVault.getPatient(id))), Object.values(ids));
  const before = await records();
  await page.evaluate(() => { window.__fictionalShellBeforeReminder = true; });
  const dialog = await openReminders(page);
  await dialog.locator('.vilda-reminders-row').filter({hasText:'Kontrola po wypisie'}).click();
  await expect.poll(() => widokPowloki(page)).toMatchObject({
    sidebarZablokowany: true, remindersOpen: true, natywnyModal: true, frameNakladki: 0,
  });
  await dialog.getByRole('button', { name: /[Oo]twórz Kartę pacjenta/ }).click();
  await expect(dialog).toHaveCount(0);
  const card = frame.locator('#vhomePatientOverview .vhome-native-patient-card');
  const guard = frame.locator('.vug-backdrop');
  await expect(frame.locator('#vhomePatientOverview').or(guard).filter({visible:true})).toBeVisible({timeout:90000});
  if (await guard.isVisible()) {
    await guard.getByRole('button', {name:/^Odrzuć .* i wczytaj/}).click();
  }
  await expect(card).toHaveAttribute('data-home-patient-id', ids.a, {timeout:90000});
  await expect(frame.locator('#vhomeGabinetHeader')).toContainText('Antoni');
  await expect.poll(() => widokPowloki(page)).toMatchObject({
    sidebarWidoczny: true, sidebarZablokowany: false, paneAuthOpen: false, remindersOpen: false,
    frameRemindersOpen: false, frameNakladki: 0, nakladki: 0, natywnyModal: false,
  });
  await frame.locator('#vhomeGabinetHeader').getByRole('button', {name:/wróć do.*gabinet/i}).click();
  const home = frame.getByRole('button', {name:'Start', exact:true});
  if (await home.isVisible()) await home.click();
  await expect(frame.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible();
  expect(await page.evaluate(() => window.__fictionalShellBeforeReminder)).toBe(true);
  expect(await records()).toEqual(before);
});
