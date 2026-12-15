import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';

// P-OKIENKO-TOZSAMOSC (2026-12-14): test uzupełniający P-OKIENKO-PO-OTWARCIU (vilda_chrome.js 413).
// Telefon, Gabinet, ostatnia zapisana wizyta „Tylko odczyt”.
// Tożsamość pacjenta w pigułce nagłówka (imię, inicjał nazwiska, wiek) przychodzi z odczytu
// karty pacjenta (VildaHomePatientData.read w vilda_home_patient.js), który kończy się PO tym,
// jak wizyta jest już gotowa i pigułka pokazuje „Zapisano”. Dotknięcie w tej chwili otwierało
// okienko „Status zapisu danych pacjenta”; gdy tożsamość dochodziła, pigułka pokazywała
// pacjenta, a okienko zostawało przy stanie zapisu („Otwórz Kartę pacjenta”, „Synchronizacja
// konta”) zamiast „Pacjent i wizyta”. okienko-pacjenta-po-otwarciu-mobile wstrzymuje czytnik
// zapisów Klirensu; ten test wstrzymuje sam odczyt karty, czyli każdą przyczynę opóźnienia
// (np. pliki GH przy starcie, PR #1276). Dotyka pigułki przed nadejściem tożsamości, zwalnia
// odczyt i oczekuje okienka pacjenta z działaniami wizyty. Bez Ch_showArrivedPatient
// w vilda_chrome.js pada na tym kroku. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

const actionKeys = popover => popover.locator('[data-vsp-action]').evaluateAll(nodes => nodes.map(node => node.dataset.vspAction));

// Holds every read of the patient card until release(). The read itself is the production one.
async function holdPatientRead(frame) {
  await frame.evaluate(() => {
    const original = window.VildaHomePatientData;
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    window.__fictionalPatientRead = { held: 0, release };
    window.VildaHomePatientData = Object.freeze({
      read(options) { window.__fictionalPatientRead.held += 1; return gate.then(() => original.read(options)); },
    });
  });
}

for (const shell of [false, true]) {
  test(`${shell ? 'powłoka' : 'Start bez powłoki'}: okienko otwarte przed tożsamością pacjenta staje się „Pacjent i wizyta”, gdy pigułka pokaże pacjenta`, async ({ page }) => {
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const { frame: start } = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
    await holdPatientRead(start);
    await choosePatient(start, 'Antoni');

    // The visit is ready read-only; the card's own read (and so the identity) is still pending.
    await start.waitForFunction(() => {
      const id = sessionStorage.getItem('vildaCurrentPatientId');
      return id && window.VildaHomeEncounter.state(id).mode === 'browse' && !window.VildaHomeEncounter.state(id).busy
        && window.VildaSaveStatusIndicator.getCurrentDecision().ready && !window.VildaDataImportExport.getPatientLoadPresentation();
    });
    expect(await start.evaluate(() => window.__fictionalPatientRead.held)).toBeGreaterThan(0);
    expect(await start.evaluate(() => window.VildaHomeGabinet.getHeaderPatient())).toBeNull();
    const pill = page.locator('#vildaHeaderSaveStatus');
    await expect(pill).toBeVisible();
    await expect(pill).not.toHaveAttribute('aria-disabled', 'true');
    await expect(pill.locator('[data-header-patient-line]')).toBeHidden();

    await pill.click();
    const status = page.getByRole('dialog', { name: 'Status zapisu danych pacjenta', exact: true });
    await expect(status).toBeVisible();
    await expect(status.locator('[data-vilda-open-card]')).toBeVisible();

    // The read finishes while the popover is open.
    await start.evaluate(() => window.__fictionalPatientRead.release());
    await expect(pill.locator('[data-header-patient-line]')).toHaveText(/^Antoni · \d+ l\.$/u);
    await expect(pill.locator('[data-header-surname]')).toHaveText('Fikcyjny');
    await expect(pill.locator('[data-header-save-label]')).toHaveText('Tylko odczyt');

    const popover = page.getByRole('dialog', { name: 'Pacjent i wizyta', exact: true });
    await expect(popover).toBeVisible();
    await expect(pill).toHaveAttribute('aria-expanded', 'true');
    await expect(popover.locator('.vsp-identity-name')).toContainText('Antoni');
    expect(await actionKeys(popover)).toEqual(['start', 'edit', 'documents', 'close']);
    await expect(popover.locator('[data-visit-hero], .vsp-hero, .vsp-legend-head, [data-vilda-open-card]')).toHaveCount(0);
    // The status popover held the keyboard focus; the patient popover keeps it on its first action.
    await expect(popover.locator('.vsp-main-btn')).toBeFocused();
    expect(await popover.evaluate(node => {
      const r = node.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    }), 'the popover stays inside the phone viewport').toBe(true);

    // The actions are the live ones: „Edytuj wizytę z …” opens the latest visit for editing.
    await popover.locator('[data-vsp-action="edit"]').click();
    await expect(popover).toBeHidden();
    await expect.poll(() => start.evaluate(() =>
      window.VildaHomeEncounter.state(sessionStorage.getItem('vildaCurrentPatientId')).mode)).toBe('edit');
  });
}
