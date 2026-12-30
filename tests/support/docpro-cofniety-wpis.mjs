import { expect } from '@playwright/test';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from './centile-live-fixture.mjs';
import { finishDocProVisit, openPatientOverview, openVisitAnalysis } from './gabinet-visit-navigation.mjs';
import { closeChromeMenu, visibleChromeMenu } from './chrome-menu-fixture.mjs';

// P-DOCPRO-COFNIETY-WPIS: Gabinet → „Edytuj wizytę” → DocPro → wpis i powrót do wartości wyjściowej → zapis.
// Wyłącznie fikcyjne dane i efemeryczny sejf.
const AUTOZAPIS_MS = 1200; // zapis roboczy DocPro z wartością pośrednią

export const pomiary = intake => (intake?.history || []).map(row => [row.ageMonths, row.height, row.weight]);

async function panel(page, title) {
  const menu = await visibleChromeMenu(page);
  await menu.locator(`a[href="${title === 'DocPro' ? 'docpro' : 'index'}.html"]`).first().click();
  await expect(page.locator(`iframe.app-pane[title="${title}"]`)).toBeVisible();
  return shellFrame(page, title);
}
async function gotowyDocPro(page) {
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const confirm = docpro.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await docpro.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await docpro.waitForTimeout(1500);
  return docpro;
}

/** Osoba w sejfie; `nowa` to pomiar wizyty, którą test zaczyna i kończy na Starcie przed poprawką. */
export async function przygotuj(page, { osoba = fictionalPatient(), nowa = null } = {}) {
  const alerty = [];
  page.on('dialog', dialog => { if (dialog.type() !== 'beforeunload') alerty.push(dialog.message()); void dialog.accept(); });
  const vault = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: osoba, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12 }) });
  const id = vault.ids.a;
  const T = { page, start: vault.frame, docpro: null, id, visitId: null, alerty };
  await useSavedFixturePlan(page, T.start);
  await openPatientOverview(T.start, id);
  T.stan = () => T.start.evaluate(patient => window.VildaHomeEncounter.state(patient), id);
  T.wizyty = () => T.start.evaluate(patient => window.VildaVault.getPatientVisits(patient), id);
  T.zapis = async () => (await T.wizyty()).find(row => row.visitId === T.visitId);
  T.zamknieta = () => expect.poll(async () => { const s = await T.stan(); return `${s.mode} ${s.busy}`; }, { timeout: 60_000 }).toBe('browse false');
  if (nowa) {
    await openVisitAnalysis(T.start, 'new');
    T.visitId = (await T.stan()).visitId;
    await wpisz(T.start, nowa, 1500);
    await T.start.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
    await T.zamknieta();
    await page.waitForTimeout(1000);
  }
  return T;
}
export async function wDocPro(T, tryb = 'restore') {
  await openVisitAnalysis(T.start, tryb);
  T.visitId = (await T.stan()).visitId;
  await panel(T.page, 'DocPro');
  T.docpro = await gotowyDocPro(T.page);
}
/** Spożycie policzone przez Start: to samo trafia do zapisu wizyty bez zmian w DocPro. */
export const spozycieStartu = T => T.start.evaluate(() => {
  window.vildaFlushPendingIntakeForVisit();
  return { history: JSON.parse(JSON.stringify(window.intakeHistory ?? null)), estKcalPerDay: window.intakeEstimatedKcalPerDay ?? null };
});
export async function wpisz(frame, wartosci, czekaj = AUTOZAPIS_MS) {
  for (const [pole, wartosc] of Object.entries(wartosci)) {
    await frame.locator(`#${pole}`).fill(String(wartosc));
    await frame.locator(`#${pole}`).blur();
  }
  if (czekaj) await frame.waitForTimeout(czekaj);
}
export async function naStart(T) {
  T.start = await panel(T.page, 'Start');
  await readyForPatient(T.start);
  await T.start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
}
export async function odswiez(T) {
  await T.page.reload({ waitUntil: 'load' });
  T.start = await shellFrame(T.page);
  await readyForPatient(T.start);
  T.docpro = await gotowyDocPro(T.page);
}
export async function zapiszZMenu(T) {
  await (await visibleChromeMenu(T.page)).getByRole('button', { name: /^Zapisz (zmiany|dane)/u }).click();
  await T.page.waitForTimeout(1500);
  await expect.poll(async () => (await T.stan()).busy, { timeout: 60_000 }).toBe(false);
  await closeChromeMenu(T.page);
}
export async function zakoncz(T) {
  await finishDocProVisit(T.docpro);
  await T.zamknieta();
}
