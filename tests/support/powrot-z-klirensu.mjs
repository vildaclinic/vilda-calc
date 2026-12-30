import { expect } from '@playwright/test';
import { createFictionalAccount, shellFrame } from './centile-live-fixture.mjs';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { planPaneluPrzyStarcie } from './plan-panelu-przy-starcie.mjs';

// P-POWROT-SZKIC: wspólne kroki plików tests/e2e/powrot-z-klirensu-*.spec.mjs. Tylko dane fikcyjne.
export const TYTUL = { start: 'Start', klirens: 'Kalkulator klirensu', docpro: 'DocPro', lab: 'Jednostki laboratoryjne' };
export const ADRES = { start: 'index.html', klirens: 'kalkulator-klirens.html', docpro: 'docpro.html', lab: 'przelicznik-jednostek.html' };
export const OSOBA = { lastName: 'Fikcyjny', firstName: 'Adam', sex: 'M' };
export const DOROSLY = { ...OSOBA, age: '35', ageMonths: '0', height: '180', weight: '95' };
export const DZIECKO = { ...OSOBA, age: '8', ageMonths: '0', height: '128', weight: '26' };

export async function gotowy(panel) {
  await panel.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady?.()
    && window.VildaDataImportExport?.getInitialMainSessionRestoreState?.()
    && !window.VildaDataImportExport.isMainSessionRestorePending() && !window.__vildaPersistRestoring
    && !window.VildaDobAge?.restorePending?.(), null, { timeout: 60_000 });
  // Późne zapisy pól ze wspólnego stanu i opóźniony zapis szkicu.
  await panel.waitForTimeout(900);
  return panel;
}
export async function klik(page, klucz) {
  const menu = await visibleChromeMenu(page);
  const pozycja = menu.locator(`a[href="${ADRES[klucz]}"]`).first();
  if (!await pozycja.isVisible()) await menu.locator('[aria-controls="chrome-sidebar-calculators"]').click();
  await pozycja.click();
}
export const widoczny = (page, klucz) => page.locator(`iframe.app-pane[title="${TYTUL[klucz]}"]`);
export async function przejdz(page, klucz) {
  await klik(page, klucz);
  await expect(widoczny(page, klucz), `przejście: ${klucz}`).toBeVisible();
  return gotowy(await shellFrame(page, TYTUL[klucz]));
}
export async function wpisz(panel, dane) {
  for (const [id, wartosc] of Object.entries(dane)) {
    const pole = panel.locator('#' + id);
    if (id === 'sex') await pole.selectOption(wartosc);
    else { await pole.fill(wartosc); await pole.blur(); }
  }
  await panel.waitForTimeout(1200);
}
export async function osobaNaStarcie(page, dane, pro = false) {
  if (pro) await planPaneluPrzyStarcie(page, Object.values(ADRES));
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true, pro });
  // W PRO nową osobę bez karty wpisuje się w DocPro. „Szybka ścieżka” Gabinetu odrzuca przy wyjściu niezapisane dane po pytaniu.
  if (pro) {
    const docpro = await przejdz(page, 'docpro');
    const lekarz = docpro.locator('#professionalConfirmBtn');
    if (await lekarz.isVisible()) await lekarz.click();
    await wpisz(docpro, dane);
    return docpro;
  }
  await start.locator('#lastName').waitFor({ state: 'visible' });
  await start.waitForTimeout(1200);
  await wpisz(start, dane);
  return start;
}
export async function badanie(klirens, wzor, kreatynina) {
  if (wzor) await klirens.evaluate(id => window.ClcrUiWorkflow.selectFormula(id), wzor);
  if (kreatynina) await wpisz(klirens, { Scr: kreatynina });
  await klirens.waitForTimeout(1200);
}
export const szkic = page => page.evaluate(() => {
  const dane = window.VildaPersistence.readMainSession(), klirens = window.VildaPersistence.readClcrSession();
  const badania = { ...klirens?.preservedInputs, ...klirens?.inputs };
  return { wizyta: dane.visit?.visitId, osoba: [dane.name, dane.user.sex, dane.user.age, dane.user.ageMonths, dane.user.height, dane.user.weight],
    urodzony: dane.user.dobISO ?? null, dzien: dane.user.measuredAtISO ?? null, kreatynina: badania.Scr || null, albumina: badania.U_Alb || null,
    rodzice: [dane.advanced?.motherHeight, dane.advanced?.fatherHeight], pal: [dane.plan?.palFactor, dane.plan?.palWybrany],
    dieta: [dane.plan?.dietLevel, dane.plan?.dietaWybrana] };
});
export async function odswiez(page, klucz) {
  await page.reload({ waitUntil: 'load' });
  await expect(widoczny(page, klucz)).toBeVisible();
  return gotowy(await shellFrame(page, TYTUL[klucz]));
}
export async function pola(start, dane) {
  for (const [id, wartosc] of Object.entries(dane)) await expect(start.locator('#' + id), id).toHaveValue(wartosc);
}
// Wraca na Start i dalej do innego narzędzia: nic nie zginęło, a wizyta jest ta sama.
export async function wracaBezStrat(page, dane, przed) {
  const start = await przejdz(page, 'start');
  await pola(start, dane);
  expect(await szkic(page)).toEqual(przed);
  await klik(page, 'lab');
  await expect(widoczny(page, 'lab'), 'przejście: lab').toBeVisible();
  await przejdz(page, 'start');
  expect(await szkic(page)).toEqual(przed);
  return start;
}
export async function dataUrodzenia(start) {
  await start.locator('#dobInput').evaluate(pole => {
    const dzien = new Date(); dzien.setFullYear(dzien.getFullYear() - 8);
    pole.value = [dzien.getFullYear(), String(dzien.getMonth() + 1).padStart(2, '0'), '01'].join('-');
    for (const typ of ['input', 'change', 'blur']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
  });
}
// Nowa osoba: w „Klirensie” dochodzi kreatynina i poprawiona masa. Obie mają zostać przy tej samej wizycie.
export const NOWA = { ...OSOBA, height: '128', weight: '26' };
// Masa jest widoczna przy wzorze, który jej używa.
export async function noweBadanie(klirens) {
  await badanie(klirens, 'cg');
  await wpisz(klirens, { weight: '27' });
  await badanie(klirens, 'ckid_u25', '0.6');
}
export const poprawiony = przed => ({ masa: przed.osoba[5], kreatynina: przed.kreatynina });
export const ekranBadania = klirens => klirens.evaluate(() => [document.getElementById('Scr').value, document.getElementById('formulaPicker').value]);
// Ukrycie i pokazanie karty: najpierw dokument powłoki, potem panele (tak jak w przeglądarce).
export const ukryj = (page, tak = true) => page.evaluate(ukryte => {
  const okna = [window, ...[...document.querySelectorAll('iframe')].map(ramka => ramka.contentWindow)];
  for (const { document: dokument } of okna) {
    if (ukryte) {
      Object.defineProperty(dokument, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(dokument, 'visibilityState', { configurable: true, get: () => 'hidden' });
    } else {
      delete dokument.hidden;
      delete dokument.visibilityState;
    }
  }
  for (const okno of okna) okno.document.dispatchEvent(new okno.Event('visibilitychange'));
}, tak);
