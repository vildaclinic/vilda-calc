import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// Wolny komputer: okno otwiera się i zamyka, zanim przeglądarka wykona klatkę, w której aplikacja sprawdza, czy coś
// zasłania formularz. „Zastosuj założenia” wyłącza w tym czasie „Zapisz zmiany”, więc po zamknięciu trzeba go włączyć.
// Test sam wstrzymuje tę jedną klatkę, dlatego nie zależy od szybkości maszyny. Dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000, chwila: '2026-12-17T13:00:00Z' });
test.setTimeout(150_000);

for (const shell of [false, true]) {
  test(`„Zapisz zmiany” działa po zamknięciu „Zaleceń dietetycznych” także bez klatki w trakcie okna — ${shell ? 'powłoka' : 'samodzielna strona Start'}`, async ({ page }) => {
    await page.addInitScript(() => {
      const next = window.requestAnimationFrame.bind(window), held = [];
      window.requestAnimationFrame = callback => window.__wstrzymane && /VisibleFormContext/.test(String(callback)) ? held.push(callback) : next(callback);
      window.__pusc = () => { const count = held.length; window.__wstrzymane = false; for (const callback of held.splice(0)) next(callback); return count; };
    });
    const { frame, ids } = await createFictionalVault(page, { shell }, { a: fictionalPatient(), b: fictionalPatient({ firstName: 'Bartosz' }) });
    await openPatientOverview(frame, ids.a);
    await openVisitAnalysis(frame, 'new');
    await fillMeasurement(frame, { height: '168', weight: '76' });
    const zapis = frame.locator('#saveDataBtnSidebar'), menu = page.locator('aside #saveDataBtnSidebar');
    await expect(zapis).not.toHaveAttribute('aria-disabled', 'true');
    await expect(frame.locator('#vhomeDietCard')).toContainText('masy', { timeout: 30_000 });

    await frame.evaluate(() => {
      window.__wstrzymane = true;
      new MutationObserver(() => { window.__malowany = performance.now(); })
        .observe(document.getElementById('saveDataBtnSidebar'), { attributes: true });
    });
    await frame.getByRole('button', { name: 'Otwórz plan żywieniowy', exact: true }).click();
    const okno = frame.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
    await okno.locator('[data-home-diet-field="strategy"]').selectOption('reduction');
    const zastosuj = okno.getByRole('button', { name: /^(Zastosuj założenia|Zastosuj dane)$/ });
    await zastosuj.click();
    await expect(zastosuj).toBeDisabled();
    await expect(zapis).toHaveAttribute('aria-disabled', 'true');
    // Przeliczenie wyników po zastosowaniu też odświeża przycisk. Zamykamy okno, gdy jest już po nim.
    await frame.waitForFunction(() => performance.now() - window.__malowany > 1500);
    await okno.getByRole('button', { name: 'Zamknij zalecenia dietetyczne', exact: true }).click();
    await expect(okno).toBeHidden();
    // Zero znaczyłoby, że test niczego nie wstrzymał i nie sprawdza już tego błędu.
    expect(await frame.evaluate(() => window.__pusc())).toBeGreaterThan(0);

    expect(await frame.evaluate(() => window.VildaDataImportExport.getHomeVisitSaveAction().reason)).toBeNull();
    await expect(zapis).not.toHaveAttribute('aria-disabled', 'true');
    await expect(menu).not.toHaveAttribute('aria-disabled', 'true');
    await menu.click();
    await expect.poll(() => frame.evaluate(id => window.VildaVault.getPatient(id).then(card => card.snapshots.length), ids.a)).toBe(2);
  });
}
