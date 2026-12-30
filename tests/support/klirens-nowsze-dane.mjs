import { expect } from '@playwright/test';
import { createFictionalAccount, shellFrame } from './centile-live-fixture.mjs';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { oczekujPlanuPanelu } from './plan-panelu-przy-starcie.mjs';

// Wspólne kroki testów P-KLIRENS-NOWSZE-DANE (komputer i telefon). Tylko dane fikcyjne.
export async function pokaz(page, klucz, { pro = false } = {}) {
  const tytul = await page.evaluate(k => { window.VildaShell.navigate(k); return window.VildaShell.routes[k].title; }, klucz);
  await expect(page.locator(`iframe.app-pane[title="${tytul}"]`)).toBeVisible();
  const panel = await shellFrame(page, tytul);
  await panel.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && window.VildaDataImportExport?.getInitialMainSessionRestoreState()
    && !window.VildaDataImportExport.isMainSessionRestorePending() && !window.__vildaPersistRestoring);
  if (pro && klucz === 'klirens') await oczekujPlanuPanelu(panel);
  return panel;
}
export async function wpisz(panel, dane) {
  // Zdarzenia z kodu (isTrusted: false) aplikacja pomija przez ok. 0,9 s po pokazaniu panelu. Wpis lekarza przyjmuje zawsze.
  await panel.waitForFunction(() => !window.__vildaPersistRestoring && !(Number(window.__vildaPersistPauseUntil) > Date.now()));
  await panel.evaluate(pola => {
    for (const [id, wartosc] of Object.entries(pola)) {
      const pole = document.getElementById(id);
      pole.value = wartosc;
      for (const typ of ['input', 'change']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
    }
  }, dane);
}
export async function pola(panel, dane) {
  for (const [id, wartosc] of Object.entries(dane)) await expect(panel.locator('#' + id)).toHaveValue(wartosc);
}
export const OSOBA = { age: '35', ageMonths: '0', sex: 'M', height: '180', weight: '95' };
export const INNA = { age: '60', ageMonths: '0', sex: 'F', height: '160', weight: '70' };

export async function zKreatynina(page) {
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true, pro: false });
  await wpisz(start, OSOBA);
  const klirens = await pokaz(page, 'klirens');
  await pola(klirens, OSOBA);
  await wpisz(klirens, { formulaPicker: 'egfr', Scr: '1' });
  await expect(klirens.locator('#clcrInfo')).toContainText('101');
  await pokaz(page, 'start');
  return { start, klirens };
}

// „Zapisz” klikamy tam, gdzie je widać: w bocznym menu, a na telefonie w wysuwanym.
export async function zapiszZMenu(page) {
  const zapisz = (await visibleChromeMenu(page)).getByRole('button', { name: /^Zapisz (dane bieżącego formularza|zmiany)$/ });
  await expect(zapisz).toBeEnabled();
  await zapisz.click();
}
