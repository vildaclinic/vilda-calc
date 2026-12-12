import { expect } from '@playwright/test';
import { openPatientOverview, openVisitAnalysis } from './gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient, shellFrame } from './centile-live-fixture.mjs';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { showGhBlock } from './gh-punkty-karta-r3.mjs';
import { GLOBAL_QUERY, SEARCH_WORKSPACE } from './global-search-fixture.mjs';

// Okno Startu otwarte na karcie Gabinetu, a nad nim nowszy wpis powłoki app.html
// (inny panel, karta z wyszukiwarki w nagłówku, powrót przyciskiem karty w menu).
// Zamknięcie okna nie cofa tego wpisu. Wspólne kroki dla komputera i telefonu.
// Dane wyłącznie FIKCYJNE; sejf efemeryczny.

export const HEADER = '#vhomeGabinetHeader';
export const NATIVE = '.vhome-native-patient-card';
export const BLOCK = `${NATIVE} [data-treatment-root] [data-treatment-module="gh-igf"] .vpt-ghp`;
export const DIALOG = '#vhomeGhPointDialog';
export const CARD = '.vilda-auth-patient-card';
export const NOTICE = '.vilda-patient-home-form-notice';
export const LAB = 'Jednostki laboratoryjne';

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });

// Fikcyjna kartoteka z dwoma punktami leczenia i nową wizytą z pomiarem: okno
// „Dodaj punkt z tej wizyty” jest oknem Startu zarejestrowanym we wspólnej historii.
export async function przygotujOknoStartu(page, firstName = 'Historia-Okien') {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const { frame } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName, age: 13, height: 158, weight: 46 });
  patient.ghTherapyPoints = [point('fikc-hos-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-hos-2', 'continue', 10, 3, 29, 136, 0.9)];
  const id = await frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  for (const [field, value] of [['#weight', '47.6'], ['#height', '160.4']]) {
    await frame.locator(field).fill(value);
    await frame.locator(field).dispatchEvent('change');
  }
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  // Na telefonie sekcje karty wybiera się z listy, na komputerze zakładką.
  const sekcje = frame.locator(`${NATIVE} .vhome-b1-mobile-select`);
  if (await sekcje.isVisible()) await sekcje.selectOption('treatment');
  else await frame.locator(`${NATIVE} [role=tab][data-tab="treatment"]`).click();
  // Lista punktów stoi w zakładce „Punkty leczenia” karty GH (zakładki od 2026-12-09, PR #1238).
  await showGhBlock(frame, 'Punkty leczenia');
  return { frame, id, firstName };
}

// Zwraca znaczniki okien Startu sprzed otwarcia; okno dokłada do nich własny.
export async function otworzOkno(frame) {
  const przed = await znacznikiOkien(frame);
  await frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty', exact: true }).click();
  await expect(frame.locator(DIALOG)).toBeVisible();
  await expect.poll(async () => (await znacznikiOkien(frame)).length).toBe(przed.length + 1);
  expect((await znacznikiOkien(frame)).slice(0, -1)).toEqual(przed);
  return przed;
}

// Znaczniki okien Startu we wpisie historii ramki Start, od najstarszego.
export const znacznikiOkien = frame => frame.evaluate(() => {
  const tokens = history.state?.vildaHomeDialogStack?.tokens;
  return Array.isArray(tokens) && tokens.at(-1) === history.state.vildaHomeDialog ? tokens : [];
});

export const stanPowloki = page => page.evaluate(() => ({ hash: location.hash, state: history.state }));

// Zamknięcie okna bez działania w powłoce: jak przy przywróceniu stanu ramki.
// Znacznik okna znika z bieżącego wpisu ramki, znaczniki starsze zostają.
export async function zamknijOknoZRamki(frame, przed) {
  await frame.evaluate(selector => document.querySelector(selector)?.close(), DIALOG);
  await expect(frame.locator(DIALOG)).toBeHidden();
  await expect.poll(() => znacznikiOkien(frame)).toEqual(przed);
}

export async function przejdzDoJednostek(page) {
  const menu = await visibleChromeMenu(page);
  const link = menu.locator('a[href="przelicznik-jednostek.html"]');
  if (!await link.isVisible()) await menu.locator('.chrome-menu-calculators-toggle').click();
  await link.click();
  await expect(page).toHaveURL(/#\/lab$/);
  await expect(page.locator(`iframe.app-pane[title="${LAB}"]`)).toBeVisible();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeHidden();
  const lab = await shellFrame(page, LAB);
  await lab.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
}

// Karta pacjenta otwarta z wyszukiwarki w nagłówku powłoki (wpis powłoki nad ramką Start).
export async function otworzKarteZWyszukiwarki(page, id, firstName) {
  await page.locator('#vildaHeaderSearchBtn').click();
  const search = page.locator(SEARCH_WORKSPACE).locator('.vgs');
  await expect(search).toBeVisible();
  await search.getByRole('searchbox', { name: GLOBAL_QUERY, exact: true }).fill(firstName);
  await expect(search).toHaveAttribute('aria-busy', 'false');
  await search.locator(`[data-search-id="patient:${id}"]`).click();
  await search.getByRole('button', { name: 'Otwórz kartę pacjenta ↗', exact: true }).click();
  const card = page.locator(CARD);
  await expect(card).toBeVisible();
  return card;
}

// Ustala, że stan powłoki nie zmienia się przez chwilę po zdarzeniu (cofnięcie
// historii przychodzi asynchronicznie, po popstate w ramce).
export async function powlokaBezZmian(page, expected) {
  await page.waitForTimeout(800);
  await expect.poll(() => stanPowloki(page)).toEqual(expected);
}
