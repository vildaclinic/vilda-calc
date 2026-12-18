import { expect } from '@playwright/test';
import { createFictionalVault, loadPatient } from './centile-live-fixture.mjs';
import { czekajNaWynikOczekujacy } from './oczekujacy-wynik-karta.mjs';

// Prawdziwy sejf odtwarza fikcyjne konto. Wstrzymujemy tylko zwrot do AuthUI.
// W tej fazie isUnlocked() już zwraca true, ale zbyt wczesny odczyt może
// zakończyć się SESSION_CHANGED. Po zwolnieniu odczyt ma trafić do sejfu.
function opoznijKoniecStartu() {
  if (location.pathname !== '/przelicznik-jednostek.html') return;
  const cel = new URL(location.href).searchParams.get('oczekujacy');
  window.odczytyWpisu = { przed: 0, po: 0 };
  Object.defineProperty(window, 'VildaVault', {
    configurable: true,
    set(vault) {
      Object.defineProperty(window, 'VildaVault', { value: vault, writable: true, configurable: true });
      const przywroc = vault.tryRestoreSession;
      vault.tryRestoreSession = async function (...args) {
        const wynik = await przywroc.apply(this, args);
        await new Promise(resolve => { window.zakonczStart = resolve; });
        return wynik;
      };
      const odczytaj = vault.getPatientNote;
      vault.getPatientNote = async function (id, ...args) {
        if (id === cel) {
          if (!window.VildaAuthUI?.isBootReady()) {
            window.odczytyWpisu.przed++;
            throw Object.assign(new Error('Trwa przywracanie sesji'), { code: 'SESSION_CHANGED' });
          }
          window.odczytyWpisu.po++;
        }
        return odczytaj.call(this, id, ...args);
      };
    },
  });
}

export async function sprawdzOdczytPoSesji({ page, baseURL }, testInfo) {
  testInfo.setTimeout(120_000);
  await page.route(url => url.origin !== new URL(baseURL).origin && !/^(data|blob):$/.test(url.protocol), route => route.abort());
  const { ids } = await createFictionalVault(page, { shell: false });
  await loadPatient(page, ids.b, 'restore');
  const id = 'fikcyjny-wynik-po-starcie';
  await page.evaluate(({ id, patientId }) => window.VildaVault.savePatientNote({
    id, patientId, title: 'Wynik: TSH (tyreotropina)', category: 'wynik-badania', dueDateISO: '2026-12-01',
  }), { id, patientId: ids.b });
  await page.addInitScript(opoznijKoniecStartu);
  const cel = '/przelicznik-jednostek.html?oczekujacy=' + id + '&badanie=tsh';
  await page.goto(cel);
  await page.waitForFunction(() => window.zakonczStart && window.VildaVault.isUnlocked() && window.VildaLabPendingResult);
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:session-changed')));
  const pasek = page.locator('#labPendingStrip');
  await expect(pasek).toBeHidden();
  const przed = await page.evaluate(() => window.VildaAuthUI.isBootReady());
  expect(przed).toBe(false);
  await page.evaluate(() => window.zakonczStart());
  await czekajNaWynikOczekujacy(page, ids.b);
  await expect(pasek).toBeVisible();
  await expect(pasek).toHaveAttribute('data-note-id', id);
  await expect(pasek).toContainText('Wynik: TSH (tyreotropina)');
  await expect(page).toHaveURL(cel);
  await expect(page.locator('#labSubstance')).toHaveValue('TSH (tyreotropina)');
  expect(await page.evaluate(() => window.odczytyWpisu)).toEqual({ przed: 0, po: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
}
