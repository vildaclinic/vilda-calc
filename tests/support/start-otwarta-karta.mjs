import { expect } from '@playwright/test';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';

// Powrót przez Gabinet sam odświeżał panel, przez co ukrywał błąd powłoki.
export async function wrocNaStart(start, patientId, { visitId, mode }) {
  const page = start.page();
  const dock = page.locator('#mobileBottomDock a[href$="#/start"]');
  if (await dock.isVisible()) await dock.click();
  else await (await visibleChromeMenu(page)).locator('a[href="index.html"]').first().click();

  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  const ekran = start.locator('#vhomeGabinetStart');
  await expect(ekran.locator('[data-entry="office"]')).toBeVisible();
  // Poczekaj na odtworzenie danych, żeby nie sprawdzać panelu sprzed przełączenia.
  await expect.poll(() => start.evaluate(() => {
    const p = window.VildaHomeGabinet.getHeaderPatient();
    return p && { patientId: p.patientId, visitId: p.visitId, mode: p.mode };
  }), { timeout: 30_000 }).toEqual({ patientId, visitId, mode });
  const panel = ekran.locator('.vgs-open-card');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.vgs-open-name')).toHaveText('Antoni Fikcyjny');
  await expect(panel.locator('.vgs-open-kicker')).toHaveText(mode === 'browse' ? 'Otwarta karta' : 'Wizyta w toku');
  return panel;
}
