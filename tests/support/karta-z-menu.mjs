import { expect } from '@playwright/test';
import { createFictionalAccount, fictionalPatient, NOTE_B, shellFrame } from './centile-live-fixture.mjs';
import { openMenuPatient, visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { openPatientOverview } from './gabinet-visit-navigation.mjs';

// P-KARTA-Z-MENU: przycisk karty pacjenta w menu, naciśnięty na innym panelu
// powłoki, wraca na Start do otwartej karty tego samego pacjenta bez drugiego
// odczytu wizyty. Wspólny scenariusz dla projektu desktop i mobile.
// Dane wyłącznie FIKCYJNE.

const DZIEN = '2026-06-17'; // „dziś” zegara z tests/support/czas.mjs
const OCZEKIWANIE = 90_000;
const ZASLEPKA = 'Wczytywanie karty pacjenta…';
export const LAB = 'Jednostki laboratoryjne';

// Dwie fikcyjne kartoteki z wizytą z „dziś”, żeby obie trafiły do „Ostatnio przyjęci”.
export async function przygotujKartoteki(page) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const pacjenci = {
    a: fictionalPatient(),
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41, note: NOTE_B }),
  };
  const ids = await start.evaluate(async ({ pacjenci, dzien }) => {
    const wynik = {};
    for (const [klucz, payload] of Object.entries(pacjenci)) {
      const patientId = crypto.randomUUID();
      const visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: dzien });
      await window.VildaVault.savePatient({ ...payload, visit }, { patientId, dedup: false });
      wynik[klucz] = patientId;
    }
    return wynik;
  }, { pacjenci, dzien: DZIEN });
  expect(ids.a).toBeTruthy();
  expect(ids.b).toBeTruthy();
  return { start, ids };
}

// Karta jest gotowa, gdy jej treść należy do wybranego pacjenta, a wizyta
// i odtworzenie formularza się zakończyły.
export async function czekajNaKarte(start, patientId) {
  await start.waitForFunction(id => {
    const card = document.querySelector('#vhomePatientOverview .vhome-native-patient-card');
    const encounter = window.VildaHomeEncounter?.state(id);
    return !!card?.getClientRects().length && card.dataset.homePatientId === id &&
      sessionStorage.getItem('vildaCurrentPatientId') === id &&
      !!encounter?.visitId && !encounter.busy && !window.__vildaPersistRestoring &&
      !window.VildaDataImportExport.isMainSessionRestorePending();
  }, patientId, { timeout: OCZEKIWANIE });
  await expect(start.locator('#vhomePatientOverview .vhome-native-patient-card')).toHaveAttribute('data-home-patient-id', patientId);
}

export async function otworzZOstatnich(page, start, patientId, nazwa) {
  const gabinet = start.locator('#vhomeGabinetStart');
  const office = gabinet.locator('[data-entry="office"]');
  const recent = gabinet.locator('.vgs-recent');
  await expect(office.or(recent).filter({ visible: true })).toBeVisible();
  if (await office.isVisible()) await office.click();
  const wiersz = recent.locator('button.vgs-recent-row', { hasText: nazwa });
  await expect(wiersz).toBeVisible();
  await wiersz.click();
  await czekajNaKarte(start, patientId);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
}

export async function przejdzDoJednostek(page) {
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="przelicznik-jednostek.html"]').click();
  await expect(page.locator(`iframe.app-pane[title="${LAB}"]`)).toBeVisible();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeHidden();
  const lab = await shellFrame(page, LAB);
  await lab.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  return lab;
}

// Sonda w ukrytej ramce Start, zakładana tuż przed powrotem:
// - liczy zaślepki „Wczytywanie karty pacjenta…” wstawione do przeglądu,
// - zapisuje wywołania VildaHomeEncounter.load (odczyt wizyty z sejfu),
// - zapisuje wywołania VildaHomeGabinet.openPatient i ich wynik.
// Obie atrapy przekazują wywołanie do prawdziwych funkcji produkcyjnych.
export async function zalozSonde(start) {
  await start.evaluate(zaslepka => {
    const sonda = window.__kartaZMenu = { zaslepki: 0, wczytania: [], otwarcia: [] };
    window.__kartaZMenuObserwator?.disconnect();
    const host = document.getElementById('vhomePatientOverview');
    const obserwator = window.__kartaZMenuObserwator = new MutationObserver(zapisy => {
      for (const zapis of zapisy) for (const node of zapis.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const statusy = node.matches('p.vhome-patient-empty') ? [node] : [...node.querySelectorAll('p.vhome-patient-empty')];
        sonda.zaslepki += statusy.filter(p => p.textContent === zaslepka).length;
      }
    });
    obserwator.observe(host, { childList: true, subtree: true });
    const encounter = window.__kartaZMenuEncounter ??= window.VildaHomeEncounter;
    window.VildaHomeEncounter = Object.freeze({ ...encounter, load(patientId, choice, ...rest) {
      sonda.wczytania.push({ patientId, choice });
      return encounter.load(patientId, choice, ...rest);
    } });
    const gabinet = window.__kartaZMenuGabinet ??= window.VildaHomeGabinet;
    window.VildaHomeGabinet = Object.freeze({ ...gabinet, openPatient(patientId, options = {}) {
      const wpis = { patientId, intent: options.intent, keepOpenChart: options.keepOpenChart === true, wynik: null };
      sonda.otwarcia.push(wpis);
      return Promise.resolve(gabinet.openPatient(patientId, options)).then(ok => { wpis.wynik = ok; return ok; });
    } });
  }, ZASLEPKA);
}

// Czeka, aż każde otwarcie przez Gabinet zwróci wynik i karta pokaże pacjenta.
export async function odczytajSonde(page, start, patientId) {
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: OCZEKIWANIE });
  await start.waitForFunction(() => window.__kartaZMenu.otwarcia.length > 0 &&
    window.__kartaZMenu.otwarcia.every(wpis => wpis.wynik !== null), null, { timeout: OCZEKIWANIE });
  await czekajNaKarte(start, patientId);
  // Dwie klatki: zaplanowany render Gabinetu nie wstawia już kolejnej zaślepki.
  await start.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => { requestAnimationFrame(resolve); }); }));
  return start.evaluate(() => JSON.parse(JSON.stringify(window.__kartaZMenu)));
}

async function oczekiwanyNaglowek(start, nazwa) {
  await expect(start.locator('#vhomeGabinetHeader')).toContainText(nazwa);
}

// Scenariusz z P-KARTA-Z-MENU i dwa przypadki kontrolne, na jednym fikcyjnym koncie.
export async function scenariuszKartyZMenu(page, test) {
  const { start, ids } = await przygotujKartoteki(page);

  await test.step('Gabinet → „Ostatnio przyjęci” → karta Antoniego', async () => {
    await otworzZOstatnich(page, start, ids.a, 'Fikcyjny Antoni');
    await oczekiwanyNaglowek(start, 'Antoni');
  });

  await test.step('Jednostki lab. → przycisk karty w menu: ta sama karta, bez drugiego odczytu', async () => {
    await przejdzDoJednostek(page);
    await zalozSonde(start);
    await openMenuPatient(page);
    const sonda = await odczytajSonde(page, start, ids.a);
    expect(sonda.wczytania, 'otwarta karta tego pacjenta nie czyta wizyty ponownie').toEqual([]);
    expect(sonda.zaslepki, 'zaślepka karty pojawia się raz (ponowne zastosowanie sesji przy powrocie na Start)').toBe(1);
    expect(sonda.otwarcia).toEqual([{ patientId: ids.a, intent: 'browse', keepOpenChart: true, wynik: true }]);
    await oczekiwanyNaglowek(start, 'Antoni');
  });

  await test.step('kontrola: ten sam pacjent wybrany z Bazy pacjentów nadal czyta ostatnią wizytę', async () => {
    await przejdzDoJednostek(page);
    await zalozSonde(start);
    await openPatientOverview(start, ids.a);
    const sonda = await odczytajSonde(page, start, ids.a);
    expect(sonda.wczytania).toEqual([{ patientId: ids.a, choice: 'restore' }]);
    expect(sonda.otwarcia).toEqual([expect.objectContaining({ patientId: ids.a, intent: 'browse', keepOpenChart: false, wynik: true })]);
    await oczekiwanyNaglowek(start, 'Antoni');
  });

  await test.step('kontrola: karta innego pacjenta z powłoki nadal czyta jego wizytę', async () => {
    await przejdzDoJednostek(page);
    await zalozSonde(start);
    await page.evaluate(id => window.VildaShell.openPatientCardInStart(id), ids.b);
    const sonda = await odczytajSonde(page, start, ids.b);
    expect(sonda.wczytania).toEqual([{ patientId: ids.b, choice: 'restore' }]);
    expect(sonda.otwarcia).toEqual([{ patientId: ids.b, intent: 'browse', keepOpenChart: true, wynik: true }]);
    await oczekiwanyNaglowek(start, 'Beata');
  });
}
