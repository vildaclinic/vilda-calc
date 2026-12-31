import { createFictionalVault } from '../support/centile-live-fixture.mjs';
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
